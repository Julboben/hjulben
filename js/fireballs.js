// @ts-check
// Fireballs: balls of melt that lava throws straight up, each on its own beat,
// so a rider can learn when to go. Nothing about them is random: where a ball
// is follows from how long the run has lasted, which a replay and a rewind
// share with the ride. What a ball does to a rider is in lava.js.
//
// This is part of the simulation: plain arithmetic only.
import { STEP, clamp } from "./config.js";

/** How long the lava swells before it throws a ball, in seconds. */
export const SWELL = 0.8;
const SWELL_STEPS = Math.round(SWELL / STEP);
// Lighter than the bike, so a ball hangs at the top long enough to be read.
const GRAVITY = 700;

/** What a new fireball starts from, and the least and most of each: how far along the body (0 … 100), units up and seconds. */
export const FIREBALL = {
  position: { min: 0, max: 100, initial: 50 },
  height: { min: 40, max: 2000, initial: 240 },
  every: { min: 1, max: 60, initial: 3.2 },
  delay: { min: SWELL, max: 60, initial: 1 },
};
/** The most fireballs one body throws. */
export const MOST_FIREBALLS = 20;

/** @typedef {import('./types.js').Fireball} Fireball */

/** How long a ball is in the air, in seconds, over lava that lies still. */
export const fireballFlight = (height) => 2 * Math.sqrt((2 * height) / GRAVITY);

/** The shortest beat a ball thrown this high can keep: its flight, and the swell before the next one. */
export const shortestBeat = (height) => Math.max(FIREBALL.every.min, fireballFlight(height) + SWELL);

/**
 * A body's fireballs with every setting filled in and within reach.
 * @param {unknown} list
 * @returns {Fireball[]}
 */
export function normalizeFireballs(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MOST_FIREBALLS).map((one) => {
    const setting = (key) => {
      const { min, max, initial } = FIREBALL[key];
      const number = Number(one?.[key] ?? initial);
      return Number.isFinite(number) ? clamp(number, min, max) : initial;
    };
    const height = setting("height");
    return { position: setting("position"), height, every: Math.max(setting("every"), shortestBeat(height)), delay: setting("delay") };
  });
}

/**
 * Where a fireball is in its beat, `steps` physics steps into a run: `age`,
 * steps since it was last thrown, null before the first time; `next`, steps
 * until it is thrown again; `swell`, 0 … 1 as the lava swells for that.
 * @param {Fireball} fireball
 * @param {number} steps
 */
export function fireballBeat({ every, delay }, steps) {
  const beat = Math.round(every / STEP), since = steps - Math.round(delay / STEP);
  const age = since < 0 ? null : since % beat;
  const next = age === null ? -since : beat - age;
  return { age, next, swell: steps > 0 ? clamp(1 - next / SWELL_STEPS, 0, 1) : 0 };
}

/** How high over where it was thrown a ball is after `age` steps, and how fast it climbs; negative once it has come down. */
export function fireballLift({ height }, age) {
  const thrown = Math.sqrt(2 * GRAVITY * height), seconds = age * STEP;
  return { lift: (thrown - (GRAVITY / 2) * seconds) * seconds, speed: thrown - GRAVITY * seconds };
}
