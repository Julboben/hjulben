// @ts-check
// Plants in terracotta pots, for a garden, a café or a window sill: a lemon
// tree, a box clipped to a ball, and geraniums.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right. Each
// pot stands on the ground at y = 0 and goes on to POT_DEPTH below it, so
// drawing.js can cut its foot to a slope.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";

const CLAY = { deep: "#7e4c35", dark: "#9a5c40", base: "#b8643a", light: "#d98b52", tip: "#f0b184" };
const SOIL = "#45382b";
const WOOD = { dark: "#66543f", base: "#856d4f", light: "#aa8a60" };
const LEAVES = ["#2c4a3e", "#3d6452", "#4f7550", "#6b8f57", "#93ad62"];
const LEMON = { dark: "#b98a2c", base: "#e0b23c", light: "#f7d75c", tip: "#fff0a8" };
const BLOSSOM = { base: "#f4e9d1", light: "#fffdf4" };
const RED = { dark: "#a8322a", base: "#d63b2c", light: "#e8755b" };

const snap = (value) => Math.round(value / 2) * 2;

/** How far below its anchor a pot goes on. */
export const POT_DEPTH = 8;

/** A pot `half` as wide as its rim and `height` tall, tapering to its foot. */
function drawPot(sheet, half, height) {
  for (let y = -height; y < POT_DEPTH; y += 2) {
    const down = y + height;
    const width = down < 6 ? half : half - 2 - snap(Math.min(1, down / height) * half * 0.28);
    for (let x = -width; x < width; x += 2) {
      const across = x / width;
      let color = across < -0.7 ? CLAY.deep : across < -0.25 ? CLAY.dark : across > 0.72 ? CLAY.tip : across > 0.35 ? CLAY.light : CLAY.base;
      if (down === 6) color = CLAY.deep;
      if (down === 0) color = x === -width ? CLAY.dark : x >= width - 2 ? CLAY.tip : SOIL;
      sheet.put(x, y, color);
    }
  }
}

/** A round head of leaves; a clipped one is smoother. */
function drawLeaves(sheet, cy, radius, seed, clipped) {
  for (let y = -radius - 2; y < radius + 2; y += 2)
    for (let x = -radius - 2; x < radius + 2; x += 2) {
      const noise = desertNoise(x * 3 + seed, y * 5 + 7) - 0.5;
      if (Math.hypot(x + 1, y + 1) + noise * (clipped ? 1.6 : 5) > radius) continue;
      const lit = (x - y * 1.2) / (radius * 1.6) + noise * (clipped ? 0.7 : 1.1);
      sheet.put(x, cy + y, LEAVES[Math.max(0, Math.min(4, Math.floor(2 + lit * 2.3)))]);
    }
}

function drawLemonTree(tools) {
  const sheet = cellSheet();
  drawPot(sheet, 14, 20);
  for (let y = -42; y < -20; y += 2) {
    sheet.put(-2, y, WOOD.dark);
    sheet.put(0, y, WOOD.light);
  }
  sheet.line([[0, -38], [-8, -46]], WOOD.dark);
  sheet.line([[2, -38], [8, -48]], WOOD.base);
  drawLeaves(sheet, -58, 20, 4, false);
  for (const [x, y] of [[-12, -52], [-2, -46], [8, -54], [-6, -64], [12, -64], [2, -72]]) {
    sheet.put(x + 2, y - 2, LEAVES[0]);
    [[LEMON.base, LEMON.tip], [LEMON.base, LEMON.light], [LEMON.dark, LEMON.light]].forEach(([left, right], row) => {
      sheet.put(x, y + row * 2, left);
      sheet.put(x + 2, y + row * 2, right);
    });
  }
  for (const [x, y] of [[-14, -62], [4, -60], [-2, -54]]) {
    sheet.put(x, y, BLOSSOM.light);
    sheet.put(x + 2, y, BLOSSOM.base);
  }
  sheet.flush(tools);
}

function drawBoxBall(tools) {
  const sheet = cellSheet();
  drawPot(sheet, 14, 20);
  for (const x of [-2, 0]) for (const y of [-24, -22]) sheet.put(x, y, WOOD.dark);
  drawLeaves(sheet, -36, 16, 11, true);
  sheet.flush(tools);
}

// A head of geranium flowers, as [x, y, shade] from its middle.
/** @type {[number, number, "dark" | "base" | "light"][]} */
const GERANIUM = [[0, -2, "base"], [2, -2, "light"], [4, -2, "light"], [-2, 0, "dark"], [0, 0, "base"], [2, 0, "base"], [4, 0, "light"], [-2, 2, "dark"], [0, 2, "dark"], [2, 2, "base"]];

function drawGeraniums(tools) {
  const sheet = cellSheet();
  drawPot(sheet, 10, 14);
  for (let i = 0; i < 14; i++) {
    const x = snap(-12 + desertNoise(i, 3) * 20), y = snap(-16 - desertNoise(i, 5) * 10);
    const shade = desertNoise(i, 8) > 0.5 ? 3 : 1;
    for (let dx = 0; dx < 6; dx += 2) {
      sheet.put(x + dx, y, LEAVES[shade + 1]);
      sheet.put(x + dx, y + 2, LEAVES[shade]);
    }
  }
  for (const [x, y, stem] of [[-12, -30, 12], [-2, -36, 16], [8, -32, 14]]) {
    sheet.line([[x + 2, y + 4], [x + 2, y + stem]], LEAVES[2]);
    for (const [dx, dy, shade] of GERANIUM) sheet.put(x + dx, y + dy, RED[shade]);
  }
  sheet.flush(tools);
}

/** Each potted plant: its bounds, down to the end of its foot, the half width it stands on, and what draws it. */
export const POTS = {
  "pot-lemon": { bounds: [-24, -82, 24, POT_DEPTH], draw: drawLemonTree },
  "pot-box": { bounds: [-20, -56, 20, POT_DEPTH], draw: drawBoxBall },
  "pot-geranium": { bounds: [-16, -40, 16, POT_DEPTH], draw: drawGeraniums },
};
