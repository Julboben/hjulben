// @ts-check
// More that lives in the desert, next to desert-props.js: scrub in leaf or
// dried out, a dead tree, an agave with or without its flower, a prickly pear
// and a collared lizard.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. Each is drawn once
// into a sprite, the lizard in each of its poses. Decoration only: they never
// touch the simulation, and at time 0 the lizard lies still.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";
import { runAway } from "./farm-animal-props.js";

const snap = (value) => Math.round(value / 2) * 2;
const WOOD = { base: "#66543f", light: "#856d4f", deep: "#3a3128" };
const YELLOW = { dark: "#d9953a", base: "#f1b95d", light: "#ffe39a" };

/** Fills an ellipse; `color` picks a colour from where a cell is in it and on the sheet. */
function oval(sheet, cx, cy, rx, ry, color) {
  for (let y = snap(cy - ry); y < cy + ry; y += 2)
    for (let x = snap(cx - rx); x < cx + rx; x += 2) {
      const u = (x + 1 - cx) / rx;
      const v = (y + 1 - cy) / ry;
      if (u * u + v * v <= 1) sheet.put(x, y, color(u, v, x, y));
    }
}

/** How far below its anchor a rooted plant's art goes on, to meet ground falling away under it. */
export const ROOT_DEPTH = 16;

// ------------------------------------------------------------------- scrub

export const SCRUB_BOUNDS = [-42, -48, 42, 4];
const SCRUB = {
  scrub: ["#56664f", "#728166", "#93a07f", "#b7c09c"],
  "scrub-dry": ["#7d5f42", "#a07a50", "#c39664", "#e0c08a"],
};
export const SCRUBS = Object.keys(SCRUB);
// Its clumps as [x, y, half width, half height], and where it flowers.
const CLUMPS = [[-24, -13, 11, 8], [24, -13, 11, 8], [-14, -22, 12, 9], [14, -23, 12, 9], [0, -29, 13, 9], [0, -12, 15, 9], [9, -13, 12, 8]];
const BLOOMS = [[-26, -22], [-16, -32], [-2, -40], [8, -38], [20, -32], [30, -20], [2, -24]];

/** A low desert shrub: "scrub", grey-green with yellow flowers, or "scrub-dry", dead and brown. */
export function drawScrub(tools, type) {
  const sheet = cellSheet();
  const colors = SCRUB[type];
  for (let i = -4; i < 5; i++)
    sheet.line([[i * 2, 2], [i * 5, -10], [i * 8, -18 - (4 - Math.abs(i)) * 3]], i % 2 ? WOOD.light : WOOD.base);
  CLUMPS.forEach(([cx, cy, rx, ry], index) => {
    oval(sheet, cx, cy, rx, ry, (u, v, x, y) => {
      const lit = u * 0.5 - v * 0.8 + (desertNoise(x >> 1, (y >> 1) + index) - 0.5) * 0.5;
      return colors[lit > 0.6 ? 3 : lit > 0.1 ? 2 : lit > -0.45 ? 1 : 0];
    });
    // Twigs sticking out of the top of each clump.
    for (let k = 0; k < 9; k++) {
      const angle = -Math.PI * (0.05 + (k / 8) * 0.9);
      const reach = 1.05 + desertNoise(k + index * 9, 2) * 0.3;
      const along = (share) => [cx + Math.cos(angle) * rx * share, cy + Math.sin(angle) * ry * share];
      const [tx, ty] = along(reach);
      sheet.line([along(0.8), [tx, ty - 2]], colors[k < 4 ? 3 : k < 7 ? 2 : 1]);
    }
  });
  if (type === "scrub-dry")
    for (const branch of [[[-6, -6], [-20, -22]], [[6, -6], [18, -24]], [[0, -8], [2, -32]]]) sheet.line(branch, WOOD.base);
  else
    for (const [x, y] of BLOOMS) {
      sheet.put(x, y, YELLOW.base);
      sheet.put(x + 2, y, YELLOW.base);
      sheet.put(x + 2, y - 2, YELLOW.light);
    }
  sheet.flush(tools);
}

// --------------------------------------------------------------- dead tree

export const DEAD_TREE_BOUNDS = [-60, -124, 70, ROOT_DEPTH];
const BARK = { deep: "#697066", dark: "#8b8474", base: "#b0a48c", light: "#d3c7aa", tip: "#f0e7cf" };
// Its boughs as [points, width at the bottom, width at the tip].
const BOUGHS = [
  [[[0, -50], [-14, -66], [-34, -74], [-44, -90]], 10, 2],
  [[[-26, -72], [-44, -70], [-54, -76]], 4, 2],
  [[[-34, -76], [-32, -92]], 4, 2],
  [[[4, -60], [20, -82], [38, -90], [46, -106]], 10, 2],
  [[[26, -86], [26, -104], [20, -114]], 4, 2],
  [[[36, -90], [54, -88], [62, -94]], 4, 2],
  [[[2, -60], [-2, -86], [-10, -104], [-8, -118]], 10, 2],
  [[[-4, -90], [8, -104]], 4, 2],
  [[[-4, -4], [-16, 0], [-28, 14]], 8, 4],
  [[[6, -4], [16, 0], [26, 14]], 8, 2],
  [[[-2, ROOT_DEPTH - 2], [2, -20], [-2, -42], [2, -64]], 18, 12],
  [[[4, -34], [16, -38]], 6, 4],
];

/** A tree long dead and bleached by the sun, with a hole in its trunk. drawing.js cuts its roots to the ground. */
export function drawDeadTree(tools) {
  const sheet = cellSheet();
  const bark = (across, width, steep) => {
    if (width <= 2) return BARK.base;
    const last = across >= width - 2;
    if (!steep) return across === 0 ? BARK.tip : last ? BARK.dark : BARK.base;
    return across === 0 ? BARK.dark : last ? BARK.tip : across >= width - 4 ? BARK.light : BARK.base;
  };
  for (const [points, thick, thin] of BOUGHS) sheet.limb(points, bark, thick, thin);
  for (const [x, y, length] of [[-4, -18, 10], [0, -40, 12], [4, -28, 8], [-4, -52, 8]]) sheet.line([[x, y], [x, y + length - 2]], BARK.deep);
  oval(sheet, 1, -46, 3, 6, () => WOOD.deep);
  sheet.flush(tools);
}

// ------------------------------------------------------------------- agave

/** Bounds of each agave's sprite: in bloom it is as tall as a small tree. */
export const AGAVE_BOUNDS = { agave: [-44, -52, 46, ROOT_DEPTH], "agave-bloom": [-44, -132, 46, ROOT_DEPTH] };
const AGAVE = { deep: "#3f6f68", dark: "#568a7c", base: "#7fae98", light: "#b5d0b4", thorn: "#4d3f2f", stem: "#97a872", stemDark: "#568061", branch: "#7d9c6a" };
// Its leaves from the back to the front: [how far round from upright, length, half width].
const LEAVES = [[-0.35, 42, 5], [0.35, 42, 5], [0, 46, 5], [-1.3, 34, 5], [1.3, 34, 5], [-0.95, 38, 5], [0.95, 38, 5], [-0.6, 36, 6], [0.6, 36, 6], [-0.15, 32, 6], [0.22, 30, 6]];
// The branches of its flower: [y, which side].
const SPRAYS = [[-70, 1], [-80, -1], [-90, 1], [-98, -1], [-106, 1], [-114, -1]];

/** An agave, a rosette of blue-green spikes; "agave-bloom" has sent up its one tall flower. */
export function drawAgave(tools, type) {
  const sheet = cellSheet();
  if (type === "agave-bloom") {
    const petals = (u, v) => (v < 0 ? YELLOW.light : u > 0 ? YELLOW.base : YELLOW.dark);
    sheet.limb([[0, -20], [2, -120]], (across) => (across === 0 ? AGAVE.stemDark : AGAVE.stem), 4, 2);
    for (const [y, side] of SPRAYS) {
      const length = 10 + (y + 120) * 0.22;
      sheet.line([[2, y], [2 + side * length, y - 4]], AGAVE.branch);
      oval(sheet, 2 + side * length, y - 8, length * 0.45 + 2, 4, petals);
    }
    oval(sheet, 2, -122, 5, 5, petals);
  }
  for (const [angle, length, half] of LEAVES) {
    const [tx, ty] = [Math.sin(angle) * length * 1.15, -Math.cos(angle) * length];
    const [nx, ny] = [Math.cos(angle), Math.sin(angle)];
    const edge = (x, y, side) => [x + nx * side, y + ny * side];
    sheet.poly(
      [edge(0, -2, -half / 2), edge(tx * 0.45, ty * 0.5, -half), [tx, ty], edge(tx * 0.45, ty * 0.5, half), edge(0, -2, half / 2)],
      (x, y) => {
        const side = (x - tx * 0.5) * nx + (y - ty * 0.5) * ny;
        return side > half * 0.35 ? AGAVE.light : side > -half * 0.2 ? AGAVE.base : angle < -0.6 ? AGAVE.deep : AGAVE.dark;
      },
    );
    sheet.put(tx, ty, AGAVE.thorn);
  }
  // The heart of it, down into the sand.
  for (let y = -4; y < ROOT_DEPTH; y += 2)
    for (let x = -14; x < 16; x += 2) sheet.put(x, y, x > 6 ? AGAVE.dark : AGAVE.deep);
  sheet.flush(tools);
}

// ------------------------------------------------------------ prickly pear

export const PRICKLY_PEAR_BOUNDS = [-46, -94, 46, ROOT_DEPTH];
const PEAR = { deep: "#3d6452", dark: "#4f7a55", base: "#6b9560", light: "#93b572", tip: "#bcd08c", spine: "#f4e9d1" };
const FRUIT = { dark: "#c9473f", light: "#e8755b" };
// Its pads as [x, y, half width, half height, tilt], and its fruit along their rims.
const PADS = [
  [0, -16, 13, 18, 0], [-19, -32, 10, 14, -0.7], [17, -36, 11, 15, 0.6], [-2, -46, 11, 15, 0.05], [-32, -50, 8, 12, -0.35],
  [30, -56, 8, 12, 0.35], [-10, -70, 8, 12, -0.3], [10, -70, 8, 12, 0.3], [26, -18, 8, 11, 1],
];
const PEARS = [[-38, -60], [-32, -62], [30, -66], [36, -64], [-16, -80], [-10, -82], [12, -80], [18, -78], [34, -24], [-2, -60]];

/** A prickly pear: flat pads growing out of one another, with red fruit along the top. */
export function drawPricklyPear(tools) {
  const sheet = cellSheet();
  for (let y = -8; y < ROOT_DEPTH; y += 2)
    for (let x = -8; x < 8; x += 2) sheet.put(x, y, x < -4 ? PEAR.dark : x > 4 ? PEAR.light : PEAR.base);
  for (const [cx, cy, rx, ry, tilt] of PADS) {
    const reach = Math.max(rx, ry) + 2;
    for (let y = snap(cy - reach); y < cy + reach; y += 2)
      for (let x = snap(cx - reach); x < cx + reach; x += 2) {
        const dx = x + 1 - cx;
        const dy = y + 1 - cy;
        const u = (dx * Math.cos(tilt) + dy * Math.sin(tilt)) / rx;
        const v = (dy * Math.cos(tilt) - dx * Math.sin(tilt)) / ry;
        const out = u * u + v * v;
        if (out > 1) continue;
        const lit = u - v * 0.4;
        const spine = out < 0.7 && (x + y * 2) % 12 === 0 && y % 8 === 0;
        sheet.put(x, y, spine ? PEAR.spine : lit > 0.75 ? PEAR.tip : lit > 0.3 ? PEAR.light : lit > -0.45 ? PEAR.base : out > 0.75 ? PEAR.deep : PEAR.dark);
      }
  }
  for (const [x, y] of PEARS) {
    for (let up = 2; up <= 6; up += 2) {
      sheet.put(x, y - up, FRUIT.dark);
      sheet.put(x + 2, y - up, FRUIT.light);
    }
    sheet.put(x, y - 8, YELLOW.base);
    sheet.put(x + 2, y - 8, YELLOW.light);
  }
  sheet.flush(tools);
}

// ------------------------------------------------------------------ lizard

/** A lizard's fixed 0…1 phase, from where it is placed. */
export const lizardPhase = (x) => desertNoise(x, 95);
/** The largest step up or down it will dart over, and how far it can go either way. */
export const LIZARD_STEP_UP = 20;
export const LIZARD_RANGE = 260;
/** Seconds after it is startled until it is gone. */
export const LIZARD_FLEE = 1.1;
const DART = { freeze: 0.08, speed: 280, stride: 14, gone: LIZARD_FLEE, fade: 0.35 };

/** A lizard basks, and now and then does three quick push-ups to show whose rock it is. */
export function lizardPose(time, phase) {
  const into = (time + phase * 7) % 7;
  return time > 0 && into < 1.5 && into % 0.5 < 0.25 ? "push" : "bask";
}

/** Where a lizard startled `age` seconds ago is, and its `pose`: see runAway. */
export function lizardFlee(fit, dir, age) {
  const { strides, ...at } = runAway(fit, dir, age, DART);
  return { ...at, dir, pose: strides === null ? "bask" : strides % 2 ? "runA" : "runB" };
}

export const LIZARD_BOUNDS = [-44, -22, 32, 2];
const LIZARD = { dark: "#71503a", base: "#a6714a", light: "#d39a5e", tip: "#f0c98a", mark: "#4d3f2f", belly: "#f4e9d1", collar: "#568f98", throat: "#ed774e" };
// Each leg as [hip, foot], the far ones darker.
const LIZARD_LEGS = {
  bask: [[[-8, -4], [-14, 0]], [[-4, -4], [-2, 0]], [[8, -4], [6, 0]], [[12, -4], [16, 0]]],
  push: [[[-8, -4], [-14, 0]], [[-4, -4], [-2, 0]], [[8, -8], [6, 0]], [[12, -8], [16, 0]]],
  runA: [[[-8, -4], [-16, 0]], [[-4, -4], [2, 0]], [[10, -6], [4, 0]], [[12, -6], [20, -2]]],
  runB: [[[-8, -4], [-2, 0]], [[-4, -4], [-14, -2]], [[10, -6], [18, 0]], [[12, -6], [6, -2]]],
};

/** A lizard: "bask", "push" up on its front legs with its throat puffed out, or "runA" and "runB" in turn. */
export function drawLizard(tools, pose) {
  const sheet = cellSheet();
  const c = LIZARD;
  const running = pose === "runA" || pose === "runB";
  // How far its front end is pushed up.
  const up = pose === "push" ? -4 : 0;
  const whip = pose === "runB" ? 4 : 0;
  const tail = running ? [[-10, -8], [-20, -12 + whip], [-30, -12 - whip / 2], [-40, -8 - whip]] : [[-10, -4], [-20, -2], [-30, -4], [-38, -2]];
  sheet.limb(tail, (across) => (across === 0 ? c.light : c.base), 6, 2);
  LIZARD_LEGS[pose].forEach(([[x, y], [fx, fy]], i) => {
    const color = i % 2 ? c.base : c.dark;
    sheet.line([[x, y], [(x + fx) / 2 + (fx > x ? 2 : -2), y + 1], [fx, fy - 2]], color);
    sheet.put(fx + 2, fy - 2, color);
  });
  sheet.poly([[-14, -6], [-8, -11], [8, -12 + up], [16, -11 + up], [16, -5 + up], [6, -3 + up * 0.6], [-10, -2]], (x, y) => {
    const back = x > 0 ? y - up : y;
    return back > -5 ? c.belly : back < -9 ? c.tip : c.light;
  });
  for (const x of [-10, -4, 2, 8]) {
    const lift = x > 0 ? up : 0;
    sheet.put(x, -8 + lift, c.mark);
    sheet.put(x, -10 + lift, c.base);
  }
  sheet.poly([[14, -12 + up], [18, -15 + up], [25, -12 + up], [27, -8 + up], [16, -5 + up]], (_, y) => (y < -11 + up ? c.tip : y > -8 + up ? c.belly : c.light));
  sheet.put(20, -12 + up, c.mark);
  // Its collar, or its throat as it shows off.
  for (const x of [14, 16]) sheet.put(x, -6 + up, up ? c.throat : c.collar);
  // Lifted so its feet show above the edge of the sand.
  sheet.flush({ pixelRect: (x, y, ...rest) => tools.pixelRect(x, y - 2, ...rest) });
}
