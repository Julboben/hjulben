// @ts-check
// The saguaro, in two shapes picked by where it stands, and a young one: round
// ribbed stems lit from the right, with pale spines and flowers on top.
//
// Drawn on the 2-unit art grid. prop-sprites.js caches everything above the
// foot, which prop-art.js draws live so it seats on the slope.

import { desertNoise } from "./desert-props.js";
import { ART_PIXEL } from "./drawing-tools.js";

// Darkest to lightest, from a stem's shaded left to the sun on its right.
const SKIN = ["#2f5145", "#3d6452", "#4a7559", "#588460", "#6f9a66", "#96b678"];
const SPINE = { light: "#dfe0c0", dark: "#9db09a" };
const CORAL = { base: "#e8755b", dark: "#a8322a" };
const YELLOW = { base: "#f1b95d", dark: "#d9953a" };
const BUD = { base: "#d63b2c", tip: "#f1b95d" };
const HEART = "#ffe39a";

/** The stems' feet, drawn live, start at these heights; the ground there never rises above them. */
export const CACTUS_BODY_BOTTOM = -12;
export const SMALL_CACTUS_BOTTOM = -8;
/** Local bounds of the sprites, [left, top, right, bottom]. */
export const CACTUS_BOUNDS = [-34, -104, 34, CACTUS_BODY_BOTTOM];
export const SMALL_CACTUS_BOUNDS = [-10, -60, 18, SMALL_CACTUS_BOTTOM];
/** How far either side of the middle the stems reach. */
export const CACTUS_RADIUS = 10;
export const SMALL_CACTUS_RADIUS = 6;

/**
 * A cell's colour on a stem of `radius`: (u, v) is where it is on the rounded
 * stem, each -1…1, and `across` how far it is from the stem's middle line, the
 * same way, for the grooves between the ribs.
 */
function skinTone(u, v, across, radius) {
  const lit = u * 0.8 - v * 0.55;
  const tone = lit < -0.62 ? 0 : lit < -0.25 ? 1 : lit < 0.15 ? 2 : lit < 0.5 ? 3 : lit < 0.84 ? 4 : 5;
  const rib = ribAt(across, radius);
  const groove = rib > 0 && rib < radius - 1 && rib % 3 === 0;
  return SKIN[Math.max(0, groove ? tone - 1 : tone)];
}
const ribAt = (across, radius) => Math.floor((across * radius + radius) / 2);

/** The colour of the column of cells at `x` on an upright stem of `radius`. */
export function cactusStemColor(x, radius) {
  const across = (x + 1) / radius;
  return skinTone(across, 0, across, radius);
}

/** An upright stem's middle line, a point for every unit of its height. */
const upright = (from, to) => Array.from({ length: from - to + 1 }, (_, i) => [0, from - i]);

/** An arm's middle line: out from the trunk at (x0, y), round a corner of `radius` and up to (x, top). */
function armLine(x0, x, y, top, radius) {
  const dir = Math.sign(x - x0);
  const line = [];
  for (let px = x0; dir * (x - dir * radius - px) > 0; px += dir) line.push([px, y]);
  for (let t = 0; t <= 1; t += 1 / (radius * 2)) {
    const turn = (t * Math.PI) / 2;
    line.push([x - dir * radius * (1 - Math.sin(turn)), y - radius * (1 - Math.cos(turn))]);
  }
  for (let py = y - radius; py >= top; py--) line.push([x, py]);
  return line;
}

/** A ribbed stem of `radius` along `line`, rounded at its ends and cut off at `bottom`. `seed` scatters its spines. */
function drawStem({ pixelRect }, line, radius, seed, bottom = Infinity) {
  const xs = line.map(([x]) => x), ys = line.map(([, y]) => y);
  const last = line.length - 1;
  const lowest = Math.max(...ys);
  const even = (value) => Math.floor(value / ART_PIXEL) * ART_PIXEL;
  /** @type {[number, number][]} */
  const cells = [];
  const filled = new Set();
  for (let y = even(Math.min(...ys) - radius); y <= lowest + radius && y < bottom; y += 2)
    for (let x = even(Math.min(...xs) - radius); x <= Math.max(...xs) + radius; x += 2) {
      let nearest = Infinity, at = 0;
      for (let i = 0; i <= last; i++) {
        const dx = x + 1 - xs[i], dy = y + 1 - ys[i];
        const distance = dx * dx + dy * dy;
        if (distance < nearest) {
          nearest = distance;
          at = i;
        }
      }
      const out = Math.sqrt(nearest) / radius;
      if (out > 1) continue;
      // Which way the stem runs here.
      const from = Math.max(0, at - 2), to = Math.min(last, at + 2);
      const runX = xs[to] - xs[from], runY = ys[to] - ys[from];
      const length = Math.hypot(runX, runY) || 1;
      const u = (x + 1 - xs[at]) / radius, v = (y + 1 - ys[at]) / radius;
      const across = (v * runX - u * runY) / length;
      // Spines run up the ribs, no more than one in every stretch of them.
      const rib = ribAt(across, radius), stretch = Math.floor(at / 9);
      const spine = rib % 3 === 1 && out < 0.9 && at > 3 && at < last
        && desertNoise(rib * 3 + seed, stretch) < 0.72
        && Math.floor(at / 2) === Math.floor((stretch * 9 + desertNoise(rib + seed, stretch + 40) * 7) / 2);
      pixelRect(x, y, 2, 2, spine ? SPINE.light : skinTone(u, v, across, radius), 2);
      cells.push([x, y]);
      filled.add(`${x},${y}`);
    }
  // A few more stand out from the edges.
  for (const [x, y] of cells) {
    if (y > lowest - 6 || desertNoise(x + seed, y) >= 0.08) continue;
    if (!filled.has(`${x - 2},${y}`)) pixelRect(x - 2, y, 2, 2, SPINE.dark, 2);
    if (!filled.has(`${x + 2},${y}`)) pixelRect(x + 2, y, 2, 2, SPINE.light, 2);
  }
}

/** A flower open on top of a stem, its heart at (x, y). */
function drawBloom({ pixelRect }, x, y, petal) {
  pixelRect(x - 2, y + 2, 4, 2, petal.dark, 2);
  pixelRect(x - 4, y - 2, 2, 4, petal.base, 2);
  pixelRect(x + 2, y - 2, 2, 4, petal.base, 2);
  pixelRect(x - 2, y, 4, 2, petal.base, 2);
  pixelRect(x - 2, y - 2, 4, 2, HEART, 2);
}

function drawBud({ pixelRect }, x, y) {
  pixelRect(x, y, 2, 4, BUD.base, 2);
  pixelRect(x, y - 2, 2, 2, BUD.tip, 2);
}

// Arms first, so the trunk covers their inner ends.
const SAGUAROS = [
  (tools) => {
    drawStem(tools, armLine(-4, -23, -40, -64, 9), 5, 3);
    drawStem(tools, armLine(4, 24, -50, -78, 10), 6, 8);
    drawStem(tools, upright(0, -86), CACTUS_RADIUS, 1, CACTUS_BODY_BOTTOM);
    drawBloom(tools, 0, -100, CORAL);
    drawBloom(tools, 24, -88, YELLOW);
  },
  // Its taller arm on the shaded side, and more buds than flowers.
  (tools) => {
    drawStem(tools, armLine(-4, -24, -54, -76, 10), 6, 5);
    drawStem(tools, armLine(4, 23, -34, -54, 9), 5, 2);
    drawStem(tools, upright(0, -88), CACTUS_RADIUS, 6, CACTUS_BODY_BOTTOM);
    drawBloom(tools, -24, -86, CORAL);
    for (const [x, y] of [[-6, -98], [0, -102], [6, -98], [24, -62]]) drawBud(tools, x, y);
  },
];

/** Which shape a saguaro standing at `x` has. */
export const cactusKind = (x) => Math.floor(desertNoise(x, 77) * SAGUAROS.length);

/** A saguaro above its foot, about 60 wide and 100 tall, in shape `kind` (see cactusKind). */
export const drawCactus = (tools, kind) => SAGUAROS[kind](tools);

/** A young saguaro above its foot, with its first arm. */
export function drawSmallCactus(tools) {
  drawStem(tools, armLine(2, 11, -22, -30, 5), 3.4, 4);
  drawStem(tools, upright(0, -46), SMALL_CACTUS_RADIUS, 7, SMALL_CACTUS_BOTTOM);
  drawBloom(tools, 0, -56, YELLOW);
}
