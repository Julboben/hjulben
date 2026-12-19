// @ts-check
// Graffiti to spray on a wall, besides the "ROLL" piece in city-props.js: HJUL
// (Danish for wheel) in chrome under a crown, KBH for Copenhagen, an apple with
// wings, a stencil of a rider on the back wheel, and a tag for Coda the corgi.
//
// Each is painted onto the rock and cut off where the rock ends (see
// PAINTED_PROPS in prop-rules.js), so it is spray paint in flat colours, with
// drips, rather than lit like a prop. It sits on the 2-unit art grid.

import { cellSheet } from "./cell-sheet.js";

const CREAM = "#fffdf4";
const YELLOW = { dark: "#d9953a", base: "#f1b95d", light: "#ffe39a" };
const RED = { dark: "#a8322a", base: "#d63b2c", light: "#e8755b" };
const AQUA = { dark: "#568f98", base: "#83d1ce" };
const ORANGE = { dark: "#c9573a", base: "#ed774e" };
const PINK = { dark: "#b9524a", base: "#d86f82", light: "#ef9aa8", tip: "#f7d1b0" };
const INK = "#3a403d";
const OUTLINE = "#45271b";
const NAVY = "#2a4c88";

/** Bounds of every piece, from the middle: [left, top, right, bottom]. */
export const PIECE_BOUNDS = [-64, -48, 64, 48];

const FONT = {
  H: ["###...###", "###...###", "###...###", "###...###", "#########", "#########", "#########", "###...###", "###...###", "###...###", "###...###", "###...###"],
  J: ["...######", "...######", ".....###.", ".....###.", ".....###.", ".....###.", ".....###.", ".....###.", "###..###.", "###..###.", "########.", ".######.."],
  U: ["###...###", "###...###", "###...###", "###...###", "###...###", "###...###", "###...###", "###...###", "###...###", "####.####", "#########", ".#######."],
  L: ["###.....", "###.....", "###.....", "###.....", "###.....", "###.....", "###.....", "###.....", "###.....", "########", "########", "########"],
  K: ["###...###", "###..###.", "###.###..", "######...", "#####....", "#####....", "######...", "###.###..", "###.###..", "###..###.", "###...###", "###...###"],
  B: ["#######..", "########.", "###..###.", "###..###.", "###..###.", "#######..", "########.", "###...###", "###...###", "###...###", "#########", "########."],
};

function rect(sheet, x, y, width, height, color) {
  for (let row = 0; row < height; row += 2)
    for (let column = 0; column < width; column += 2)
      sheet.put(x + column, y + row, typeof color === "function" ? color(column, row) : color);
}

function disc(sheet, cx, cy, radius, color) {
  for (let y = -radius; y < radius; y += 2)
    for (let x = -radius; x < radius; x += 2) if (Math.hypot(x + 1, y + 1) <= radius) sheet.put(cx + x, cy + y, color);
}

/** A sprayed cloud of `discs` ([x, y, radius]). */
const cloud = (sheet, discs, color) => discs.forEach(([x, y, radius]) => disc(sheet, x, y, radius, color));

/** Paint running down from each of `runs` ([x, y, length]), darker where it has gathered at the end. */
function drips(sheet, runs, color, end) {
  for (const [x, y, length] of runs) {
    rect(sheet, x, y, 2, length, color);
    sheet.put(x, y + length, end);
  }
}

function glint(sheet, x, y) {
  rect(sheet, x - 4, y, 10, 2, CREAM);
  rect(sheet, x, y - 4, 2, 10, CREAM);
}

/**
 * `letters` ([letter, x, y]) with a thick outline, and a block behind them
 * falling away from the light. `color` picks a cell's colour from where it is,
 * given a test for whether another cell is part of a letter.
 */
function drawLetters(sheet, letters, color, outline, block) {
  const cells = letters.flatMap(([letter, left, top]) =>
    FONT[letter].flatMap((row, r) => [...row].flatMap((cell, c) => (cell === "#" ? [[left + c * 2, top + r * 2]] : []))));
  const filled = new Set(cells.map(String));
  for (const depth of [4, 2])
    for (const [x, y] of cells)
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) sheet.put(x + dx - depth, y + dy + depth, block);
  for (const [x, y] of cells) for (const dx of [-2, 0, 2]) for (const dy of [-2, 0, 2]) sheet.put(x + dx, y + dy, outline);
  for (const [x, y] of cells) sheet.put(x, y, color(x, y, (px, py) => filled.has(`${px},${py}`)));
}

function drawHjul(sheet) {
  cloud(sheet, [[-46, 2, 16], [-22, -4, 20], [6, 2, 20], [32, -2, 20], [-4, 10, 16]], AQUA.base);
  drips(sheet, [[-44, 14, 10], [-26, 14, 18], [4, 14, 14], [30, 14, 20], [42, 14, 10]], AQUA.base, AQUA.dark);
  // Chrome: the sky above, a hard horizon, and the ground below.
  const chrome = (x, y, on) => {
    if (!on(x, y - 2)) return CREAM;
    const down = y + 14;
    return down < 8 ? "#d9f1ee" : down < 14 ? "#a9d8e6" : down < 16 ? AQUA.dark : down < 22 ? YELLOW.base : YELLOW.light;
  };
  drawLetters(sheet, [["H", -56, -12], ["J", -30, -8], ["U", -4, -12], ["L", 22, -8]], chrome, NAVY, "#263b36");
  sheet.poly([[-8, -22], [-12, -38], [-4, -30], [2, -42], [8, -30], [16, -38], [12, -22]], YELLOW.base);
  rect(sheet, -8, -24, 20, 2, YELLOW.dark);
  for (const [x, y] of [[-12, -40], [2, -44], [14, -40]]) sheet.put(x, y, RED.light);
  glint(sheet, 44, -18);
  glint(sheet, -52, -18);
}

const HEART = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];

function drawKbh(sheet) {
  cloud(sheet, [[-30, 2, 18], [-8, -4, 20], [18, 4, 20], [38, 0, 14]], YELLOW.base);
  drips(sheet, [[-34, 18, 8], [-12, 18, 12], [12, 18, 6], [26, 18, 16]], YELLOW.base, YELLOW.dark);
  const pink = (x, y, on) => {
    if (!on(x, y - 2) || !on(x + 2, y)) return PINK.tip;
    if (y > 2 && (x + y) % 12 < 2) return PINK.light;
    return y < -4 ? PINK.light : y < 4 ? PINK.base : PINK.dark;
  };
  drawLetters(sheet, [["K", -50, -12], ["B", -22, -16], ["H", 6, -12]], pink, OUTLINE, "#6d3f28");
  HEART.forEach((row, r) => [...row].forEach((cell, c) => {
    if (cell === "X") sheet.put(34 + c * 2, 2 + r * 2, c === 4 && r < 2 ? PINK.tip : RED.base);
  }));
}

function drawFlyingApple(sheet) {
  for (const side of [-1, 1]) {
    // Three feathers a side, each edged in blue.
    for (const [color, inset] of /** @type {[string, number][]} */ ([[AQUA.dark, 0], ["#d9f1ee", 2]]))
      for (const [length, root, tip] of [[46, -18, -30], [38, -6, -12], [28, 4, 4]])
        sheet.poly([[side * 10, root + inset], [side * (length - inset), tip - 2 + inset], [side * (length - 4 - inset), tip + 10 - inset], [side * 10, root + 13 - inset]], color);
    sheet.line([[side * 14, -8], [side * 38, -18]], AQUA.base);
    sheet.line([[side * 14, 4], [side * 30, -2]], AQUA.base);
  }
  disc(sheet, 0, 2, 22, OUTLINE);
  for (let y = -20; y < 20; y += 2)
    for (let x = -20; x < 20; x += 2)
      if (Math.hypot(x + 1, y + 1) <= 20) sheet.put(x, y + 2, x - y < -14 ? RED.dark : x - y > 18 ? ORANGE.base : RED.base);
  rect(sheet, 8, -10, 6, 4, CREAM);
  rect(sheet, 12, -6, 2, 4, CREAM);
  // Riding goggles and a grin.
  rect(sheet, -18, -4, 38, 4, INK);
  for (const x of [-12, 4]) {
    rect(sheet, x, -6, 12, 10, "#182321");
    rect(sheet, x + 2, -4, 8, 6, (column, row) => (column - row > 3 ? "#d9ffff" : AQUA.base));
  }
  sheet.line([[-8, 10], [-2, 14], [6, 14], [12, 8]], OUTLINE);
  // Its stalk and leaf.
  sheet.line([[0, -20], [2, -28]], "#66543f", 4);
  sheet.poly([[4, -22], [18, -32], [20, -24], [8, -18]], "#618b66");
  drips(sheet, [[-10, 20, 8], [4, 20, 14], [12, 20, 4]], RED.base, RED.dark);
}

function drawWheelie(sheet) {
  cloud(sheet, [[-14, 6, 20], [10, -6, 20], [26, 8, 12]], ORANGE.base);
  for (const [x, y] of [[-44, -14], [-38, -22], [40, -24], [46, 10], [-46, 12], [30, 24]]) rect(sheet, x, y, 4, 4, ORANGE.base);
  drips(sheet, [[-18, 24, 10], [6, 12, 20]], ORANGE.base, ORANGE.dark);
  // A stencil, in one coat of white: the bike first, standing on its back wheel.
  for (const [cx, cy] of [[-18, 16], [18, -10]]) {
    for (let step = 0; step < 90; step++)
      for (const radius of [9, 11]) sheet.put(cx + Math.cos(step / 14.3) * radius, cy + Math.sin(step / 14.3) * radius, CREAM);
    rect(sheet, cx - 2, cy - 2, 4, 4, CREAM);
  }
  sheet.limb([[-18, 16], [-2, 8]], CREAM, 4);
  sheet.poly([[-8, 12], [-6, 0], [8, -6], [8, 6], [0, 12]], CREAM);
  sheet.limb([[18, -10], [8, -26]], CREAM, 4);
  sheet.limb([[-20, 2], [-6, 0], [10, -14]], CREAM, 6);
  sheet.limb([[4, -26], [12, -30]], CREAM, 2);
  // The rider, leaning back.
  sheet.limb([[0, 12], [2, 0], [-16, -2]], CREAM, 6);
  sheet.limb([[-18, -2], [-22, -20]], CREAM, 12);
  sheet.limb([[-20, -20], [-6, -16], [8, -26]], CREAM, 4);
  disc(sheet, -20, -28, 10, CREAM);
  rect(sheet, -18, -30, 10, 4, INK);
  sheet.limb([[-16, -2], [-30, 0]], CREAM, 2);
}

// "Coda", in one go with a fat marker.
const CODA = [
  [[-26, -12], [-34, -14], [-42, -4], [-42, 6], [-34, 12], [-24, 8]],
  [[-24, 8], [-16, 0], [-10, 2], [-8, 8], [-14, 12], [-20, 8], [-16, 0]],
  [[8, -18], [8, 12]],
  [[8, 2], [0, 0], [-4, 6], [0, 12], [8, 10]],
  [[24, 2], [18, 0], [14, 6], [18, 12], [26, 8], [26, 0], [28, 12], [36, 8]],
];

function drawCodaTag(sheet) {
  for (const stroke of CODA) {
    sheet.line(stroke.map(([x, y]) => [x - 2, y + 2]), NAVY, 4);
    sheet.line(stroke, AQUA.base, 4);
  }
  sheet.line([[-40, 20], [-10, 18], [34, 20]], AQUA.base);
  // His paw print.
  disc(sheet, 42, -8, 6, AQUA.base);
  for (const [x, y] of [[34, -18], [40, -22], [46, -20]]) rect(sheet, x, y, 4, 4, AQUA.base);
}

/** Paints `art` onto a sheet, then draws it. */
const painted = (art) => ({
  bounds: PIECE_BOUNDS,
  draw: (tools) => {
    const sheet = cellSheet();
    art(sheet);
    sheet.flush(tools);
  },
});

/** The pieces, by prop type: the bounds of each and how to draw it. */
export const GRAFFITI_PIECES = {
  "graffiti-hjul": painted(drawHjul),
  "graffiti-kbh": painted(drawKbh),
  "graffiti-apple": painted(drawFlyingApple),
  "graffiti-wheelie": painted(drawWheelie),
  "graffiti-coda": painted(drawCodaTag),
};
