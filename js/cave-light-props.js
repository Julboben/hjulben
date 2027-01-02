// @ts-check
// Light for caves nobody has been in, where a hanging lantern would look out of
// place: amber crystals glowing from the rock, goblin's gold (a real cave moss
// that shines back what little light reaches it) and a shaft of daylight
// through a crack in the roof. The blue crystal is in prop-art.js, the mushrooms
// and glow-worms are in cave-props.js.
//
// Like every prop they sit on the 2-unit art grid and have no outlines. The
// crystals and the moss are cached as sprites; the moss's glints and the shaft
// are drawn live, over the lit scene. The light they cast is in lighting.js.
//
// Decoration only: nothing here touches the simulation, and all of it is still
// at time 0.

import { desertNoise } from "./desert-props.js";
import { snap } from "./drawing-tools.js";

const AMBER = { deep: "#6b4a1f", dark: "#a3712a", base: "#d6a339", light: "#f3cf63", tip: "#fff4c0" };
const MOSS = { deep: "#4a4e2b", dark: "#6d7034", base: "#98933e", light: "#c3b552", glint: "#e9d76f", tip: "#fff6b8" };

// ------------------------------------------------------------ amber crystals

// Each cluster's shards, back to front: where each grows, how long it is, half
// its width and how far its point leans. From a couple of small ones to a big
// cluster, so a wall of them never repeats itself evenly.
const AMBER_CLUSTERS = [
  { reach: 140, shards: [[-4, 16, 4, -4], [5, 22, 5, 3]] },
  { reach: 145, shards: [[7, 14, 4, 5], [-7, 18, 4, -6], [0, 26, 5, 0]] },
  { reach: 165, shards: [[12, 22, 5, 8], [-9, 36, 7, -4], [4, 24, 5, 3]] },
  { reach: 175, shards: [[-12, 24, 5, -9], [11, 30, 6, 8], [-1, 44, 8, 0], [-8, 14, 5, -3]] },
  { reach: 190, shards: [[-15, 22, 6, -10], [16, 26, 6, 10], [3, 58, 9, 4], [-6, 34, 7, -5], [11, 16, 5, 4]] },
];
/** Which of the clusters an amber crystal at `x` is. */
export const amberKind = (x) => Math.floor(desertNoise(x, 120) * AMBER_CLUSTERS.length);
/** Where each shard of a cluster grows, so each can be seated on the ground under it. */
export const amberShardXs = (kind) => AMBER_CLUSTERS[kind].shards.map(([x]) => x);
/** The middle of a cluster's glow, in units above its anchor, and how far its light reaches. */
export const amberLight = (kind) => ({ rise: Math.max(...AMBER_CLUSTERS[kind].shards.map(([, length]) => length)) / 2, reach: AMBER_CLUSTERS[kind].reach });
// How far each shard runs on into the rock, which hides it, so that none shows
// a gap or a flat end where the rock curves away.
const AMBER_ROOT = 12;
/** The bounds of one shard's sprite, from the middle of its foot. */
export const AMBER_SHARD_BOUNDS = [-24, -60, 24, AMBER_ROOT];
/** How far left, up and right of its anchor the biggest cluster reaches. */
export const AMBER_EXTENTS = [-36, -60, 36];

/**
 * One shard of a cluster: a prism a little wider above its foot, cut to a
 * slanting point, with a shaded, a lit and an edge-on face.
 */
export function drawAmberShard({ pixelRect }, kind, index) {
  const [, length, half, lean] = AMBER_CLUSTERS[kind].shards[index];
  for (let up = -AMBER_ROOT; up < length; up += 2) {
    const t = Math.max(0, up / length);
    const point = t > 0.68;
    const width = point ? 1 - (t - 0.68) / 0.36 : 0.78 + t * 0.32;
    const cells = Math.max(1, Math.round((half * width) / 2));
    const axis = snap(lean * t);
    for (let k = -cells; k < cells; k++) {
      let color = AMBER.base;
      if (k < -cells * 0.2) color = point ? AMBER.base : AMBER.dark;
      else if (k < cells * 0.55) color = point ? AMBER.tip : AMBER.light;
      // Dull where it grows out of the rock.
      if (t < 0.12) color = k < 0 ? AMBER.deep : AMBER.dark;
      pixelRect(axis + k * 2, -up - 2, 2, 2, color, 2);
    }
  }
}

// ------------------------------------------------------------- goblin's gold

/** How far goblin's gold spreads along the rock, either way from its anchor. */
export const GOLD_SPREAD = 46;
/** How far from its anchor any of it can be: that, the rock up to 32 units off and the depth of the moss. */
export const GOLD_REACH = GOLD_SPREAD + 46;

/**
 * The surface goblin's gold grows along, one point every 2 units: `dx` and `dy`
 * from the anchor, the normal `nx`, `ny` out of the rock and `along`, how far
 * along the rock it is. Followed from `start`, the point nearest the anchor
 * with its normal, round bends either way until the rock ends or turns too
 * sharply; with no rock at the start, it runs straight.
 *
 * @param {(dx: number, dy: number) => boolean} solidAt
 * @param {{ at: number[], normal: number[] }} start
 */
export function goldSurface(solidAt, start) {
  const first = { dx: start.at[0], dy: start.at[1], nx: start.normal[0], ny: start.normal[1], along: 0 };
  // How far out along the normal the surface is from a point near it, or null.
  const surfaceFrom = (x, y, nx, ny) => {
    for (const out of [0, 1, -1, 2, -2, 3, -3])
      if (solidAt(x + nx * (out - 1), y + ny * (out - 1)) && !solidAt(x + nx * (out + 1), y + ny * (out + 1))) return out;
    return null;
  };
  const onRock = surfaceFrom(first.dx, first.dy, first.nx, first.ny) !== null;
  const run = (dir) => {
    const points = [];
    let last = first;
    for (let along = 2; along <= GOLD_SPREAD; along += 2) {
      const x = last.dx - last.ny * 2 * dir, y = last.dy + last.nx * 2 * dir;
      const out = onRock ? surfaceFrom(x, y, last.nx, last.ny) : 0;
      if (out === null) break;
      const dx = x + last.nx * out, dy = y + last.ny * out;
      // Turn towards the way the last step went, easing over its whole-unit jumps.
      const nx = last.nx * 0.75 + ((dy - last.dy) * dir * 0.25) / 2, ny = last.ny * 0.75 - ((dx - last.dx) * dir * 0.25) / 2;
      const length = Math.hypot(nx, ny);
      last = { dx, dy, nx: nx / length, ny: ny / length, along: along * dir };
      points.push(last);
    }
    return points;
  };
  return [...run(-1).reverse(), first, ...run(1)];
}

/**
 * How thick the moss is at a point of the surface: thin, in patches of
 * different sizes with bare rock between them, and thinning out at both ends.
 * 0 where there is none.
 */
function goldThickness({ along }, seed) {
  const phase = desertNoise(seed, 99) * 9;
  const patch = Math.sin(along * 0.19 + phase) * 0.6 + Math.sin(along * 0.43 + phase * 2.3) * 0.4;
  const cover = patch + 0.55 - (Math.abs(along) / GOLD_SPREAD) ** 2 * 0.9;
  return cover <= 0 ? 0 : 1 + cover * 4;
}

/** The moss itself along `points` (see goldSurface), without its glints. `seed` is the prop's x. */
export function drawGoblinsGold({ pixelRect }, points, seed) {
  points.forEach((point, index) => {
    const noise = (n) => desertNoise(seed + index * 3.7, n);
    const thick = goldThickness(point, seed);
    const put = (out, color) => pixelRect(snap(point.dx + point.nx * out), snap(point.dy + point.ny * out), 2, 2, color, 2);
    if (!thick) {
      // A crumb of it here and there on the bare rock.
      if (noise(4) < 0.16) put(0, MOSS.dark);
      return;
    }
    const top = thick * (0.6 + noise(1) * 0.7);
    for (let out = 0; out <= top; out += 2)
      put(out, out < 1 ? MOSS.deep : out > top - 2 && noise(2) < 0.45 ? MOSS.light : noise(out + 3) < 0.5 ? MOSS.dark : MOSS.base);
    // Loose threads standing out of it.
    if (noise(5) < 0.22) put(top + 2 + noise(6) * 3, MOSS.dark);
  });
}

/**
 * The light caught in the moss: single points that shine dimly and now and then
 * glint, each in its own time. At time 0 a few are bright and stay so.
 */
export function drawGoldGlints({ pixelRect }, points, seed, time) {
  points.forEach((point, index) => {
    const noise = (n) => desertNoise(seed + index * 3.7, n);
    const thick = goldThickness(point, seed);
    if (noise(7) > (thick ? 0.46 : 0.07)) return;
    const out = noise(8) * (thick + 5);
    const glint = time ? Math.sin(time * (0.35 + noise(9) * 0.5) + noise(10) * 6.3) : noise(11) * 1.2 - 0.2;
    pixelRect(snap(point.dx + point.nx * out), snap(point.dy + point.ny * out), 2, 2, glint > 0.93 ? MOSS.tip : glint > 0.25 ? MOSS.glint : MOSS.light, 2);
  });
}

// --------------------------------------------------------------- light shaft

// How far a shaft of light moves sideways for each unit it falls, as the sun is
// on the right, and the furthest one turned by hand leans to either side.
const SHAFT_SLANT = -0.3, SHAFT_LEAN = 1;
/** The sideways move per unit fallen of a shaft turned `rotation` radians clockwise from its usual slant. */
export const shaftSlant = (rotation) => {
  const lean = Math.atan(SHAFT_LEAN);
  return -Math.tan(Math.max(-lean, Math.min(lean, rotation - Math.atan(SHAFT_SLANT))));
};
/** How far down a shaft is looked for a floor, and shows with none. */
export const SHAFT_REACH = 480;
// The beam, widest band first: half its width at the crack, how much wider it
// gets per unit it falls and how bright it is.
const SHAFT_BANDS = [[14, 0.17, 0.07], [9, 0.11, 0.09], [4, 0.05, 0.11]];
const SHAFT_FADE_STEPS = 8;
const SHAFT_MOTES = 16;
/** How far to the left and right of its crack a shaft falling `drop` at a `slant` reaches. */
export const shaftSpan = (drop, slant = SHAFT_SLANT) => {
  const [half, spread] = SHAFT_BANDS[0];
  return [Math.min(0, drop * (slant - spread)) - half, half + Math.max(0, drop * (slant + spread))];
};
/** The furthest to either side any shaft reaches. */
export const SHAFT_SIDE = shaftSpan(SHAFT_REACH, SHAFT_LEAN)[1];
const SHAFT_RAYS = 32;
/**
 * The rays a shaft at a `slant` is made of, from its left edge to its right:
 * where each leaves the crack and how far it moves sideways per unit it falls.
 */
export const shaftRays = (slant) =>
  Array.from({ length: SHAFT_RAYS + 1 }, (_, index) => {
    const [half, spread] = SHAFT_BANDS[0], across = (index / SHAFT_RAYS) * 2 - 1;
    return { x: across * half, slant: slant + across * spread };
  });
// How far each column of the crack in the roof is open.
const CRACK = [2, 6, 4, 8, 10, 6, 8, 4, 2];

const rgb = (color) => `rgb(${color.join(",")})`;
const pale = (color, amount) => color.map((value) => Math.round(value + (255 - value) * amount));

/**
 * A beam of daylight from a crack at (0, 0) down to `drop` at a `slant`, fading on the way,
 * with dust drifting slowly through it. `sky` is the colour of the light
 * outside, [r, g, b], so it turns with the time of day. `falls` is how far each
 * of its shaftRays falls before rock stops it, so that the walls of a well or a
 * narrow shaft keep the light between them; without it nothing is in the way.
 */
export function drawLightShaft(ctx, { pixelRect }, { drop, slant, falls = null }, sky, seed, time) {
  const tall = snap(drop);
  const rays = shaftRays(slant);
  // The left and right edges of what gets down to each row, or null where nothing does.
  const lit = Array.from({ length: tall / 2 }, (_, row) => {
    const reaches = (_, index) => !falls || falls[index] > row * 2;
    const ends = [rays.find(reaches), rays.findLast(reaches)];
    return ends[0] ? ends.map((ray) => snap(ray.x + ray.slant * row * 2)) : null;
  });
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = rgb(pale(sky, 0.25));
  for (const [half, spread, alpha] of SHAFT_BANDS)
    for (let y = 0; y < tall; y += 2) {
      const open = lit[y / 2];
      if (!open) continue;
      ctx.globalAlpha = (alpha * Math.ceil((1 - (y / tall) * 0.75) * SHAFT_FADE_STEPS)) / SHAFT_FADE_STEPS;
      const left = Math.max(open[0], snap(y * (slant - spread) - half)), right = Math.min(open[1], snap(y * (slant + spread) + half));
      if (right > left) ctx.fillRect(left, y, right - left, 2);
    }
  ctx.fillStyle = rgb(pale(sky, 0.8));
  for (let index = 0; index < SHAFT_MOTES; index++) {
    const noise = (n) => desertNoise(seed + index * 5.3, n);
    const fall = (noise(1) + time * (0.008 + noise(4) * 0.012)) % 1;
    const y = fall * tall;
    const across = (noise(2) * 2 - 1 + Math.sin(time * 0.4 + index) * 0.15) * (7 + y * 0.1);
    // Faint as it enters and leaves the beam, so none pops in or out.
    ctx.globalAlpha = (0.35 + noise(3) * 0.5) * Math.min(1, fall * 8, (1 - fall) * 8);
    const open = lit[Math.min(lit.length - 1, snap(y) / 2)], x = snap(y * slant + across);
    if (open && x >= open[0] && x < open[1]) ctx.fillRect(x, snap(y), 2, 2);
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  const [bright, dim] = [rgb(pale(sky, 0.55)), rgb(pale(sky, 0.15))];
  CRACK.forEach((open, index) => pixelRect((index - CRACK.length / 2) * 2 + 1, -4, 2, open, index % 3 ? bright : dim, 2));
}
