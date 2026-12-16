// @ts-check
// Waterfalls: where a pool has nothing to hold it in, its water pours over.
// Nobody places these. A pool spills over an end that no terrain closes, and
// down its front along the stretch its `spill` marks, which a side view has no
// way to tell from the terrain. Both fall to the first ground or water below.
//
// Falling water is only drawn: it soaks the rider and throws spray, but never
// pushes the bike, so nothing here feeds back into a ride and it may use
// Math.sqrt and Math.sin.
import { clamp } from "./config.js";
import { terrainColumnSpans, terrainSolidAt } from "./terrain-runtime.js";
import { waterAt, waterColumns } from "./water.js";

/** @typedef {import('./types.js').Water} Water */
/**
 * @typedef {object} Waterfall
 * @property {'end' | 'front'} kind over an open end of a pool, or down its front
 * @property {number} top the pool's surface, where it starts to fall
 * @property {number} bottom where the lowest of it lands
 * @property {number} left
 * @property {number} right
 * @property {number} edge the x it leaves the pool at (`end`)
 * @property {-1 | 0 | 1} side which way it leaves the pool: 0 falls straight down the front
 * @property {number} thick how thick the sheet is as it leaves the pool (`end`)
 * @property {{ x: number, bottom: number }[]} columns where each art pixel of it lands (`front`)
 * @property {{ left: number, right: number, ground: number[], pool: boolean }[]} landings where it hits ground or water: the height of each art pixel across, or one for all of it when it is level
 */

const PIXEL = 2;
const snap = (value) => Math.round(value / PIXEL) * PIXEL;

/** The least a fall must drop: less than this is a pool lapping at its edge. */
export const FALL_MIN_DROP = 16;
const SHORE = 4;
// How far below a pool its water looks for somewhere to land. Water that finds
// nothing there belongs to a sea that runs out of the trail, not to a pool.
const FALL_REACH = 4000;
// The sheet leaves a pool's end level at this speed and bends down under this
// pull, in world units and seconds: slower than the bike falls, so it reads.
const LEAVE_SPEED = 62, PULL = 620;
// How thick the sheet is as it leaves, by the pool's depth.
const THIN = 8, THICK = 16;
// The most the ground steps from one art pixel to the next on one slope.
const SLOPE_JOIN = 8;

/** How far out from the pool's edge water has travelled once it has fallen `drop`. */
const reachAt = (drop) => LEAVE_SPEED * Math.sqrt((2 * Math.max(0, drop)) / PULL);

/** The surface of the first other pool below `y` at `x`, above `floor`, or null. */
function poolBelow(bodies, own, x, y, floor) {
  let best = null;
  for (const body of bodies)
    if (body !== own && x >= body.x && x <= body.x + body.width && body.y > y && body.y <= floor && (!best || body.y < best.y))
      best = body;
  return best;
}

/**
 * What the water does at one end of a pool (`side` -1 left, 1 right). It
 * `pours` over, as `fall`; or it stays in, held by a `bank` of terrain or by
 * more `water` alongside, because it would fall `short` of FALL_MIN_DROP (by
 * `drop`) or has `nowhere` to land, or because the pool's `holdEnds` keeps it
 * from pouring.
 * @returns {{ state: 'pours' | 'bank' | 'water' | 'short' | 'nowhere' | 'kept', drop?: number, fall?: Waterfall }}
 */
export function poolEnd(compiled, bodies, body, side) {
  const columns = waterColumns(compiled, body, PIXEL);
  const last = side < 0 ? columns[0] : columns.at(-1);
  const edge = side < 0 ? body.x : body.x + body.width;
  // The pool has to reach its end with open water at the surface.
  if (!last || Math.abs(last.x + PIXEL / 2 - edge) > 2 * PIXEL || last.segments[0][0] !== body.y) return { state: "bank" };
  const outside = edge + side * (PIXEL + 1);
  if (terrainSolidAt(compiled, outside, body.y + 1)) return { state: "bank" };
  if (waterAt(bodies, outside, body.y + 1)) return { state: "water" };
  const thick = clamp(body.depth * 0.8, THIN, THICK);
  let above = body.y;
  for (let drop = PIXEL; drop < FALL_REACH; drop += PIXEL) {
    const y = body.y + drop;
    const x = edge + side * reachAt(drop);
    const pool = poolBelow(bodies, body, x, above, y);
    above = y;
    if (!pool && !terrainSolidAt(compiled, x, y)) continue;
    const bottom = pool ? pool.y : y;
    // Ground this close under the surface is a shore the water laps up.
    if (!pool && drop <= SHORE) return { state: "bank" };
    if (drop < FALL_MIN_DROP) return { state: "short", drop: bottom - body.y };
    if (body.holdEnds) return { state: "kept" };
    const inner = edge + side * reachAt(drop - thick);
    const left = Math.min(x, inner) - 4, right = Math.max(x, inner) + 4;
    const fall = /** @type {Waterfall} */ ({
      kind: "end", top: body.y, bottom, edge, side, thick, columns: [],
      left: Math.min(edge, left), right: Math.max(edge, right),
      landings: [{ left, right, ground: [bottom], pool: Boolean(pool) }],
    });
    return { state: "pours", drop: bottom - body.y, fall };
  }
  return { state: "nowhere" };
}

/**
 * The fall down the front of a pool along its `spill`, or null. It pours over
 * the front of whatever holds the pool, and lands on what lies below that.
 */
function frontFall(compiled, bodies, body) {
  if (!body.spill) return null;
  const start = body.x + (body.width - body.spill.width) * (body.spill.position / 100);
  const from = snap(start), to = snap(start + body.spill.width);
  const columns = [];
  for (let x = from; x < to; x += PIXEL) {
    const middle = x + PIXEL / 2;
    const below = (compiled ? terrainColumnSpans(compiled, middle) : []).filter((span) => span.bottom > body.y);
    if (below[0]?.top <= body.y) continue;
    // The ground under the pool is what the water runs down the front of.
    const holder = below[0]?.top <= body.y + body.depth + PIXEL ? below.shift() : null;
    const floor = below[0]?.top ?? Infinity;
    const pool = poolBelow(bodies, body, middle, holder?.bottom ?? body.y, floor);
    const bottom = pool ? pool.y : floor;
    if (bottom - body.y < FALL_MIN_DROP || bottom - body.y > FALL_REACH) continue;
    columns.push({ x, bottom, pool: Boolean(pool) });
  }
  if (!columns.length) return null;
  // Neighbouring columns that land on the same level or slope foam as one.
  const landings = [];
  for (const { x, bottom, pool } of columns) {
    const landing = landings.at(-1);
    if (landing && landing.right === x && landing.pool === pool && Math.abs(landing.ground[landing.ground.length - 1] - bottom) <= SLOPE_JOIN) {
      landing.right += PIXEL;
      landing.ground.push(bottom);
    } else landings.push({ left: x, right: x + PIXEL, ground: [bottom], pool });
  }
  return /** @type {Waterfall} */ ({
    kind: "front", top: body.y, bottom: Math.max(...columns.map((column) => column.bottom)),
    left: columns[0].x, right: columns[columns.length - 1].x + PIXEL, edge: from, side: 0, thick: 0, columns, landings,
  });
}

const cache = new WeakMap();

/**
 * Every waterfall on a trail, from its compiled terrain (`terrainGeometry`)
 * and its water bodies. Kept for as long as both stay the same objects, so a
 * frame can ask for them freely, and worked out again when a pane of glass
 * that held a pool in breaks.
 * @param {any} compiled
 * @param {Water[]} bodies normalized
 * @returns {Waterfall[]}
 */
export function waterfalls(compiled, bodies) {
  if (!compiled || !bodies?.length) return [];
  let known = cache.get(compiled);
  if (!known) cache.set(compiled, (known = new WeakMap()));
  let falls = known.get(bodies);
  if (!falls) {
    falls = bodies
      .flatMap((body) => [poolEnd(compiled, bodies, body, -1).fall, poolEnd(compiled, bodies, body, 1).fall, frontFall(compiled, bodies, body)])
      .filter(Boolean);
    known.set(bodies, falls);
  }
  return falls;
}

/** Where the sheet over a pool's end is once it has fallen `drop`: from `near` to `far` out from the edge. */
function sheetAt(fall, drop) {
  const near = drop < fall.thick ? 0 : reachAt(drop - fall.thick);
  return { near, far: Math.max(near + 8, reachAt(drop) + 4) };
}

/** Whether a point is in falling water. */
export function inWaterfall(falls, x, y) {
  return falls.some((fall) => {
    if (x < fall.left || x > fall.right || y < fall.top || y > fall.bottom) return false;
    if (fall.kind === "end") {
      const { near, far } = sheetAt(fall, y - fall.top);
      const out = (x - fall.edge) * fall.side;
      return out >= near && out <= far;
    }
    return fall.columns.some((column) => x >= column.x && x < column.x + PIXEL && y <= column.bottom);
  });
}

/** How far a point is from the nearest falling water, or Infinity, for how loud it is. */
export function waterfallDistance(falls, x, y) {
  let nearest = Infinity;
  for (const { left, right, top, bottom } of falls)
    nearest = Math.min(nearest, Math.hypot(x - clamp(x, left, right), y - clamp(y, top, bottom)));
  return nearest;
}

// ---- Drawing ---------------------------------------------------------------

// Falling water, from the deep blue of a thin streak to white.
const STREAKS = ["#5fa9cdcc", "#86c8e0d4", "#b4e2efdc", "#e8f8fbe8"];
const FOAM = "#f1fbfc", SPRAY = "#b4e2ef";

/** A repeatable 0…1 value for two integers. */
function noise(a, b = 0) {
  let hash = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/**
 * The streaks running down one art pixel column of a fall: each column keeps
 * its own pace and streak length, so they never line up. Calls `paint(y,
 * height, color)` for each streak between `top` and `bottom`.
 */
function streaks(seed, top, bottom, time, bright, paint) {
  const fallen = time * (210 + noise(seed, 3) * 90), length = 18 + noise(seed, 9) * 16;
  for (let index = Math.floor((top - fallen) / length); ; index++) {
    const from = Math.max(top, snap(index * length + fallen)), to = Math.min(bottom, snap((index + 1) * length + fallen));
    if (from >= bottom) return;
    if (to <= from) continue;
    const light = noise(index, seed) + bright;
    paint(from, to - from, STREAKS[light > 0.92 ? 3 : light > 0.62 ? 2 : light > 0.28 ? 1 : 0]);
  }
}

/**
 * A fall, between world heights `viewTop` and `viewBottom`, at `time` (0 holds
 * it still).
 * @param {CanvasRenderingContext2D} ctx in world space
 * @param {Waterfall} fall
 */
export function drawWaterfall(ctx, fall, time, viewTop = -Infinity, viewBottom = Infinity) {
  if (fall.kind === "front") {
    fall.columns.forEach(({ x, bottom }, index) => {
      const edge = Math.min(index, fall.columns.length - 1 - index);
      // The sides of the curtain are ragged.
      if (edge < 3 && noise(x, 77) > 0.6) return;
      streaks(x / PIXEL, Math.max(snap(fall.top), snap(viewTop)), Math.min(snap(bottom), snap(viewBottom)), time, edge < 3 ? 0.15 : 0, (y, height, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, PIXEL, height);
      });
    });
    // A bright lip where it tips over the edge.
    ctx.fillStyle = STREAKS[3];
    ctx.fillRect(fall.left, snap(fall.top), fall.right - fall.left, PIXEL);
    return;
  }
  const top = Math.max(snap(fall.top), snap(viewTop)), bottom = Math.min(snap(fall.bottom), snap(viewBottom));
  // Streak by streak along the sheet, each bent the way the sheet bends.
  for (let strand = 0; strand * PIXEL < fall.thick + 8; strand++)
    streaks(strand + 400, top, bottom, time, strand ? 0 : 0.2, (from, height, color) => {
      ctx.fillStyle = color;
      for (let y = from; y < from + height; y += PIXEL) {
        const { near, far } = sheetAt(fall, y - fall.top);
        const out = snap(far) - (strand + 1) * PIXEL;
        if (out < snap(near)) continue;
        ctx.fillRect(snap(fall.edge) + (fall.side > 0 ? out : -out - PIXEL), y, PIXEL, PIXEL);
      }
    });
}

/** The foam, spray and mist where a fall lands, at `time` (0 holds it still). Drawn over the water it lands in. */
export function drawWaterfallFoot(ctx, fall, time) {
  ctx.save();
  const total = fall.landings.reduce((sum, { left, right }) => sum + right - left, 0);
  for (const { left, right, ground } of fall.landings) {
    const width = right - left, seed = Math.round(left), share = width / total;
    const groundAt = (x) => snap(ground[clamp(Math.floor((x - left) / PIXEL), 0, ground.length - 1)]);
    for (let index = 0; index < 4 * share + width / 12; index++) {
      const life = (time * 0.28 + noise(index, seed + 21)) % 1;
      const size = snap(12 + life * 26), half = size / 2;
      const x = left + noise(index, seed + 22) * width + (noise(index, seed + 23) - 0.5) * 40 * life;
      ctx.fillStyle = FOAM;
      ctx.globalAlpha = 0.16 * Math.sin(life * Math.PI);
      for (let row = -half; row < half; row += PIXEL) {
        const across = snap(Math.sqrt(half * half - row * row));
        ctx.fillRect(snap(x) - across, groundAt(x) - snap(6 + life * 24) + snap(row * 0.6), across * 2, PIXEL);
      }
    }
    for (let index = 0; index < 8 * share + width / 2.5; index++) {
      const life = (time * (0.9 + noise(index, seed + 5)) + noise(index, seed + 2)) % 1;
      const rise = Math.sin(life * Math.PI) * (6 + noise(index, seed + 4) * 18);
      const size = noise(index, seed + 8) > 0.6 ? 4 : 2;
      const x = left - 10 + noise(index, seed + 1) * (width + 20) + (noise(index, seed + 6) - 0.5) * 34 * life;
      ctx.globalAlpha = (1 - life) * 0.8;
      ctx.fillStyle = noise(index, seed + 7) > 0.4 ? FOAM : SPRAY;
      ctx.fillRect(snap(x), groundAt(x) - snap(rise), size, size);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = FOAM;
    for (let x = snap(left - 10); x < right + 10; x += PIXEL)
      if (noise(x, Math.floor(time * 8)) > 0.3) ctx.fillRect(x, groundAt(x) - PIXEL, PIXEL, noise(x, 5) > 0.5 ? 4 : 2);
  }
  ctx.restore();
}
