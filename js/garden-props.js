// @ts-check
// What dresses a garden: flowers hanging over a ledge, slim cypresses, fluted
// sandstone columns that reach from the floor to the roof, rosettes painted on
// a wall, torches in bronze brackets for the cellars, and a pergola, bare or
// overgrown with wisteria.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right. The
// flowers hang from the edge at y = 0 and the other props stand on the ground
// there; a rosette's anchor is its middle, and a wall torch's the plate it
// hangs from, its flame a fire from fire.js drawn in the glow pass. The hanging flowers are drawn in
// front of the terrain but behind the rider, and leave the surface itself bare
// between a few tufts, so the line to ride always shows (see drawProps in
// render.js). Flowers, columns and pergolas are fitted to the terrain by propWallFit.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";
import { snap } from "./drawing-tools.js";
import { PAD, WOOD } from "./scaffold-props.js";

// ---------------------------------------------------------- hanging flowers

const LEAF = { deep: "#2c4a3e", dark: "#3d6452", mid: "#58784d", light: "#7a9a5c", tip: "#a3b96e" };
// A leaf's underside, middle and lit tip, from the shaded leaves at the back
// to the ones that catch the sun.
/** @type {[string, string, string][]} */
const LEAVES = [
  [LEAF.deep, LEAF.dark, LEAF.dark],
  [LEAF.deep, LEAF.dark, LEAF.mid],
  [LEAF.dark, LEAF.mid, LEAF.light],
  [LEAF.mid, LEAF.light, LEAF.tip],
];
const PINK = { dark: "#a8465f", base: "#d86f82", light: "#ef9aa8", tip: "#fbd3cf", eye: "#ffe39a" };
const PURPLE = { dark: "#5d4288", base: "#8562b4", light: "#ae8dd6", tip: "#dcc8f0", eye: "#ffe39a" };
const WHITE = { dark: "#a9b39f", base: "#e2dfc9", light: "#fffdf4", tip: "#fffdf4", eye: "#f1b95d" };

/** The colours of the blossom, by prop type. */
export const HANGING_FLOWERS = { "hanging-flowers": PINK, "hanging-flowers-purple": PURPLE, "hanging-flowers-white": WHITE };
/** How far the flowers spread along the edge either side of the anchor. */
export const FLOWERS_HALF = 60;
/** How far the edge may rise or fall from the anchor before the flowers stop. */
export const FLOWERS_SLOPE = 30;
/** The most the wind moves the tip of a strand, in art pixels. */
export const FLOWERS_SWAY_MAX = 14;
/** The longest a strand hangs below the edge, tip and all. */
export const FLOWERS_HANG = 76;
/** Bounds of the flowers, with room for the strands swinging and the edge sloping. */
export const HANGING_FLOWERS_BOUNDS = [-96, -FLOWERS_SLOPE - 18, 96, FLOWERS_SLOPE + FLOWERS_HANG + 4];

// A pointed leaf growing out from its stem at (x, y) towards `dir`.
function leaf(sheet, x, y, dir, [under, middle, lit]) {
  sheet.put(x, y, middle);
  sheet.put(x + 2 * dir, y, middle);
  sheet.put(x + 2 * dir, y - 2, lit);
  sheet.put(x + 4 * dir, y + 2, under);
  sheet.put(x + 2 * dir, y + 2, under);
}

// An open flower around (x, y): [x, y, shade] of each petal cell.
/** @type {[number, number, "dark" | "base" | "light" | "tip"][]} */
const OPEN_FLOWER = [
  [0, -4, "tip"],
  [-2, -2, "base"], [0, -2, "light"], [2, -2, "tip"],
  [-4, 0, "dark"], [-2, 0, "base"], [2, 0, "light"], [4, 0, "light"],
  [-2, 2, "dark"], [0, 2, "base"], [2, 2, "base"],
  [0, 4, "dark"],
];

function openFlower(sheet, x, y, colors) {
  for (const [dx, dy, shade] of OPEN_FLOWER) sheet.put(x + dx, y + dy, colors[shade]);
  sheet.put(x, y, colors.eye);
}

function smallFlower(sheet, x, y, colors) {
  sheet.put(x - 2, y, colors.dark);
  sheet.put(x, y, colors.base);
  sheet.put(x + 2, y, colors.light);
  sheet.put(x, y - 2, colors.light);
  sheet.put(x, y + 2, colors.dark);
}

function bud(sheet, x, y, colors) {
  sheet.put(x, y, colors.base);
  sheet.put(x, y - 2, colors.light);
}

// The strands: how far along the edge each hangs, and how long it is.
const strandsFor = (noise) =>
  Array.from({ length: 13 }, (_, i) => {
    const middle = 1 - Math.abs(i - 6) / 9;
    return {
      x: snap(-54 + i * 9 + (noise(i, 1) - 0.5) * 5),
      length: snap(22 + noise(i, 2) * 16 + ((i % 3 === 1 ? 26 : 0) + 10) * middle),
    };
  });

/**
 * Flowers of prop `type` hanging over an edge, as they grow at world x
 * `seed`. `edgeAt(x)` is the height of the edge at a local x, or null where
 * there is none, and `roomAt(x)` how far it is from there down to the next
 * ground, which nothing hangs in front of. `sway` is how many art pixels the
 * wind has moved the strands' tips.
 * @param {{ pixelRect: (...args: any[]) => void }} tools
 * @param {string} type
 * @param {number} seed
 * @param {(x: number) => number | null} edgeAt
 * @param {(x: number) => number} roomAt
 * @param {number} [sway]
 */
export function drawHangingFlowers(tools, type, seed, edgeAt, roomAt, sway = 0) {
  const sheet = cellSheet();
  const colors = HANGING_FLOWERS[type];
  const noise = (i, n) => desertNoise(n, i + seed * 0.37);
  // Draws something `depth` below the edge at x, if it fits there.
  const hang = (x, depth, paint) => {
    const edge = edgeAt(x);
    if (edge !== null && depth + 6 < roomAt(x)) paint(snap(edge) + depth);
  };
  // Where a strand has wound and blown to, `down` it; they swing a little out
  // of step with each other.
  const at = (i, down) =>
    snap(Math.sin(down * 0.08 + i * 2.1) * 2.2 * Math.min(1, down / 24) + ((sway * 2 * down) / FLOWERS_HANG) * (1 - (i % 3) * 0.12));

  const strands = strandsFor(noise);
  // Every other strand hangs behind, in shade.
  for (const front of [0, 1])
    strands.forEach(({ x, length }, i) => {
      if (i % 2 !== front) return;
      for (let down = 8; down <= length; down += 2)
        hang(x, down, (y) => {
          const stem = x + at(i, down);
          sheet.put(stem, y, front ? LEAF.dark : LEAF.deep);
          if (down % 4 === 0) leaf(sheet, stem, y, (down / 4 + i) % 2 < 1 ? 1 : -1, down > length - 10 ? LEAVES[3] : LEAVES[1 + front]);
        });
      hang(x, length + 2, (y) => sheet.put(x + at(i, length), y, LEAF.light));
    });

  // The thick of the leaves, from just under the surface.
  [20, 14, 10].forEach((depth, k) => {
    for (let i = 0; i < 28; i++) {
      const x = snap(-57 + i * 4.2 + (noise(i, 5 + k) - 0.5) * 5);
      const thick = 1 - Math.pow(Math.abs(x) / FLOWERS_HALF, 3);
      const dir = i % 2 ? 1 : -1;
      hang(x, Math.max(8, snap(depth * (0.5 + 0.5 * thick) + (noise(i, 9 + k) - 0.5) * 7)), (y) => {
        leaf(sheet, x, y, dir, LEAVES[k + (noise(i, 14 + k) > 0.5 ? 1 : 0)]);
        if (k < 2 && thick > 0.5) leaf(sheet, x + 2, y - 4, -dir, LEAVES[k]);
      });
    }
  });

  // The blossom: scattered down the strands, only buds at their tips, and
  // thickest among the leaves.
  strands.forEach(({ x, length }, i) => {
    for (let down = 24 + snap(noise(i, 20) * 8); down < length - 2; down += 12 + snap(noise(i + down, 21) * 4)) {
      const flower = down > length - 12 ? bud : noise(i, down) > 0.5 ? openFlower : smallFlower;
      hang(x, down, (y) => flower(sheet, x + at(i, down) + (down % 4 ? 2 : -2), y, colors));
    }
  });
  for (let i = 0; i < 9; i++) {
    const x = snap(-50 + i * 12.4 + (noise(i, 30) - 0.5) * 8);
    hang(x, 12 + snap(noise(i, 31) * 10), (y) => openFlower(sheet, x, y, colors));
    if (noise(i, 32) > 0.45) hang(x, 18 + snap(noise(i, 33) * 8), (y) => smallFlower(sheet, x + 6, y, colors));
  }

  // Three tufts root in the edge and arch up over it, well apart.
  [-44, -6, 34].forEach((root, k) => {
    const x = root + snap((noise(k, 40) - 0.5) * 12);
    hang(x, 0, (y) => {
      const tall = 8 + snap(noise(k, 41) * 6);
      for (const [out, up, shade] of [[-10, tall * 0.6, 1], [12, tall * 0.5, 1], [-4, tall, 2], [6, tall * 0.85, 3]])
        for (let step = 0; step <= 10; step++) {
          const along = step / 10;
          sheet.put(x + out * Math.pow(along, 1.4), y + 4 - (up + 4) * Math.sin(along * 1.9), LEAVES[shade][along > 0.7 ? 2 : 1]);
        }
      smallFlower(sheet, x + (k % 2 ? 6 : -4), y - snap(tall * 0.8), colors);
    });
  });
  sheet.flush(tools);
}

// ------------------------------------------------------------------ cypress

/** How tall each cypress stands, by prop type. */
export const CYPRESSES = { cypress: 124, "cypress-small": 94 };
/** A cypress's crown sprite ends here; the trunk behind it and below is drawn live. */
export const CYPRESS_BODY_BOTTOM = -4;
// How far up behind the crown its trunk is drawn.
const TRUNK_TOP = -16;
/** Bounds of a cypress `height` tall, with room either side for its crown bending in the wind. */
export const cypressBounds = (height) => [-32, -height - 4, 32, CYPRESS_BODY_BOTTOM];

// From the shade inside the crown to the sunlit tips on its right.
const CYPRESS = ["#1f3a35", "#2a4c40", "#365f4a", "#477752", "#648f5c", "#86a968"];
const CONE = { light: "#9a8a5c", dark: "#6f6040" };
// Where the cones sit: how far across, and how far up from the foot of the crown.
const CONES = [[-6, 30], [4, 46], [8, 26], [-2, 62]];
const CROWN_FOOT = -10;

/** A cypress's narrow crown, its upswept tufts each overlapping the one above. */
export function drawCypressCrown(tools, height) {
  const sheet = cellSheet();
  const top = -height;
  // Half as wide as the crown is, `up` it (0 at its foot, 1 at its tip).
  const half = (up) => 13 * (up < 0.22 ? 0.72 + 0.28 * Math.sin((up / 0.22) * (Math.PI / 2)) : Math.pow(Math.max(0, 1 - (up - 0.22) / 0.78), 0.62));
  const upAt = (y) => Math.max(0, (CROWN_FOOT - y) / (height + CROWN_FOOT));
  for (let y = top; y < CROWN_FOOT; y += 2) {
    const width = half(upAt(y)) - 1;
    for (let x = -snap(width); x < width; x += 2) sheet.put(x, y, CYPRESS[x > width * 0.5 ? 1 : 0]);
  }
  for (let y = top + 10, row = 0; y <= CROWN_FOOT + 2; y += 5, row++) {
    const width = half(upAt(y));
    const count = Math.max(1, Math.round(width / 3));
    for (let i = 0; i < count; i++) {
      const across = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const jitter = desertNoise(height, row * 7 + i) - 0.5;
      const middle = across * (width - 3) + jitter * 3;
      const tall = 10 + desertNoise(i + height, row) * 6;
      const shade = Math.max(0, Math.min(3, Math.floor(1.6 + across * 1.3 + jitter * 2)));
      for (let up = 0; up < tall; up += 2) {
        const along = up / tall;
        const reach = Math.max(1, 3.2 * (1 - along) + 0.4);
        const bow = across * 4.4 * along * (1 - along);
        const left = snap(middle - reach + bow), right = snap(middle + reach + bow);
        for (let x = left; x <= right; x += 2)
          sheet.put(x, y - up, CYPRESS[x === right ? shade + 1 : x === left ? Math.max(0, shade - 1) : shade]);
      }
    }
  }
  sheet.put(0, top, CYPRESS[3]);
  sheet.put(0, top - 2, CYPRESS[4]);
  for (const [x, up] of CONES) {
    sheet.put(x, CROWN_FOOT - up, CONE.light);
    sheet.put(x, CROWN_FOOT - up + 2, CONE.dark);
  }
  sheet.flush(tools);
}

/** The short trunk of a cypress, from behind its crown down to the ground under it. */
export function drawCypressFoot({ pixelRect }, groundOffset) {
  for (let x = -4; x < 4; x += 2) {
    const ground = snap(groundOffset(x + 1));
    const color = x < -2 ? "#4d3f2f" : x < 2 ? "#66543f" : "#856d4f";
    if (ground > TRUNK_TOP) pixelRect(x, TRUNK_TOP, 2, ground - TRUNK_TOP, color, 2);
  }
}

// ------------------------------------------------------------------- column

/** The tallest room a column fills, how tall it stands with no roof to reach, and the shortest it gets. */
export const PILLAR = { reach: 320, alone: 170, least: 60 };
/** How far the column's slab and foot reach either side of its anchor: [left, right]. */
export const PILLAR_SIDES = [-12, 14];

// A shade darker than the sandstone to ride on, so a column reads as behind it.
const SAND = { deep: "#76583a", dark: "#957249", shade: "#ae8a5c", base: "#c6a473", light: "#d6b887", tip: "#e4cc9e" };
const GLAZE = { dark: "#23488c", base: "#356fc6", light: "#72b0f5" };
const GILT = { dark: "#a9772c", base: "#dca945", light: "#ffe39a" };
// Across the shaft, from its shaded side to its lit one: ridge, then groove.
const FLUTES = [SAND.deep, SAND.dark, SAND.shade, SAND.dark, SAND.base, SAND.shade, SAND.light, SAND.base, SAND.tip];
// How wide the palm-leaf capital is, row by row down from the slab.
const CAPITAL = [26, 26, 26, 22, 22, 22, 18, 18];
// The stone drums the shaft is built from.
const DRUM = 64;

// The shade of something round, `across` it from 0 to 1.
const rounded = (across) =>
  across < 0.12 ? SAND.deep : across < 0.28 ? SAND.dark : across < 0.45 ? SAND.shade : across < 0.72 ? SAND.base : across < 0.9 ? SAND.light : SAND.tip;

/**
 * A fluted column from the ground up to a roof: a foot, a shaft of stone
 * drums, a glazed and gilded collar, and a palm-leaf capital under a slab.
 * `top` is the underside of the roof at its lowest, `roofAt(x)` its height at
 * a local x, which the slab is packed up to, and `groundOffset(x)` the
 * ground's. `seed` is the world x it stands at, for the wear in the stone.
 */
export function drawColumn(tools, top, roofAt, groundOffset, seed) {
  const sheet = cellSheet();
  // The whole column is centred on x = 1, the middle of its odd number of cells.
  const row = (y, height, width, color) => {
    for (let line = y; line < y + height; line += 2)
      for (let x = 1 - width / 2; x < width / 2 + 1; x += 2) sheet.put(x, line, color(x, (x - 1 + width / 2) / width, line));
  };
  // Gold and glaze, darker on the left and brighter on the right.
  const metal = (colors) => (x) => (x < -2 ? colors.dark : x > 4 ? colors.light : colors.base);

  for (let y = top + 28; y < -14; y += 2)
    FLUTES.forEach((flute, i) => {
      const inDrum = (y - top) % DRUM;
      let color = flute;
      if (y < top + 32) color = i < 6 ? SAND.deep : SAND.dark;
      else if (inDrum < 2 && y < -24) color = i < 4 ? SAND.deep : i < 7 ? SAND.dark : SAND.shade;
      else if (i > 0 && desertNoise(y + seed, i) > 0.985) color = SAND.shade;
      sheet.put(-8 + i * 2, y, color);
    });

  for (let x = PILLAR_SIDES[0]; x < PILLAR_SIDES[1]; x += 2)
    for (let y = Math.min(top, snap(roofAt(x + 1))); y < top + 6; y += 2)
      sheet.put(x, y, y >= top + 4 ? SAND.deep : x < -8 ? SAND.shade : x > 8 ? SAND.tip : SAND.light);
  CAPITAL.forEach((width, line) =>
    row(top + 6 + line * 2, 2, width, (x) => {
      const side = x / (width / 2);
      // How far across one of its three broad leaves.
      const across = ((side + 1) * 1.5) % 1;
      if (across < 0.16 && line > 0) return SAND.deep;
      if (across > 0.42 && across < 0.58) return side < 0 ? SAND.base : SAND.tip;
      if (line === 0 && across > 0.25 && across < 0.8) return SAND.light;
      return side < -0.5 ? SAND.dark : side < 0.1 ? SAND.shade : side < 0.6 ? SAND.base : SAND.light;
    }));
  row(top + 22, 2, 22, metal(GILT));
  row(top + 24, 4, 18, (x, _across, y) => (x < -4 ? GLAZE.dark : x > 2 && y === top + 24 ? GLAZE.light : GLAZE.base));
  row(top + 28, 2, 22, metal(GILT));

  row(-16, 2, 22, (_x, across) => rounded(across));
  row(-14, 4, 26, (_x, across) => rounded(across));
  row(-10, 2, 22, (x) => (x < 6 ? SAND.deep : SAND.dark));
  for (let x = PILLAR_SIDES[0]; x < PILLAR_SIDES[1]; x += 2)
    for (let y = -8; y < Math.max(-4, snap(groundOffset(x + 1))); y += 2)
      sheet.put(x, y, y === -8 ? (x < -6 ? SAND.base : SAND.tip) : x < -8 ? SAND.dark : x > 8 ? SAND.light : SAND.base);
  sheet.flush(tools);
}

// --------------------------------------------------------------- wall torch

const BRONZE = { deep: "#4a2f1d", dark: "#6b4423", base: "#9a6a35", light: "#c8934a", glint: "#ecc27a" };

/** Where a wall torch's flame sits above its anchor, and how high it hangs over the ground without a y of its own. */
export const WALL_TORCH = { flame: -14, height: 80 };
/** Bounds of a wall torch's bracket, without its flame. */
export const WALL_TORCH_BOUNDS = [-10, -16, 10, 16];
// The bowl, row by row down from its rim: [y, half its width].
const BOWL = [[-12, 8], [-10, 6], [-8, 6], [-6, 4]];

/** A fluted bronze bowl on a wall plate, the pitch in it charred; its flame is drawn live. */
export function drawWallTorch({ pixelRect }) {
  // The plate, pointed at its foot, with a stud above and below the arm.
  for (const [y, half] of [[-2, 4], [0, 4], [2, 4], [4, 4], [6, 4], [8, 4], [10, 2]]) {
    pixelRect(-half, y, half * 2, 2, BRONZE.base, 2);
    pixelRect(-half, y, 2, 2, BRONZE.dark, 2);
    pixelRect(half - 2, y, 2, 2, BRONZE.light, 2);
  }
  pixelRect(-2, 12, 4, 2, BRONZE.dark, 2);
  pixelRect(0, 8, 2, 2, BRONZE.glint, 2);
  // The arm, coming out towards us to carry the bowl, and its shadow on the plate.
  pixelRect(-2, -4, 4, 8, BRONZE.light, 2);
  pixelRect(-2, -4, 2, 8, BRONZE.base, 2);
  pixelRect(-2, 4, 4, 2, BRONZE.deep, 2);
  // The bowl: ribbed, and lit on its right.
  for (const [y, half] of BOWL)
    for (let x = -half; x < half; x += 2) {
      const rib = (x + 8) % 4 === 0;
      pixelRect(x, y, 2, 2, x < -2 ? (rib ? BRONZE.deep : BRONZE.dark) : x < 4 ? (rib ? BRONZE.dark : BRONZE.base) : rib ? BRONZE.base : BRONZE.light, 2);
    }
  pixelRect(-10, -14, 20, 2, BRONZE.light, 2);
  pixelRect(-10, -14, 4, 2, BRONZE.dark, 2);
  pixelRect(4, -14, 6, 2, BRONZE.glint, 2);
  pixelRect(-6, -16, 12, 2, "#263b36", 2);
  pixelRect(0, -16, 4, 2, BRONZE.deep, 2);
}

// ------------------------------------------------------------------ rosette

const ROSETTE = [
  "..CC.CC..",
  ".sCCsCCs.",
  "CCsCsCsCC",
  "CCCGGGCCC",
  ".ssGYGss.",
  "cccgGGCCC",
  "ccscscsCC",
  ".sccsccs.",
  "..cc.cc..",
];
// Cream petals, shaded at the lower left and between them, round a gold heart.
const ROSETTE_COLORS = { c: "#f4e9d1", C: "#fffdf4", s: "#b9ab8c", g: "#b98a34", G: "#dca945", Y: "#ffe39a" };

/** Bounds of a rosette, from its middle: an odd number of cells, so it has one in its middle. */
export const ROSETTE_BOUNDS = [-8, -8, 10, 10];

/** A rosette with its middle at (0, 0), flat on the wall like a glazed tile. */
export function drawRosette({ pixelRect }) {
  ROSETTE.forEach((line, row) =>
    [...line].forEach((key, column) => {
      if (key !== ".") pixelRect(column * 2 - 8, row * 2 - 8, 2, 2, ROSETTE_COLORS[key], 2);
    }));
}

// ------------------------------------------------------------------ pergola

/** A pergola's posts, how tall it stands over its anchor and how far it reaches either side. */
export const PERGOLA = { posts: [-72, 0, 72], height: 88, half: 88 };
/** Each pergola, and whether wisteria grows over it. */
export const PERGOLAS = { pergola: false, "pergola-wisteria": true };
/** Bounds of a pergola on level ground, with room for the leaves at its corners. */
export const PERGOLA_BOUNDS = [-100, -PERGOLA.height - 12, 100, 0];

/**
 * A timber pergola: posts on stones, braced to the beam they carry, with
 * rafters laid across it. Each post runs down to its own ground, in `grounds`
 * as offsets from the anchor. The wisteria grows as it does at world x `seed`.
 * @param {{ pixelRect: (...args: any[]) => void }} tools
 * @param {string} type
 * @param {number[]} grounds
 * @param {number} seed
 */
export function drawPergola(tools, type, grounds, seed) {
  const { pixelRect } = tools;
  const { posts, height, half } = PERGOLA;
  const top = -height;
  posts.forEach((x, i) => {
    const foot = snap(grounds[i]);
    pixelRect(x - 4, top + 14, 8, foot - top - 14, WOOD.plank, 2);
    pixelRect(x - 4, top + 14, 2, foot - top - 14, WOOD.dark, 2);
    pixelRect(x + 2, top + 14, 2, foot - top - 14, WOOD.tip, 2);
    pixelRect(x - 6, foot - 4, 12, 4, PAD.base, 2);
    pixelRect(x - 6, foot - 4, 12, 2, PAD.light, 2);
    for (let out = 0; out <= 12; out += 2)
      for (const at of [x - 8 - out, x + 4 + out]) {
        pixelRect(at, top + 28 - out, 4, 2, WOOD.light, 2);
        pixelRect(at, top + 30 - out, 4, 2, WOOD.dark, 2);
      }
  });
  // The beam along the front, its ends undercut.
  pixelRect(-half, top + 8, half * 2, 2, WOOD.tip, 2);
  pixelRect(-half, top + 10, half * 2, 4, WOOD.plank, 2);
  pixelRect(-half + 4, top + 14, half * 2 - 8, 2, WOOD.dark, 2);
  // The rafters lie across it, seen end on.
  for (let x = -80; x <= 80; x += 16) {
    pixelRect(x - 2, top, 4, 8, WOOD.plank, 2);
    pixelRect(x - 2, top, 4, 2, WOOD.cut, 2);
    pixelRect(x - 2, top + 8, 4, 2, WOOD.dark, 2);
  }
  if (PERGOLAS[type]) drawWisteria(tools, grounds, seed);
}

function drawWisteria(tools, grounds, seed) {
  const sheet = cellSheet();
  const noise = (i, n) => desertNoise(n, i + seed * 0.37);
  const { posts, height, half } = PERGOLA;
  const top = -height;
  // A stem winds up each outer post.
  [0, posts.length - 1].forEach((post, k) => {
    for (let y = snap(grounds[post]) - 2; y > top + 8; y -= 2) {
      const x = posts[post] + snap(Math.sin(y * 0.11 + k * 2) * 5);
      sheet.put(x, y, WOOD.dark);
      sheet.put(x + 2, y, WOOD.base);
      if (y % 8 === 0 && noise(y, k) > 0.35) leaf(sheet, x, y, y % 16 ? 1 : -1, LEAVES[noise(y, k + 3) > 0.5 ? 2 : 1]);
    }
  });
  // Leaves over the top, the shaded ones first, and thinner towards the middle
  // so the timber shows.
  [[14, 12], [8, 10], [2, 10], [-2, 8]].forEach(([down, spread], layer) => {
    for (let i = 0; i < 44; i++) {
      const x = snap(-half + i * 4.1 + (noise(i, 40 + layer) - 0.5) * 6);
      if (noise(i, 50 + layer) > 0.5 + (Math.abs(x) / half) * 0.6) continue;
      leaf(sheet, x, top + down + snap((noise(i, 60 + layer) - 0.5) * spread), i % 2 ? 1 : -1, LEAVES[layer]);
    }
  });
  // The blossom hangs in long clusters, tapering to a point.
  [-78, -56, -40, -22, 16, 34, 52, 66, 82].forEach((middle, i) => {
    const x = snap(middle + (noise(i, 70) - 0.5) * 6), length = 14 + snap(noise(i, 71) * 14);
    for (let down = 0; down <= length; down += 2) {
      const wide = down < 4 ? 2 : down < length * 0.6 ? 4 : down < length - 2 ? 2 : 0;
      for (let out = -wide; out <= wide; out += 2) {
        const light = noise(i * 31 + down, 72 + out);
        sheet.put(x + out, top + 16 + down, out === -wide && wide ? PURPLE.dark : light > 0.72 ? PURPLE.tip : light > 0.36 ? PURPLE.light : PURPLE.base);
      }
    }
  });
  sheet.flush(tools);
}
