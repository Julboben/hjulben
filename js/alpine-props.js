// @ts-check
// What stands, lies and lives high on a snowy mountain: snow-capped rocks,
// snowdrifts, a tree bent by the wind (and one in leaf), piste poles and a mountain goat. The
// cairn, ski lift, hut and big snowy pine are in mountain-props.js.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. prop-sprites.js caches the
// rocks, the tree above its foot and the goat's poses as sprites; the
// snowdrifts, the piste pole, the tree's foot and a standing goat's legs are
// drawn live so they follow the ground.
//
// A snowdrift lies the way the trail's wind blows, with snow streaming off its
// crest. The goat looks about, turns its head to a rider nearby and leaps away
// when one comes close, like the deer. Its ways are pure functions of time and
// a fixed per-prop phase, and scenery.js startles it (see STARTLE there).
// Decoration only: nothing here touches the simulation, and all of it is still
// at time 0.

import { cellSheet } from "./cell-sheet.js";
import { CORGI_STEP } from "./corgi-props.js";
import { desertNoise } from "./desert-props.js";
import { snap } from "./drawing-tools.js";
import { SNOW, drift } from "./mountain-props.js";
import { boundAway, drawStandingLegs } from "./woods-props.js";

// --------------------------------------------------------- snow-capped rocks

const STONE = { deep: "#56635f", dark: "#697872", base: "#7f8d83", mid: "#8b978c", light: "#a2ab9e", tip: "#aeb5a7" };

/**
 * A rock's faces back to front, each a polygon and its colour, its cracks, the
 * edges snow lies along as [x0, y0, x1, y1, depth], the drifts at its foot as
 * [left, width, height], and the bounds of its sprite.
 */
const LOW_ROCK = {
  bounds: [-44, -42, 46, 4],
  faces: [
    [[[-34, 4], [-30, -14], [-16, -26], [-6, -22], [-4, 4]], STONE.dark],
    [[[-34, 4], [-30, -14], [-24, -19], [-24, 4]], STONE.deep],
    [[[-14, 4], [-12, -24], [-2, -36], [10, -32], [16, -14], [16, 4]], STONE.base],
    [[[-14, 4], [-12, -24], [-6, -31], [-6, -12], [-8, 4]], STONE.dark],
    [[[10, -32], [16, -14], [16, 4], [8, 4], [6, -16]], STONE.light],
    [[[12, 4], [14, -16], [26, -20], [34, -8], [36, 4]], STONE.mid],
    [[[12, 4], [14, -16], [18, -17], [18, -4], [16, 4]], STONE.deep],
    [[[26, -20], [34, -8], [36, 4], [28, 4], [26, -8]], STONE.tip],
  ],
  cracks: [[[0, -24], [2, -14], [-2, -6]], [[-20, -16], [-18, -8]]],
  snow: [[-30, -15, -16, -27, 4], [-16, -27, -10, -25, 6], [-12, -26, -2, -37, 6], [-2, -37, 10, -33, 8], [14, -17, 26, -21, 6], [26, -21, 31, -13, 4]],
  drifts: [[-44, 24, 8], [20, 26, 8]],
};
const CRAG = {
  bounds: [-42, -80, 44, 4],
  faces: [
    [[[-30, 4], [-28, -16], [-20, -24], [-18, -46], [-8, -52], [-8, 4]], STONE.dark],
    [[[-30, 4], [-28, -16], [-22, -22], [-22, 4]], STONE.deep],
    [[[-14, 4], [-12, -30], [-8, -70], [2, -74], [8, -62], [10, 4]], STONE.base],
    [[[-14, 4], [-12, -30], [-8, -70], [-4, -72], [-6, -34], [-8, 4]], STONE.dark],
    [[[2, -74], [8, -62], [10, -30], [10, 4], [4, 4], [4, -36]], STONE.light],
    [[[6, 4], [8, -32], [14, -42], [24, -38], [30, -14], [32, 4]], STONE.mid],
    [[[6, 4], [8, -32], [12, -38], [12, -12], [10, 4]], STONE.deep],
    [[[24, -38], [30, -14], [32, 4], [24, 4], [22, -16]], STONE.tip],
  ],
  cracks: [[[0, -58], [-2, -44], [2, -32], [0, -18]], [[18, -28], [16, -18], [20, -8]], [[-16, -34], [-16, -20]]],
  snow: [[-28, -18, -20, -24, 4], [-20, -46, -8, -52, 6], [-8, -71, 2, -75, 8], [2, -75, 8, -63, 4], [8, -34, 14, -42, 4], [14, -43, 24, -39, 6], [24, -38, 27, -28, 2]],
  drifts: [[-42, 26, 10], [16, 28, 8]],
};
export const SNOW_ROCK_BOUNDS = LOW_ROCK.bounds;
export const SNOW_CRAG_BOUNDS = CRAG.bounds;

function drawRock(tools, rock) {
  const sheet = cellSheet();
  for (const [face, color] of rock.faces) sheet.poly(face, color);
  for (const crack of rock.cracks) sheet.limb(crack, STONE.deep, 2);
  for (const [x0, y0, x1, y1, deepest] of rock.snow)
    for (let x = snap(x0); x < x1; x += 2) {
      const y = snap(y0 + ((y1 - y0) * (x + 1 - x0)) / (x1 - x0));
      // Its lower edge is uneven, so it reads as lying rather than painted on.
      const depth = snap(deepest * (0.75 + 0.5 * desertNoise(y0, Math.floor(x / 6))));
      for (let d = -2; d < depth; d += 2) sheet.put(x, y + d, d === -2 ? SNOW.light : d >= depth - 2 ? SNOW.shade : SNOW.base);
    }
  // The rock tilts with the slope, so the drifts at its foot can be flat.
  const paint = (x, y, width, height, color) => {
    for (let dy = 0; dy < height; dy += 2) sheet.put(x, y + dy, color);
  };
  for (const [left, width, height] of rock.drifts) drift(paint, left, width, height, () => 0);
  sheet.flush(tools);
}

/** A low outcrop, about 3 m across, with snow on its ledges. */
export const drawSnowRock = (tools) => drawRock(tools, LOW_ROCK);
/** A split crag, about 3 m tall. */
export const drawSnowCrag = (tools) => drawRock(tools, CRAG);

// ---------------------------------------------------------------- snowdrifts

/** Each snowdrift's width and height. */
export const SNOWDRIFTS = { snowdrift: { width: 148, height: 30 }, "snowdrift-small": { width: 96, height: 18 } };
// How far along the drift its crest is, from the windward end.
const CREST = 0.62;
/** The lightest wind that blows snow off a crest. */
export const SPINDRIFT_WIND = 0.15;
// How far off the crest the snow streams, and how far up.
const SPINDRIFT_REACH = 46;
const SPINDRIFT_RISE = 8;

/** Where the crest of a snowdrift of `type` is, from its anchor, when the wind blows right. */
export const snowdriftCrest = (type) => SNOWDRIFTS[type].width * (CREST - 0.5);

/**
 * A snowdrift's columns as [x, height, runs], each run a [from, to, colour]
 * down from the top of the column. They are worked out once, and drawn at
 * whatever height the ground under them has.
 */
function driftColumns({ width, height }) {
  /** @type {[number, number, [number, number, string][]][]} */
  const columns = [];
  const crest = width * (CREST - 0.5);
  for (let x = -width / 2; x < width / 2; x += 2) {
    const t = (x + 1 + width / 2) / width;
    // A long climb on the windward side, and a short fall on the lee side.
    const rise = t < CREST
      ? Math.sin(((t / CREST) * Math.PI) / 2) ** 1.6
      : Math.cos((((t - CREST) / (1 - CREST)) * Math.PI) / 2) ** 0.9;
    const tall = snap(height * rise);
    if (tall <= 0) continue;
    /** @type {[number, number, string][]} */
    const runs = [];
    for (let down = 0; down < tall + 4; down += 2) {
      const color = driftColor(x, down, (height - tall + down) / height, crest, width);
      const last = runs[runs.length - 1];
      if (last && last[2] === color) last[1] = down + 2;
      else runs.push([down, down + 2, color]);
    }
    columns.push([x, tall, runs]);
  }
  return columns;
}

/** The colour of a drift `down` from its surface at `x`, `below` (0…1) the top of its crest. */
function driftColor(x, down, below, crest, width) {
  // The sharp edge between the two sides sweeps down from the crest and back.
  const edge = crest + width * (0.16 * Math.sin(below * Math.PI * 0.9) - 0.1 * below);
  if (x > edge) {
    if (down === 0) return x > edge + 6 ? SNOW.base : SNOW.light;
    return x > edge + width * 0.13 && down > 2 ? SNOW.shade : SNOW.deep;
  }
  if (down === 0 || x > edge - 6) return SNOW.light;
  // Broken ripples carved along the windward side.
  if (down > 2 && x < edge - 8) {
    const band = Math.round((down + Math.sin(x * 0.09) * 2) / 2);
    if (band % 4 === 0 && desertNoise(band, Math.floor((x + band * 10) / 18)) < 0.5) return SNOW.shade;
  }
  return SNOW.base;
}

const DRIFT_COLUMNS = Object.fromEntries(Object.entries(SNOWDRIFTS).map(([type, size]) => [type, driftColumns(size)]));

/** A wind-packed snowdrift of `type` lying along the ground, the wind blowing right. */
export function drawSnowdrift({ pixelRect }, type, groundOffset) {
  for (const [x, height, runs] of DRIFT_COLUMNS[type]) {
    const top = snap(groundOffset(x + 1)) - height;
    for (const [from, to, color] of runs) pixelRect(x, top + from, 2, to - from, color, 2);
  }
}

/**
 * The snow streaming off a snowdrift's crest at `time` in a `wind` of 0…1, as
 * streaks of { x, y, length } from the top of the crest, the wind blowing
 * right. `phase` is the drift's fixed 0…1. None in light air.
 */
export function spindrift(type, time, wind, phase) {
  if (wind < SPINDRIFT_WIND) return [];
  const count = type === "snowdrift" ? 6 : 4;
  const size = type === "snowdrift" ? 1 : 0.6;
  return Array.from({ length: count }, (_, i) => {
    const along = (i / count + (time ? time * (0.3 + wind * 0.8) + phase : 0)) % 1;
    const lift = 0.5 + 0.5 * Math.sin(i * 2.6);
    return {
      x: snap(along * SPINDRIFT_REACH * size),
      y: -2 - snap(along * lift * SPINDRIFT_RISE * size),
      length: Math.max(2, snap(10 * (1 - along) * (0.6 + 0.4 * size))),
    };
  });
}

// ------------------------------------------------------------------ bent tree

const WOOD = { deep: "#4a4038", dark: "#5c5044", base: "#766858", light: "#93836f", tip: "#b3a48d" };
export const BENT_TREE_BODY_BOTTOM = -6;
export const BENT_TREE_BOUNDS = [-16, -108, 84, BENT_TREE_BODY_BOTTOM];
/** The bounds of the tree in leaf, with room either side for it bending in the wind. */
export const LEAFY_BENT_TREE_BOUNDS = [-20, -114, 104, BENT_TREE_BODY_BOTTOM];
// The trunk's columns at its foot, and the roots either side: [from, to, colour],
// the heights being those at each end.
const TRUNK_FOOT = { left: -10, colors: [WOOD.dark, WOOD.base, WOOD.base, WOOD.base, WOOD.light, WOOD.tip] };
const ROOTS = [
  { left: -20, width: 12, from: 2, to: 8, color: WOOD.dark },
  { left: 2, width: 14, from: 8, to: 2, color: WOOD.base },
];

/** Bark across a limb: lit on the right of a steep one and on top of a level one. */
function bark(across, width, steep) {
  if (width <= 2) return WOOD.base;
  if (!steep) return across === 0 ? WOOD.tip : across >= width - 2 ? WOOD.dark : WOOD.base;
  if (across === 0) return WOOD.dark;
  return across >= width - 2 ? WOOD.tip : across >= width - 4 ? WOOD.light : WOOD.base;
}

// The leaves, in flat clumps where the wind lets them grow, off the ends of the
// limbs: [x, y, how far along, how far up and down].
const WIND_BLOWN_LEAVES = [
  [42, -103, 17, 7], [24, -92, 12, 6], [62, -96, 17, 8], [46, -86, 14, 7], [76, -88, 13, 6],
  [72, -76, 16, 6], [52, -70, 13, 5], [52, -46, 15, 6], [56, -34, 10, 4], [34, -76, 10, 5],
];

/** The limbs of a tree about 4 m tall that a lifetime of wind has bent to the right, down to BENT_TREE_BODY_BOTTOM. */
function bentTreeLimbs() {
  const sheet = cellSheet();
  // The far limbs, the trunk and then the near limbs, all streaming one way.
  sheet.limb([[0, -40], [0, -58], [8, -74], [24, -86], [48, -92]], WOOD.dark, 4, 2);
  sheet.limb([[6, -70], [10, -86], [22, -98], [40, -104]], WOOD.dark, 2);
  sheet.limb([[24, -86], [38, -82], [54, -84]], WOOD.dark, 2);
  sheet.limb([[-4, BENT_TREE_BODY_BOTTOM - 2], [-4, -16], [0, -34], [10, -52], [26, -64], [44, -68]], bark, 12, 4);
  sheet.limb([[44, -68], [60, -66], [76, -70]], WOOD.base, 2);
  sheet.limb([[50, -68], [64, -76], [78, -80]], WOOD.base, 2);
  sheet.limb([[24, -64], [36, -78], [54, -84], [70, -90]], bark, 4, 2);
  sheet.limb([[46, -82], [60, -80], [72, -76]], WOOD.base, 2);
  sheet.limb([[38, -78], [48, -92], [62, -98]], WOOD.base, 2);
  sheet.limb([[2, -38], [20, -44], [38, -42], [54, -46]], bark, 4, 2);
  sheet.limb([[34, -42], [46, -34], [56, -34]], WOOD.base, 2);
  // A dead hollow.
  sheet.limb([[-4, -26], [-4, -20]], WOOD.deep, 2);
  sheet.put(-2, -24, WOOD.deep);
  return sheet;
}

/** The bent tree bare in winter, snow lodged along its limbs. */
export function drawBentTree(tools) {
  const sheet = bentTreeLimbs();
  // Snow lodged along the tops of the limbs, and packed on the windward side.
  for (const [x, y] of sheet.tops())
    if (y < -34 && desertNoise(Math.floor(y / 14), Math.floor(x / 10)) < 0.62)
      sheet.put(x, y - 2, desertNoise(y, x) < 0.25 ? SNOW.base : SNOW.light);
  for (let y = -32; y < BENT_TREE_BODY_BOTTOM; y += 2) {
    let x = -20;
    while (x < 10 && !sheet.has(x, y)) x += 2;
    if (x < 10 && desertNoise(8, Math.floor(y / 6)) < 0.7) sheet.put(x, y, SNOW.shade);
  }
  sheet.flush(tools);
}

/** The bent tree in leaf, its `leaves` in six colours from the shade to the sun, streaming the way it leans. */
export function drawLeafyBentTree(tools, leaves) {
  const sheet = bentTreeLimbs();
  WIND_BLOWN_LEAVES.forEach(([cx, cy, along, across], index) => {
    for (let y = snap(cy - across) - 2; y <= cy + across + 2; y += 2)
      for (let x = snap(cx - along) - 2; x <= cx + along * 1.25 + 4; x += 2) {
        const u = (x + 1 - cx) / along;
        const v = (y + 1 - cy) / across;
        const leaf = desertNoise(Math.floor(x / 4) + (index + 1) * 13, y * 0.37 + index + 1);
        // Each clump is longer and thinner on the lee side.
        const out = u > 0 ? Math.hypot(u / 1.25, v * (1 + u * 0.5)) : Math.hypot(u, v);
        if (out > 0.72 + leaf * 0.45) continue;
        const lit = u * 0.35 - v * 0.6 + (leaf - 0.5) * 0.5;
        sheet.put(x, y, leaves[lit < -0.45 ? 0 : lit < -0.15 ? 1 : lit < 0.15 ? 2 : lit < 0.4 ? 3 : lit < 0.65 ? 4 : 5]);
      }
  });
  sheet.flush(tools);
}

/** The foot of the bent tree: its trunk and the roots gripping the ground. */
export function drawBentTreeFoot({ pixelRect }, groundOffset) {
  TRUNK_FOOT.colors.forEach((color, i) => {
    const x = TRUNK_FOOT.left + i * 2;
    const ground = snap(groundOffset(x + 1)) + 2;
    if (ground > BENT_TREE_BODY_BOTTOM) pixelRect(x, BENT_TREE_BODY_BOTTOM, 2, ground - BENT_TREE_BODY_BOTTOM, color, 2);
  });
  for (const { left, width, from, to, color } of ROOTS)
    for (let i = 0; i < width; i += 2) {
      const height = snap(from + ((to - from) * i) / (width - 2));
      pixelRect(left + i, snap(groundOffset(left + i + 1)) - height, 2, height + 2, color, 2);
    }
}

/** The snow drifted round the foot of the bare one. */
export function drawBentTreeDrifts({ pixelRect }, groundOffset) {
  drift(pixelRect, -26, 24, 8, groundOffset);
  drift(pixelRect, 4, 22, 6, groundOffset);
}

// ----------------------------------------------------------------- piste pole

const ORANGE = { dark: "#d0552f", light: "#ff8a4f" };
const BAND = { dark: "#b5bcae", light: "#fffdf4" };
const CAP = { dark: "#3a403d", light: "#5b645e" };
export const PISTE_POLE_BOUNDS = [-12, -86, 12];
// Down the pole from its cap: [top, height, colours].
/** @type {[number, number, { dark: string, light: string }][]} */
const POLE = [[-80, 6, CAP], [-74, 8, ORANGE], [-66, 8, BAND], [-58, 8, ORANGE], [-50, 4, BAND], [-46, 46, ORANGE]];
// Rime frozen to its windward side: [top, height].
const RIME = [[-58, 2], [-44, 4], [-38, 2], [-30, 4], [-18, 2]];

/** An orange pole, about 3 m tall, that marks the edge of a piste. */
export function drawPistePole({ pixelRect }, groundOffset) {
  const ground = snap(groundOffset(0));
  for (const [top, height, { dark, light }] of POLE) {
    pixelRect(-2, ground + top, 2, height, dark, 2);
    pixelRect(0, ground + top, 2, height, light, 2);
  }
  for (const [top, height] of RIME) pixelRect(-4, ground + top, 2, height, SNOW.base, 2);
  // Snow balanced on the cap.
  pixelRect(-4, ground - 82, 4, 2, SNOW.base, 2);
  pixelRect(0, ground - 82, 4, 2, SNOW.light, 2);
  pixelRect(-2, ground - 84, 4, 2, SNOW.light, 2);
  drift(pixelRect, -10, 22, 6, groundOffset);
}

// ---------------------------------------------------------------------- goat

/** The goat's fixed 0…1 phase, from where it is placed, so each one differs. */
export const goatPhase = (x) => desertNoise(x, 73);
/** Its path is traced every GOAT_STEP units, the corgi's step, so corgiGround reads it. */
export const GOAT_STEP = CORGI_STEP;
/** The largest step up or down it will leap, in world units: it is at home on a cliff. */
export const GOAT_STEP_UP = 40;
/** How far either side of its anchor it can flee, in world units. */
export const GOAT_RANGE = 360;
/** A rider this close, across and up or down, has its eye. */
export const GOAT_WATCH = { x: 340, y: 240 };
// Seconds from one look over its shoulder to the next, and how long one lasts.
const GOAT_SPELL = 7;
const GOAT_LOOK = 2;
/** A fleeing leap's height, and the seconds until it has gone. */
export const GOAT_LEAP_HEIGHT = 34;
export const GOAT_FLEE = 1.7;
const GOAT_FLIGHT = { freeze: 0.15, length: 84, time: 0.4, height: GOAT_LEAP_HEIGHT, gone: GOAT_FLEE, fade: 0.6 };

/**
 * The pose of a goat nobody has startled at `time`: "alert", watching ahead, or
 * "back", looking over its shoulder. It looks back now and then, and turns to
 * whichever side a rider nearby is on, `riderDx` ahead of it and `riderDy` below
 * (or null). At time 0 it watches ahead.
 */
export function goatPose(time, phase, riderDx = null, riderDy = null) {
  if (!time) return "alert";
  if (riderDx !== null && riderDy !== null && Math.abs(riderDx) < GOAT_WATCH.x && Math.abs(riderDy) < GOAT_WATCH.y)
    return riderDx < 0 ? "back" : "alert";
  return (time + phase * GOAT_SPELL) % GOAT_SPELL < GOAT_LOOK ? "back" : "alert";
}

/** Where a goat startled `age` seconds ago is: see boundAway. */
export const goatFlee = (fit, dir, age) => boundAway(fit, dir, age, GOAT_FLIGHT);

const FUR = {
  deep: "#4f4338", dark: "#6b5a49", base: "#8c7660", light: "#a9917a", tip: "#c4ad93", belly: "#e6dac4",
  hoof: "#33302c", horn: "#5b5047", ridge: "#85776a", farHorn: "#3f3832",
};
/** Bounds of the goat's sprites in any pose: [left, top, right, bottom]. */
export const GOAT_BOUNDS = [-42, -66, 42, 2];
/** How tall it stands, to the tops of its horns. */
export const GOAT_HEIGHT = 64;

// The far pair of legs, then the near pair: hip, hock and hoof. Standing, the
// hoof's y is left to the ground under it.
const STANDING_LEGS = [
  { hip: [-14, -14], hock: [-16, -8], hoof: -14, far: true },
  { hip: [8, -14], hock: [6, -8], hoof: 6, far: true },
  { hip: [-18, -16], hock: [-22, -8], hoof: -18, far: false },
  { hip: [12, -16], hock: [12, -8], hoof: 12, far: false },
];
const LEAPING_LEGS = {
  bound: [
    { path: [[-14, -16], [-24, -10], [-32, -4]], far: true },
    { path: [[12, -16], [20, -12], [18, -4]], far: true },
    { path: [[-16, -16], [-28, -14], [-38, -12]], far: false },
    { path: [[14, -18], [26, -20], [30, -12]], far: false },
  ],
  gather: [
    { path: [[-12, -16], [-18, -9], [-10, -2]], far: true },
    { path: [[10, -16], [17, -11], [11, -6]], far: true },
    { path: [[-16, -16], [-23, -9], [-15, -2]], far: false },
    { path: [[14, -16], [22, -12], [17, -6]], far: false },
  ],
};
// The poll, where the horns grow, and the way the head faces.
const HEADS = { alert: [18, -42, 1], back: [12, -42, -1], bound: [22, -42, 1], gather: [20, -42, 1] };
// A horn, sweeping up and back from the poll.
const HORN = [[0, -2], [-1, -10], [-5, -15], [-11, -17], [-17, -14]];
const HORN_RIDGES = 9;

/**
 * An alpine ibex facing right in `pose`, about 0.9 m at the shoulder: "alert"
 * and "back" stand without their legs, which drawGoatLegs draws down to the
 * ground; "gather" and "bound" are whole.
 */
export function drawGoat(tools, pose) {
  const sheet = cellSheet();
  const c = FUR;
  const legs = LEAPING_LEGS[pose] ?? [];
  const leg = ({ path: [hip, hock, hoof], far }) => {
    const color = far ? c.deep : c.dark;
    sheet.limb([hip, hock], color, 6, 4);
    sheet.limb([hock, hoof], color, 4);
    if (!far) sheet.limb([hock, hoof].map(([x, y]) => [x + 1, y]), c.base, 2);
    for (const x of [-2, 0]) sheet.put(hoof[0] + x, hoof[1], c.hoof);
  };
  for (const each of legs) if (each.far) leg(each);
  // A stocky body with a pale belly, and a short tail over a pale rump.
  sheet.poly(
    [[-20, -24], [-16, -29], [-2, -28], [10, -31], [17, -26], [17, -16], [12, -11], [-4, -12], [-16, -12], [-21, -18]],
    (x, y) => (y < -27 ? c.tip : y < -24 ? c.light : y < -16 ? c.base : y < -13 ? c.dark : c.belly),
  );
  sheet.limb([[-20, -26], [-24, -28]], c.deep, 2);
  sheet.put(-20, -22, c.belly);
  sheet.put(-20, -20, c.belly);
  for (const each of legs) if (!each.far) leg(each);

  // A thick neck up to the head, which may look back over the shoulder.
  const [pollX, pollY, facing] = HEADS[pose];
  sheet.poly(
    [[6, -29], [pollX - 5, pollY + 2], [pollX + 5, pollY + 2], [20, -28], [17, -18], [10, -20]],
    (x) => (x > pollX + 2 ? c.light : x < pollX - 2 ? c.dark : c.base),
  );
  const at = (points) => points.map(([x, y]) => [pollX + facing * x, pollY + y]);
  const put = (points, color) => {
    for (const [x, y] of at(points)) sheet.put(x, y, color);
  };
  const horn = (root) => at(HORN.map(([x, y]) => [x + root, y]));
  sheet.limb(horn(4), c.farHorn, 6, 2);
  sheet.poly(at([[-5, -2], [2, -4], [8, 0], [14, 4], [14, 9], [7, 9], [-3, 8]]), (x, y) => (y < pollY ? c.tip : y < pollY + 5 ? c.light : c.base));
  put([[12, 6], [5, 1]], c.hoof);
  // Its beard and ear.
  put([[8, 10], [8, 12], [6, 10], [6, 12], [6, 14]], c.dark);
  sheet.limb(at([[-4, 0], [-9, 2]]), c.dark, 2);
  // The near horn, ridged along its length.
  const near = horn(-1);
  sheet.limb(near, c.horn, 6, 2);
  for (let i = 0; i < HORN_RIDGES; i++) {
    const along = (i / HORN_RIDGES) * (near.length - 1);
    const k = Math.floor(along);
    const [ax, ay] = near[k];
    const [bx, by] = near[k + 1];
    // Along the top once it curves over.
    sheet.put(ax + (bx - ax) * (along - k), ay + (by - ay) * (along - k) - (k > 1 ? 2 : 0), i % 2 ? c.ridge : c.horn);
  }
  sheet.flush(tools);
}

/** How far a standing goat's body is moved so it stands between its feet, given the ground's y at a local x. */
export const goatStance = (groundAt) => snap((groundAt(-14) + groundAt(12)) / 2);

/** A standing goat's `far` or near legs: see drawStandingLegs. */
export const drawGoatLegs = (tools, groundAt, stance, far) => drawStandingLegs(tools, STANDING_LEGS, FUR, groundAt, stance, far);
