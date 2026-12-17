// @ts-check
// Neon signs for a city's walls: a wheel, an apple and one that says BAR. By
// day the tubes are pale glass on a dark board; after dark they light up, and
// light the wall round them in their own colour.
//
// Drawn on a 2-unit art grid in local coordinates round the sign's middle. The
// lit tubes are a picture of their own, drawn in the glow pass: a bright core,
// and a halo laid over the board.

import { cellSheet } from "./cell-sheet.js";

const BOARD = { base: "#26312f", edge: "#4a524d", shade: "#1d2826" };
// Each colour of tube: switched off, its glow, and its core.
const TUBES = {
  red: ["#8f5a54", "#ff6a5c", "#ffd0c2"],
  green: ["#5c7d68", "#5fdc8a", "#d4ffdc"],
  white: ["#a9a68f", "#fff3be", "#fffdf4"],
  aqua: ["#5f8a90", "#58d3e0", "#d9ffff"],
  yellow: ["#95835a", "#ffc95a", "#fff3be"],
  pink: ["#8e6079", "#ff6fb5", "#ffd9ea"],
};

const snap = (value) => Math.round(value / 2) * 2;
const turn = Math.PI * 2;
/** @returns {[number, number][]} */
const ring = (radius, steps) => Array.from({ length: steps + 1 }, (_, i) => [Math.cos((i / steps) * turn) * radius, Math.sin((i / steps) * turn) * radius]);
/** @returns {[number, number][]} */
const spoke = (index) => {
  const angle = (index * turn) / 6 + 0.26;
  return [[Math.cos(angle) * 5, Math.sin(angle) * 5], [Math.cos(angle) * 16, Math.sin(angle) * 16]];
};

/**
 * Each sign: its board, from its middle, the colour it throws on the wall, also
 * as CSS, and how far, and its tubes, each a colour and the points it runs through.
 * @type {Record<string, { bounds: [number, number, number, number], light: number[], glow: string, reach: number, tubes: [keyof typeof TUBES, [number, number][]][] }>}
 */
export const NEON_SIGNS = {
  "neon-wheel": {
    bounds: [-32, -32, 32, 32], light: [112, 214, 232], glow: "#58d3e0", reach: 130,
    tubes: [["aqua", ring(26, 40)], ["yellow", ring(19, 32)], ...[0, 1, 2, 3, 4, 5].map((index) => /** @type {["aqua", [number, number][]]} */ (["aqua", spoke(index)])), ["yellow", ring(4, 12)]],
  },
  "neon-apple": {
    bounds: [-24, -30, 24, 28], light: [255, 92, 84], glow: "#ff6a5c", reach: 120,
    tubes: [
      ["red", [[-2, -10], [-8, -14], [-14, -13], [-19, -7], [-20, 1], [-17, 11], [-11, 19], [-5, 20], [0, 18], [5, 20], [11, 19], [17, 11], [20, 1], [19, -7], [14, -13], [8, -14], [2, -10]]],
      ["green", [[0, -14], [1, -20], [4, -25]]],
      ["green", [[4, -20], [9, -26], [17, -26], [14, -20], [6, -18]]],
      ["white", [[-13, -3], [-11, -7]]],
    ],
  },
  "neon-bar": {
    bounds: [-44, -20, 44, 22], light: [238, 110, 190], glow: "#ff6fb5", reach: 130,
    tubes: [
      ["pink", [[-34, 12], [-34, -12], [-24, -12], [-20, -8], [-20, -4], [-24, 0], [-34, 0]]],
      ["pink", [[-24, 0], [-20, 3], [-20, 9], [-24, 12], [-34, 12]]],
      ["pink", [[-12, 12], [-12, -4], [-6, -12], [-4, -12], [2, -4], [2, 12]]],
      ["pink", [[-10, 2], [0, 2]]],
      ["pink", [[10, 12], [10, -12], [20, -12], [24, -8], [24, -4], [20, 0], [10, 0]]],
      ["pink", [[17, 2], [24, 12]]],
      ["yellow", [[-38, 18], [38, 18]]],
    ],
  },
};
/** How high over the ground a sign's middle is without a y of its own. */
export const NEON_HEIGHT = 130;

const runTube = (sheet, points, color, dx = 0, dy = 0) => sheet.line(points.map(([x, y]) => [snap(x) + dx, snap(y) + dy]), color);

/** A sign with its tubes switched off, on a board with its corners cut. */
export function drawNeonSign(tools, type) {
  const sheet = cellSheet();
  const { bounds: [left, top, right, bottom], tubes } = NEON_SIGNS[type];
  for (let y = top; y < bottom; y += 2)
    for (let x = left; x < right; x += 2) {
      const across = Math.min(x - left, right - 2 - x);
      const down = Math.min(y - top, bottom - 2 - y);
      if (across + down < 4) continue;
      sheet.put(x, y, down === 0 || (across === 0 && x > 0) ? BOARD.edge : across === 0 ? BOARD.shade : BOARD.base);
    }
  for (const [color, points] of tubes) runTube(sheet, points, TUBES[color][0]);
  sheet.flush(tools);
}

/** The lit tubes' cores. */
export function drawNeonTubes(tools, type) {
  const sheet = cellSheet();
  for (const [color, points] of NEON_SIGNS[type].tubes) runTube(sheet, points, TUBES[color][2]);
  sheet.flush(tools);
}

/** The glow round the lit tubes, to lay half through over the board. */
export function drawNeonHalo(tools, type) {
  const sheet = cellSheet();
  for (const [color, points] of NEON_SIGNS[type].tubes)
    for (const dx of [-2, 0, 2]) for (const dy of [-2, 0, 2]) runTube(sheet, points, TUBES[color][1], dx, dy);
  sheet.flush(tools);
}
