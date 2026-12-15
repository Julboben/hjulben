// @ts-check
// What grows, lies and lives in a wood: a birch, ferns, toadstools, a fallen
// log, a stack of logs and a red deer stag.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. drawing.js caches the
// birch's crown, the logs, each fern frond and the deer's poses as sprites; the
// birch's lower trunk, the toadstools and a standing deer's legs are drawn live
// so they follow the ground.
//
// The birch bends in the wind like the other trees, and a fern's fronds sway
// and are pushed aside like grass, only stiffer. The deer grazes, looking up
// now and then and whenever a rider is near, and bounds off when one comes
// close. Its ways are pure functions of time and a fixed per-prop phase, and
// render.js startles it like the other animals (see STARTLE there). Decoration
// only: nothing here touches the simulation, and all of it is still at time 0.

import { CORGI_STEP, corgiGround, corgiReach } from "./corgi-props.js";
import { desertNoise } from "./desert-props.js";
import { hopAt } from "./rabbit-props.js";

const WOOD = { deep: "#3f3327", dark: "#4d3f2f", base: "#66543f", light: "#856d4f", tip: "#aa8a60", ring: "#a5794f", cut: "#c39664", pale: "#d9b27e" };
const MOSS = { dark: "#477158", base: "#58784d", light: "#729257", tip: "#86a56a" };

const snap = (value) => Math.round(value / 2) * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * A sheet of 2-unit cells to paint shapes onto, each over the last, before
 * `flush` draws what is left showing. For art drawn once into a sprite.
 */
function cellSheet() {
  /** @type {Map<number, Map<number, string>>} */
  const rows = new Map();
  const put = (x, y, color) => {
    const row = snap(y);
    if (!rows.has(row)) rows.set(row, new Map());
    rows.get(row)?.set(snap(x), color);
  };
  return {
    put,
    /** Fills a polygon; `color` is a colour, or picks one from a cell's middle. */
    poly(points, color) {
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      for (let y = snap(Math.min(...ys)) - 2; y <= Math.max(...ys); y += 2)
        for (let x = snap(Math.min(...xs)) - 2; x <= Math.max(...xs); x += 2) {
          const cx = x + 1;
          const cy = y + 1;
          let inside = false;
          points.forEach(([ax, ay], i) => {
            const [bx, by] = points[(i || points.length) - 1];
            if (ay > cy !== by > cy && cx < ((bx - ax) * (cy - ay)) / (by - ay) + ax) inside = !inside;
          });
          if (inside) put(x, y, typeof color === "function" ? color(cx, cy) : color);
        }
    },
    /** A line through `points`, `width` wide to the right of them. */
    line(points, color, width = 2) {
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1];
        const [bx, by] = points[i];
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 2));
        for (let k = 0; k <= steps; k++)
          for (let across = 0; across < width; across += 2)
            put(ax + ((bx - ax) * k) / steps + across, ay + ((by - ay) * k) / steps, color);
      }
    },
    flush({ pixelRect }) {
      for (const [y, row] of rows) for (const [x, color] of row) pixelRect(x, y, 2, 2, color, 2);
    },
  };
}

// --------------------------------------------------------------------- birch

const BARK = { shade: "#b9bfae", base: "#dfe0d0", light: "#f6f1e0", mark: "#4a4a41" };
const BIRCH = { deep: "#4e7450", dark: "#5f8656", mid: "#779b60", light: "#93b06c", tip: "#afc47d" };
/** The birch's crown sprite ends here; the trunk below is drawn live. */
export const BIRCH_BODY_BOTTOM = -58;
/** The top of its crown, for bending it in the wind. */
export const BIRCH_TOP = -184;
/** The crown sprite's bounds, with room either side for it bending. */
export const BIRCH_BOUNDS = [-46, BIRCH_TOP, 48, BIRCH_BODY_BOTTOM];

// The crown: small clumps in an egg shape, loose enough for the sky and the
// trunk to show through. [x, y, radius], lowest first.
const CROWN = [
  [-28, -92, 9], [30, -96, 9], [-18, -100, 10], [20, -104, 11], [-30, -110, 9], [32, -114, 8],
  [-20, -122, 11], [22, -126, 11], [4, -112, 8], [-10, -138, 11], [14, -144, 11], [-2, -128, 9],
  [-4, -156, 10], [9, -162, 9], [2, -174, 7],
];
const BRANCHES = [
  [[0, -78], [-10, -94], [-22, -104]],
  [[2, -88], [12, -104], [22, -112]],
  [[-2, -112], [-12, -128]],
  [[0, -122], [12, -138]],
];
// Fine twigs hanging from the clumps, behind the crown and in front of it.
// [x, top, length].
/** @type {[number, number, number][]} */
const REAR_TWIGS = [[-36, -90, 14], [-30, -86, 24], [-22, -92, 16], [-14, -94, 22], [14, -96, 16], [22, -96, 24], [30, -90, 22], [36, -94, 12]];
/** @type {[number, number, number][]} */
const FRONT_TWIGS = [[-26, -90, 12], [-18, -94, 10], [18, -98, 14], [26, -94, 14], [-32, -104, 10], [34, -110, 10], [6, -108, 8], [-8, -130, 8]];

/** The slender, slightly crooked white trunk from `top` down to `bottomAt(x)`. */
function drawBirchTrunk({ pixelRect }, top, bottomAt) {
  for (let x = -6; x < 6; x += 2) {
    const bottom = bottomAt(x + 1);
    // Runs of one colour are drawn as one, as the foot is drawn every frame.
    let from = top;
    let last = null;
    let lastX = 0;
    for (let y = top; y <= bottom; y += 2) {
      const half = y > -10 ? 6 : y > -70 ? 4 : y > -120 ? 3 : 2;
      let color = null;
      if (y < bottom && Math.abs(x + 1) <= half) {
        color = x <= -3 ? BARK.shade : x >= 1 ? BARK.light : BARK.base;
        // Dark lenticels reaching in from either side, and the black, cracked
        // foot of an old birch.
        const row = y / 2;
        const band = Math.floor(row / 6);
        const marked = row === band * 6 + Math.floor(desertNoise(4, band) * 5);
        if (marked && (desertNoise(2, band) < 0.5 ? x < 0 : x > -2)) color = BARK.mark;
        if (y > -16 && desertNoise(row, x) < (y + 18) / 20) color = BARK.mark;
      }
      const drawX = x + snap(4 * Math.sin(y * 0.018));
      if (color === last && drawX === lastX) continue;
      if (last) pixelRect(lastX, from, 2, y - from, last, 2);
      [from, last, lastX] = [y, color, drawX];
    }
  }
}

/**
 * The birch's crown and the trunk inside it, down to BIRCH_BODY_BOTTOM: about
 * as tall as the big pine. `leaves` are the same tools bent by the wind, for
 * all but the trunk.
 */
export function drawBirchCrown(tools, leaves) {
  const { pixelRect, pixelPath, drawPixelDisc } = leaves;
  const twig = ([x, top, length], color, tip) => {
    for (let y = 0; y < length; y += 2)
      pixelRect(x + (y > length * 0.7 ? 2 : 0), top + y, y < length * 0.5 ? 4 : 2, 2, y > length - 5 ? tip : color, 2);
  };
  for (const [x, y, radius] of CROWN) drawPixelDisc(x, y, radius + 1, BIRCH.deep, 2);
  for (const hanging of REAR_TWIGS) twig(hanging, BIRCH.deep, BIRCH.dark);
  for (const branch of BRANCHES) pixelPath(branch, BARK.shade, 1, 2);
  drawBirchTrunk(tools, -160, () => BIRCH_BODY_BOTTOM);
  for (const [x, y, radius] of CROWN)
    if (radius > 8) drawPixelDisc(x, y - 1, radius - 2, x < -6 ? BIRCH.dark : BIRCH.mid, 2);
  for (const hanging of FRONT_TWIGS) twig(hanging, BIRCH.mid, BIRCH.light);
  for (const [x, y, radius] of CROWN) {
    drawPixelDisc(x + 3, y - 4, Math.max(3, radius - 6), x < -12 ? BIRCH.mid : BIRCH.light, 2);
    // Single leaves catching the light round the edge of each clump.
    if (x > -20) pixelRect(snap(x + 2), snap(y - radius + 2), 4, 2, BIRCH.tip, 2);
    pixelRect(snap(x + radius - 2), y - 2, 2, 2, x < -12 ? BIRCH.mid : BIRCH.tip, 2);
    pixelRect(snap(x - radius), y + 4, 2, 2, BIRCH.dark, 2);
  }
}

/** The birch's lower trunk, down to the ground under it. */
export function drawBirchFoot(tools, groundOffset) {
  drawBirchTrunk(tools, BIRCH_BODY_BOTTOM, (x) => snap(groundOffset(x)));
}

// ---------------------------------------------------------------------- fern

// [reach, rise, tip height, shade]: how far out a frond arches, how high it
// climbs on the way, where its tip ends up, and which greens it has. The ones
// behind come first.
/** @type {[number, number, number, number][]} */
const FRONDS = [
  [-9, 38, 36, 0], [17, 36, 30, 0], [-36, 22, 4, 0], [35, 18, 2, 0],
  [-26, 34, 18, 1], [29, 30, 14, 1], [5, 32, 29, 2], [-17, 20, 6, 2], [18, 18, 4, 2],
];
const FROND_GREENS = [
  { under: "#3d6452", rib: "#477158", top: "#4e785c" },
  { under: "#477158", rib: "#568061", top: "#618b66" },
  { under: "#4e785c", rib: "#618b66", top: "#86a56a" },
];
/** How far out the middle of each of a fern's fronds is, at full size. */
export const FERN_FRONDS = FRONDS.map(([reach]) => reach / 2);
/** A fern comes in these sizes, picked by where it stands. */
const FERN_SIZES = [1, 0.75, 0.88];
export const fernSize = (x) => FERN_SIZES[Math.floor(desertNoise(x, 3) * FERN_SIZES.length)];
/** How far a frond leans next to a grass blade in the same wind: stiffer, it bends half as far. */
export const FERN_STIFFNESS = 0.5;
// A frond is drawn at leans this far apart, so few sprites cover them all.
const FROND_LEAN_STEP = 0.1;
/** The `lean` a frond is drawn at (see grassLean), snapped so its sprites are few. */
export const frondLean = (lean) => Math.round(lean / FROND_LEAN_STEP) / Math.round(1 / FROND_LEAN_STEP) || 0;

/**
 * The point `t` (0 at the root, 1 at the tip) along a frond, leaning over by `lean`.
 * @param {number[]} frond an entry in FRONDS
 * @param {number} size
 * @param {number} lean
 * @param {number} t
 */
function frondPoint([reach, rise, tip], size, lean, t) {
  const back = 1 - t;
  const x = 2 * back * t * reach * 0.35 + t * t * reach;
  const up = (2 * back * t * rise * 1.25 + t * t * tip) / Math.sqrt(1 + lean * lean * 0.6);
  return [size * (x + lean * up * t), -size * up];
}

/** Local bounds [left, top, right, bottom] of frond `index` on a fern of `size`, at `lean`. */
export function frondBounds(index, size, lean) {
  const points = Array.from({ length: 21 }, (_, i) => frondPoint(FRONDS[index], size, lean, i / 20));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  // Room for the leaflets either side of the rib.
  return [snap(Math.min(...xs)) - 8, snap(Math.min(...ys)) - 8, snap(Math.max(...xs)) + 8, snap(Math.max(...ys)) + 8];
}

/** One frond, its root at (0, 0): a rib with leaflets either side, shrinking to the tip. */
export function drawFrond(tools, index, size, lean) {
  const sheet = cellSheet();
  const frond = FRONDS[index];
  const greens = FROND_GREENS[frond[3]];
  const at = (t) => frondPoint(frond, size, lean, clamp(t, 0, 1));
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const [x, y] = at(t);
    const [ax, ay] = at(t - 0.03);
    const [bx, by] = at(t + 0.03);
    const length = Math.hypot(bx - ax, by - ay) || 1;
    // Across the rib, towards the frond's upper side.
    const side = frond[0] < 0 ? -1 : 1;
    const acrossX = (side * (by - ay)) / length;
    const acrossY = (-side * (bx - ax)) / length;
    // Bare at the root, and gaps between the leaflets.
    const reach = t < 0.2 || i % 4 > 1 ? 0 : 4.6 * size * (1 - t) ** 0.6 + 0.6;
    for (let d = 1; d <= reach; d++) sheet.put(x - acrossX * d, y - acrossY * d, greens.under);
    for (let d = 1; d <= reach * 0.7; d++) sheet.put(x + acrossX * d, y + acrossY * d, greens.top);
    sheet.put(x, y, greens.rib);
  }
  sheet.flush(tools);
}

// ---------------------------------------------------------------- toadstools

const STALK = { shade: "#cfc3a6", base: "#f4e9d1", light: "#fffdf4" };
const FLY_AGARIC = { dark: "#9c3a30", base: "#cf4f3c", light: "#e8755b", spots: "#fffdf4", stalk: 4 };
const CEP = { dark: "#6b4a30", base: "#946a43", light: "#b98b5c", spots: null, stalk: 6 };
/** Which kind grows at x: red fly agarics with white spots, or brown ceps. */
export const toadstoolKind = (x) => (desertNoise(x, 71) < 0.6 ? FLY_AGARIC : CEP);
/** The group: where each grows, how tall its stalk is and how wide its cap. */
const TOADSTOOLS = [
  { x: -12, height: 10, width: 12, spots: [[-2, -2], [2, -4], [4, -2]] },
  { x: 14, height: 8, width: 10, spots: [[-2, -2], [2, -2]] },
  { x: 2, height: 16, width: 20, spots: [[-6, -2], [-2, -6], [2, -2], [4, -6], [8, -2], [0, -8]] },
];
/** Local bounds [left, top, right] of the group on level ground. */
export const TOADSTOOLS_BOUNDS = [-20, -30, 22];

/** Three toadstools of one `kind` (see toadstoolKind), each standing on the ground under it. */
export function drawToadstools({ pixelRect }, kind, groundOffset) {
  for (const { x, height, width, spots } of TOADSTOOLS) {
    const ground = snap(groundOffset(x + 1));
    const top = ground - height;
    const left = x - snap(kind.stalk / 2);
    pixelRect(left, top, kind.stalk, height, STALK.base, 2);
    pixelRect(left, top, 2, height, STALK.shade, 2);
    // A ring round the tall one's stalk.
    if (height > 10) {
      pixelRect(x - 4, top + 4, 2, 2, STALK.shade, 2);
      pixelRect(x + 2, top + 4, 2, 2, STALK.light, 2);
    }
    // The cap, row by row down to its dark rim.
    const rows = Math.round(width * 0.275);
    for (let row = 0; row < rows; row++) {
      const up = rows - 1 - row;
      const half = snap((width / 2) * Math.sqrt(1 - (up / rows) ** 2));
      const y = top - up * 2;
      if (!up) {
        pixelRect(x - half, y, half * 2, 2, kind.dark, 2);
        continue;
      }
      const shaded = snap(half / 2);
      pixelRect(x - half, y, half * 2, 2, kind.base, 2);
      pixelRect(x - half, y, shaded, 2, kind.dark, 2);
      if (up > 1) pixelRect(x + snap(half * 0.3), y, half - snap(half * 0.3), 2, kind.light, 2);
    }
    if (kind.spots) for (const [dx, dy] of spots) pixelRect(x + dx, top + dy, 2, 2, kind.spots, 2);
  }
}

// --------------------------------------------------------------------- logs

/** The fallen log's sprite bounds: [left, top, right, bottom]. It lies a little into the ground. */
export const FALLEN_LOG_BOUNDS = [-72, -38, 58, 4];

/**
 * A fallen trunk about 4 m long, its torn roots to the left and its broken,
 * hollow end to the right, with moss over the top and bracket fungi down its
 * side.
 */
export function drawFallenLog(tools) {
  const sheet = cellSheet();
  const topAt = (x) => -snap(22 - ((x + 54) / 102) * 4 + Math.sin(x * 0.07) * 1.2);
  // Torn roots.
  for (const root of [
    [[-50, -14], [-60, -20], [-64, -30]],
    [[-50, -18], [-56, -28], [-54, -36]],
    [[-50, -8], [-62, -8], [-70, -14]],
    [[-50, -4], [-60, 0]],
  ]) {
    sheet.line(root.slice(0, 2), WOOD.dark, 4);
    sheet.line(root.slice(1), WOOD.base);
  }
  // The trunk, flaring towards the roots, with long furrows in its bark.
  for (let x = -56; x < 50; x += 2) {
    const top = topAt(x) - (x < -42 ? snap((-42 - x) * 0.35) : 0);
    for (let y = top; y < 4; y += 2) {
      const down = (y - top) / (4 - top);
      const row = y / 2;
      let color = down < 0.1 ? WOOD.tip : down < 0.36 ? WOOD.light : down < 0.74 ? WOOD.base : WOOD.dark;
      if (down > 0.15 && down < 0.9 && row % 3 === 0 && desertNoise(row, Math.floor((x + row * 8) / 16)) < 0.6)
        color = down < 0.45 ? WOOD.base : down < 0.74 ? WOOD.dark : WOOD.deep;
      sheet.put(x, y, color);
    }
  }
  // A knot.
  sheet.poly([[-6, -12], [0, -12], [2, -9], [0, -6], [-6, -6], [-8, -9]], WOOD.dark);
  sheet.line([[-4, -10], [-2, -10]], WOOD.deep);
  // The broken end: pale wood round a dark hollow.
  for (let y = -18; y < 4; y += 2)
    for (let x = 42; x < 58; x += 2) {
      const out = Math.hypot((x - 48) / 7, (y + 8) / 11);
      if (out > 1) continue;
      const lit = x - y * 0.4 > 52 ? WOOD.pale : WOOD.cut;
      sheet.put(x, y, out > 0.78 ? (x > 49 ? WOOD.light : WOOD.base) : out > 0.5 ? lit : out > 0.36 ? WOOD.ring : WOOD.deep);
    }
  // A snapped branch.
  sheet.line([[12, -18], [16, -26], [22, -32]], WOOD.base, 4);
  sheet.line([[16, -20], [20, -28]], WOOD.light);
  sheet.put(22, -34, WOOD.cut);
  sheet.put(24, -34, WOOD.pale);
  // Moss in soft cushions over the top, trailing a little down the bark.
  for (const [from, to, depth] of [[-46, -14, 8], [-4, 10, 4], [24, 42, 6]])
    for (let x = from; x < to; x += 2) {
      const along = (x + 1 - from) / (to - from);
      const swell = Math.sqrt(Math.sin(Math.PI * along));
      const top = topAt(x);
      const down = snap(swell * depth + (desertNoise(9, Math.floor(x / 4)) - 0.4) * 5);
      if (swell > 0.6) sheet.put(x, top - 2, along > 0.5 ? MOSS.tip : MOSS.light);
      for (let d = 0; d <= down; d += 2)
        sheet.put(x, top + d, d === 0 ? (along > 0.5 ? MOSS.light : MOSS.base) : d >= down ? MOSS.dark : MOSS.base);
    }
  // Bracket fungi stepping down the side.
  for (const [x, y, width] of [[16, -12, 8], [22, -8, 8], [30, -10, 6]]) {
    sheet.line([[x, y], [x + width - 2, y]], "#f0deb8");
    sheet.put(x, y, "#d9c08f");
    sheet.line([[x + 2, y + 2], [x + width - 4, y + 2]], "#8c6844");
  }
  sheet.flush(tools);
}

/** The log pile's sprite bounds: [left, top, right, bottom]. Its stakes go a little into the ground. */
export const LOG_PILE_BOUNDS = [-42, -56, 42, 4];
const LOG_RADIUS = 10;
// Each layer's logs, by the x of their middles, from the ground up.
const LOG_LAYERS = [[-30, -10, 10, 30], [-20, 0, 20], [-10, 10]];

/** Sawn logs seen end on, stacked between two stakes, with moss on the old ones. */
export function drawLogPile(tools) {
  const sheet = cellSheet();
  LOG_LAYERS.forEach((layer, level) => {
    for (const middle of layer) {
      const centre = -LOG_RADIUS - level * 17;
      const grain = desertNoise(level, middle);
      for (let y = -LOG_RADIUS; y < LOG_RADIUS; y += 2)
        for (let x = -LOG_RADIUS; x < LOG_RADIUS; x += 2) {
          const out = Math.hypot(x + 1, y + 1);
          if (out > LOG_RADIUS) continue;
          // Bark, a growth ring, and sawn wood lit from the top right.
          const light = x - y;
          let color = light > 5 ? WOOD.pale : light < -8 ? WOOD.tip : WOOD.cut;
          if (out > LOG_RADIUS - 2.2) color = light > 4 ? WOOD.light : light < -6 ? WOOD.deep : WOOD.base;
          else if (Math.abs(out - 4.6) < 0.95) color = grain < 0.5 ? WOOD.ring : WOOD.tip;
          sheet.put(middle + x, centre + y, color);
        }
      // The heart, and a crack from it in some.
      sheet.put(middle - 2 + snap(grain * 2), centre - 2, WOOD.ring);
      if (grain > 0.45) sheet.line([[middle, centre], [middle + (grain > 0.7 ? 4 : -4), centre + 4]], WOOD.ring);
    }
  });
  for (const x of [-42, 38]) {
    sheet.line([[x, -44], [x, 2]], WOOD.dark);
    sheet.line([[x + 2, -44], [x + 2, 2]], WOOD.light);
    sheet.put(x, -46, WOOD.cut);
    sheet.put(x + 2, -46, WOOD.pale);
  }
  for (const [x, y, width] of [[-16, -54, 8], [4, -54, 10], [-26, -38, 6], [-36, -20, 6]])
    for (let i = 0; i < width; i += 2) {
      sheet.put(x + i, y, MOSS.light);
      if (i % 4) sheet.put(x + i, y + 2, MOSS.base);
    }
  sheet.flush(tools);
}

// ---------------------------------------------------------------------- deer

/** The deer's fixed 0…1 phase, from where it is placed, so each one differs. */
export const deerPhase = (x) => desertNoise(x, 72);
/** Its path is traced every DEER_STEP units, the corgi's step, so corgiGround reads it. */
export const DEER_STEP = CORGI_STEP;
/** The largest step up or down it will leap over, in world units. */
export const DEER_STEP_UP = 20;
/** How far either side of its anchor it can flee, in world units. */
export const DEER_RANGE = 420;
/** A rider this close, across and up or down, makes it look up. */
export const DEER_WATCH = { x: 360, y: 240 };
// The last of that is spent raising its head.
const DEER_RAISE = 40;
// Seconds from one look about to the next, and how long one lasts.
const DEER_SPELL = 9;
const DEER_LOOK = 2.6;
// How long its head takes halfway up or down.
const DEER_NOD = 0.14;
// Startled, it freezes for a moment, then bounds off.
const DEER_FREEZE = 0.12;
/** A fleeing bound: how far it goes, how long it takes and how high it rises. */
export const DEER_BOUND = 100;
const DEER_BOUND_TIME = 0.4;
export const DEER_BOUND_HEIGHT = 26;
/** Seconds after it is startled until it is gone; it fades out over the last part. */
export const DEER_FLEE = 1.8;
const DEER_FADE = 0.7;

/**
 * The pose of a deer nobody has startled at `time`: "graze", "alert" with its
 * head up, or "raise" in between. It looks up now and then, and for as long as
 * a rider, `riderDx` and `riderDy` from it (or null), is near. At time 0 it
 * stands with its head up.
 */
export function deerPose(time, phase, riderDx = null, riderDy = null) {
  if (!time) return "alert";
  if (Number.isFinite(riderDx) && Number.isFinite(riderDy) && Math.abs(Number(riderDy)) < DEER_WATCH.y) {
    const near = DEER_WATCH.x - Math.abs(Number(riderDx));
    if (near > DEER_RAISE) return "alert";
    if (near > 0) return "raise";
  }
  const into = (time + phase * DEER_SPELL) % DEER_SPELL;
  if (into >= DEER_LOOK) return "graze";
  return into < DEER_NOD || into > DEER_LOOK - DEER_NOD ? "raise" : "alert";
}

/**
 * Where a deer startled `age` seconds ago is: bounding along the ground traced
 * in `fit`, in `dir` (away from the rider), until a wall or a drop stops it.
 * Returns its offset `dx`, its height `dy` (relative to the anchor), the way it
 * faces (`dir`), its `pose` ("gather" as it takes off and lands, "bound" in the
 * air), how opaque it is (`alpha`) and whether it has gone (`hidden`).
 */
export function deerFlee(fit, dir, age) {
  const reach = corgiReach(fit);
  const room = dir < 0 ? -reach.min : reach.max;
  const bounds = Math.max(0, age - DEER_FREEZE) / DEER_BOUND_TIME;
  const count = Math.floor(bounds);
  const from = dir * Math.min(room, count * DEER_BOUND);
  const to = dir * Math.min(room, (count + 1) * DEER_BOUND);
  const alpha = clamp((DEER_FLEE - age) / DEER_FADE, 0, 1);
  const hidden = age >= DEER_FLEE;
  // Frozen still, or cornered, it stands with its head up.
  if (age < DEER_FREEZE || from === to) return { dx: from, dy: corgiGround(fit, from), dir, pose: "alert", alpha, hidden };
  const hop = hopAt(fit, from, to, bounds - count, DEER_BOUND_HEIGHT);
  return { dx: hop.dx, dy: hop.dy, dir, pose: hop.pose === "stretch" ? "bound" : "gather", alpha, hidden };
}

const DEER = {
  deep: "#5f3d28", dark: "#7d5033", base: "#a56c43", light: "#c48a58", tip: "#dba671",
  belly: "#e2c79b", rump: "#f0deb8", hoof: "#3a322b", antler: "#66543f", point: "#c9ad7c",
};
/** Bounds of the deer's sprites in any pose: [left, top, right, bottom]. */
export const DEER_BOUNDS = [-52, -96, 50, 2];
/** How tall the stag stands, to the tips of its antlers. */
export const DEER_HEIGHT = 94;

// The far pair of legs, then the near pair: hip, hock and hoof. Standing, the
// hoof's y is left to the ground under it.
const STANDING_LEGS = [
  { hip: [-16, -22], hock: [-20, -14], hoof: -16, far: true },
  { hip: [10, -22], hock: [10, -12], hoof: 10, far: true },
  { hip: [-22, -24], hock: [-26, -14], hoof: -22, far: false },
  { hip: [12, -24], hock: [14, -12], hoof: 14, far: false },
];
const LEAPING_LEGS = {
  bound: [
    { path: [[-20, -26], [-32, -18], [-44, -14]], far: true },
    { path: [[10, -24], [22, -20], [18, -12]], far: true },
    { path: [[-22, -26], [-36, -20], [-48, -22]], far: false },
    { path: [[12, -24], [26, -26], [32, -18]], far: false },
  ],
  gather: [
    { path: [[-16, -24], [-14, -12], [-4, -2]], far: true },
    { path: [[10, -24], [4, -12], [-2, -4]], far: true },
    { path: [[-20, -26], [-20, -12], [-10, -2]], far: false },
    { path: [[12, -24], [8, -12], [2, -4]], far: false },
  ],
};
// The neck's outline and the poll (the top of the head, where the antlers and
// ears grow) with the head held up, stretched forward in a leap, halfway down
// and grazing.
const NECKS = {
  alert: { outline: [[6, -38], [16, -58], [25, -58], [24, -42], [20, -26], [12, -26]], poll: [20, -60] },
  bound: { outline: [[8, -38], [24, -58], [32, -56], [29, -44], [20, -28], [12, -28]], poll: [28, -60] },
  raise: { outline: [[8, -38], [18, -44], [32, -42], [32, -32], [20, -26], [12, -26]], poll: [30, -42] },
  graze: { outline: [[8, -37], [17, -38], [34, -18], [36, -10], [28, -10], [14, -24]], poll: [32, -16] },
};
NECKS.gather = NECKS.bound;
// Each antler's beam and its tines, from the poll, with the head up and down.
const ANTLERS_UP = [
  [[-2, -4], [-8, -12], [-10, -22], [-6, -32]],
  [[-4, -8], [4, -10], [8, -16]],
  [[-10, -20], [0, -22], [4, -28]],
];
const ANTLERS_DOWN = [
  [[0, -2], [8, -12], [6, -24], [12, -32]],
  [[6, -10], [16, -12]],
  [[7, -20], [16, -22]],
];

/**
 * A red deer stag facing right in `pose`, about 1.3 m at the shoulder: "graze",
 * "raise" and "alert" stand without their legs, which drawDeerLegs draws down
 * to the ground; "gather" and "bound" are whole.
 */
export function drawDeer(tools, pose) {
  const sheet = cellSheet();
  const c = DEER;
  const legs = LEAPING_LEGS[pose] ?? [];
  const leg = ({ path: [hip, hock, hoof], far }) => {
    const right = ([x, y]) => [x + 2, y];
    sheet.line([hip, hock], far ? c.deep : c.dark, 6);
    if (!far) sheet.line([right(hip), right(hock)], c.base, 4);
    sheet.line([hock, hoof], far ? c.deep : c.dark, 4);
    if (!far) sheet.line([right(hock), right(hoof)], c.base);
    sheet.line([hoof, right(hoof)], c.hoof);
  };
  for (const each of legs) if (each.far) leg(each);
  // Body: deep chest, tucked belly and a straight back, with a pale rump.
  sheet.poly(
    [[-25, -34], [-20, -38], [-4, -37], [12, -39], [19, -35], [20, -27], [14, -19], [2, -20], [-12, -22], [-22, -20], [-27, -27]],
    (x, y) => (y < -35 ? c.tip : y < -32 ? c.light : y < -24 ? c.base : y < -21 ? c.dark : c.belly),
  );
  sheet.poly([[-27, -34], [-22, -37], [-21, -30], [-24, -25], [-28, -28]], c.rump);
  sheet.line([[-28, -34], [-28, -30]], c.dark);
  for (const each of legs) if (!each.far) leg(each);

  const { outline, poll } = NECKS[pose];
  const grazing = pose === "graze";
  const upright = !grazing && pose !== "raise";
  sheet.poly(outline, (x, y) => {
    if (grazing) return y < -24 - (30 - x) * 0.5 ? c.light : c.base;
    if (!upright) return y < -38 ? c.light : y < -32 ? c.base : c.dark;
    return x > outline[2][0] - 5 ? c.light : x < outline[1][0] + 1 ? c.dark : c.base;
  });
  // The stag's shaggy throat.
  if (upright) sheet.poly([[18, -38], [24, -44], [23, -34], [18, -26], [13, -26]], c.dark);

  const at = (points) => points.map(([x, y]) => [poll[0] + x, poll[1] + y]);
  const antlers = grazing ? ANTLERS_DOWN : ANTLERS_UP;
  // Only the far antler's beam shows behind the near one.
  sheet.line(at(antlers[0].map(([x, y]) => [x - 8, y])), c.deep);
  if (grazing) {
    sheet.poly(at([[-4, -2], [4, -4], [10, 2], [14, 10], [10, 14], [4, 12], [-2, 6]]), (x) => (x > poll[0] + 6 ? c.light : c.base));
    sheet.poly(at([[8, 10], [14, 10], [12, 15], [8, 14]]), c.hoof);
    sheet.put(poll[0] + 4, poll[1] + 2, c.hoof);
    sheet.poly(at([[-4, -2], [-12, -4], [-8, 2], [-2, 2]]), c.dark);
  } else {
    sheet.poly(at([[-5, -3], [4, -5], [10, -1], [18, 3], [18, 8], [8, 8], [-2, 8]]), (x, y) =>
      y < poll[1] ? c.light : y < poll[1] + 5 ? c.base : c.belly);
    sheet.poly(at([[15, 2], [19, 2], [19, 6], [15, 6]]), c.hoof);
    sheet.put(poll[0] + 6, poll[1], c.hoof);
    sheet.poly(at([[-4, -2], [-8, -8], [-14, -8], [-10, -2], [-4, 2]]), c.dark);
    sheet.line(at([[-10, -6], [-6, -2]]), c.belly);
  }
  for (const tine of antlers) {
    const points = at(tine);
    sheet.line(points, c.antler);
    const [x, y] = points[points.length - 1];
    sheet.put(x, y, c.point);
  }
  sheet.flush(tools);
}

/** How far a standing deer's body is moved so it stands between its feet, given the ground's y at a local x. */
export const deerStance = (groundAt) => snap((groundAt(-18) + groundAt(12)) / 2);

/**
 * A standing deer's `far` or near legs, from its body, moved by `stance` (see
 * deerStance), down to the ground under each hoof.
 */
export function drawDeerLegs({ pixelRect }, groundAt, stance, far) {
  for (const leg of STANDING_LEGS) {
    if (leg.far !== far) continue;
    const [hipX, hipY] = leg.hip;
    const [hockX, hockY] = leg.hock;
    // At least a short shin, however steep the ground.
    const ground = Math.max(stance + hockY + 4, snap(groundAt(leg.hoof + 2)));
    for (let y = stance + hipY; y < ground; y += 2) {
      const thigh = y < stance + hockY;
      const t = thigh ? (y - stance - hipY) / (hockY - hipY) : (y - stance - hockY) / (ground - stance - hockY);
      const x = snap(thigh ? hipX + (hockX - hipX) * t : hockX + (leg.hoof - hockX) * t);
      const width = thigh ? 6 : 4;
      if (y >= ground - 2) pixelRect(x, y, 4, 2, DEER.hoof, 2);
      else {
        pixelRect(x, y, width, 2, far ? DEER.deep : DEER.dark, 2);
        if (!far) pixelRect(x + 2, y, width - 2, 2, DEER.base, 2);
      }
    }
  }
}
