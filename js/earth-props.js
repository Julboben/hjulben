// @ts-check
// Loose earth: crumbs falling from under a roof or a floating island, and
// clods hovering below one. Both take the colours of the ground they came
// off, move as pure functions of time and hold still at time 0.
import { ART_PIXEL } from "./drawing-tools.js";

const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;

// ---------------------------------------------------------------------------
// Falling dirt
// ---------------------------------------------------------------------------

/** How far dirt falls before it is out of sight, where there is no ground to land on. */
export const DIRT_FALL = 320;
const GRAVITY = 300;
// A crumb that lands throws up a puff for this long, in seconds.
const PUFF = 0.45;
/** Seconds until all of a shower has landed. */
export const SHOWER_SECONDS = 1 + Math.sqrt((2 * DIRT_FALL) / GRAVITY) + PUFF;
// A hard landing shakes dirt loose this far off: to either side, and through
// an island or a cave roof from above or from under it.
const SHAKE_REACH = { x: 170, above: 190, below: 120 };
// Crumbs in a trickle, and in a shower: one for the softest hard landing and
// so many more for the hardest.
const TRICKLE = 11;
const SHOWER = { least: 9, more: 10 };

/** Whether a hard landing at `landing` shakes dirt off the roof at (`x`, `y`). */
export const shakesDirt = (landing, x, y) =>
  Math.abs(landing.x - x) <= SHAKE_REACH.x && landing.y >= y - SHAKE_REACH.above && landing.y <= y + SHAKE_REACH.below;

/**
 * The crumbs in the air or just landed at `time`: `{ x, size, age }`, `age`
 * the seconds since each let go of the roof `x` from the prop's middle. A few
 * trickle down every so often, and each landing in `showers` ({ time,
 * strength }) shakes more loose across the whole prop. `noise(n)` is a fixed
 * 0…1 value per prop.
 */
export function fallingCrumbs(time, showers, noise) {
  if (!time) return [];
  const crumbs = [];
  const add = (x, size, age) => {
    if (age >= 0) crumbs.push({ x: snap(x), size, age });
  };
  const period = 3.4 + noise(1) * 2.4;
  const turns = time / period + noise(2);
  const turn = Math.floor(turns);
  // Each trickle starts from a new spot, once the last one has landed.
  const spot = (noise(turn * 7 + 3) - 0.5) * 16;
  for (let i = 0; i < TRICKLE; i++)
    add(spot + (noise(turn * 7 + i + 11) - 0.5) * 14, i % 4 === 1 ? 4 : 2, (turns - turn) * period - i * 0.12 - noise(i + 31) * 0.15);
  for (const shower of showers) {
    const count = Math.round(SHOWER.least + shower.strength * SHOWER.more);
    const salt = Math.floor(shower.time * 7) % 50;
    for (let i = 0; i < count; i++)
      add((noise(i * 3 + 51 + salt) - 0.5) * 30, i % 5 === 0 ? 6 : i % 3 === 0 ? 4 : 2, time - shower.time - noise(i * 5 + 77) * 0.8);
  }
  return crumbs;
}

/**
 * Crumbs of earth falling from the roof along y = 0, in the `colors` of its
 * rock, and puffing where they land. Drawn with the tools of a roofLine;
 * `floorAt(x)` is the ground under each, or null where there is none. At time
 * 0 a few hang just under the roof, so the prop can be found in the editor.
 */
export function drawFallingDirt({ pixelRect, roofAt }, floorAt, colors, time, showers, noise) {
  // Dark holes where the earth has come away.
  for (const x of [-6, 0, 4]) {
    const roof = roofAt(x);
    if (roof !== null) pixelRect(x, roof - 2, 2, 2, colors.dark, 2);
  }
  if (!time) {
    for (const [x, y] of [[-4, 6], [2, 12], [-2, 20]]) pixelRect(x, y, 2, 2, colors.dark, 2);
    return;
  }
  for (const { x, size, age } of fallingCrumbs(time, showers, noise)) {
    const roof = roofAt(x);
    if (roof === null) continue;
    const ground = floorAt(x);
    // The floor's rim overhangs the surface by 4 units and covers back props.
    const floor = ground === null ? roof + DIRT_FALL : snap(ground) - 4;
    const landing = Math.sqrt((2 * Math.max(8, floor - roof)) / GRAVITY);
    if (age < landing) {
      const y = snap(Math.min(roof + 0.5 * GRAVITY * age * age, floor - size));
      pixelRect(x, y, size, size, colors.dark, 2);
      if (size > 2) pixelRect(x + 2, y, size - 2, size - 2, colors.base, 2);
      continue;
    }
    const puff = (age - landing) / PUFF;
    if (ground === null || puff > 1) continue;
    const spread = snap(2 + puff * (size + 6));
    const lift = snap(2 + Math.sin(puff * Math.PI) * (size + 2));
    pixelRect(x - spread, floor - lift, 2, 2, colors.base, 2);
    pixelRect(x + spread, floor - lift, 2, 2, colors.light, 2);
    if (size > 2 && puff < 0.6) pixelRect(x, floor - lift - 2, 2, 2, colors.light, 2);
  }
}

// ---------------------------------------------------------------------------
// Floating clods
// ---------------------------------------------------------------------------

// Each clod's middle, and half its width and height, biggest first.
const CLODS = [{ x: -12, y: -4, wide: 8, high: 6 }, { x: 14, y: 8, wide: 6, high: 4 }];
const BOB = 4;
// The rootlets still hanging from them, as the cave props' wood.
const ROOT = "#66543f";
/** [left, top, right, bottom] of the clods, with room for them bobbing. */
export const CLODS_BOUNDS = [-24, -16, 24, 26];

/** How far each clod has drifted up (negative) or down at `time`, each in its own time. */
export const clodBobs = (time, noise) =>
  CLODS.map((_, index) => (time ? snap(Math.sin(time * (0.75 + index * 0.12) + noise(index + 5) * 2 * Math.PI) * BOB) : 0));

/**
 * Clods of earth torn loose, hovering and slowly bobbing, in the `colors` of
 * their rock with rootlets still hanging from them. `noise(n)` is a fixed 0…1
 * value per prop, which also picks the side the big one is on.
 */
export function drawFloatingClods({ pixelRect }, colors, time, noise) {
  const side = noise(4) < 0.5 ? -1 : 1;
  const bobs = clodBobs(time, noise);
  CLODS.forEach(({ x, y, wide, high }, index) => {
    const middle = x * side, top = y - high + bobs[index];
    for (let row = 0; row < high * 2; row += 2) {
      const off = Math.abs((row + 1) / high - 1);
      const half = snap(wide * Math.sqrt(1 - off * off * 0.75));
      const left = middle - half, edge = row === 0 || row === high * 2 - 2;
      pixelRect(left, top + row, half * 2, 2, row === 0 ? colors.light : edge ? colors.dark : colors.base, 2);
      if (edge) continue;
      pixelRect(left, top + row, 2, 2, colors.dark, 2);
      pixelRect(left + half * 2 - 2, top + row, 2, 2, colors.light, 2);
    }
    pixelRect(middle - 2, top + high * 2, 2, 4, ROOT, 2);
    pixelRect(middle + 2, top + high * 2, 2, 2, ROOT, 2);
  });
}
