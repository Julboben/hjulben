// @ts-check
// A rainbow: the bow that stands in the spray of a waterfall, or in the air
// after rain, while the sun is out.
//
// Drawn once into a sprite on a 2-unit art grid, in see-through colours, with
// its middle at x = 0 and its feet at y = 0. It only shows by the light of the
// sun, so how strongly it is drawn depends on the hour and the weather.

import { sunLight, timeOfDayPalette } from "./scene-palette.js";

/** The bow's outer edge, from its middle, and how wide each colour is, from red on the outside in. */
const RADIUS = 156, BAND = 4;
const COLORS = ["#ff5f57", "#ff9f43", "#ffe066", "#5fd38a", "#4aa8ff", "#a779f0"];
/** The bow's bounds: [left, top, right, bottom]. */
export const RAINBOW_BOUNDS = [-RADIUS, -RADIUS, RADIUS, 0];

// How solid the bow is at its crown, 0…1. The outermost and innermost colours
// are fainter, so it has no hard edge, and it fades out towards its feet.
const SOLID = 0.4, EDGE = 0.5, FOOT = 130;

/** Draws the bow into its sprite. */
export function drawRainbow({ pixelRect }) {
  for (let y = -RADIUS; y < 0; y += 2)
    for (let x = -RADIUS; x < RADIUS; x += 2) {
      const band = Math.floor((RADIUS - Math.hypot(x + 1, y + 1)) / BAND);
      if (band < 0 || band >= COLORS.length) continue;
      const edge = band === 0 || band === COLORS.length - 1 ? EDGE : 1;
      const alpha = SOLID * edge * Math.min(1, -(y + 1) / FOOT);
      pixelRect(x, y, 2, 2, COLORS[band] + Math.round(alpha * 255).toString(16).padStart(2, "0"), 2);
    }
}

/**
 * How strongly the rainbow shows, 0…1, in the sun of a trail's `weather` at
 * the hour `clock`: not at all at night or without sun, and less while a cloud
 * is over the sun (`clouded`, 0…1). It comes and goes a little with the spray
 * at `time`, in seconds; 0 holds it still.
 */
export function rainbowGlow({ time = 0, clock, weather, clouded = 0 }, phase = 0) {
  // The light at night is the moon's.
  const { moon } = timeOfDayPalette({ timeOfDay: clock });
  const sun = Math.min(1, sunLight({ weather, timeOfDay: clock }).strength * 2) * (1 - moon) * (1 - clouded);
  return sun * (time ? 0.88 + 0.12 * Math.sin(time * 0.7 + phase * 2 * Math.PI) : 1);
}
