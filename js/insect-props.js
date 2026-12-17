// @ts-check
// Insects on a still, warm day and night: three butterflies fluttering about,
// and fireflies that show after dark.
//
// Drawn on a 2-unit art grid in local coordinates over the ground at y = 0. Where
// each one is comes from pure functions of time, and all of them hold still at
// time 0.

import { desertNoise } from "./desert-props.js";

const snap = (value) => Math.round(value / 2) * 2;

/** Whether insects are out: never in rain, snow or a gale. */
export const insectsOut = (weather) => !(weather?.rain > 0.1 || weather?.snow > 0.1 || weather?.wind > 0.7);

// ------------------------------------------------------------- butterflies

/** How far either side of the anchor, and how high over it, butterflies get, wings and all. */
export const BUTTERFLY_RANGE = { x: 78, y: 80 };
const WINGS = [
  { base: "#f4a13c", light: "#ffcf7a", dark: "#4a3020" },
  { base: "#e8cf3a", light: "#f9ec86", dark: "#8a7a2c" },
  { base: "#5b8fd6", light: "#9cc4f2", dark: "#2a4c88" },
];
/** How many butterflies a prop has: one of each colour. */
export const BUTTERFLIES = WINGS.length;

/** Where butterfly `index` is at `time`, which way it flies, and how far its wings are up: 0 spread, 1 half and 2 closed. `phase` is a fixed 0…1. */
export function butterflyAt(time, phase, index) {
  const round = time * (0.5 + index * 0.13) + index * 2.1 + phase * 7;
  return {
    x: snap(Math.sin(round) * 34 + Math.sin(round * 2.7) * 9 + (index - 1) * 22),
    y: snap(-34 - index * 9 + Math.sin(round * 1.9) * 12 + Math.sin(round * 6) * 3),
    dir: Math.cos(round) >= 0 ? 1 : -1,
    wings: time ? Math.floor(time * 9 + index * 2) % 3 : index === 1 ? 1 : 0,
  };
}

// Each pose of the wings, as [x, y, width, height, shade] for one flying right.
/** @type {[number, number, number, number, "base" | "light" | "dark"][][]} */
const POSES = [
  [[-6, -4, 6, 4, "base"], [2, -6, 6, 6, "light"], [6, -6, 2, 2, "dark"], [-6, -4, 2, 2, "dark"], [-4, 0, 4, 4, "base"], [2, 0, 4, 2, "base"], [0, -4, 2, 8, "dark"]],
  [[-4, -4, 4, 4, "base"], [2, -6, 4, 6, "light"], [4, -6, 2, 2, "dark"], [-2, 0, 4, 2, "base"], [0, -2, 2, 4, "dark"]],
  [[-2, -6, 2, 4, "light"], [0, -8, 2, 6, "base"], [0, -2, 4, 2, "dark"]],
];

/** Butterfly `index` at `at` (see butterflyAt). */
export function drawButterfly({ pixelRect }, index, { x, y, dir, wings }) {
  for (const [dx, dy, width, height, shade] of POSES[wings]) pixelRect(dir > 0 ? x + dx : x - dx - width + 2, y + dy, width, height, WINGS[index][shade], 2);
}

// --------------------------------------------------------------- fireflies

/** How far either side of the anchor, and how high over it, fireflies get, glow and all. */
export const FIREFLY_RANGE = { x: 98, y: 88 };
/** A firefly's light, from its faint edge to the insect itself. */
export const FIREFLY_LIGHT = { glow: "#c8e66a", near: "#e4f58e", core: "#f9ffb8" };
/** How many fireflies a prop has. */
export const FIREFLIES = 9;

/** Where firefly `index` is at `time`, and how brightly it glows, 0…1. `phase` is a fixed 0…1. */
export function fireflyAt(time, phase, index) {
  const drift = time * 0.35 + index * 1.9 + phase * 9;
  const pulse = Math.sin(time * (1.1 + (index % 4) * 0.2) + index * 2.4);
  return {
    x: snap((desertNoise(index, 2 + phase) - 0.5) * 150 + Math.sin(drift) * 12),
    y: snap(-12 - desertNoise(index, 4 + phase) * 58 + Math.cos(drift * 1.4) * 6),
    glow: time ? Math.max(0, Math.min(1, pulse * 0.9 + 0.45)) : 0.8,
  };
}
