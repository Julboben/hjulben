// @ts-check
// Washing hung out to dry: a clothesline between two wooden posts for a garden,
// and one on pulleys between the walls of a courtyard.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right. The
// posts stand on the ground at y = 0, and a wall line's pulleys are level with
// its anchor; propWallFit in prop-placement.js finds the walls. The washing blows about
// in a loop of WASHING_FRAMES, so prop-sprites.js can keep a sprite of each, and
// hangs still at time 0 and in still air.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";

const WOOD = { dark: "#66543f", base: "#856d4f", light: "#aa8a60", tip: "#c39664" };
const STEEL = { deep: "#3a403d", dark: "#4a524d", base: "#697872", mid: "#8b978c", light: "#aeb5a7" };
const LINEN = { dark: "#b5c0bb", base: "#e2e4d8", light: "#fffdf4" };
const CORD = { dark: "#c9c4b4", base: "#f4e9d1" };
const RED = { dark: "#a8322a", base: "#d63b2c", light: "#e8755b" };
const YELLOW = { dark: "#d9953a", base: "#f1b95d", light: "#ffe39a" };
const BLUE = { deep: "#2a4c68", dark: "#3b6a88", base: "#568f98", light: "#83b7c0" };
const INK = "#3a403d";

const snap = (value) => Math.round(value / 2) * 2;

// Cloth hanging in folds, shaded on the left and lit on the right.
const folds = (c) => (x, y, width) => {
  const across = x / width;
  if (across > 0.82) return c.light;
  return across < 0.12 || (x + (y > 14 ? 2 : 0)) % 12 < 2 ? c.dark : c.base;
};
// Whether a place is past the sleeves of a shirt, or in its neck.
const offShirt = (neck) => (x, y) => (y > 9 && (x < 6 || x >= 26)) || (y < neck && x >= 12 && x < 20);
const offSock = (x, y) => y < 14 && x >= 6;

/**
 * What can hang on a line: its size, the colour of each place in it, and
 * which places in that box it leaves open.
 * @type {Record<string, { width: number, height: number, color: (x: number, y: number, width: number) => string, open?: (x: number, y: number) => boolean }>}
 */
const GARMENTS = {
  sheet: { width: 44, height: 40, color: folds(LINEN) },
  towel: {
    width: 22, height: 32,
    color: (x, y, width) => {
      const c = y % 12 < 6 ? BLUE : LINEN;
      return x < 2 ? c.dark : x > width - 5 ? c.light : c.base;
    },
  },
  shirt: { width: 32, height: 30, open: offShirt(4), color: folds(RED) },
  // A racing jersey with a number one on its chest.
  jersey: {
    width: 32, height: 30, open: offShirt(2),
    color: (x, y, width) => {
      if ((x >= 14 && x < 18 && y >= 8 && y < 20) || (x === 12 && y === 10)) return INK;
      if (x >= 10 && x < 22 && y >= 6 && y < 22) return LINEN.light;
      return y > 24 ? RED.base : folds(YELLOW)(x, y, width);
    },
  },
  dungarees: {
    width: 22, height: 42,
    open: (x, y) => (y < 16 && (x < 4 || x >= 18)) || (y < 8 && x >= 8 && x < 14) || (y > 24 && x === 10),
    color: (x, y) => {
      if (y === 16 || (y >= 10 && y < 14 && x >= 8 && x < 14)) return BLUE.dark;
      return x < 4 ? BLUE.deep : x > 16 || x === 8 ? BLUE.light : BLUE.base;
    },
  },
  "red-sock": {
    width: 14, height: 22, open: offSock,
    color: (x, y) => (y < 4 || x >= 12 || (y >= 18 && x < 4) ? CORD.base : x < 2 ? RED.dark : RED.base),
  },
  "striped-sock": { width: 14, height: 22, open: offSock, color: (_, y) => (y % 8 < 4 ? YELLOW.base : BLUE.dark) },
};
// What came out of the machine together, in the order it was hung up.
const LOADS = [
  ["sheet", "shirt", "dungarees", "towel", "red-sock"],
  ["towel", "jersey", "striped-sock", "red-sock", "sheet", "shirt"],
];

/** The garden line: its posts `half` either side of the anchor and `height` tall. */
export const CLOTHESLINE = { half: 92, height: 62 };
/**
 * The wall line: how far either side of its anchor it looks for a wall, how
 * far it reaches where there is none, and how high over the ground it hangs
 * without a y of its own.
 */
export const WALL_LINE = { reach: 160, loose: 110, height: 120 };
/** How many sprites the washing blows about in, and how many seconds they take. */
export const WASHING_FRAMES = 12;
const LOOP = 2.4;
/** The furthest the wind leans the washing, in world units. */
export const WASHING_LEAN = 14;
const FLUTTER = 7;
const LONGEST = 42;
// Room for the line sagging and the longest garment under it.
const HANG = 60;

/** The frame the washing is in, or null while it hangs still. `phase` is a fixed 0…1. */
export const washingFrame = (time, wind, phase) =>
  time > 0 && wind > 0.05 ? Math.floor((time / LOOP + phase) * WASHING_FRAMES) % WASHING_FRAMES : null;
/** How far a `wind` of 0…1 blowing `downwind` (1 right, -1 left) leans the washing. */
export const washingLean = (wind, downwind) => snap(downwind * wind * wind * WASHING_LEAN);

/** The washing's bounds on a line from `left` to `right`, its ends at the heights `ends` and `height` up. */
export const washingBounds = (left, right, ends, height = 0) =>
  [snap(left) - 12, snap(Math.min(...ends)) - height - 8, snap(right) + 12, snap(Math.max(...ends)) + (height ? 8 : HANG)];

/** What hangs on a line `width` long, as [garment, middle] from its left end: as much as there is room for. */
export function washingOn(width, seed) {
  const first = desertNoise(seed, 91) < 0.5 ? 0 : 1;
  const basket = [...LOADS[first], ...LOADS[1 - first]];
  const hung = [];
  let used = 0;
  for (const name of basket) {
    const needs = GARMENTS[name].width + (hung.length ? 8 : 0);
    // Past what is too wide, something smaller may still fit.
    if (used + needs > width - 28) continue;
    hung.push(name);
    used += needs;
  }
  let x = (width - used) / 2;
  return hung.map((name) => {
    const middle = x + GARMENTS[name].width / 2;
    x += GARMENTS[name].width + 8;
    return /** @type {[string, number]} */ ([name, middle]);
  });
}

/**
 * The cord from `left` to `right`, sagging between its ends at the heights
 * `ends`, and the washing pegged to it, in `frame` of its blowing about (null
 * while it hangs still) and leant over by `lean`.
 */
function hangWashing(sheet, left, right, ends, seed, frame, wind, lean) {
  const width = right - left;
  const sag = Math.min(10, width * 0.04);
  const cordAt = (x) => {
    const along = Math.max(0, Math.min(1, (x - left) / width));
    return snap(ends[0] + (ends[1] - ends[0]) * along + sag * 4 * along * (1 - along));
  };
  for (let x = left; x < right; x += 2) sheet.put(x, cordAt(x + 1), x % 8 ? CORD.dark : CORD.base);
  washingOn(width, seed).forEach(([name, middle], index) => {
    const garment = GARMENTS[name];
    // Each swings in its own time, once or twice in the loop.
    const turn = frame === null ? 0 : (frame / WASHING_FRAMES) * Math.PI * 2;
    const swing = frame === null ? 0 : Math.sin(turn * (1 + (index % 2)) + index * 1.7) * (0.6 + wind * (FLUTTER - 1));
    const push = lean + swing;
    const from = snap(left + middle - garment.width / 2);
    for (let y = 0; y < garment.height; y += 2)
      for (let x = 0; x < garment.width; x += 2) {
        if (garment.open?.(x, y)) continue;
        const down = y / LONGEST;
        const ripple = frame === null ? 0 : Math.sin(turn * 2 + y * 0.18 + x * 0.12 + index) * down * wind * 3;
        const blownX = from + x + snap(push * down * (0.4 + 0.6 * down));
        const blownY = cordAt(from + x + 1) + 2 + y + snap(ripple) - snap(Math.abs(push) * down * 0.2);
        const color = garment.color(x, y, garment.width);
        sheet.put(blownX, blownY, color);
        // The next row covers this, but for where a ripple has pulled them apart.
        if (y + 2 < garment.height && !garment.open?.(x, y + 2)) sheet.put(blownX, blownY + 2, color);
      }
    // Pegs on its corners, or on the straps of the dungarees.
    const inset = name === "dungarees" ? 4 : 2;
    for (const peg of garment.width > 14 ? [inset, garment.width - inset - 2] : [inset]) {
      const y = cordAt(from + peg + 1);
      for (const [dy, color] of /** @type {[number, string][]} */ ([[-2, YELLOW.light], [0, WOOD.tip], [2, WOOD.tip]])) sheet.put(from + peg, y + dy, color);
    }
  });
}

/** A clothesline between two posts, each on the ground under it: `grounds` is the ground's height at the left one and the right one. */
export function drawClothesline(tools, grounds, seed, frame, wind, lean) {
  const sheet = cellSheet();
  const { half, height } = CLOTHESLINE;
  const ends = grounds.map((ground) => snap(ground) - height);
  [-half, half].forEach((x, index) => {
    const top = ends[index];
    for (let y = top - 4; y < top + height + 4; y += 2) {
      sheet.put(x - 2, y, WOOD.dark);
      sheet.put(x, y, WOOD.light);
    }
    for (let dx = -10; dx < 10; dx += 2) {
      sheet.put(x + dx, top, dx > 4 ? WOOD.tip : WOOD.base);
      sheet.put(x + dx, top + 2, WOOD.dark);
    }
  });
  hangWashing(sheet, -half, half, ends, seed, frame, wind, lean);
  sheet.flush(tools);
}

/** A line run over a pulley on the wall at `left` and another at `right`. */
export function drawWallLine(tools, left, right, seed, frame, wind, lean) {
  const sheet = cellSheet();
  const [from, to] = [snap(left), snap(right)];
  // The cord's way back, over the top of the pulleys.
  for (let x = from; x < to; x += 2) {
    const along = (x + 1 - from) / (to - from);
    sheet.put(x, snap(-4 + 8 * along * (1 - along)), STEEL.mid);
  }
  for (const [wall, out] of [[from, 1], [to, -1]]) {
    for (let y = -6; y < 6; y += 2) {
      sheet.put(out > 0 ? wall - 4 : wall, y, STEEL.dark);
      sheet.put(out > 0 ? wall - 2 : wall + 2, y, STEEL.mid);
    }
    for (let y = -4; y < 2; y += 2)
      for (let x = 0; x < 6; x += 2) sheet.put((out > 0 ? wall : wall - 6) + x, y, x === 2 && y === -2 ? STEEL.deep : x > 2 ? STEEL.light : STEEL.base);
  }
  hangWashing(sheet, from, to, [0, 0], seed, frame, wind, lean);
  sheet.flush(tools);
}
