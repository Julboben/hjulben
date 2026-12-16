// @ts-check
// The farm's animals: a red Danish cow and a black and white one, a sheep and
// a lamb. Cows graze and watch the rider pass; sheep and lambs trot off when
// the rider comes close.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. They face right;
// drawing.js turns them. Standing, their bodies are cached sprites and their
// legs are drawn live, down to the ground under each hoof, as the deer's are.
// Decoration only: they never touch the simulation, and what they do is a pure
// function of time, where the rider is and a fixed per-prop phase.

import { cellSheet } from "./cell-sheet.js";
import { corgiReach } from "./corgi-props.js";
import { desertNoise } from "./desert-props.js";

const snap = (value) => Math.round(value / 2) * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** An animal's fixed 0…1 phase, from where it is placed, so a herd doesn't move as one. */
export const farmPhase = (x) => desertNoise(x, 93);

/** A rider this close, across and up or down, makes a cow or a sheep look up. */
export const FARM_WATCH = { x: 320, y: 240 };
// The share of cows and sheep that lie down, picked by their x.
const LYING = 0.7;
// Seconds from one look about to the next, and how long one lasts.
const LOOK_SPELL = 11;
const LOOK = 3;

/**
 * Whether a cow or a sheep grazes ("graze"), has its head up ("up") or lies
 * chewing the cud ("lie") at `time`, with the rider `riderDx` and `riderDy`
 * from it (or null). One lies down or not by where it is placed, as no art
 * shows it getting up, and only where the ground is `level`.
 */
export function farmPose(time, phase, level, riderDx = null, riderDy = null) {
  if (phase > LYING && level) return "lie";
  if (Number.isFinite(riderDx) && Number.isFinite(riderDy)
    && Math.abs(Number(riderDx)) < FARM_WATCH.x && Math.abs(Number(riderDy)) < FARM_WATCH.y) return "up";
  return (time + (phase / LYING) * LOOK_SPELL) % LOOK_SPELL < LOOK ? "up" : "graze";
}

/** Whether a cow swings its tail at `time`: a couple of swishes now and then. */
export function tailSwings(time, phase) {
  const into = (time + phase * 5) % 5;
  return time > 0 && into < 1.2 && into % 0.6 < 0.3;
}

/** How high a lamb is off the ground at `time`: now and then it skips for joy, twice. */
export function lambSkip(time, phase) {
  const into = (time + phase * 6) % 6;
  return time > 0 && into < 0.8 ? snap(Math.sin(((into % 0.4) / 0.4) * Math.PI) * 10) : 0;
}

/** The ground a sheep can trot along is traced every FARM_STEP units, the corgi's step, so corgiGround reads it. */
export { CORGI_STEP as FARM_STEP } from "./corgi-props.js";
/** The largest step up or down a sheep will take, in world units. */
export const FARM_STEP_UP = 20;
/** How far either side of its anchor a sheep can trot off. */
export const FARM_RANGE = 380;
/** Seconds after it is startled until a sheep or a lamb is gone. */
export const SHEEP_FLEE = 2.2;
// How long it stares first, its speed, how far it goes in one pose of its
// trot, and how long it takes to fade.
const TROT = { freeze: 0.25, speed: 185, stride: 13, gone: SHEEP_FLEE, fade: 0.6 };

/**
 * Where an animal startled `age` seconds ago is: running along the ground
 * traced in `fit`, in `dir` (away from the rider), until a wall or a drop
 * stops it. The lizard darts away like this too (see dry-props.js). Returns its
 * offset `dx` from its anchor, how many strides it has taken (null while it
 * stands, before it sets off or once cornered), how opaque it is (`alpha`) and
 * whether it has gone (`hidden`).
 */
export function runAway(fit, dir, age, { freeze, speed, stride, gone, fade }) {
  const reach = corgiReach(fit);
  const room = dir < 0 ? -reach.min : reach.max;
  const wanted = Math.max(0, age - freeze) * speed;
  return {
    dx: dir * Math.min(room, wanted),
    strides: wanted > 0 && wanted < room ? Math.floor(wanted / stride) : null,
    alpha: clamp((gone - age) / fade, 0, 1),
    hidden: age >= gone,
  };
}

/** Where a sheep or a lamb startled `age` seconds ago is, and its `pose`. */
export function sheepFlee(fit, dir, age) {
  const { strides, ...at } = runAway(fit, dir, age, TROT);
  return { ...at, dir, pose: strides === null ? "up" : strides % 2 ? "trotA" : "trotB" };
}

// ----------------------------------------------------------------------- art

const WHITE = { dark: "#b5bcae", base: "#f4e9d1", light: "#fffdf4" };
const INK = { deep: "#182321", dark: "#263b36", base: "#3a403d", light: "#4a524d", mid: "#5b645e", tip: "#697872" };
const PINK = { dark: "#d86f82", base: "#ef9aa8", nostril: "#a8506a" };
const TAG = "#f1b95d";
const HOOF = "#3a3128";
const BLADES = ["#568061", "#618b66"];
// Red Danish, and black and white: each leg's colours, and the far legs', with
// the tail and its tuft.
const COATS = {
  cow: {
    deep: "#4f241c", dark: "#6a3127", base: "#8a4334", light: "#a85d45", tip: "#c98a66",
    legs: { far: "#4f241c", dark: "#6a3127", base: "#8a4334", light: "#a85d45" }, ear: "#6a3127", brow: "#c98a66", tail: "#6a3127", tuft: "#4f241c",
  },
  "cow-black": {
    legs: { far: WHITE.dark, dark: WHITE.dark, base: WHITE.base, light: WHITE.light }, ear: INK.light, brow: INK.tip, tail: WHITE.base, tuft: INK.base,
  },
};
const FLEECE = { deep: "#b0a98f", dark: "#c9c4b4", base: "#ece2cb", light: "#f8f1de", tip: "#fffdf4" };

/** Bounds of each animal's sprites in any pose: [left, top, right, bottom]. */
export const FARM_BOUNDS = {
  cow: [-48, -78, 72, 2],
  "cow-black": [-48, -78, 72, 2],
  sheep: [-34, -50, 48, 2],
  lamb: [-20, -38, 30, 2],
};
export const FARM_ANIMALS = Object.keys(FARM_BOUNDS);

/** Fills a rectangle; `color` is a colour, or picks one from how far across and down it a cell is. */
function rect(sheet, x, y, width, height, color) {
  for (let row = 0; row < height; row += 2)
    for (let column = 0; column < width; column += 2)
      sheet.put(x + column, y + row, typeof color === "function" ? color(column, row) : color);
}

/** Fills an ellipse; `color` picks a colour from a cell's middle. */
function oval(sheet, cx, cy, rx, ry, color) {
  for (let y = snap(cy - ry); y < cy + ry; y += 2)
    for (let x = snap(cx - rx); x < cx + rx; x += 2) {
      const u = (x + 1 - cx) / rx;
      const v = (y + 1 - cy) / ry;
      if (u * u + v * v <= 1) sheet.put(x, y, color(u, v, x, y));
    }
}

/** A few blades of grass at its mouth, as [x, height]. */
const mouthful = (sheet, blades) =>
  blades.forEach(([x, height], i) => sheet.line([[x, 0], [x + 1, -height]], BLADES[i % 2]));

// Each standing leg's left edge, how far down its body it starts, its width,
// and whether it is on the animal's far side.
const LEGS = {
  cow: [[-24, -20, 6, true], [14, -20, 6, true], [-34, -20, 6, false], [18, -20, 6, false]],
  sheep: [[-14, -14, 4, true], [12, -14, 4, true], [-18, -14, 4, false], [8, -14, 4, false]],
  lamb: [[-10, -14, 2, true], [6, -14, 2, true], [-12, -14, 4, false], [8, -14, 4, false]],
};
LEGS["cow-black"] = LEGS.cow;
const LEG_COLORS = {
  cow: { ...COATS.cow.legs, hoof: HOOF, height: 4 },
  "cow-black": { ...COATS["cow-black"].legs, hoof: HOOF, height: 4 },
  sheep: { far: INK.dark, dark: INK.base, base: INK.mid, light: INK.mid, hoof: INK.deep, height: 2 },
  lamb: { far: FLEECE.deep, dark: FLEECE.dark, base: FLEECE.light, light: FLEECE.light, hoof: INK.base, height: 6 },
};

/** How far a standing animal's body is moved so it stands between its feet, given the ground's y at a local x. */
export const farmStance = (type, groundAt) => snap((groundAt(LEGS[type][2][0]) + groundAt(LEGS[type][3][0])) / 2);

/** Whether the ground under an animal is level enough to lie on. */
export const isLevel = (groundAt) => Math.abs(groundAt(-34) - groundAt(34)) <= 10;

/** A standing animal's `far` or near legs, from its body, moved by `stance`, down to the ground under each hoof. */
export function drawFarmLegs({ pixelRect }, type, groundAt, stance, far) {
  const c = LEG_COLORS[type];
  for (const [x, top, width, isFar] of LEGS[type]) {
    if (isFar !== far) continue;
    const foot = snap(groundAt(x + width / 2));
    const height = Math.max(c.height, foot - top - stance);
    if (far) pixelRect(x, foot - height, width, height, c.far, 2);
    else {
      pixelRect(x, foot - height, 2, height, c.dark, 2);
      if (width > 4) pixelRect(x + 2, foot - height, width - 4, height, c.base, 2);
      pixelRect(x + width - 2, foot - height, 2, height, c.light, 2);
    }
    pixelRect(x, foot - c.height, width, c.height, c.hoof, 2);
  }
}

// The black and white cow's patches, as [x, y, half width, half height].
const PATCHES = [[-26, -44, 13, 15], [2, -42, 12, 13], [6, -30, 8, 8], [24, -44, 8, 14], [-12, -24, 7, 4]];
const patched = (x, y) => {
  const ragged = (desertNoise(snap(x) >> 1, snap(y) >> 1) - 0.5) * 0.25;
  return PATCHES.some(([px, py, rx, ry]) => ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2 < 1 + ragged);
};

/**
 * A cow's hair at (x, y) of a standing cow, `lit` from -1 in shade to 1 in
 * full light: red all over, or black where a patch is.
 */
function hide(type, x, y, lit) {
  if (type === "cow") {
    const c = COATS.cow;
    return lit > 0.75 ? c.tip : lit > 0.4 ? c.light : lit > -0.1 ? c.base : c.dark;
  }
  if (patched(x, y)) return lit > 0.6 ? INK.tip : lit > 0.3 ? INK.light : INK.base;
  return lit > 0.6 ? WHITE.light : lit > 0 ? WHITE.base : WHITE.dark;
}

/**
 * A cow of `type`, about 1.4 m at the shoulder, without its standing legs:
 * "graze", "up" or "lie", with "-swing" after it when its tail is out.
 */
export function drawCow(tools, type, pose) {
  const sheet = cellSheet();
  const coat = COATS[type];
  const black = type === "cow-black";
  const swing = pose.endsWith("-swing");
  const lying = pose.startsWith("lie");
  // How much lower its body is lying down.
  const o = lying ? 18 : 0;
  const low = (points) => points.map(([x, y]) => [x, y + o]);
  sheet.poly(
    low([[-36, -44], [-32, -49], [-10, -48], [14, -49], [24, -46], [28, -36], [24, -24], [12, -18], [-12, -18], [-28, -22], [-36, -30], [-38, -38]]),
    (x, y) => hide(type, x, y - o, (o - y - 34) / 15 + (x > 20 ? 0.2 : 0) - (x < -32 ? 0.3 : 0)),
  );
  if (lying) {
    // Its legs folded under it.
    sheet.poly([[14, -8], [30, -10], [36, -2], [16, 0]], (x, y) => (y < -6 ? coat.legs.light : coat.legs.base));
    rect(sheet, 32, -4, 6, 4, HOOF);
    sheet.poly([[-34, -10], [-18, -14], [-6, -6], [-8, 0], [-32, 0]], (x, y) => hide(type, x, y, y < -9 ? 0.5 : 0));
    rect(sheet, -10, -4, 8, 4, (across) => (across > 3 ? HOOF : coat.legs.base));
  } else {
    oval(sheet, -15, -17, 8, 5, (u, v) => (v > 0.2 ? PINK.dark : PINK.base));
    for (const x of [-18, -12]) rect(sheet, x, -14, 2, 4, PINK.dark);
    // The haunch and the shoulder, down to where the legs begin.
    rect(sheet, -30, -24, 4, 8, coat.legs.base);
    rect(sheet, 16, -24, 4, 8, coat.legs.dark);
  }
  const tail = low(swing ? [[-38, -44], [-46, -38], [-46, -28]] : lying ? [[-38, -42], [-42, -30], [-38, -22]] : [[-38, -44], [-42, -34], [-41, -22]]);
  sheet.line(tail, coat.tail);
  const [tx, ty] = tail[2];
  rect(sheet, tx - (swing ? 0 : 2), ty, 6, lying && !swing ? 4 : 8, coat.tuft);

  if (pose.startsWith("graze")) {
    sheet.poly([[12, -46], [24, -46], [38, -34], [46, -24], [38, -14], [26, -20], [16, -30]], (x, y) => hide(type, x, black ? -44 : y, (x - y - 62) / 22));
    sheet.poly([[36, -26], [46, -28], [52, -22], [60, -10], [60, -5], [50, -5], [44, -12], [36, -16]], (x, y) => {
      const across = x - 46;
      const down = y + 26;
      if (black) return across > down * 0.2 && across - 4 < down * 0.6 ? WHITE.light : INK.base;
      return across > down * 0.4 ? coat.tip : y > -12 ? coat.base : coat.light;
    });
    rect(sheet, 52, -10, 10, 6, (across, down) => (down > 2 ? PINK.dark : PINK.base));
    sheet.put(60, -8, PINK.nostril);
    sheet.put(48, -20, INK.deep);
    sheet.poly([[38, -26], [30, -32], [24, -30], [28, -24], [36, -20]], coat.ear);
    rect(sheet, 28, -28, 6, 2, PINK.base);
    rect(sheet, 26, -26, 4, 4, TAG);
    sheet.line([[44, -28], [46, -34], [50, -36]], WHITE.light);
    sheet.line([[40, -28], [40, -34]], WHITE.dark);
    mouthful(sheet, [[50, 6], [56, 10], [62, 12], [66, 8]]);
  } else {
    sheet.poly(low([[12, -44], [24, -58], [34, -60], [36, -48], [28, -32]]), (x, y) => hide(type, x, black ? -44 : y - o, (x - 22) / 14));
    sheet.poly(low([[26, -62], [38, -64], [44, -58], [52, -50], [52, -44], [44, -42], [34, -46]]), (x, y) => {
      const down = y - o;
      if (black) return down < -50 && x > 37 && x < 42 + (down + 62) * 0.7 ? WHITE.light : INK.base;
      return down < -58 || x > 44 ? coat.light : down > -48 ? coat.dark : coat.base;
    });
    rect(sheet, 46, -50 + o, 8, 8, (across, down) => (down > 4 ? PINK.dark : PINK.base));
    sheet.put(50, -48 + o, PINK.nostril);
    sheet.put(38, -58 + o, INK.deep);
    sheet.put(40, -58 + o, coat.brow);
    sheet.poly(low([[28, -60], [18, -62], [16, -57], [26, -54]]), coat.ear);
    rect(sheet, 20, -60 + o, 4, 2, PINK.base);
    rect(sheet, 18, -56 + o, 4, 4, TAG);
    sheet.line(low([[30, -64], [28, -68], [30, -72]]), WHITE.dark);
    sheet.line(low([[36, -64], [40, -68], [40, -72]]), WHITE.light);
  }
  sheet.flush(tools);
}

// The puffs a fleece is made of, as [x, y, half width, half height], and where
// its curls show.
const PUFFS = [[-18, -22, 9, 9], [-12, -30, 10, 9], [0, -33, 11, 9], [11, -30, 9, 9], [16, -22, 8, 10], [8, -16, 10, 7], [-8, -16, 11, 7], [0, -24, 16, 11]];
const CURLS = [[-20, -26], [-12, -22], [-4, -30], [4, -24], [-6, -18], [10, -30], [12, -20], [-14, -32], [2, -16]];

// Trotting, each leg as [hip x, foot x, how far its foot is off the ground].
const TROTTING = {
  sheep: {
    trotA: [[-14, -22, 2], [12, 4, 4], [-18, -12, 4], [8, 16, 2]],
    trotB: [[-14, -8, 4], [12, 18, 2], [-18, -26, 2], [8, 0, 4]],
  },
  lamb: {
    trotA: [[-10, -16, 2], [6, 0, 4], [-12, -6, 4], [8, 14, 2]],
    trotB: [[-10, -4, 4], [6, 12, 2], [-12, -18, 2], [8, 2, 4]],
  },
};

/** A trotting animal's legs, whole, in its sprite. */
function trottingLegs(sheet, type, pose) {
  const c = LEG_COLORS[type];
  TROTTING[type][pose]?.forEach(([hip, foot, lift], i) => {
    const far = i < 2;
    sheet.line([[hip, -16], [foot, -2 - lift]], far ? c.far : c.base, far && type === "lamb" ? 2 : 4);
    rect(sheet, foot, -2 - lift, 4, 2, c.hoof);
  });
}

/** A sheep, "graze", "up", "lie", or "trotA" and "trotB" in turn as it trots; standing, its legs are drawn apart. */
export function drawSheep(tools, pose) {
  const sheet = cellSheet();
  const o = pose === "lie" ? 10 : 0;
  trottingLegs(sheet, "sheep", pose);
  for (const [cx, cy, rx, ry] of PUFFS)
    oval(sheet, cx, cy + o, rx, ry, (u, v, x, y) => {
      const lit = (o - y - 24) / 16 + x / 40;
      return lit > 0.55 ? FLEECE.tip : lit > 0.1 ? FLEECE.light : lit > -0.35 ? FLEECE.base : lit > -0.6 ? FLEECE.dark : FLEECE.deep;
    });
  for (const [x, y] of CURLS) {
    sheet.put(x, y + o, FLEECE.dark);
    sheet.put(x + 2, y + o + 2, FLEECE.dark);
    sheet.put(x + 4, y + o, FLEECE.dark);
  }
  sheet.line([[-26, -24 + o], [-28, -18 + o], [-26, -14 + o]], FLEECE.dark, 4);
  if (pose === "graze") {
    sheet.poly([[20, -26], [28, -26], [36, -14], [38, -7], [32, -4], [26, -8], [20, -16]], (x, y) => (x - 29 > (y + 22) * 0.5 ? INK.mid : INK.base));
    oval(sheet, 23, -26, 6, 4, () => FLEECE.light);
    sheet.poly([[22, -22], [14, -20], [15, -16], [24, -17]], INK.dark);
    sheet.put(30, -16, FLEECE.tip);
    mouthful(sheet, [[32, 4], [38, 8], [42, 5]]);
  } else {
    sheet.poly([[16, -42 + o], [24, -42 + o], [34, -33 + o], [34, -28 + o], [26, -27 + o], [17, -30 + o]], (x, y) => (y < -38 + o || x > 30 ? INK.mid : INK.base));
    oval(sheet, 18, -42 + o, 6, 4, () => FLEECE.light);
    sheet.poly([[16, -38 + o], [8, -37 + o], [9, -33 + o], [18, -34 + o]], INK.dark);
    sheet.put(24, -36 + o, FLEECE.tip);
  }
  if (o) rect(sheet, 10, -4, 12, 4, (across, down) => (down ? INK.dark : INK.base));
  sheet.flush(tools);
}

/** A lamb, "up", or "trotA" and "trotB" in turn as it trots; standing, its legs are drawn apart. */
export function drawLamb(tools, pose) {
  const sheet = cellSheet();
  trottingLegs(sheet, "lamb", pose);
  sheet.poly([[-15, -22], [-8, -27], [8, -27], [13, -22], [11, -12], [-11, -12], [-16, -17]], (x, y) => (y > -13 ? FLEECE.dark : y < -20 ? FLEECE.tip : FLEECE.light));
  for (const [x, y] of [[-10, -22], [-4, -18], [2, -22], [6, -18]]) sheet.put(x, y, FLEECE.base);
  sheet.line([[-16, -20], [-18, -14]], FLEECE.base);
  sheet.poly([[8, -26], [12, -33], [20, -32], [24, -26], [20, -23], [12, -21]], (x, y) => (y < -29 ? WHITE.light : WHITE.base));
  sheet.poly([[10, -32], [4, -30], [6, -26], [12, -28]], "#d9b8a8");
  sheet.put(18, -28, INK.deep);
  sheet.put(22, -26, PINK.base);
  sheet.flush(tools);
}
