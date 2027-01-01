// @ts-check
// A shooting star: on a clear night, now and then a ride sees one cross the
// sky. Decoration only: it has random numbers of its own, so the simulation's
// are left alone.
import { seededRandom } from './ride.js';
import { isNight } from './time-of-day.js';

/** How many of the rides on a clear night see one. */
export const STAR_CHANCE = 0.1;
// When it lights up, in seconds after the ride is ready: early enough for a quick run to see it.
const WAIT = [2, 15];
// Where it lights up, as shares of the view: in from the side it comes from, and down from the top.
const INSET = [0.1, 0.45], DROP = [0.08, 0.18];
// More cloud than this, or more than a few drops of rain, and the sky isn't clear.
const CLOUDS_MAX = 0.4, RAIN_MAX = 0.1, FOG_MAX = 0.1;

// It falls in steps of two art pixels across and one down, `SPEED` a second
// for `PATH` steps, with a tail `TAIL` steps long.
const SPEED = 110, PATH = 50, TAIL = 22;
const ACROSS = 4, DOWN = 2;
// The colours from its head back: how far along the tail each ends, and how strong it is.
/** @type {[number, string, number][]} */
const BANDS = [[0.15, '#fffbe8', 1], [0.35, '#eef1fa', 1], [0.65, '#b9c5e6', 0.75], [1, '#8b9bcf', 0.45]];

/** How long it takes to cross and burn out, in seconds. */
export const STAR_SECONDS = (PATH + TAIL) / SPEED;

/** @typedef {{ wait: number, x: number, y: number, dir: number }} ShootingStar where and when it lights up, and which way it goes: 1 right, -1 left */

/** Whether `trail` has a night sky clear enough to see one. */
export function clearNight({ timeOfDay, weather }) {
  const { clouds, rain, snow, fog, lightning } = weather;
  return isNight(timeOfDay) && clouds <= CLOUDS_MAX && rain <= RAIN_MAX && fog <= FOG_MAX && !snow && !lightning;
}

/**
 * The shooting star of the ride with `seed` on `trail`, or null for most. A
 * ride watched again has the same one.
 * @returns {ShootingStar | null}
 */
export function rideStar(trail, seed) {
  if (!clearNight(trail)) return null;
  const random = seededRandom(seed);
  if (random() >= STAR_CHANCE) return null;
  const between = (/** @type {number[]} */ [from, to]) => from + random() * (to - from);
  const dir = random() < 0.5 ? -1 : 1, inset = between(INSET);
  return { wait: between(WAIT), x: dir > 0 ? inset : 1 - inset, y: between(DROP), dir };
}

/**
 * Draws `star`, `age` seconds after it lit up, on a view of `width` × `height`.
 * @param {CanvasRenderingContext2D} ctx
 * @param {(x: number, y: number, width: number, height: number, color: string) => void} pixelRect
 * @param {ShootingStar} star
 */
export function drawShootingStar(ctx, pixelRect, star, age, width, height) {
  if (age < 0 || age >= STAR_SECONDS) return;
  const head = age * SPEED;
  const left = Math.round((star.x * width) / ACROSS) * ACROSS, top = Math.round((star.y * height) / DOWN) * DOWN;
  ctx.save();
  for (let step = Math.max(0, Math.ceil(head - TAIL)); step <= Math.min(PATH, head); step++) {
    const [, color, strength] = BANDS.find(([end]) => (head - step) / TAIL <= end);
    // It flares up over its first steps and fades over its last.
    ctx.globalAlpha = strength * Math.min(1, (step + 4) / (PATH * 0.25), (PATH - step + 4) / (PATH * 0.3));
    pixelRect(left + star.dir * step * ACROSS, top + step * DOWN, ACROSS, DOWN, color);
  }
  ctx.restore();
}
