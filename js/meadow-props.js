// @ts-check
// Low plants for a mountainside below the snow: a patch of heather, and a
// tuft of alpine flowers, edelweiss, blue gentian and globeflowers.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right. Every
// stem stands on the ground under it, which propWallFit in prop-placement.js samples.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";

const HEATHER = ["#6b3f63", "#8f5580", "#b5749f", "#d8a0c0"];
const TWIG = { dark: "#3f4a38", base: "#55603f", leaf: "#66713f" };
const STEM = ["#3d6452", "#4f7550", "#6b8f57"];
const EDELWEISS = { shade: "#b5c0bb", base: "#e2e4d8", light: "#fffdf4", eye: "#f1b95d" };
const GENTIAN = { deep: "#22386f", dark: "#2f4f9c", base: "#4b73c9", light: "#7d9fe6" };
const GLOBE = { dark: "#d9953a", base: "#f1b95d", light: "#ffe39a" };

const snap = (value) => Math.round(value / 2) * 2;

/** How far either side of the anchor the plants spread, and the most the ground may rise or fall under them. */
export const MEADOW_HALF = 40;
export const MEADOW_SLOPE = 48;
/** The bounds of either plant, with room for a slope. */
export const MEADOW_BOUNDS = [-MEADOW_HALF, -MEADOW_SLOPE - 32, MEADOW_HALF, MEADOW_SLOPE + 4];

function drawHeather(sheet, groundAt, seed) {
  for (let i = 0; i < 34; i++) {
    const noise = (n) => desertNoise(i, seed + n);
    const x = snap(-32 + i * 1.88 + (noise(0) - 0.5) * 4);
    const ground = groundAt(x);
    if (ground === null) continue;
    const height = snap(6 + Math.sqrt(1 - (x / 36) ** 2) * 12 * (0.7 + noise(2) * 0.5));
    const lean = (noise(5) - 0.5) * 5 + x * 0.1;
    for (let up = -2; up <= height; up += 2) {
      const along = up / height;
      const bright = desertNoise(i * 3 + up, seed + 9) > 0.5 ? 1 : 0;
      const sprig = x + lean * along;
      const color = along < 0.3 ? (bright ? TWIG.base : TWIG.dark) : along < 0.45 ? TWIG.leaf : HEATHER[(along > 0.85 ? 2 : along > 0.6 ? 1 : 0) + bright];
      sheet.put(sprig, ground - up, color);
      if (along > 0.4) sheet.put(sprig + (bright ? 2 : -2), ground - up + 2, HEATHER[bright + (x > 6 ? 1 : 0)]);
    }
  }
}

/** @type {[number, number, string][]} */
const STAR = [
  [0, -4, EDELWEISS.light], [-2, -2, EDELWEISS.base], [2, -2, EDELWEISS.light],
  [-4, 0, EDELWEISS.shade], [-2, 0, EDELWEISS.base], [0, 0, EDELWEISS.eye], [2, 0, EDELWEISS.base], [4, 0, EDELWEISS.light],
  [-2, 2, EDELWEISS.shade], [2, 2, EDELWEISS.shade], [0, 4, EDELWEISS.shade],
];
/** @type {[number, number, string][]} */
const TRUMPET = [
  [-4, -4, GENTIAN.base], [0, -4, GENTIAN.deep], [2, -4, GENTIAN.light],
  [-2, -2, GENTIAN.dark], [0, -2, GENTIAN.base], [-2, 0, GENTIAN.dark], [0, 0, GENTIAN.base], [-2, 2, GENTIAN.dark], [0, 2, GENTIAN.base],
];
/** @type {[number, number, string][]} */
const GLOBEFLOWER = [[-2, -2, GLOBE.base], [0, -2, GLOBE.light], [2, -2, GLOBE.light], [-2, 0, GLOBE.dark], [0, 0, GLOBE.base], [2, 0, GLOBE.light]];
// The flowers along the tuft: how far across, how tall, and which.
/** @type {[number, number, [number, number, string][]][]} */
const BLOOMS = [[-28, 12, STAR], [-18, 10, TRUMPET], [-10, 18, STAR], [-2, 10, GLOBEFLOWER], [4, 16, TRUMPET], [12, 12, STAR], [20, 18, GLOBEFLOWER], [26, 10, TRUMPET]];

function drawAlpineFlowers(sheet, groundAt, seed) {
  for (let i = 0; i < 22; i++) {
    const x = snap(-30 + i * 2.8);
    const ground = groundAt(x);
    if (ground !== null) sheet.line([[x, ground], [x + ((i % 3) - 1) * 2, ground - 6 - snap(desertNoise(i, seed + 3) * 7)]], STEM[i % 3]);
  }
  BLOOMS.forEach(([across, tall, cells], i) => {
    const x = across + snap((desertNoise(i, seed) - 0.5) * 4);
    const ground = groundAt(x);
    if (ground === null) return;
    const y = ground - tall - 2;
    sheet.line([[x, ground], [x, y]], STEM[2]);
    for (const [dx, dy, color] of cells) sheet.put(x + dx, y + dy, color);
  });
}

const PLANTS = { heather: drawHeather, "alpine-flowers": drawAlpineFlowers };
/** The prop types drawn here. */
export const MEADOW_PLANTS = Object.keys(PLANTS);

/**
 * A patch of `type` as it grows at world x `seed`. `groundAt(x)` is the
 * ground's height at a local x; where it falls or rises out of reach, as over
 * a cliff's edge, nothing grows.
 */
export function drawMeadowPlant(tools, type, seed, groundAt) {
  const sheet = cellSheet();
  PLANTS[type](sheet, (x) => {
    const ground = groundAt(x);
    return Math.abs(ground) > MEADOW_SLOPE ? null : snap(ground);
  }, Math.abs(Math.round(seed)) % 97);
  sheet.flush(tools);
}
