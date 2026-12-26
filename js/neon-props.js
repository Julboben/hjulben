// @ts-check
// Neon signs for a city's walls: a wheel, an apple and one that says BAR. By
// day the tubes are pale glass on a dark board; after dark they light up, and
// light the wall round them in their own colour.
//
// Drawn on a 2-unit art grid in local coordinates round the sign's middle. The
// lit tubes are a picture of their own, drawn in the glow pass: a bright core,
// and a halo laid over the board.

import { cellSheet } from "./cell-sheet.js";
import { snap } from "./drawing-tools.js";

const BOARD = { base: "#26312f", edge: "#4a524d", shade: "#1d2826" };
// Each colour of tube: switched off, its glow, and its core.
const TUBES = {
  red: ["#8f5a54", "#ff6a5c", "#ffd0c2"],
  green: ["#5c7d68", "#5fdc8a", "#d4ffdc"],
  white: ["#a9a68f", "#fff3be", "#fffdf4"],
  aqua: ["#5f8a90", "#58d3e0", "#d9ffff"],
  yellow: ["#95835a", "#ffc95a", "#fff3be"],
  steel: ["#78858f", "#8794a0", "#8794a0"],
  slate: ["#33424f", "#33424f", "#3a4b5a"],
  pink: ["#8e6079", "#ff6fb5", "#ffd9ea"],
};

const turn = Math.PI * 2;
/** @returns {[number, number][]} */
const ring = (radius, steps) => Array.from({ length: steps + 1 }, (_, i) => [Math.cos((i / steps) * turn) * radius, Math.sin((i / steps) * turn) * radius]);
/** @returns {[number, number][]} */
const spoke = (index) => {
  const angle = (index * turn) / 6 + 0.26;
  return [[Math.cos(angle) * 5, Math.sin(angle) * 5], [Math.cos(angle) * 16, Math.sin(angle) * 16]];
};

/** @typedef {[number, number]} Point */
/** @typedef {[keyof typeof TUBES, Point[]]} Tube */

/** @returns {Tube} */
const tube = (/** @type {keyof typeof TUBES} */ color, /** @type {Point[]} */ points) => [color, points];

/**
 * Strokes on a 4 by 6 grid, for lettering bent from tubes.
 * @type {Record<string, [number, number][][]>}
 */
const LETTERS = {
  A: [[[0, 6], [0, 2], [2, 0], [4, 2], [4, 6]], [[0, 4], [4, 4]]], B: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]], [[3, 3], [4, 4], [4, 5], [3, 6], [0, 6]]],
  C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]], E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]], F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]], J: [[[4, 0], [4, 5], [3, 6], [1, 6], [0, 5]]], K: [[[0, 0], [0, 6]], [[4, 0], [0, 3], [4, 6]]],
  D: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 1], [3, 0], [0, 0]]], I: [[[2, 0], [2, 6]]], M: [[[0, 6], [0, 0], [2, 3], [4, 0], [4, 6]]], O: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]], V: [[[0, 0], [2, 6], [4, 0]]],
  L: [[[0, 0], [0, 6], [4, 6]]], N: [[[0, 6], [0, 0], [4, 6], [4, 0]]], R: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]], [[2, 3], [4, 6]]],
  S: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]], T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]], U: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]],
};

/** `text` in tubes, its letters `size` times the grid, bent into an arch by `bend`. */
const word = (/** @type {string} */ text, /** @type {keyof typeof TUBES} */ color, /** @type {number} */ size, dx = 0, dy = 0, bend = 0) => {
  const step = size * 5.6, from = -(text.length * step - size * 1.6) / 2;
  return [...text].flatMap((letter, i) => LETTERS[letter].map((line) => tube(color, line.map(([x, y]) => {
    const across = from + i * step + x * size;
    return [across + dx, (y - 3) * size + dy + bend * across * across];
  }))));
};

/** A bulb at each point, in the colours by turns. */
const dots = (/** @type {Point[]} */ points, /** @type {(keyof typeof TUBES)[]} */ colors) =>
  points.map(([x, y], i) => tube(colors[i % colors.length], [[x, y], [x + 2, y]]));

/** Level tubes filling a pane, from `left` to `right`. */
const pane = (/** @type {keyof typeof TUBES} */ color, /** @type {number} */ left, /** @type {number} */ right) =>
  Array.from({ length: 11 }, (_, i) => tube(color, [[left, -11 + i * 2], [right, -11 + i * 2]]));

/** A light's reflection in water: broken streaks that narrow with the depth. */
const shimmer = (/** @type {keyof typeof TUBES} */ color, /** @type {number} */ width, /** @type {number} */ height, /** @type {number} */ seed) => ({
  bounds: /** @type {[number, number, number, number]} */ ([-width, 0, width, height]), light: [1, 1, 1], glow: "#000", reach: 1, bare: true, soft: true,
  tubes: Array.from({ length: Math.floor(height / 8) }, (_, i) => {
    const length = Math.abs(Math.sin(i * 12.9 + seed) * 43758.5) % 1, drift = Math.abs(Math.sin(i * 7.7 + seed) * 9631.3) % 1;
    const half = width * (0.25 + 0.55 * length) * (1 - ((i * 8) / height) * 0.6), middle = (drift - 0.5) * width * 0.5;
    return tube(color, [[middle - half, i * 8 + 2], [middle + half, i * 8 + 2]]);
  }),
});

/**
 * Each sign: its board, from its middle, the colour it throws on the wall, also
 * as CSS, and how far, and its tubes, each a colour and the points it runs through.
 * A `bare` sign has no board, a `small` one throws no light, a `plain` one has no halo
 * and a `soft` one is only light, as mirrored in water.
 * @type {Record<string, { bounds: [number, number, number, number], light: number[], glow: string, reach: number, tubes: Tube[], bare?: boolean, small?: boolean, soft?: boolean, plain?: boolean }>}
 */
export const NEON_SIGNS = {
  "neon-hen": { bounds: [-86, -62, 90, 62], light: [255, 201, 90], glow: "#ffc95a", reach: 260, bare: true, tubes: [
    ["white", [[-64, -34], [-54, -14], [-34, -4], [-12, -8], [4, -22], [12, -42], [22, -50], [34, -48], [40, -38], [38, -26], [44, -6], [38, 16], [20, 30], [-8, 34], [-34, 28], [-52, 12], [-62, -10], [-64, -34]]],
    ["red", [[14, -50], [14, -58], [20, -54], [24, -60], [28, -54], [34, -58], [34, -50]]], ["yellow", [[40, -40], [50, -36], [40, -32]]], ["red", [[40, -28], [44, -20], [38, -18]]],
    ["aqua", [[28, -42], [30, -42]]], ["yellow", [[-30, 4], [-14, 14], [6, 12], [18, 0]]], ["yellow", [[-22, 12], [-10, 20], [6, 18]]],
    ["yellow", [[0, 34], [0, 50], [-6, 54]]], ["yellow", [[0, 50], [8, 54]]], ["yellow", [[14, 32], [14, 50], [8, 54]]], ["yellow", [[14, 50], [22, 54]]],
    ...[[-46, 46], [-68, 50]].map(([x, y]) => tube("white", ring(7, 14).map(([a, b]) => [a * 0.8 + x, b * 1.1 + y]))) ] },
  "neon-hjulben": { bounds: [-134, -30, 134, 30], light: [255, 92, 84], glow: "#ff6a5c", reach: 260, bare: true, tubes: [...word("HJULBEN", "red", 6), ["yellow", [[-120, 26], [118, 26]]]] },
  "neon-cup": { bounds: [-46, -56, 50, 40], light: [112, 214, 232], glow: "#58d3e0", reach: 220, bare: true, tubes: [
    ["aqua", [[-34, -8], [26, -8], [20, 20], [10, 28], [-18, 28], [-28, 20], [-34, -8]]], ["aqua", [[26, -4], [40, -4], [42, 8], [34, 16], [22, 16]]], ["yellow", [[-42, 34], [38, 34]]],
    ...[-18, -4, 10].map((x) => tube("pink", [[x, -16], [x - 5, -24], [x + 5, -34], [x, -44], [x + 4, -50]])) ] },
  "neon-fish": { bounds: [-60, -30, 60, 30], light: [95, 220, 138], glow: "#5fdc8a", reach: 200, bare: true, tubes: [
    ["green", [[-50, -20], [-30, 0], [-50, 20], [-46, 0], [-50, -20]]], ["green", [[-30, 0], [-10, -18], [16, -20], [38, -10], [48, 2], [36, 12], [14, 20], [-10, 16], [-30, 0]]], ["yellow", [[30, -4], [32, -4]]], ["aqua", [[14, -14], [8, 0], [14, 14]]], ["aqua", [[-2, -10], [-8, 0], [-2, 10]]] ] },
  "neon-teater": { bounds: [-80, -26, 80, 26], light: [238, 110, 190], glow: "#ff6fb5", reach: 200, bare: true, tubes: [...word("TEATER", "pink", 4), ...dots(Array.from({ length: 13 }, (_, i) => [-74 + i * 12, -22]), ["yellow", "white"]), ...dots(Array.from({ length: 13 }, (_, i) => [-74 + i * 12, 20]), ["white", "yellow"])] },
  "neon-rutsche": { bounds: [-196, -60, 196, 40], light: [255, 92, 84], glow: "#ff6a5c", reach: 260, tubes: word("RUTSCHEBANEN", "red", 5, 0, -26, 0.0011), bare: true },
  "neon-torvehal": { bounds: [-104, -22, 104, 22], light: [95, 220, 138], glow: "#5fdc8a", reach: 200, bare: true, tubes: [...word("TORVEHAL", "green", 4), ["yellow", [[-96, 18], [92, 18]]]] },
  "neon-kaffe": { bounds: [-62, -18, 62, 18], light: [255, 201, 90], glow: "#ffc95a", reach: 160, bare: true, tubes: word("KAFFE", "yellow", 4) },
  "neon-metro": { bounds: [-20, -20, 20, 20], light: [255, 92, 84], glow: "#ff6a5c", reach: 110, tubes: word("M", "red", 5, 0, 0) },
  "neon-ring": { bounds: [-4, -4, 4, 4], light: [112, 214, 232], glow: "#58d3e0", reach: 60, bare: true, small: true, tubes: [["aqua", [[-2, 0], [0, 0]]], ["aqua", [[-2, -2], [0, -2]]]] },
  "neon-bulbs": { bounds: [-4, -4, 4, 4], light: [255, 226, 150], glow: "#ffc95a", reach: 46, bare: true, small: true, tubes: [["yellow", [[-2, 0], [0, 0]]], ["yellow", [[-2, -2], [0, -2]]]] },
  "neon-ferris": { bounds: [-150, -150, 150, 150], light: [255, 201, 90], glow: "#ffc95a", reach: 280, bare: true, tubes: [
    ...dots(ring(144, 48), ["yellow", "red", "white"]), ["aqua", ring(120, 90)], ...Array.from({ length: 12 }, (_, i) => tube("aqua", [19, 114].map((radius) => [Math.cos((i * turn) / 12) * radius, Math.sin((i * turn) / 12) * radius]))), ["yellow", ring(14, 20)] ] },
  "neon-count": { bounds: [-14, -84, 14, 0], light: [255, 92, 84], glow: "#ff6a5c", reach: 70, small: true, tubes: [["red", [[-8, -66], [6, -66]]], ["red", [[-8, -62], [6, -62]]], ["aqua", [[-8, -46], [6, -46]]], ["aqua", [[-8, -42], [6, -42]]], ["white", [[-6, -24], [4, -24]]]] },
  "neon-pane": { bounds: [-14, -12, 14, 14], light: [255, 226, 150], glow: "#ffc95a", reach: 40, bare: true, small: true, tubes: pane("yellow", -12, 10) },
  "neon-alu": { bounds: [-20, -12, 20, 14], light: [120, 135, 160], glow: "#8794a0", reach: 60, bare: true, small: true, plain: true, tubes: pane("steel", -18, 16) },
  "neon-dark": { bounds: [-14, -12, 14, 14], light: [90, 110, 140], glow: "#33424f", reach: 40, bare: true, small: true, plain: true, tubes: pane("slate", -12, 10) },
  "swan-neck": { bounds: [-10, -70, 60, 6], light: [255, 255, 255], glow: "#fff", reach: 1, bare: true, small: true, tubes: [
    ...[[4, 24, 2], [6, 24, -4], [8, 24, -10], [10, 24, -16], [10, 22, -22], [8, 20, -28], [6, 18, -34], [4, 16, -40], [4, 14, -44], [6, 34, -48], [6, 34, -52], [8, 32, -56], [10, 28, -60]].flatMap(([a, b, y]) => [0, 2, 4].map((d) => tube("white", [[a, y - d], [b, y - d]]))),
    ["red", [[34, -48], [46, -48]]], ["red", [[34, -50], [44, -50]]], ["red", [[34, -52], [40, -52]]] ] },
  "shimmer-white": shimmer("white", 44, 110, 1),
  "shimmer-red": shimmer("red", 110, 110, 2),
  "shimmer-aqua": shimmer("aqua", 36, 110, 3),
  "shimmer-green": shimmer("green", 46, 100, 4),
  "shimmer-pink": shimmer("pink", 70, 100, 5),
  "shimmer-yellow": shimmer("yellow", 22, 90, 6),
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
  const { bounds: [left, top, right, bottom], tubes, bare, soft } = NEON_SIGNS[type];
  if (soft) return;
  if (!bare) {
    for (let y = top; y < bottom; y += 2)
      for (let x = left; x < right; x += 2) {
        const across = Math.min(x - left, right - 2 - x);
        const down = Math.min(y - top, bottom - 2 - y);
        if (across + down < 4) continue;
        sheet.put(x, y, down === 0 || (across === 0 && x > 0) ? BOARD.edge : across === 0 ? BOARD.shade : BOARD.base);
      }
  }
  for (const [color, points] of tubes) runTube(sheet, points, TUBES[color][0]);
  sheet.flush(tools);
}

/** The lit tubes' cores. */
export function drawNeonTubes(tools, type) {
  const sheet = cellSheet();
  for (const [color, points] of NEON_SIGNS[type].tubes) runTube(sheet, points, TUBES[color][NEON_SIGNS[type].soft ? 1 : 2]);
  sheet.flush(tools);
}

/** The glow round the lit tubes, to lay half through over the board. */
export function drawNeonHalo(tools, type) {
  const sheet = cellSheet();
  for (const [color, points] of NEON_SIGNS[type].tubes)
    for (const dx of [-2, 0, 2]) for (const dy of [-2, 0, 2]) runTube(sheet, points, TUBES[color][1], dx, dy);
  sheet.flush(tools);
}
