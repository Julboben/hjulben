// @ts-check
// Street furniture for squares, quays and balconies: a wrought-iron railing in
// panels to stand side by side, town bicycles parked in a row, and a stone
// fountain with its water running.
//
// Drawn on a 2-unit art grid in local coordinates, standing on y = 0 and lit
// from the right.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";

export const IRON = { shade: "#1b2523", base: "#2a3633", light: "#51625c" };
const STONE = { deep: "#6f6d65", shade: "#8d8a80", base: "#aeaa9e", light: "#cdc9bc", tip: "#e2dfd3" };
const WATER = { deep: "#3f7486", base: "#5f9fb0", light: "#a5d3dc", foam: "#eef8f6" };
const TYRE = { shade: "#20282a", base: "#38424a", spoke: "#7f8b8c" };
const CHROME = "#b9c2bd";
const LEATHER = { base: "#6b4a30", light: "#94683f" };
const WICKER = { shade: "#8a6236", base: "#b98a4e", light: "#d9b274" };

const snap = (value) => Math.round(value / 2) * 2;

// ---------------------------------------------------------------- railing

/** How long a panel is, from the middle of one post to the middle of the next: panels this far apart share a post. */
export const RAILING_LENGTH = 64;
export const RAILING_BOUNDS = [-34, -40, 34, 2];

/** A panel of iron railing, 36 tall with a post at either end and a ring over each pair of bars. */
export function drawRailing(tools) {
  const sheet = cellSheet();
  const column = (x, top, bottom, width) => {
    for (let y = top; y < bottom; y += 2)
      for (let u = 0; u < width; u += 2) sheet.put(x + u, y, u === width - 2 && width > 2 ? IRON.light : IRON.base);
  };
  for (let x = -24; x <= 24; x += 8) column(x - 1, -26, -2, 2);
  for (let x = -28; x < 32; x += 8)
    for (const [dx, dy] of [[-2, -30], [0, -30], [-4, -28], [2, -28]]) sheet.put(x + dx, dy, IRON.base);
  for (let x = -32; x < 32; x += 2) {
    sheet.put(x, -34, IRON.light);
    sheet.put(x, -32, IRON.base);
    sheet.put(x, -26, IRON.base);
    sheet.put(x, -4, IRON.base);
  }
  for (const x of [-34, 30]) {
    column(x, -36, 2, 4);
    sheet.put(x, -38, IRON.base);
    sheet.put(x + 2, -38, IRON.light);
  }
  sheet.flush(tools);
}

// ---------------------------------------------------------------- bicycles

/** Where the outer wheels of the row touch the ground. */
export const BICYCLES_ENDS = [-50, 50];
export const BICYCLES_BOUNDS = [-64, -38, 64, 0];
/** A wheel's radius, and how high its hub is: a little more, so the ground's outline doesn't hide the tyre. */
const WHEEL = 9;
const HUB = 11;
/** The colours a frame may be painted. */
const PAINTS = [
  { shade: "#7d2a24", base: "#b8433a", light: "#dd6f5c" },
  { shade: "#22403f", base: "#3b6d69", light: "#66a29a" },
  { shade: "#1c2322", base: "#39423f", light: "#667470" },
  { shade: "#9a7430", base: "#d8ab4c", light: "#f3d489" },
  { shade: "#8d9a94", base: "#c3cdc6", light: "#eef1ea" },
];
/** How each row stands, from the back: each bicycle's rear wheel, the way it faces, its colour and whether it has a basket. */
/** @type {[number, number, number, boolean][][]} */
const ROWS = [
  [[-50, 1, 1, false], [50, -1, 0, true], [-14, 1, 2, true]],
  [[-20, -1, 3, true], [20, 1, 2, false], [16, -1, 4, false]],
  [[-50, 1, 4, true], [20, 1, 0, false], [-14, 1, 1, true]],
  [[-20, -1, 2, false], [50, -1, 1, true], [16, -1, 3, false]],
];

/** Which way of standing the bicycles at x are in. */
export const bicyclesRow = (x) => Math.floor(desertNoise(snap(x), 97) * ROWS.length);
export const BICYCLES_ROW_COUNT = ROWS.length;

/** A town bicycle, its rear wheel at `x`, facing `dir` (1 right, -1 left), 48 long and 36 tall. */
function drawBicycle(sheet, [x, dir, color, basket]) {
  const paint = PAINTS[color];
  const at = (across) => x + across * dir;
  const line = (points, tone, width = 2) => sheet.line(points.map(([u, y]) => [at(u) - (dir < 0 ? 2 : 0), y]), tone, width);
  for (const hub of [0, 30]) {
    const cx = at(hub);
    for (let y = -22; y < 0; y += 2)
      for (let u = -12; u < 12; u += 2) {
        const dx = u + 1, dy = y + 1 + HUB;
        const r = Math.hypot(dx, dy);
        if (r > WHEEL + 0.6) continue;
        if (r > WHEEL - 1.6) sheet.put(cx + u, y, dx - dy > 4 ? TYRE.base : TYRE.shade);
        else if (r < 2) sheet.put(cx + u, y, CHROME);
        else if (Math.abs(dx) === Math.abs(dy)) sheet.put(cx + u, y, TYRE.spoke);
      }
  }
  // The stays, the step-through frame and the fork.
  line([[0, -12], [8, -24]], paint.shade);
  line([[0, -12], [12, -10]], paint.shade);
  line([[8, -26], [12, -10]], paint.base);
  line([[12, -10], [25, -26]], paint.light);
  line([[11, -16], [24, -28]], paint.base);
  line([[25, -30], [30, -12]], paint.base);
  // Mudguards, the chain case and a pedal.
  for (const [hub, from, to] of [[0, -8, 6], [30, -4, 8]])
    for (let u = from; u <= to; u += 2) sheet.put(at(hub + u) - (dir < 0 ? 2 : 0), snap(-HUB - Math.sqrt(121 - u * u)), paint.base);
  line([[2, -10], [12, -10]], TYRE.base);
  line([[12, -8], [15, -6]], CHROME);
  // The saddle on its post, and the handlebar swept back.
  line([[8, -30], [8, -26]], CHROME);
  line([[3, -32], [12, -32]], LEATHER.light);
  line([[3, -30], [9, -30]], LEATHER.base);
  line([[25, -34], [25, -30]], CHROME);
  line([[18, -34], [25, -36]], CHROME);
  line([[16, -34], [18, -34]], TYRE.shade);
  if (!basket) return;
  for (let y = -32; y < -22; y += 2)
    for (let u = 28; u < 40 - (y > -26 ? 2 : 0); u += 2)
      sheet.put(at(u) - (dir < 0 ? 2 : 0), y, y === -32 ? WICKER.light : (u + y) % 4 === 0 ? WICKER.shade : WICKER.base);
}

/** Three town bicycles parked in a row, standing as `row` (see bicyclesRow). */
export function drawBicycles(tools, row = 0) {
  const sheet = cellSheet();
  for (const bicycle of ROWS[row]) drawBicycle(sheet, bicycle);
  sheet.flush(tools);
}

// ---------------------------------------------------------------- fountain

/** How far the fountain's step reaches into the ground, so it stands on a slope. */
const STEP_DEPTH = 8;
export const FOUNTAIN_BOUNDS = [-64, -80, 64, STEP_DEPTH];
/** The basin's water, the upper bowl's rim, and how high the jet stands over it. */
export const FOUNTAIN = { pool: -30, poolHalf: 52, rim: -72, bowlHalf: 28, jet: 26 };

/** The fountain without its running water: a round basin on a step, and a bowl on a pillar in the middle. */
export function drawFountain(tools) {
  const sheet = cellSheet();
  // A row of stone `half` wide each side, rounding away from the light.
  const row = (y, half, tone = "") => {
    for (let x = -half; x < half; x += 2) {
      const across = (x + 1) / half;
      sheet.put(x, y, tone || (across > 0.72 ? STONE.light : across < -0.88 ? STONE.deep : across < -0.35 ? STONE.shade : STONE.base));
    }
  };
  // The far rim and the water in front of it.
  row(-36, 48, STONE.shade);
  for (let y = -34; y < -28; y += 2)
    for (let x = -FOUNTAIN.poolHalf; x < FOUNTAIN.poolHalf; x += 2) sheet.put(x, y, y === -34 ? WATER.deep : (x + y * 3) % 22 === 0 ? WATER.light : WATER.base);
  // The pillar, wider at its foot and its neck, and the bowl on it.
  for (let y = -64; y < -30; y += 2) row(y, y > -36 ? 12 : y > -40 ? 10 : y < -60 ? 10 : 6);
  for (const [y, half] of [[-66, 14], [-68, 22], [-70, 26], [-72, 28]]) row(y, half);
  for (let x = -28; x < 28; x += 2) sheet.put(x, -72, x > 14 ? STONE.tip : STONE.light);
  for (let x = -24; x < 24; x += 2) sheet.put(x, -74, WATER.base);
  // The basin's rim, its wall of dressed stones, and the step.
  for (let x = -60; x < 60; x += 2) {
    sheet.put(x, -28, x > 36 ? STONE.tip : STONE.light);
    sheet.put(x, -26, x < -36 ? STONE.shade : STONE.base);
  }
  for (let y = -24; y < -8; y += 2) row(y, 54);
  for (let x = -54; x < 54; x += 2) sheet.put(x, -24, STONE.deep);
  for (let x = -54; x < 54; x += 2) sheet.put(x, -16, x < -18 ? STONE.deep : STONE.shade);
  // The joints close up towards the sides, as the wall turns away.
  for (const [top, count, shift] of [[-22, 9, 0], [-14, 9, 0.5]])
    for (let i = 0; i < count; i++) {
      const x = snap(Math.sin((((i + shift) / count) * 2 - 1) * 1.45) * 54);
      for (let y = top; y < top + 6 && y < -8; y += 2) if (Math.abs(x) < 52) sheet.put(x, y, x < -18 ? STONE.deep : STONE.shade);
    }
  for (let y = -8; y < STEP_DEPTH; y += 2) row(y, 62);
  for (let x = -62; x < 62; x += 2) sheet.put(x, -8, x > 40 ? STONE.tip : STONE.light);
  sheet.flush(tools);
}

/**
 * The running water `time` seconds in, as [x, y, width, height, colour]: the
 * jet rising from the bowl, the two arcs it falls back in, the threads that
 * run off the bowl's rim, and the rings where they land.
 */
export function fountainWater(time, phase = 0) {
  const { pool, rim, bowlHalf, jet } = FOUNTAIN;
  /** @type {[number, number, number, number, string][]} */
  const cells = [];
  // Which of a falling thread's cells catch the light runs down it.
  const tone = (along, seed) => {
    const run = (((along - time * 70 + seed * 9 + phase * 40) % 20) + 20) % 20;
    return run < 5 ? WATER.foam : run < 12 ? WATER.light : WATER.base;
  };
  const height = jet + snap(Math.sin(time * 3.1) * 1.6);
  for (let up = 0; up < height; up += 2) cells.push([-2, rim - 4 - up, up < height * 0.7 ? 4 : 2, 2, tone(-up, 1)]);
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const along = (i + 0.5) / 9;
      const x = snap(side * along * 20), y = snap(rim - 4 - height * (1 - along * along));
      cells.push([side < 0 ? x - 2 : x, y, 2, i > 4 ? 4 : 2, tone(i * 5, 2)]);
    }
  for (const [x, width, seed] of [[-bowlHalf - 4, 4, 3], [-bowlHalf + 6, 2, 4], [-16, 2, 6], [14, 2, 7], [bowlHalf - 8, 2, 5], [bowlHalf, 4, 8]]) {
    for (let y = rim + (width > 2 ? 0 : 4); y < pool; y += 2) cells.push([x, y, width, 2, tone(y - rim, seed)]);
    const ring = snap(2 + ((time * 6 + seed) % 3) * 2);
    cells.push([x - ring, pool, ring * 2 + width, 2, WATER.light], [x - 2, pool - 2, width + 4, 2, WATER.foam]);
  }
  return cells;
}

export function drawFountainWater({ pixelRect }, time, phase) {
  for (const [x, y, width, height, color] of fountainWater(time, phase)) pixelRect(x, y, width, height, color, 2);
}
