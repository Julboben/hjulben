import { TAU, WHEELBASE } from "./config.js";
import { frameAxles } from "./wreck.js";
import { ART_PIXEL, createCanvas, createDrawingTools, drawPixelRows, mixHex } from "./drawing-tools.js";
import { drawRiderHead } from "./rider-head.js";
import { outfitStyle } from "./rider-outfits.js";
import { lookParts, wetLookParts } from "./cosmetics.js";
import {
  BIKE_LAMPS,
  RIDER_HAND,
  RIDER_HEAD,
  RIDER_PEG,
  bodyPose,
  lampColors,
  lampLenses,
  posedBodyPoint,
  riderKnee,
  riderSeatedPose,
} from "./bike-lamps.js";

/** The flat colour palette the rider art reads, for a look (see cosmetics.js). */
export const riderPalette = (look) => lookParts(look).palette;

// A hanging wreck's springs can flutter across a rounding boundary while
// both tyres stay wedged. Hold the drawn travel until it changes by a
// quarter of an art pixel, keeping the frame, lamps and exhaust together.
const HANGING_DEADBAND = ART_PIXEL / 4;
const hangingPoses = new WeakMap();

export function drawnFrameAxles(ride) {
  const axles = frameAxles(ride);
  if (!ride.vehicle.framePassThrough || ride.vehicle.looseWheels.length) {
    hangingPoses.delete(ride);
    return axles;
  }
  const previous = hangingPoses.get(ride);
  const held = previous && ride.steps >= previous.steps ? previous : null;
  const drawn = (wheel, last) => ({
    x: wheel.x,
    y: wheel.y,
    compression: last && Math.abs(wheel.compression - last.compression) < HANGING_DEADBAND
      ? last.compression
      : wheel.compression,
  });
  const rear = drawn(axles.rear, held?.rear);
  const front = drawn(axles.front, held?.front);
  hangingPoses.set(ride, { rear, front, steps: ride.steps });
  return { rear, front };
}

// Kick-starting, the foot goes up from RIDER_PEG onto the kick lever and
// stamps it down through its swing.
const RIDER_KICK_TOP = [-8, -10];
const RIDER_KICK_BOTTOM = [-6, 0];
// The Pocket Classic's cranks: the bottom bracket, the arm's length, and
// where the ankle sits over the pedal, so the foot rides it round.
const CLASSIC_CRANK = [-3, -1];
const CLASSIC_CRANK_ARM = 6;
const CLASSIC_ANKLE_OVER_PEDAL = [-3, -7];
// The far leg pedals the far crank and is shaded this far towards the
// outline, a step further from the eye than the near one.
const CLASSIC_FAR_LEG_SHADE = 0.35;
const classicPedal = (crank) => [
  CLASSIC_CRANK[0] + Math.cos(crank) * CLASSIC_CRANK_ARM,
  CLASSIC_CRANK[1] + Math.sin(crank) * CLASSIC_CRANK_ARM,
];

const easeInOut = (t) => t * t * (3 - 2 * t);
const towards = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/**
 * The rider's ankle for `foot` (see drawBike): on the peg, or kicking, or on
 * a pedalled bike on the near pedal, wherever the cranks are.
 */
function riderAnkle(foot, pedalled = false) {
  if (pedalled) {
    const pedal = classicPedal(foot?.crank ?? 0);
    return [pedal[0] + CLASSIC_ANKLE_OVER_PEDAL[0], pedal[1] + CLASSIC_ANKLE_OVER_PEDAL[1]];
  }
  if (!foot) return RIDER_PEG;
  let ankle = RIDER_PEG;
  const kick = foot.kick;
  if (kick !== null && kick !== undefined) {
    // Up onto the lever, a quick stamp through its swing, and back to the peg.
    // The stamp bottoms out halfway, as the engine catches with its thud
    // (KICK_CATCHES in game.js).
    if (kick < 0.3) ankle = towards(RIDER_PEG, RIDER_KICK_TOP, easeInOut(kick / 0.3));
    else if (kick < 0.5) ankle = towards(RIDER_KICK_TOP, RIDER_KICK_BOTTOM, (kick - 0.3) / 0.2);
    else ankle = towards(RIDER_KICK_BOTTOM, RIDER_PEG, easeInOut((kick - 0.5) / 0.5));
  }
  // Setting off, the toe presses the gear lever down into first.
  if (foot.tap !== null && foot.tap !== undefined) {
    const press = Math.sin(Math.PI * foot.tap);
    ankle = [ankle[0] + 3 * press, ankle[1] + 2 * press];
  }
  return ankle;
}

// Selectable bike models drawn by createGameArt().drawBike. Every model keeps
// the same seat, peg, and handlebar positions so any rider fits any bike.
export const BIKE_MODELS = ["elasto", "classic", "scrambler"];
const DEFAULT_BIKE = "elasto";

/** The bike model a look rides (or `bike`, when given), falling back to the default. */
const bikeModel = (look, bike = null) => {
  const model = bike ?? lookParts(look).bike;
  return BIKE_MODELS.includes(model) ? model : DEFAULT_BIKE;
};

/**
 * Where the bike's headlight and tail light are, in the frame's units (facing
 * right, centred between the axles), with the suspension applied as drawBike
 * draws it. See bike-lamps.js.
 */
export function bikeLampPoints({ rear, front, facing = 1, look = null, bike = null }) {
  const lenses = lampLenses(BIKE_LAMPS[bikeModel(look, bike)]);
  const pose = bodyPose(rear, front, facing);
  return { head: posedBodyPoint(lenses.head, pose), tail: posedBodyPoint(lenses.tail, pose) };
}

// Just behind the end of each motorbike's muffler, in frame units: the
// Elasto's under its tail (ELASTO_TAIL), the Scrambler's swept up beside the
// rear wheel (SCRAMBLER_MUFFLER). The Pocket Classic has none.
const BIKE_EXHAUSTS = { elasto: [-36, -18], scrambler: [-31, -10] };

/**
 * Where the bike's exhaust comes out, in world units, on a bike facing
 * `facing`; null for a bike without an engine.
 */
export function bikeExhaustPoint({ rear, front, facing = 1, look = null }) {
  const exhaust = BIKE_EXHAUSTS[bikeModel(look)];
  if (!exhaust) return null;
  const [x, y] = posedBodyPoint(exhaust, bodyPose(rear, front, facing));
  const angle = Math.atan2(front.y - rear.y, front.x - rear.x);
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  return {
    x: (rear.x + front.x) / 2 + cos * facing * x - sin * y,
    y: (rear.y + front.y) / 2 + sin * facing * x + cos * y,
  };
}

/** Length of the Elasto fork's lower leg, from the axle (art px). */
const ELASTO_FORK_SLIDER_LENGTH = 11;

const ELASTO_COLORS = {
  green: "#3aa63c",
  greenLight: "#8fdc6e",
  greenDark: "#1f6b2c",
  white: "#eef1e8",
  silver: "#c3cbcd",
  silverDark: "#727c80",
  black: "#1b2124",
  red: "#d63b2c",
  orange: "#f08a3a",
  tire: "#16191b",
  tread: "#3a4246",
  rim: "#5d676b",
  spoke: "#39424a",
  hub: "#8e989c",
  hubLight: "#c9d0d2",
};

// The Elasto's sprung body as pixel art, one grid per rigid piece, each placed
// at its own centre so the body pitches with the suspension. G/L/D are the
// bike paint; see drawElastoFrame for the other keys.
const ELASTO_TAIL = [
  "  LL               ",
  "  GGLLLLLL         ",
  "   DWWRRRGGkkkkkkkk",
  "     DWWRRGKKKKKKKK",
  "   KSSSSDDWWWWW    ",
  "   KssssSSWKKKW    ",
  "        ssWKWKW    ",
  "          WKKKW    ",
  "          WKWKW    ",
  "          WKKKW    ",
  "          wwwww    ",
];

// The same without its muffler: the fender's underside and the cut pipe.
const ELASTO_TAIL_BARE = ELASTO_TAIL.map((row, index) =>
  index === 4 ? "       KDDWWWWW    " : index === 5 ? "        ssWKKKW    " : row,
);

const ELASTO_TANK = [
  "  LLLLLLG   ",
  " LGGGGGGGG  ",
  " GGGGWWGGGG ",
  "  GGGGWWGGGG",
  "    GGGWWGGG",
  "     GGGWWGD",
  "      DDDDD ",
];

// Under the seat and tank: airbox, frame spar, finned cylinder, radiator and
// engine cases with the clutch cover.
const ELASTO_MID = [
  " kkksS        ",
  " kkksS        ",
  " kkksSSSSS    ",
  " kkksSeeee    ",
  " kkksSSSSS    ",
  " kkksSeeeeKkK ",
  " kkksSSSSSKkK ",
  "kkkksSeHHHee  ",
  " kkksSeHhHee  ",
  "  kksSeHHHee  ",
  "   kseeeeeee  ",
  "     KKKKKK   ",
];

// Only the cylinder and cases tremble, not the frame spar or radiator.
const ELASTO_ENGINE = ELASTO_MID.map(row => row.slice(6, 12));

// The Pocket Classic: a sprung bicycle, pedalled, with gold springs, hubs
// and chainring.
const CLASSIC_COLORS = {
  tire: "#203332",
  tread: "#3c524d",
  rim: "#b9c4af",
  rimShade: "#7f8f84",
  spoke: "#657a70",
  gold: "#edb466",
  goldLight: "#f1cb91",
  goldDark: "#b07a3a",
  chrome: "#dfe6d6",
  steel: "#b9c4af",
  steelDark: "#819084",
  chain: "#45524d",
  black: "#1b2124",
  saddle: "#3e5750",
  saddleDark: "#263a35",
};

// The chainring, centred on the crank: gold, lit from the top left, with
// a dark spider and a steel bolt.
const CLASSIC_CHAINRING = [
  "  yyy  ",
  " yYYYy ",
  "yYk kYy",
  "yY S yd",
  "yy k yd",
  " yyyyd ",
  "  ddd  ",
];

// The saddle on its post, nose forward.
const CLASSIC_SADDLE = [
  "QQQQQQQ   ",
  "qqqqqqqqqq",
  "    S     ",
];

// The rear rack the tail light sits on, back to the seat post.
const CLASSIC_RACK = [
  "SSSSSSSSS",
  "sssssssss",
];

const SCRAMBLER_COLORS = {
  tire: "#203332",
  tread: "#3c524d",
  rim: "#b9c4af",
  rimShade: "#7f8f84",
  spoke: "#657a70",
  gold: "#edb466",
  goldLight: "#f1cb91",
  goldDark: "#b07a3a",
  chrome: "#dfe6d6",
  steel: "#b9c4af",
  steelDark: "#819084",
  black: "#1b2124",
  case: "#435a52",
  caseLight: "#5d756b",
  caseDark: "#2f463d",
  seat: "#3e5750",
  seatDark: "#263a35",
};

// The Scrambler's sprung body, like the Elasto's: a ducktail seat over a
// pinstriped side panel, and a rounded tank. G/L/D are the bike paint; see
// drawScramblerFrame for the other keys. The tail light sits on the ducktail.
const SCRAMBLER_BODY = [
  "     QQQQQQQQQ        ",
  "   qqqqqqqqqqq  LLLL  ",
  "LLLGGGGGGGGGGq LGGGGL ",
  "GGGGyyyyyyyyGGLGGWWGGG",
  " DDGGGGGGGGGDDDGGGGGGD",
  "   DDDDDDDDD   DDDDDD ",
];

const SCRAMBLER_MUFFLER = [
  "KWWWWWWW",
  "KSSSSSSs",
];

// A single with a finned cylinder over round crankcases and a gold clutch
// cover, in the Pocket Classic's gold.
const SCRAMBLER_ENGINE = [
  "  SSSSS   ",
  "  sssss   ",
  "  SSSSS   ",
  " kCCCCCCk ",
  "kcckyyYcck",
  "kcyYYYYyck",
  "kcyYYYYyck",
  "kcckyyyccK",
  " kkkkkkkk ",
];

/**
 * A bike's `colors` with some of its metal in a bike colour's `trim` (see
 * bikeColor in cosmetics.js), if it has one: `keys` says which, each with the
 * trim's shade it takes.
 */
const trimmed = (colors, trim, keys) =>
  trim ? { ...colors, ...Object.fromEntries(Object.entries(keys).map(([key, shade]) => [key, trim[shade]])) } : colors;

// What comes off each bike at either end in a hard crash (see wreck.js), as it
// looks flying: the fender or mudguard over the front wheel, and the muffler,
// or on the Pocket Classic the rear mudguard. The lamp's art is BIKE_LAMPS'.
const BIKE_TRIM = {
  elasto: {
    frontTrim: [" LLLLL  ", "GGGGG   ", "    GGGG"],
    rearTrim: ["KSSSS  ", "KssssSS"],
    metal: { K: ELASTO_COLORS.black, S: ELASTO_COLORS.silver, s: ELASTO_COLORS.silverDark },
  },
  classic: {
    frontTrim: ["  WWWW  ", "WW    WW"],
    rearTrim: ["   WWWWW   ", " WW     WWW", "WW         "],
    metal: { W: CLASSIC_COLORS.chrome },
  },
  scrambler: {
    frontTrim: [" LLLL   ", "GGGGGG  ", "      GG"],
    rearTrim: SCRAMBLER_MUFFLER,
    metal: { K: SCRAMBLER_COLORS.black, W: SCRAMBLER_COLORS.chrome, S: SCRAMBLER_COLORS.steel, s: SCRAMBLER_COLORS.steelDark },
  },
};
// The scratch sprite a part is drawn in, in art pixels across.
const BIKE_PART_SIZE = 24;

const BIKE_SPRITE_REACH = 80;

export function createBikeArt(ctx, { pixelRect, pixelPath }) {
  // Head sprites by look key and helmet state.
  const headSprites = new Map();
  const glimmerHeads = new Map();
  let bikeSprite = null;

  // Moving sprites sit at their exact position rounded to whole device pixels,
  // so they glide instead of stepping a full art pixel at a time.
  function translateToDevice(x, y) {
    const scale = ctx.getTransform().a || 1;
    ctx.translate(Math.round(x * scale) / scale, Math.round(y * scale) / scale);
  }

  // The tyre being drawn, squished against the ground: { level, dx, dy }
  // with (dx, dy) toward the ground, or null for a round tyre. Level 1 cuts
  // the tyre's outer row where it meets the ground, which leaves a flat patch
  // on the ground line; level 2 also bulges the sidewalls above it.
  let tyre = null;
  const onTyre = (x, y) => !tyre || x * tyre.dx + y * tyre.dy <= 5.5;
  function drawTyreBulge(color) {
    if (!tyre || tyre.level < 2) return;
    for (let y = -7; y <= 7; y++)
      for (let x = -7; x <= 7; x++) {
        const distance = Math.hypot(x, y),
          toward = x * tyre.dx + y * tyre.dy;
        if (distance > 6.5 && distance <= 7.3 && toward >= 1.5 && toward <= 4.5)
          pixelRect(x * 2, y * 2, 2, 2, color);
      }
  }

  /** Clumps of dirt on the tyre, turning with it; a fast wheel smears them into a tint. */
  function drawWheelDirt(point, dirt, blur) {
    if (!dirt?.length) return;
    if (blur > 0)
      withAlpha(blur * Math.min(1, dirt.length / 4) * 0.55, () =>
        drawWheelRing(5.4, 6.5, dirt[dirt.length - 1].color, 0.5, wheelShimmer(point)),
      );
    for (const clump of dirt) {
      const turn = (point.spin || 0) + clump.angle;
      const angle = Math.round(turn / (TAU / 32)) * (TAU / 32);
      const cx = Math.round(Math.cos(angle) * 6),
        cy = Math.round(Math.sin(angle) * 6);
      if (!onTyre(cx, cy)) continue;
      withAlpha((1 - blur) * Math.min(1, clump.life / 1.2), () => {
        pixelRect(cx * 2, cy * 2, 2, 2, clump.color);
        if (clump.size > 1)
          pixelRect(
            Math.round(Math.cos(angle + 0.25) * 5.2) * 2,
            Math.round(Math.sin(angle + 0.25) * 5.2) * 2,
            2,
            2,
            clump.color,
          );
      });
    }
  }

  function drawTyreAndRim(point, c, trim, inner, outer, polish) {
    const spin = point.spin || 0;
    const omega = point.angularVelocity || 0;
    const speed = Math.abs(omega);
    // The white stripe trails the wheel and fades into the rim's own sheen at speed.
    const rimBlur = Math.min(1, Math.max(0, (speed - 14) / 16));
    const stripeAngle = (spin - omega * 0.009) % TAU;
    const stripeWidth = 0.37 + Math.min(speed, 23) * 0.015;
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++) {
        const distance = Math.hypot(x, y);
        if (distance <= 6.5 && distance >= outer) {
          if (onTyre(x, y)) pixelRect(x * 2, y * 2, 2, 2, c.tire);
        }
        else if (distance < outer && distance >= inner) {
          pixelRect(x * 2, y * 2, 2, 2, x + y > 1 && c.rimShade ? c.rimShade : c.rim);
          const angle = Math.abs(Math.atan2(y, x) - stripeAngle);
          const gap = Math.min(angle, Math.abs(TAU - angle));
          const stripe = Math.min(1, Math.max(0, (stripeWidth - gap) / 0.18)) * (1 - rimBlur);
          const sheen = polish * (0.17 + 0.33 * rimBlur - 0.024 * (x + y));
          if (trim) withAlpha(sheen, () => pixelRect(x * 2, y * 2, 2, 2, trim.light));
          const white = trim ? stripe : sheen + (1 - sheen) * stripe;
          withAlpha(white, () => pixelRect(x * 2, y * 2, 2, 2, ELASTO_COLORS.white));
        }
      }
    drawTyreBulge(c.tire);
  }

  function drawElastoWheel(point, dirt, trim) {
    const c = trimmed(ELASTO_COLORS, trim, { rim: "base", hub: "dark", hubLight: "light" });
    ctx.save();
    translateToDevice(point.x, point.y);
    drawTyreAndRim(point, c, trim, 4, 4.9, 1);
    const spin = point.spin || 0;
    const blur = wheelBlur(point);
    const shimmer = wheelShimmer(point);
    if (blur > 0)
      withAlpha(blur, () => {
        drawWheelRing(5, 6.2, c.tread, 0.6, shimmer);
        drawWheelRing(0, 4, c.spoke, 0.3, shimmer);
      });
    const treadPhase = Math.round(spin / (TAU / 32)) * (TAU / 32);
    withAlpha(1 - blur * 0.6, () => {
      for (let i = 0; i < 8; i++) {
        const tread = treadPhase + (i * TAU) / 8;
        const tx = Math.round(Math.cos(tread) * 5.6),
          ty = Math.round(Math.sin(tread) * 5.6);
        if (onTyre(tx, ty)) pixelRect(tx * 2, ty * 2, 2, 2, c.tread);
      }
    });
    drawWheelDirt(point, dirt, blur);
    drawSpokes(point, Math.round(spin / (TAU / 24)) * (TAU / 24), 6, c.spoke, blur);
    pixelRect(-4, -2, 8, 4, c.hub);
    pixelRect(-2, -4, 4, 8, c.hub);
    pixelRect(-2, -2, 4, 4, c.hubLight);
    ctx.restore();
  }

  // Past about a quarter of the tread spacing per frame, the tread and spokes
  // would seem to stand still or run backwards; they smear into a blur instead.
  function wheelBlur(point) {
    const spin = Math.abs(point.angularVelocity || 0);
    return Math.min(1, Math.max(0, (spin - 18) / 12));
  }

  function withAlpha(alpha, draw) {
    if (alpha <= 0) return;
    const base = ctx.globalAlpha;
    ctx.globalAlpha = base * Math.min(1, alpha);
    draw();
    ctx.globalAlpha = base;
  }

  /**
   * Fills the wheel's art pixels between two radii, `density` of them in a
   * dither. `shimmer` shifts the dither; following the wheel's spin, it keeps
   * a blurred wheel flickering, so it never looks parked.
   */
  function drawWheelRing(inner, outer, color, density = 1, shimmer = 0) {
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++) {
        const distance = Math.hypot(x, y);
        if (distance < inner || distance > outer || !onTyre(x, y)) continue;
        if (density < 1 && ((x * 7 + y * 13 + shimmer) & 7) >= density * 8) continue;
        pixelRect(x * 2, y * 2, 2, 2, color);
      }
  }

  /** Dither offset for a blurred wheel: changes about every frame at speed, still when it stops. */
  const wheelShimmer = (point) => Math.floor((point.spin || 0) * 3) & 7;

  /** Spokes, with a fainter trail behind each one while the wheel is blurred. */
  function drawSpokes(point, phase, count, color, blur) {
    const trail = -Math.sign(point.angularVelocity || 0) * (TAU / 24);
    const passes = blur > 0 ? [[trail, blur * 0.45], [0, 1 - blur * 0.4]] : [[0, 1]];
    for (const [offset, alpha] of passes)
      withAlpha(alpha, () => {
        for (let i = 0; i < count; i++) {
          const spoke = phase + offset + (i * TAU) / count;
          pixelPath(
            [
              [0, 0],
              [Math.cos(spoke) * 8, Math.sin(spoke) * 8],
            ],
            color,
            1,
          );
        }
      });
  }

  function drawClassicWheel(point, dirt, trim) {
    const c = trimmed(CLASSIC_COLORS, trim, { rim: "base", rimShade: "dark" });
    ctx.save();
    translateToDevice(point.x, point.y);
    drawTyreAndRim(point, c, trim, 4.6, 5.6, 0.65);
    const spin = point.spin || 0;
    const blur = wheelBlur(point);
    const shimmer = wheelShimmer(point);
    if (blur > 0)
      withAlpha(blur, () => {
        drawWheelRing(5.6, 6.5, c.tread, 0.6, shimmer);
        drawWheelRing(0, 4.6, c.spoke, 0.3, shimmer);
      });
    const treadPhase = Math.round(spin / (TAU / 32)) * (TAU / 32);
    withAlpha(1 - blur * 0.6, () => {
      for (let i = 0; i < 8; i++) {
        const tread = treadPhase + (i * TAU) / 8;
        const tx = Math.round(Math.cos(tread) * 6),
          ty = Math.round(Math.sin(tread) * 6);
        if (onTyre(tx, ty)) pixelRect(tx * 2, ty * 2, 2, 2, c.tread);
      }
    });
    drawWheelDirt(point, dirt, blur);
    drawSpokes(point, Math.round(spin / (TAU / 32)) * (TAU / 32), 8, c.spoke, blur);
    pixelRect(-2, -2, 4, 4, c.goldDark);
    pixelRect(-2, -2, 2, 2, c.goldLight);
    ctx.restore();
  }

  function drawScramblerWheel(point, dirt, trim) {
    const c = trimmed(SCRAMBLER_COLORS, trim, { rim: "base", rimShade: "dark" });
    ctx.save();
    translateToDevice(point.x, point.y);
    drawTyreAndRim(point, c, trim, 3.5, 4.7, 1.2);
    const spin = point.spin || 0;
    const blur = wheelBlur(point);
    const shimmer = wheelShimmer(point);
    if (blur > 0)
      withAlpha(blur, () => {
        drawWheelRing(5, 6.2, c.tread, 0.6, shimmer);
        drawWheelRing(0, 3.5, c.spoke, 0.35, shimmer);
      });
    // Road tread: finer than the Elasto's knobs, so twice as many.
    const treadPhase = Math.round(spin / (TAU / 32)) * (TAU / 32);
    withAlpha(1 - blur * 0.6, () => {
      for (let i = 0; i < 16; i += 2) {
        const tread = treadPhase + (i * TAU) / 16;
        const tx = Math.round(Math.cos(tread) * 5.6),
          ty = Math.round(Math.sin(tread) * 5.6);
        if (onTyre(tx, ty)) pixelRect(tx * 2, ty * 2, 2, 2, c.tread);
      }
    });
    drawWheelDirt(point, dirt, blur);
    drawSpokes(point, Math.round(spin / (TAU / 32)) * (TAU / 32), 4, c.spoke, blur);
    pixelRect(-4, -2, 8, 4, c.goldDark);
    pixelRect(-2, -4, 4, 8, c.goldDark);
    pixelRect(-2, -2, 4, 4, c.goldLight);
    ctx.restore();
  }

  function bikeCanvas() {
    if (bikeSprite) return bikeSprite;
    const size = (BIKE_SPRITE_REACH * 2) / ART_PIXEL;
    const canvas = createCanvas(size, size);
    const context = canvas.getContext("2d");
    bikeSprite = { canvas, context, size, tools: createDrawingTools(context) };
    return bikeSprite;
  }

  // The frame and rider are drawn axis-aligned into a scratch sprite, where every
  // rectangle lands on whole art pixels, and the sprite is then rotated onto the
  // scene with nearest-neighbour sampling instead of rotating each rectangle.
  // Frames are drawn facing right with the rear axle at (-half, 0) and the front
  // axle at (half, 0). Parts joined to an axle use `path`; parts on the sprung
  // body use `bodyPoint`, `bodyRect`, and `bodyPath` so they pitch and drop.
  function drawClassicFrame({
    lost,
    paint,
    path,
    spring,
    half,
    bodyPoint,
    bodyRows,
    bodyPath,
    crank = 0,
  }) {
    const c = CLASSIC_COLORS;
    const colors = {
      Q: c.saddle,
      q: c.saddleDark,
      S: c.steel,
      s: c.steelDark,
      y: c.gold,
      Y: c.goldLight,
      d: c.goldDark,
      k: c.saddleDark,
    };
    const backMount = bodyPoint(-9, -15),
      frontMount = bodyPoint(12, -23);
    const bracket = bodyPoint(...CLASSIC_CRANK);
    const seat = bodyPoint(-8, -19),
      head = bodyPoint(13, -18);

    // The gold cog on the rear hub.
    path([[-half, -1], [-half, 1]], c.gold, 3);

    // Rear rack under the tail light, braced to the rear axle.
    path([bodyPoint(-25, -19), [-half, 0]], c.steelDark, 1);
    bodyRows(-27, -20, CLASSIC_RACK, colors);

    // Chrome mudguards over both wheels.
    const axle = WHEELBASE / 2;
    const mudguard = (points) => bodyPath(points, c.chrome, 1);
    if (!lost.rearTrim) mudguard([[-15, -16], [-24, -18], [-33, -16], [-37, -11]]);
    if (!lost.frontTrim) mudguard([[axle - 7, -16], [axle + 1, -17], [axle + 7, -14]]);

    // The diamond frame: stays to the rear axle, then the seat, top and down
    // tubes, each lit along its top and shaded under.
    path([[-half, 2], [bracket[0], bracket[1] + 2]], paint.dark, 1);
    path([[-half, 0], bracket], paint.base, 2);
    path([[-half, 0], seat], paint.shade, 2);
    path([[-half, 0], backMount], c.steelDark, 2);
    path([[-half, -1], [backMount[0], backMount[1] - 1]], c.steel, 1);
    spring(-half, 0, backMount[0], backMount[1], c.gold);
    path([[head[0], head[1] + 2], [bracket[0] + 1, bracket[1] + 1]], paint.dark, 1);
    path([head, bracket], paint.base, 2);
    path([bracket, bodyPoint(-8, -20)], paint.base, 2);
    path([[bracket[0] - 1, bracket[1]], bodyPoint(-9, -20)], paint.light, 1);
    path([seat, head], paint.base, 2);
    path([bodyPoint(-8, -20), bodyPoint(13, -19)], paint.light, 1);

    bodyRows(-17, -24, CLASSIC_SADDLE, colors);
    // Crank arms and pedals, turned by the rider (see riderAnkle): the far
    // one behind the chainring, the near one in front under the rider's foot.
    const crankArm = (angle, color) => {
      const pedal = classicPedal(angle);
      bodyPath([CLASSIC_CRANK, pedal], color, 2);
      bodyPath([[pedal[0] - 1, pedal[1] + 1], [pedal[0] + 1, pedal[1] + 1]], c.black, 2);
    };
    crankArm(crank + Math.PI, c.chain);
    bodyRows(-10, -8, CLASSIC_CHAINRING, colors);
    crankArm(crank, c.steelDark);

    // Fork: a steel leg lit along its front, inside the coil spring.
    path([[half, 0], frontMount], c.steelDark, 2);
    path([[half + 1, 0], [frontMount[0] + 1, frontMount[1]]], c.chrome, 1);
    spring(half, 0, frontMount[0], frontMount[1], c.gold);
    // Stem and swept-back handlebar.
    bodyPath(
      [
        [10, -23],
        [12, -28],
        [19, -28],
      ],
      c.saddleDark,
      2,
    );
  }

  function drawScramblerFrame({
    lost,
    paint,
    path,
    spring,
    half,
    bodyPoint,
    bodyRows,
    bodyPath,
  }) {
    const c = SCRAMBLER_COLORS;
    const colors = {
      G: paint.base,
      L: paint.light,
      D: paint.dark,
      W: c.chrome,
      Q: c.seat,
      q: c.seatDark,
      S: c.steel,
      s: c.steelDark,
      y: c.gold,
      Y: c.goldLight,
      C: c.caseLight,
      c: c.case,
      k: c.caseDark,
      K: c.black,
    };
    const backMount = bodyPoint(-9, -15),
      frontMount = bodyPoint(12, -23);
    const crank = bodyPoint(-3, -1);

    // The thin twin-loop frame, each tube with a shadow under it.
    path(
      [[-half, 2], [crank[0], crank[1] + 2], [half, 2]],
      paint.dark,
      1,
    );
    path(
      [[-half, 0], bodyPoint(-7, -18), bodyPoint(13, -17), [half, 0]],
      paint.shade,
      2,
    );
    path([[-half, 0], crank, [half, 0]], paint.base, 2);
    path([[-half, 0], backMount], c.steelDark, 2);
    path([[-half, -1], [backMount[0], backMount[1] - 1]], c.steel, 1);
    spring(-half, 0, backMount[0], backMount[1], c.gold);

    // Rear fender, from the ducktail down over the rear wheel.
    bodyPath(
      [
        [-24, -18],
        [-32, -16],
        [-36, -12],
      ],
      paint.base,
      1,
    );
    bodyPath(
      [
        [-25, -20],
        [-33, -18],
      ],
      paint.light,
      1,
    );

    bodyRows(-11, -14, SCRAMBLER_ENGINE, colors);
    // Chrome exhaust, under the engine and swept up to a scrambler muffler.
    bodyPath(
      [
        [4, -9],
        [7, -2],
        [2, 3],
        [-10, 3],
        [-15, -7],
      ],
      c.steelDark,
      1,
    );
    if (!lost.rearTrim) bodyRows(-29, -12, SCRAMBLER_MUFFLER, colors);
    bodyRows(-27, -24, SCRAMBLER_BODY, colors);

    // Fork: a steel leg lit along its front, inside the coil spring.
    path([[half, 0], frontMount], c.steelDark, 2);
    path([[half + 1, 0], [frontMount[0] + 1, frontMount[1]]], c.chrome, 1);
    spring(half, 0, frontMount[0], frontMount[1], c.gold);
    bodyPath(
      [
        [10, -23],
        [12, -28],
        [19, -28],
      ],
      c.seatDark,
      2,
    );
    // Short front fender over the resting front wheel, like the Elasto's.
    if (lost.frontTrim) return;
    const axle = WHEELBASE / 2;
    bodyPath(
      [
        [axle - 7, -16],
        [axle + 1, -17],
        [axle + 7, -14],
      ],
      paint.base,
      1,
    );
    bodyPath(
      [
        [axle - 5, -18],
        [axle + 2, -18],
      ],
      paint.light,
      1,
    );
  }

  function drawElastoFrame({
    lost,
    paint,
    trim,
    path,
    spring,
    half,
    bodyPoint,
    bodyRows,
    bodyPath,
  }) {
    const c = trimmed(ELASTO_COLORS, trim, { hub: "dark", hubLight: "light" });
    // The swingarm and the fork's stanchions.
    const legs = trim?.base ?? c.silver;
    const colors = {
      G: paint.base,
      L: paint.light,
      D: paint.dark,
      W: c.white,
      w: c.silver,
      S: c.silver,
      s: c.silverDark,
      e: c.rim,
      h: c.hub,
      H: c.hubLight,
      K: c.black,
      k: c.tread,
      R: c.red,
    };
    const pivot = bodyPoint(-4, -6),
      shockTop = bodyPoint(-6, -20),
      forkTop = bodyPoint(14, -26);
    const shockBase = [-half + (pivot[0] + half) * 0.45, pivot[1] * 0.45];
    // The fork's lower leg is bolted to the axle and keeps its length, so the
    // stanchion above it shows the fork's travel: about 17 px of it topped
    // out, 14 at sag, and 2 to 4 at the bottom of the stroke.
    const forkLength = Math.hypot(forkTop[0] - half, forkTop[1]) || 1;
    const sliderShare = Math.min(1, ELASTO_FORK_SLIDER_LENGTH / forkLength);
    const forkSlider = [
      half + (forkTop[0] - half) * sliderShare,
      forkTop[1] * sliderShare,
    ];

    path([[-half, 0], pivot], legs, 2);
    path(
      [
        [-half, 2],
        [pivot[0], pivot[1] + 2],
      ],
      c.spoke,
      1,
    );

    bodyRows(-10, -24, ELASTO_MID, colors);
    bodyPath(
      [
        [14, -22],
        [16, -12],
        [12, -2],
      ],
      c.black,
      1,
    );
    spring(shockBase[0], shockBase[1], shockTop[0], shockTop[1], c.orange);
    bodyRows(-40, -28, lost.rearTrim ? ELASTO_TAIL_BARE : ELASTO_TAIL, colors);
    bodyRows(-4, -26, ELASTO_TANK, colors);

    path([[half, 0], forkTop], c.silverDark, 2);
    path([forkSlider, forkTop], legs, 2);
    path([[half, 0], forkSlider], c.hubLight, 1);
    // The rubber seal and its silver lip sit across the top of the lower leg.
    const [x, y] = forkSlider;
    const dx = (half - forkTop[0]) * ART_PIXEL / forkLength;
    const dy = -forkTop[1] * ART_PIXEL / forkLength;
    const lip = [x + dx, y + dy];
    const lipFront = [lip[0] + dy, lip[1] - dx];
    path([[x - dy, y + dx], [x + dy, y - dx]], c.black, 1);
    path([[lip[0] - dy, lip[1] + dx], lipFront], c.silverDark, 1);
    path([lip, lipFront], c.white, 1);
    // Top clamp, riser and handlebar, raised clear of the tank.
    bodyPath(
      [
        [14, -26],
        [13, -28],
      ],
      c.black,
      2,
    );
    bodyPath(
      [
        [11, -28],
        [19, -28],
      ],
      c.black,
      2,
    );
    // Front fender, bolted to the lower triple clamp: it rides on the sprung
    // body, where it sits over the resting front wheel, so the tire rises
    // toward it as the fork compresses instead of carrying it along.
    if (lost.frontTrim) return;
    const axle = WHEELBASE / 2;
    bodyPath(
      [
        [axle - 6, -18],
        [axle + 2, -18],
        [axle + 9, -16],
      ],
      paint.base,
      1,
    );
    bodyPath(
      [
        [axle - 4, -20],
        [axle + 5, -20],
      ],
      paint.light,
      1,
    );
  }

  const BIKES = {
    elasto: { wheel: drawElastoWheel, frame: drawElastoFrame, chain: ELASTO_COLORS.spoke, link: ELASTO_COLORS.silver },
    classic: { wheel: drawClassicWheel, frame: drawClassicFrame, chain: CLASSIC_COLORS.chain, link: CLASSIC_COLORS.steel },
    scrambler: { wheel: drawScramblerWheel, frame: drawScramblerFrame, chain: SCRAMBLER_COLORS.caseDark, link: SCRAMBLER_COLORS.chrome },
  };

  let partSprite = null;

  /** A part broken off the bike (see wreck.js), turned as it lies or flies. */
  function drawBikePart({ kind, x, y, spin, facing }, look) {
    const modelId = bikeModel(look);
    const trim = BIKE_TRIM[modelId];
    const rows = kind === "lamp" ? BIKE_LAMPS[modelId].head.rows : trim[kind];
    const size = BIKE_PART_SIZE;
    if (!partSprite) {
      const canvas = createCanvas(size, size);
      const context = canvas.getContext("2d");
      partSprite = { canvas, context, tools: createDrawingTools(context) };
    }
    const { canvas, context, tools } = partSprite;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, size, size);
    context.setTransform(1 / ART_PIXEL, 0, 0, 1 / ART_PIXEL, size / 2, size / 2);
    const width = Math.max(...rows.map((row) => row.length));
    drawPixelRows(
      tools.pixelRect,
      -Math.round(width / 2) * 2,
      -Math.round(rows.length / 2) * 2,
      rows,
      { ...lampColors(lookParts(look).bikeColors), ...trim.metal },
    );
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    translateToDevice(x, y);
    // In steps, so its few pixels don't crawl as it turns.
    const step = TAU / 16;
    ctx.rotate(Math.round(spin / step) * step);
    ctx.scale(facing, 1);
    const reach = (size / 2) * ART_PIXEL;
    ctx.drawImage(canvas, -reach, -reach, reach * 2, reach * 2);
    ctx.restore();
  }

  function drawChain(sprite, half, bodyPoint, modelId, phase, visibility) {
    const { context, tools: { pixelRect } } = sprite;
    const { chain, link } = BIKES[modelId];
    const classic = modelId === "classic";
    // The two runs travel in opposite directions.
    for (const side of [-1, 1]) {
      const rearY = side * (classic ? 3 : 5);
      const [x, y] = classic ? bodyPoint(-3, -1 + side * 6) : bodyPoint(-7, -2 + side * 3);
      const endY = classic ? y : Math.min(5, y);
      sprite.tools.pixelPath([[x, endY], [-half, rearY]], chain, 1);
      if (!visibility) continue;
      const span = Math.max(ART_PIXEL, x + half);
      const shift = ((-side * phase) % 6 + 6) % 6;
      for (let p = 0; p <= span; p += ART_PIXEL) {
        const height = rearY + (endY - rearY) * p / span;
        const distance = Math.abs((p + 6 - shift) % 6 - 3);
        context.globalAlpha = Math.max(0, 1 - distance / 2.4) * visibility;
        pixelRect(p - half, height, 2, 2, link);
        context.globalAlpha = 1;
      }
    }
  }

  // `glimmer` is the moment, in seconds, of a glimmering cut (see
  // drawBareHead), or null to hold it still. `rear` and `front` are the
  // frame's axles; `wheels` are where the wheels are, if they have come off
  // it, and `lost` says what has (see wreck.js).
  function drawBike({
    rear,
    front,
    mx,
    my,
    angle,
    length,
    flipVisual = 1,
    facing = 1,
    brakePressure = 0,
    airborne = false,
    flex = undefined,
    limbs = undefined,
    lights = false,
    state = "ready",
    leanVisual = 0,
    look = null,
    bike = null,
    dirt = null,
    squish = null,
    foot = null,
    vibration = 0,
    reducedMotion = false,
    wet = null,
    glimmer = null,
    wheels = { rear, front },
    lost = {},
  }) {
    const parts = wetLookParts(lookParts(look), wet);
    const modelId = bikeModel(look, bike);
    const model = BIKES[modelId];
    tyre = squish?.rear.level ? squish.rear : null;
    model.wheel(wheels.rear, dirt?.rear, parts.bikeTrim);
    tyre = squish?.front.level ? squish.front : null;
    model.wheel(wheels.front, dirt?.front, parts.bikeTrim);
    tyre = null;
    const sprite = bikeCanvas();
    const { context, size } = sprite;
    const {
      pixelRect: rect,
      pixelPath: path,
      drawPixelSpring: spring,
    } = sprite.tools;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, size, size);
    context.setTransform(
      1 / ART_PIXEL,
      0,
      0,
      1 / ART_PIXEL,
      size / 2,
      size / 2,
    );

    const half = length / 2;
    const pose = bodyPose(rear, front, facing);
    const bodyDrop = pose.drop;
    const bodyPitch = pose.pitch;
    const pc = Math.cos(bodyPitch),
      ps = Math.sin(bodyPitch);
    const bodyPoint = (x, y) => [x * pc - y * ps, x * ps + y * pc + bodyDrop];

    // Body parts pitch with the suspension by moving each piece's centre, so
    // the pieces themselves stay on the pixel grid.
    const drop = Math.round(bodyDrop / 2) * 2;
    const bodyRect = (x, y, width, height, color, pixel = 2) => {
      const cx = x + width / 2,
        cy = y + height / 2;
      rect(
        cx * pc - cy * ps - width / 2,
        cx * ps + cy * pc - height / 2 + drop,
        width,
        height,
        color,
        pixel,
      );
    };
    const bodyPath = (points, color, thickness) =>
      path(
        points.map(([x, y]) => [x * pc - y * ps, x * ps + y * pc + drop]),
        color,
        thickness,
      );
    // A rigid pixel-art piece with its top left at (x, y), moved by its centre.
    const rowOrigin = (x, y, rows) => {
      const width = Math.max(...rows.map((row) => row.length)) * 2,
        height = rows.length * 2;
      const cx = x + width / 2,
        cy = y + height / 2;
      return [
        cx * pc - cy * ps - width / 2,
        cx * ps + cy * pc - height / 2 + drop,
      ];
    };
    const bodyRows = (x, y, rows, colors) => {
      const [left, top] = rowOrigin(x, y, rows);
      drawPixelRows(rect, left, top, rows, colors);
      if (vibration && (rows === ELASTO_MID || rows === SCRAMBLER_ENGINE)) {
        // Blend a neighbouring pixel row into the casing instead of shaking the bike.
        const engine = rows === ELASTO_MID ? ELASTO_ENGINE : rows;
        const offset = Math.sign(vibration) * ART_PIXEL;
        context.save();
        context.beginPath();
        context.rect(left, top, rows[0].length * ART_PIXEL, rows.length * ART_PIXEL);
        context.clip();
        context.globalAlpha = Math.abs(vibration);
        drawPixelRows(rect, left + (rows === ELASTO_MID ? 6 * ART_PIXEL : 0), top + offset, engine, colors);
        context.restore();
      }
    };
    const seated =
      state === "ragdoll"
        ? null
        : riderSeatedPose({ leanVisual, drop: bodyDrop, brakePressure, airborne, flex, limbs });
    const style = outfitStyle(parts.shapes.outfit);
    let hip, jersey;
    if (seated) {
      jersey = rowOrigin(style.torsoX + seated.torsoDX, style.torsoY + seated.torsoDY, style.torso);
      // The jersey snaps as one sprite, but the thigh snaps after pitching.
      // Tuck its square end (two pixels either side) under the hem.
      const [x, y] = seated.hip;
      const hemLeft = jersey[0] + style.torso.at(-1).search(/\S/) * ART_PIXEL;
      hip = [Math.max(x, (hemLeft + 2 * ART_PIXEL + y * ps) / pc), y];
    }
    // Places a boot's pieces, drawn round the peg, at `ankle` by whole art
    // pixels. With the heel dropped (`tilt` 1) the back of the boot sits an art
    // pixel lower and the toe a pixel higher, and the other way round with the
    // toes pointed down (-1). A foot off its peg, kicking the engine over,
    // stays level.
    const bootAt = (ankle, tilt) => {
      const bootX = Math.round((ankle[0] - RIDER_PEG[0]) / 2) * 2,
        bootY = Math.round((ankle[1] - RIDER_PEG[1]) / 2) * 2;
      const piece = (x, y, width, height, color) => {
        const rise = x < -1 ? tilt * 2 : x >= 3 ? -tilt * 2 : 0;
        bodyRect(x + bootX, y + bootY + rise, width, height, color);
      };
      // Pieces spanning the heel and the middle are split where they meet.
      return (x, y, width, height, color) => {
        if (!tilt || x >= -1 || x + width <= -1) piece(x, y, width, height, color);
        else {
          piece(x, y, -1 - x, height, color);
          piece(-1, y, x + width + 1, height, color);
        }
      };
    };
    const heel = seated && foot?.kick == null ? seated.heel : 0;
    // On the Pocket Classic the far leg rides the far pedal, half a turn on
    // from the near one. It is drawn first, so the frame, the chainring and
    // the far crank arm cross in front of it: trousers (or the bare leg
    // under shorts and briefs, or a tall boot's shaft) and a plain boot, all
    // shaded, in the near leg's outline.
    if (modelId === "classic" && seated) {
      const colors = parts.palette;
      const outline = "#263b36";
      const shade = (color) => mixHex(color, outline, CLASSIC_FAR_LEG_SHADE);
      const pedal = classicPedal((foot?.crank ?? 0) + Math.PI);
      const ankle = [pedal[0] + CLASSIC_ANKLE_OVER_PEDAL[0], pedal[1] + CLASSIC_ANKLE_OVER_PEDAL[1]];
      const knee = riderKnee(seated.hip, ankle);
      const legEnd = [ankle[0], ankle[1] - 4];
      bodyPath([hip, knee, legEnd], outline, 4);
      bodyPath([hip, knee, legEnd], shade(colors.trousers), 2);
      if (style.legs === "shorts") bodyPath([knee, legEnd], shade(colors.socks), 2);
      if (style.legs === "briefs") bodyPath([knee, legEnd], shade(colors.skin), 2);
      if (style.legs === "robe") bodyPath([towards(knee, legEnd, 0.48), legEnd], shade(colors.skin), 2);
      // A tall boot's shaft starts where the near one's does, 0.72 along the leg.
      if (style.boots === "tall" || style.boots === "welly") {
        bodyPath([towards(knee, legEnd, 0.44), legEnd], shade(colors.boots), 2);
      }
      const bootRect = bootAt(ankle, heel);
      bootRect(-5, -5, 10, 4, shade(style.boots === "sandal" ? colors.skin : colors.boots));
      bootRect(-5, -3, 10, 2, shade(colors.sole));
      bootRect(1, -7, 4, 2, outline);
      bootRect(3, -5, 2, 2, outline);
      bootRect(5, -3, 2, 2, outline);
      bootRect(-5, -3, 2, 2, outline);
    }
    const driven = facing > 0 ? "rear" : "front";
    if (!lost[driven]) {
      const wheel = wheels[driven];
      const classic = modelId === "classic";
      // Six full link spacings per crank turn keep the chain continuous at the wrap.
      const phase = classic ? (foot?.crank ?? 0) * 36 / TAU : facing * (wheel.spin ?? 0) * 3;
      // At 30 fps a wheel turning at 30 rad/s moves the chain half a link
      // per frame. Lose the highlights before they appear to run backwards.
      const speed = Math.abs(wheel.angularVelocity ?? 0);
      const visibility = classic ? foot?.linkVisibility ?? 0 : Math.min(1, speed / 3, Math.max(0, (28 - speed) / 16));
      drawChain(sprite, half, bodyPoint, modelId, phase, reducedMotion ? 0 : visibility);
    }
    model.frame({
      crank: foot?.crank ?? 0,
      lost,
      paint: parts.bikeColors,
      trim: parts.bikeTrim,
      path,
      spring,
      half,
      bodyPoint,
      bodyRect,
      bodyRows,
      bodyPath,
    });
    const lamps = BIKE_LAMPS[modelId];
    const lampPaint = lampColors(parts.bikeColors, { lights, brakePressure });
    if (!lost.lamp) bodyRows(lamps.head.x, lamps.head.y, lamps.head.rows, lampPaint);
    bodyRows(lamps.tail.x, lamps.tail.y, lamps.tail.rows, lampPaint);

    if (seated) {
      const colors = parts.palette;
      const outline = "#263b36";

      const { shoulder } = seated;
      const ankle = riderAnkle(foot, modelId === "classic");
      const knee = riderKnee(seated.hip, ankle);
      const bootRect = bootAt(ankle, heel);

      const hand = RIDER_HAND;
      // At full reach the elbow must not cross above the shoulder-to-grip
      // line. A small overshoot can round to a whole pixel of reverse bend.
      const [ex, ey] = seated.elbow;
      const reach = (ex - shoulder[0]) / (hand[0] - shoulder[0]);
      const straightY = shoulder[1] + reach * (hand[1] - shoulder[1]);
      const elbow = leanVisual < 0 && ey < straightY ? [ex, straightY] : seated.elbow;

      // A point `t` of the way along a limb's joints (0 at the first, 1 at
      // the last, each section an equal share), and the limb's direction there.
      const along = (joints, t) => {
        const sections = joints.length - 1;
        const index = Math.min(sections - 1, Math.floor(t * sections));
        const [a, b] = [joints[index], joints[index + 1]];
        const local = t * sections - index;
        return { at: [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local], dx: b[0] - a[0], dy: b[1] - a[1] };
      };
      // Bands straight across a limb `width` wide, as on the stripes and cuffs.
      const limbBands = (joints, bands, width) => {
        if (!bands) return;
        for (const t of bands.at) {
          const { at, dx, dy } = along(joints, t);
          const length = Math.hypot(dx, dy) || 1;
          const nx = (-dy / length) * width, ny = (dx / length) * width;
          bodyPath([[at[0] - nx, at[1] - ny], [at[0] + nx, at[1] + ny]], colors[bands.color], 2);
        }
      };
      // The leg runs into the boot and stops above the sole, so its outline
      // doesn't stick out behind the heel: the sole's heel end is outlined
      // instead.
      const legEnd = [ankle[0], ankle[1] - 4];
      const leg = [hip, knee, legEnd];
      const arm = [shoulder, elbow, hand];

      // Trousers with a narrow lit edge. The outline is a pixel wider than
      // them on both sides, so the leg stands out from the bike behind it.
      bodyPath(leg, outline, 4);
      bodyPath(leg, colors.trousers, 2);
      // Shorts and briefs stop at a hem on the thigh, bare below it, with
      // long socks from the knee under shorts. The skin and socks run on the
      // trousers' own line, so none of them shows past their edges, and the
      // shorts are drawn back over the top of the thigh.
      const bareFrom = { shorts: 0.42, briefs: 0.15 }[style.legs];
      const hem = bareFrom ? along(leg, bareFrom).at : knee;
      if (bareFrom) {
        bodyPath([hip, knee], colors.skin, 2);
        bodyPath([knee, legEnd], colors[style.legs === "shorts" ? "socks" : "skin"], 2);
        bodyPath([hip, hem], colors.trousers, 2);
        bodyPath([hem, knee], colors.skinLight, 1);
      }
      bodyPath(
        [
          [hip[0] + 1, hip[1] - 1],
          [hem[0] - 2, hem[1] - 2],
        ],
        colors[style.legLight],
        1,
      );
      // Bands round the leg are a pixel line across its two trouser pixels,
      // so they stay inside the outline. The trousers spread a pixel left of
      // a steep line and above a flat one, so a band runs level across a
      // steep stretch of leg and upright across a flat one.
      const legBands = (bands) => {
        if (!bands) return;
        for (const t of bands.at) {
          const { at, dx, dy } = along(leg, t);
          const across = Math.abs(dx) < Math.abs(dy) ? [at[0] - 2, at[1]] : [at[0], at[1] - 2];
          bodyPath([across, at], colors[bands.color], 1);
        }
      };
      legBands(style.legBands);

      // A robe's skirt hangs wider than trousers, over a bare shin, to a gold
      // hem with its fringe under it.
      if (style.legs === "robe") {
        const end = along(leg, 0.74).at;
        const skirt = [hip, knee, end];
        bodyPath([end, legEnd], colors.skin, 2);
        bodyPath(skirt, outline, 5);
        bodyPath(skirt, colors.trousers, 3);
        bodyPath([[hip[0], hip[1] - 2], [knee[0] - 2, knee[1] - 2]], colors.trousersLight, 1);
        const onGrid = ([x, y]) => [Math.round(x / 2) * 2, Math.round(y / 2) * 2];
        for (const t of [0.24, 0.5]) bodyRect(...onGrid(along(leg, t).at), 2, 2, colors.cream);
        const [hemX, hemY] = onGrid(end);
        bodyRect(hemX - 6, hemY - 2, 12, 2, outline);
        bodyRect(hemX - 4, hemY - 2, 8, 2, colors.gilt);
        for (const x of [-4, 0]) bodyRect(hemX + x, hemY, 2, 2, colors.giltShade);
      }

      // The knee: a compact reinforced pad, a big guard or a race slider.
      if (style.knee === "pad") {
        bodyRect(knee[0] - 2, knee[1] - 2, 4, 4, colors.trousersLight);
        bodyRect(knee[0], knee[1], 2, 2, colors.panel);
      } else if (style.knee === "big") {
        bodyRect(knee[0] - 2, knee[1] - 4, 4, 6, colors.panel);
        bodyRect(knee[0], knee[1] - 2, 2, 2, colors.trousersLight);
      } else if (style.knee === "slider") {
        bodyRect(knee[0] + 2, knee[1] - 2, 4, 4, colors.panel);
      }

      // Boots follow the ankle, on the peg or off it.
      if (style.boots === "tall" || style.boots === "welly") {
        // The shaft fills the leg's own outline from below the knee down.
        const top = along(leg, 0.72).at;
        bodyPath([top, legEnd], colors.boots, 2);
        if (style.bootStrap) legBands({ color: "sole", at: [0.86] });
        // A welly's rolled rim, along the top row of its shaft (which spreads
        // a pixel up and left of its line), catches the light.
        if (style.boots === "welly") bodyPath([[top[0] - 2, top[1] - 2], [top[0], top[1] - 2]], colors.bootsLight, 1);
      }
      // Above a low boot shows the trousers' hem, or the sock or skin under
      // shorts and briefs.
      const bareShin = { shorts: colors.socks, briefs: colors.skin }[style.legs];
      const sandal = style.boots === "sandal";
      if (sandal) {
        bootRect(-3, -7, 4, 2, colors.boots);
        bootRect(-5, -5, 10, 4, colors.skin);
        bootRect(-5, -3, 10, 2, colors.sole);
      } else if (style.boots === "trainer") {
        bootRect(-3, -7, 4, 2, bareShin ?? colors.trousers);
        bootRect(-5, -5, 10, 4, colors.boots);
        bootRect(-5, -3, 10, 2, colors.sole);
      } else {
        bootRect(-5, -7, 6, 6, colors.boots);
        bootRect(-5, -5, 10, 4, colors.boots);
        bootRect(-5, -3, 10, 2, colors.sole);
        if (style.boots === "boot") bootRect(-3, -7, 4, 2, bareShin ?? colors.trousersLight);
        if (style.boots === "heel") bootRect(-5, -1, 4, 2, colors.sole);
        if (style.boots === "snow") bootRect(-7, -9, 10, 2, colors[style.bootRim]);
      }
      // The toe is outlined over its top and front, its tip on the sole's
      // row a pixel further out, and catches the sun on top just behind
      // that. The sole's heel end is outlined under the leg's.
      bootRect(1, -7, 4, 2, outline);
      bootRect(3, -5, 2, 2, outline);
      bootRect(5, -3, 2, 2, outline);
      bootRect(-1, -5, 4, 2, sandal ? colors.skinLight : colors.bootsLight);
      if (sandal) bootRect(-1, -5, 2, 2, colors.boots);
      bootRect(-5, -3, 2, 2, outline);

      // Neck, slanting forward with the back from inside the collar, which
      // covers its foot, up under the back of the skull rather than the chin.
      // Only its front is outlined, so the back of the head runs straight
      // down into the collar.
      const neck = [
        [-3 + seated.torsoDX, -37 + seated.torsoDY],
        [-2 + seated.headDX, -40 + seated.headDY],
      ];
      bodyPath(neck.map(([x, y]) => [x + 2, y]), outline, 3);
      bodyPath(neck, colors.skin, 2);

      // Jersey leaning over the tank, clear of the arm and tank in front.
      const torsoKeys = { O: outline, J: colors.jacket, j: colors.jacketLight, d: colors.jacketShade, P: colors.panel };
      for (const [key, color] of Object.entries(style.keys)) torsoKeys[key] = colors[color];
      const torsoTop = style.torsoY + seated.torsoDY;
      drawPixelRows(rect, jersey[0], jersey[1], style.torso, torsoKeys);
      // A scarf worn as an accessory wraps the neck above the collar; its
      // loose end trails from there.
      if (parts.accessory?.wrap) {
        bodyRect(-6 + seated.torsoDX, torsoTop - 2, 8, 2, parts.accessory.shade);
        bodyRect(-6 + seated.torsoDX, torsoTop, 8, 2, parts.accessory.fill);
        bodyRect(-2 + seated.torsoDX, torsoTop, 2, 2, parts.accessory.light);
      }

      // Arm reaching to the raised handlebar, tucked over the bars when leaning forward.
      const sleeve = colors[style.sleeveColor];
      bodyPath(arm, outline, 3);
      bodyPath([shoulder, elbow], sleeve, 2);
      bodyPath(
        [
          [shoulder[0], shoulder[1] - 2],
          [elbow[0] - 2, elbow[1] - 2],
        ],
        colors[style.armLight],
        1,
      );

      // Forearm, bare or sleeved, then the cuff and glove.
      if (style.sleeve === "long") {
        bodyPath([elbow, hand], sleeve, 2);
        bodyPath(
          [
            [elbow[0], elbow[1] - 2],
            [hand[0] - 2, hand[1] - 2],
          ],
          colors[style.armLight],
          1,
        );
      } else {
        if (style.sleeve === "short") bodyPath([along(arm, 0.3).at, elbow], colors.skin, 2);
        bodyPath([elbow, hand], colors.skin, 2);
        bodyPath(
          [
            [elbow[0] + 2, elbow[1] - 1],
            [hand[0] - 3, hand[1] - 1],
          ],
          colors.skinLight,
          1,
        );
      }
      limbBands(arm, style.armBands, 1.5);
      if (style.cuff) {
        if (style.sleeve === "long") limbBands(arm, { color: style.cuff, at: [0.9] }, 1.5);
        else {
          const cuff = style.sleeve === "short" ? along(arm, 0.3).at : elbow;
          bodyRect(cuff[0] - 2, cuff[1] - 2, 4, 4, colors[style.cuff]);
        }
      }
      bodyRect(hand[0] - 2, hand[1] - 2, 6, 4, colors.gloves);
      bodyRect(hand[0], hand[1] - 2, 4, 2, colors.glovesLight);

      // The head is the same one the ragdoll shows, centred on the neck. It
      // moves with the body as one piece, by whole art pixels, so its own
      // pixels never slip against each other as the body pitches.
      const [headX, headY] = [RIDER_HEAD[0] + seated.headDX, RIDER_HEAD[1] + seated.headDY];
      const headDX = Math.round((headX * pc - headY * ps - headX) / 2) * 2,
        headDY = Math.round((headX * ps + headY * pc + drop - headY) / 2) * 2;
      const head = (x, y, width, height, color) =>
        rect(x + headX + headDX, y + headY + headDY, width, height, color);
      drawRiderHead(head, parts, colors, { glimmer });
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    translateToDevice(mx, my);
    ctx.rotate(angle);
    ctx.scale(flipVisual, 1);
    ctx.drawImage(
      sprite.canvas,
      -BIKE_SPRITE_REACH,
      -BIKE_SPRITE_REACH,
      BIKE_SPRITE_REACH * 2,
      BIKE_SPRITE_REACH * 2,
    );
    ctx.restore();
  }

  // One tiny cached head as worn, one bare head, and one loose helmet, per
  // look. Rotating the sprite with nearest-neighbour sampling keeps it sharp.
  // A glimmering head changes every frame, so it is drawn afresh each time
  // into one canvas per mode instead.
  function ragdollHeadSprite(parts, mode, glimmer) {
    const glimmers = parts.hair.glimmer && mode !== "loose";
    // Only the head's own wetness shows on it, so the rest of a wet rider's
    // drying doesn't fill the cache with copies.
    const key = `${lookParts(parts.look).key}|${parts.wet?.head ?? 0}|${mode}`;
    if (!glimmers && headSprites.has(key)) return headSprites.get(key);

    const canvas = glimmers
      ? glimmerHeads.get(mode) ?? glimmerHeads.set(mode, createCanvas(32 / ART_PIXEL, 38 / ART_PIXEL)).get(mode)
      : createCanvas(32 / ART_PIXEL, 38 / ART_PIXEL);
    const context = canvas.getContext("2d");
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);

    // Local helmet anchor is (0, 0).
    // Sprite bounds: x -16..16, y -26..12 (room for the motocross chin bar,
    // wide brims, big hair and the dunce cap's point).
    context.setTransform(
      1 / ART_PIXEL,
      0,
      0,
      1 / ART_PIXEL,
      16 / ART_PIXEL,
      26 / ART_PIXEL,
    );

    const { pixelRect: rect } = createDrawingTools(context);
    drawRiderHead(rect, parts, parts.palette, { bare: mode === "bare", loose: mode === "loose", glimmer });

    if (!glimmers) headSprites.set(key, canvas);
    return canvas;
  }

  // A head sprite turned to `angle`, mirrored to `facing`.
  function drawHeadSprite(sprite, x, y, angle, facing) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    translateToDevice(x, y);
    ctx.rotate(angle);
    ctx.scale(facing, 1);
    ctx.drawImage(sprite, -16, -26, 32, 38);
    ctx.restore();
  }

  /**
   * Draws the thrown rider, `wet` as riderWetness says, and the helmet if it
   * has been knocked off; `glimmer` as for drawBike.
   */
  function drawRagdoll(ragdoll, look, wet = null, glimmer = null) {
    const p = ragdoll.points;
    const parts = wetLookParts(lookParts(look), wet);
    const colors = parts.palette;
    const outline = "#263b36";
    const facing = p.head.drawFacing ?? 1;

    const point = (joint) => [joint.x, joint.y];

    // A short section of a limb, useful for sleeves, cuffs and boots.
    const between = (a, b, amount) => [
      a.x + (b.x - a.x) * amount,
      a.y + (b.y - a.y) * amount,
    ];

    // The original shoulder-to-head vector is (1, -10).
    // Recover a body-oriented frame so the helmet tumbles with the rider.
    const headAngle =
      Math.atan2(p.head.y - p.shoulder.y, p.head.x - p.shoulder.x) -
      Math.atan2(-10, facing);

    const fc = Math.cos(headAngle);
    const fs = Math.sin(headAngle);

    const facingVector = [fc * facing, fs * facing];

    const style = outfitStyle(parts.shapes.outfit);
    // Bands straight across the limb from `a` to `b`, at fractions along it.
    const limbBands = (a, b, at, color, width) => {
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = (-(b.y - a.y) / length) * width, ny = ((b.x - a.x) / length) * width;
      for (const t of at) {
        const [x, y] = between(a, b, t);
        pixelPath([[x - nx, y - ny], [x + nx, y + ny]], color, 2, 2);
      }
    };
    // Bands on a two-part limb, `at` running 0 to .5 on the first part and .5 to 1 on the second.
    const jointBands = (first, joint, last, bands, width) => {
      if (!bands) return;
      const color = colors[bands.color];
      limbBands(first, joint, bands.at.filter((t) => t < 0.5).map((t) => t * 2), color, width);
      limbBands(joint, last, bands.at.filter((t) => t >= 0.5).map((t) => t * 2 - 1), color, width);
    };

    // TROUSERS, outlined on both sides as on the bike.
    pixelPath([point(p.hip), point(p.knee), point(p.foot)], outline, 4, 2);
    pixelPath(
      [point(p.hip), point(p.knee), point(p.foot)],
      colors.trousers,
      2,
      2,
    );
    // Bare below the hem of shorts or briefs, on the trousers' own line, as
    // on the bike.
    const bareFrom = { shorts: 0.8, briefs: 0.3 }[style.legs];
    if (bareFrom) {
      pixelPath([point(p.hip), point(p.knee), point(p.foot)], colors.skin, 2, 2);
      if (style.legs === "shorts") pixelPath([between(p.knee, p.foot, 0.4), point(p.foot)], colors.socks, 2, 2);
      pixelPath([point(p.hip), between(p.hip, p.knee, bareFrom)], colors.trousers, 2, 2);
    }

    // A robe's skirt, wider than trousers, to its gold hem on the shin.
    if (style.legs === "robe") {
      const end = between(p.knee, p.foot, 0.45);
      const skirt = [point(p.hip), point(p.knee), end];
      pixelPath([end, point(p.foot)], colors.skin, 2, 2);
      pixelPath(skirt, outline, 5, 2);
      pixelPath(skirt, colors.trousers, 3, 2);
      pixelPath([between(p.knee, p.foot, 0.36), end], colors.gilt, 3, 2);
    }

    const thighStart = between(p.hip, p.knee, 0.15);
    const thighEnd = between(p.hip, p.knee, Math.min(bareFrom ?? 1, 0.85));

    pixelPath(
      [
        [
          thighStart[0] + facingVector[0] * 2,
          thighStart[1] + facingVector[1] * 2,
        ],
        [thighEnd[0] + facingVector[0] * 2, thighEnd[1] + facingVector[1] * 2],
      ],
      colors[style.legLight],
      1,
      2,
    );
    jointBands(p.hip, p.knee, p.foot, style.legBands, 2);

    if (style.knee !== "none")
      pixelPath(
        [between(p.hip, p.knee, 0.88), between(p.knee, p.foot, 0.12)],
        colors.panel,
        style.knee === "big" ? 3 : 2,
        2,
      );

    // BOOT
    // Its toe follows the lower leg instead of remaining screen-aligned.
    const shinX = p.foot.x - p.knee.x;
    const shinY = p.foot.y - p.knee.y;
    const shinLength = Math.hypot(shinX, shinY) || 1;
    const downX = shinX / shinLength;
    const downY = shinY / shinLength;

    const toeX = downY * facing;
    const toeY = -downX * facing;

    const heel = [p.foot.x - toeX * 2, p.foot.y - toeY * 2];
    const toe = [p.foot.x + toeX * 6, p.foot.y + toeY * 6];

    const sandal = style.boots === "sandal";
    const shaft = { tall: 0.45, welly: 0.45, trainer: 0.92, sandal: 0.92 }[style.boots] ?? 0.76;
    pixelPath(
      [between(p.knee, p.foot, shaft), point(p.foot)],
      colors.boots,
      2,
      2,
    );
    if (style.bootRim)
      pixelPath([between(p.knee, p.foot, 0.7), between(p.knee, p.foot, 0.78)], colors[style.bootRim], 4, 2);
    pixelPath([heel, toe], sandal ? colors.skin : colors.boots, 2, 2);
    // The top of the toe catches the sun, as on the bike. The boot is two
    // pixels thick only up or left of its line, so its top is that extra
    // pixel when the sole is on the other side, and the line itself otherwise.
    const lift = (Math.abs(toeX) >= Math.abs(toeY) ? downY : downX) > 0 ? 2 : 0;
    pixelPath(
      [
        [p.foot.x + toeX * 2 - downX * lift, p.foot.y + toeY * 2 - downY * lift],
        [toe[0] - downX * lift, toe[1] - downY * lift],
      ],
      sandal ? colors.skinLight : colors.bootsLight,
      1,
      2,
    );
    pixelPath(
      [
        [heel[0] + downX * 2, heel[1] + downY * 2],
        [toe[0] + downX * 2, toe[1] + downY * 2],
      ],
      colors.sole,
      1,
      2,
    );

    // A pack, strapped high on the back behind the jacket.
    if (style.pack) {
      const worn = [between(p.hip, p.shoulder, 0.35), between(p.hip, p.shoulder, 0.95)]
        .map(([x, y]) => [x - facingVector[0] * 8, y - facingVector[1] * 8]);
      pixelPath(worn, outline, 5, 2);
      pixelPath(worn, colors[style.pack], 3, 2);
    }

    // JACKET
    pixelPath([point(p.hip), point(p.shoulder)], outline, 5, 2);
    pixelPath([point(p.hip), point(p.shoulder)], colors.jacket, 4, 2);

    const backLower = between(p.hip, p.shoulder, 0.18);
    const backUpper = between(p.hip, p.shoulder, 0.82);

    pixelPath(
      [
        [
          backLower[0] - facingVector[0] * 2,
          backLower[1] - facingVector[1] * 2,
        ],
        [
          backUpper[0] - facingVector[0] * 2,
          backUpper[1] - facingVector[1] * 2,
        ],
      ],
      colors.jacketLight,
      2,
      2,
    );
    pixelPath(
      [
        [
          backLower[0] + facingVector[0] * 2,
          backLower[1] + facingVector[1] * 2,
        ],
        [
          backUpper[0] + facingVector[0] * 2,
          backUpper[1] + facingVector[1] * 2,
        ],
      ],
      colors.jacketShade,
      2,
      2,
    );
    if (style.bands) limbBands(p.hip, p.shoulder, style.bands.at, colors[style.bands.color], 2.5);

    // Contrasting hem.
    pixelPath(
      [point(p.hip), between(p.hip, p.shoulder, 0.18)],
      colors[style.hem],
      3,
      2,
    );

    // Shoulder highlight.
    pixelPath(
      [between(p.hip, p.shoulder, 0.82), point(p.shoulder)],
      colors.jacketLight,
      3,
      2,
    );

    // NECK, outlined like the limbs, from inside the collar up to the head.
    const neck = [between(p.shoulder, p.head, 0.3), point(p.head)];
    pixelPath(neck, outline, 4, 2);
    pixelPath(neck, colors.skin, 2, 2);

    // ARM
    pixelPath(
      [point(p.shoulder), point(p.elbow), point(p.hand)],
      outline,
      3,
      2,
    );

    const sleeve = colors[style.sleeveColor];
    pixelPath([point(p.shoulder), point(p.elbow)], sleeve, 2, 2);
    pixelPath(
      [between(p.shoulder, p.elbow, 0.12), between(p.shoulder, p.elbow, 0.72)],
      colors[style.armLight],
      1,
      2,
    );

    if (style.sleeve === "long") {
      pixelPath([point(p.elbow), point(p.hand)], sleeve, 2, 2);
      pixelPath(
        [between(p.elbow, p.hand, 0.15), between(p.elbow, p.hand, 0.65)],
        colors[style.armLight],
        1,
        2,
      );
    } else {
      if (style.sleeve === "short") pixelPath([between(p.shoulder, p.elbow, 0.6), point(p.elbow)], colors.skin, 2, 2);
      pixelPath([point(p.elbow), point(p.hand)], colors.skin, 2, 2);
      pixelPath(
        [between(p.elbow, p.hand, 0.2), between(p.elbow, p.hand, 0.65)],
        colors.skinLight,
        1,
        2,
      );
    }
    jointBands(p.shoulder, p.elbow, p.hand, style.armBands, 1.5);

    // Cuff.
    if (style.cuff) {
      const cuff = style.sleeve === "long" ? [between(p.elbow, p.hand, 0.7), between(p.elbow, p.hand, 0.8)]
        : style.sleeve === "short" ? [between(p.shoulder, p.elbow, 0.5), between(p.shoulder, p.elbow, 0.6)]
          : [between(p.shoulder, p.elbow, 0.85), point(p.elbow)];
      pixelPath(cuff, colors[style.cuff], 2, 2);
    }

    // Glove and small highlight.
    pixelPath(
      [between(p.elbow, p.hand, 0.8), point(p.hand)],
      colors.gloves,
      2,
      2,
    );
    pixelRect(p.hand.x - 1, p.hand.y - 1, 2, 2, colors.glovesLight, 2);

    // HEAD
    // Cached and mirrored correctly; follows the head/shoulder axis. Bare
    // without a helmet, or once it has been knocked off, which then tumbles
    // on its own.
    const { helmet } = ragdoll;
    drawHeadSprite(
      ragdollHeadSprite(parts, helmet || !parts.helmet ? "bare" : "worn", glimmer),
      p.head.x,
      p.head.y,
      headAngle,
      facing,
    );
    if (helmet)
      drawHeadSprite(
        ragdollHeadSprite(parts, "loose", glimmer),
        helmet.x,
        helmet.y,
        helmet.spin,
        helmet.facing,
      );
  }

  return { drawBike, drawBikePart, drawRagdoll };
}
