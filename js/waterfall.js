// @ts-check
// Waterfalls: a pool pours over its left or right end where its `pourLeft` or
// `pourRight` says so and no terrain closes it, and down its front along the
// stretch its `spill` marks. All fall to the first ground or water below, and
// from a pool that `flowsOn` they go on from there: in a stream downhill, or
// over the front of the deck they land on, until they reach a pool or ground
// too thick to pour down. Lava pours the same way.
//
// Falling water and streams never push the bike, but lava kills (see lava.js),
// so working out where it all goes is part of the simulation: plain arithmetic
// and Math.sqrt only. The drawing below may use Math.sin.
import { clamp } from "./config.js";
import { terrainColumnSpans, terrainSolidAt } from "./terrain-runtime.js";
import { LAVA_COLORS, LAVA_STREAM_DEPTH } from "./lava-art.js";
import { WATER_COLORS, isLava, surfaceGlint, waterAt, waterColumns } from "./water.js";

/** @typedef {import('./types.js').Water} Water */
/**
 * @typedef {object} Waterfall
 * @property {Water} body the pool it comes from
 * @property {'end' | 'front'} kind over an open end of a pool, or down its front
 * @property {number} top where it starts to fall: the surface of the pool, or of the stream that feeds it
 * @property {number} bottom where the lowest of it lands
 * @property {number} left
 * @property {number} right
 * @property {number} edge the x it leaves at (`end`)
 * @property {-1 | 0 | 1} side which way it leaves: 0 falls straight down the front
 * @property {number} thick how thick the sheet is as it leaves (`end`)
 * @property {{ x: number, top: number, bottom: number, pool: boolean, floor?: number }[]} columns the vertical span of falling water at each art pixel, and the floor under a pool it hits
 * @property {{ left: number, right: number, ground: number[], pool: boolean }[]} landings where it hits ground or water: the height of each art pixel across, or one for all of it when it is level
 */
/**
 * @typedef {object} Stream water running over the ground, or lying in a dip in it, after a fall
 * @property {Water} body the pool it comes from
 * @property {number} left
 * @property {number} right
 * @property {number} top
 * @property {number} bottom
 * @property {number} source the x it spreads or runs from
 * @property {number | null} level the surface where it lies still in a dip, or null where it runs
 * @property {number[]} ground the height of the ground under each art pixel of it
 * @property {{ left: boolean, right: boolean }} thins which of its ends run out to nothing
 */
/**
 * @typedef {object} FlowEnd where the water of a pool that flows on stops
 * @property {Water} body the pool it comes from
 * @property {'pool' | 'puddle' | 'joins' | 'lost'} kind in a pool, in a puddle on the ground, in another waterfall, or with nothing below it
 * @property {Water} [pool] the pool it ends in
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
const EARSHOT = 700;
// How thick the sheet is as it leaves, by the pool's depth.
const THIN = 8, THICK = 16;
// The most the ground steps from one art pixel to the next on one slope.
const SLOPE_JOIN = 8;

// Ground thicker than this keeps the water on top of it; through anything
// thinner, a deck, it pours on down the front.
const DECK_THICK = 80;
// Ground that tilts less than this under a fall counts as level.
const LEVEL_SLOPE = 0.004;
// The most a stream's bed climbs or drops between art pixels without
// stopping it or making a waterfall.
const STEP_UP = 8, STEP_DOWN = FALL_MIN_DROP;
// How far a stream runs, and how far along level ground, before it has
// soaked away.
const STREAM_REACH = 1500, LEVEL_REACH = 120;
// How deep water gathers in a dip before it spills, at most and at least, and
// how far from its lowest point it reaches.
const DIP_DEPTH = 8, DIP_LEAST = 4, DIP_REACH = 160;
// How far a puddle spreads past the water that feeds it.
const PUDDLE_SPREAD = 34;
// How deep running water is drawn.
const STREAM_DEPTH = 4;
const streamDepth = (body) => (isLava(body) ? LAVA_STREAM_DEPTH : STREAM_DEPTH);
// How wide a sheet over an end is when it pours on over a front.
const END_WIDTH = 44;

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
 * What the water does at one end of a pool (`side` -1 left, 1 right). It lies
 * `still` unless the pool is set to pour there. Then it `pours` over, as
 * `fall`, or stays in all the same: held by a `bank` of terrain or by more
 * `water` alongside, or because it would fall `short` of FALL_MIN_DROP (by
 * `drop`) or has `nowhere` to land.
 * @returns {{ state: 'still' | 'pours' | 'bank' | 'water' | 'short' | 'nowhere', drop?: number, fall?: Waterfall }}
 */
export function poolEnd(compiled, bodies, body, side) {
  if (!(side < 0 ? body.pourLeft : body.pourRight)) return { state: "still" };
  // A trail of only back walls has no ground.
  if (!compiled) return { state: "nowhere" };
  const columns = waterColumns(compiled, body, PIXEL);
  const last = side < 0 ? columns[0] : columns.at(-1);
  const edge = side < 0 ? body.x : body.x + body.width;
  // The pool has to reach its end with open water at the surface.
  if (!last || Math.abs(last.x + PIXEL / 2 - edge) > 2 * PIXEL || last.segments[0][0] !== body.y) return { state: "bank" };
  const outside = edge + side * (PIXEL + 1);
  if (terrainSolidAt(compiled, outside, body.y + 1)) return { state: "bank" };
  if (waterAt(bodies, outside, body.y + 1)) return { state: "water" };
  return sheetFall(compiled, bodies, body, edge, body.y, side, clamp(body.depth * 0.8, THIN, THICK));
}

/**
 * The sheet of water that leaves an `edge` at height `top` to one `side`,
 * `thick` as it goes, and what comes of it, as `poolEnd` says.
 * @returns {{ state: 'pours' | 'bank' | 'short' | 'nowhere', drop?: number, fall?: Waterfall }}
 */
function sheetFall(compiled, bodies, body, edge, top, side, thick) {
  let above = top;
  for (let drop = PIXEL; drop < FALL_REACH; drop += PIXEL) {
    const y = top + drop;
    const x = edge + side * reachAt(drop);
    const pool = poolBelow(bodies, body, x, above, y);
    above = y;
    if (!pool && !terrainSolidAt(compiled, x, y)) continue;
    const bottom = pool ? pool.y : y;
    // Ground this close under the surface is a shore the water laps up.
    if (!pool && drop <= SHORE) return { state: "bank" };
    if (drop < FALL_MIN_DROP) return { state: "short", drop: bottom - top };
    const inner = edge + side * reachAt(drop - thick);
    const left = Math.min(x, inner) - 4, right = Math.max(x, inner) + 4;
    const fall = /** @type {Waterfall} */ ({
      body, kind: "end", top, bottom, edge, side, thick, columns: [],
      left: Math.min(edge, left), right: Math.max(edge, right),
      landings: [{ left, right, ground: [bottom], pool: Boolean(pool) }],
    });
    fall.columns = sheetColumns(fall, compiled, pool);
    fall.left = Math.min(fall.left, fall.columns[0].x);
    fall.right = Math.max(fall.right, fall.columns.at(-1).x + PIXEL);
    return { state: "pours", drop: bottom - top, fall };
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
  return curtainFall(compiled, bodies, body, snap(start), snap(start + body.spill.width), body.y, body.depth);
}

/**
 * The curtain between `from` and `to` that pours from water with its surface
 * at `top`, over the front of ground that starts within `depth` of it, or
 * null when it has nowhere to land.
 */
function curtainFall(compiled, bodies, body, from, to, top, depth) {
  const columns = [];
  for (let x = from; x < to; x += PIXEL) {
    const middle = x + PIXEL / 2;
    const below = spansAt(compiled, x).filter((span) => span.bottom > top);
    if (below[0]?.top <= top) continue;
    // The ground under the water is what the water runs down the front of.
    const holder = below[0]?.top <= top + depth + PIXEL ? below.shift() : null;
    const floor = below[0]?.top ?? Infinity;
    const pool = poolBelow(bodies, body, middle, holder?.bottom ?? top, floor);
    const bottom = pool ? pool.y : floor;
    if (bottom - top < FALL_MIN_DROP || bottom - top > FALL_REACH) continue;
    columns.push({ x, top, bottom, pool: Boolean(pool), floor: pool ? Math.min(floor, pool.y + pool.depth) : undefined });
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
    body, kind: "front", top, bottom: Math.max(...columns.map((column) => column.bottom)),
    left: columns[0].x, right: columns[columns.length - 1].x + PIXEL, edge: from, side: 0, thick: 0, columns, landings,
  });
}

/**
 * Everything the pools of a trail pour: the falls straight from them, and from
 * those that flow on also the streams, the falls these feed and where it all
 * ends. Every step goes down, so it always comes to an end.
 */
function flows(compiled, bodies) {
  /** @type {Waterfall[]} */ const falls = [];
  /** @type {Stream[]} */ const streams = [];
  /** @type {FlowEnd[]} */ const ends = [];
  // The falls still to follow, with how wide the water in them runs.
  const ahead = [];
  for (const body of bodies)
    for (const fall of [poolEnd(compiled, bodies, body, -1).fall, poolEnd(compiled, bodies, body, 1).fall, frontFall(compiled, bodies, body)]) {
      if (!fall) continue;
      falls.push(fall);
      if (body.flowsOn) ahead.push({ fall, width: fall.kind === "end" ? END_WIDTH : fall.right - fall.left });
    }
  for (let next; (next = ahead.shift()); ) {
    const { fall, width } = next, { body } = fall;
    const flow = flowFrom(compiled, bodies, fall, width);
    streams.push(...flow.streams);
    if (flow.pool) ends.push({ body, kind: "pool", pool: flow.pool });
    else if (flow.lost) ends.push({ body, kind: "lost" });
    else if (!flow.fall) ends.push({ body, kind: "puddle" });
    else if (falls.some((other) => other.kind === flow.fall.kind && Math.abs(other.top - flow.fall.top) <= SHORE && other.left < flow.fall.right && other.right > flow.fall.left))
      ends.push({ body, kind: "joins" });
    else {
      falls.push(flow.fall);
      ahead.push({ fall: flow.fall, width });
    }
  }
  return { falls, streams, ends };
}

const columnCache = new WeakMap();

/**
 * `terrainColumnSpans` at art pixel `x`, kept with the terrain: the editor
 * asks where the water goes again each time it draws, over the same ground.
 */
function spansAt(compiled, x) {
  let columns = columnCache.get(compiled);
  if (!columns) columnCache.set(compiled, (columns = new Map()));
  let spans = columns.get(x);
  if (!spans) columns.set(x, (spans = terrainColumnSpans(compiled, x + PIXEL / 2)));
  return spans;
}

/** The ground at art pixel `x` whose top is from `up` above `y` to `down` below it, nearest first, or null. */
function bedAt(compiled, x, y, up = STEP_UP, down = STEP_UP) {
  let best = null;
  for (const span of spansAt(compiled, x))
    if (span.top >= y - up && span.top <= y + down && (!best || Math.abs(span.top - y) < Math.abs(best.top - y))) best = span;
  return best;
}

/**
 * Where the water of a fall goes from where most of it lands: the `streams`
 * it makes, and the `fall` they feed, the `pool` they run into or that they
 * are `lost` over an edge with nothing below. None of these, and the water
 * stays where it is.
 * @returns {{ streams: Stream[], fall?: Waterfall | null, pool?: Water, lost?: boolean }}
 */
function flowFrom(compiled, bodies, fall, width) {
  const { body } = fall;
  const landing = fall.landings.reduce((widest, one) => (one.right - one.left > widest.right - widest.left ? one : widest));
  if (landing.pool)
    return { streams: [], pool: poolBelow(bodies, body, (landing.left + landing.right) / 2, landing.ground[0] - 1, landing.ground[0]) ?? undefined };
  const x = snap((landing.left + landing.right) / 2);
  const bed = bedAt(compiled, x, landing.ground[landing.ground.length >> 1], STEP_DOWN, STEP_DOWN);
  if (!bed) return { streams: [] };
  // How the ground tilts under the water, and so which way it runs. It is
  // measured across where most of it lands, so a curtain whose edge just
  // catches a step down still settles on the level ground beneath it.
  const half = fall.kind === "end" ? SLOPE_JOIN : Math.max(SLOPE_JOIN, snap((landing.right - landing.left) / 2) - PIXEL);
  const heightAt = (at) => bedAt(compiled, at, bed.top, half + STEP_UP, half + STEP_UP)?.top ?? bed.top;
  const tilt = (heightAt(x + half - PIXEL) - heightAt(x - half)) / (2 * half - PIXEL);
  if (Math.abs(tilt) < LEVEL_SLOPE) return settle(compiled, bodies, body, x, bed.top, width, []);
  const side = tilt > 0 ? 1 : -1;
  // It runs from the uphill side of the fall, so all of it is on its way down.
  const source = fall.kind === "end" ? x - side * SHORE : x - side * half;
  const run = runDownhill(compiled, bodies, source, heightAt(source), side);
  const length = run.end === "dip" ? run.lowest + 1 : run.ground.length;
  const streams = length > 1 ? [stream(body, source, side, run.ground.slice(0, length))] : [];
  if (run.pool) return { streams, pool: run.pool };
  const last = source + side * (length - 1) * PIXEL, height = run.ground[length - 1];
  if (run.end === "dip") return settle(compiled, bodies, body, last, height, width, streams);
  const { fall: over } = sheetFall(compiled, bodies, body, side > 0 ? last + PIXEL : last, height - SHORE, side, THIN);
  return over ? { streams, fall: over } : { streams, lost: true };
}

/**
 * The bed of a stream from (`x`, `y`) to one `side`, art pixel by art pixel,
 * until it runs into a `pool`, over an `edge` or is caught in a `dip`, whose
 * bottom is the `lowest` of them.
 * @returns {{ end: 'pool' | 'edge' | 'dip', ground: number[], lowest: number, pool?: Water }}
 */
function runDownhill(compiled, bodies, x, y, side) {
  const ground = [y];
  let lowest = 0;
  for (let step = 1; step * PIXEL < STREAM_REACH; step++) {
    const at = x + side * step * PIXEL;
    const pool = bodies.find((one) => at >= one.x && at <= one.x + one.width && y >= one.y - SHORE && y <= one.y + one.depth);
    if (pool) return { end: "pool", ground, lowest, pool };
    if (terrainSolidAt(compiled, at + PIXEL / 2, y - STEP_UP)) break;
    const bed = bedAt(compiled, at, y, STEP_UP, STEP_DOWN);
    if (!bed) return { end: "edge", ground, lowest };
    y = bed.top;
    ground.push(y);
    if (y > ground[lowest] + 0.1) lowest = step;
    else if (y < ground[lowest] - DIP_DEPTH || (step - lowest) * PIXEL > LEVEL_REACH) break;
  }
  return { end: "dip", ground, lowest };
}

/**
 * Water that comes to rest at (`x`, `y`): it fills the dip there, or spreads
 * as a puddle where the ground is too level to hold it, and spills over the
 * front if that is the front of a deck.
 */
function settle(compiled, bodies, body, x, y, width, streams) {
  const dip = fillDip(compiled, body, x, y);
  const puddle = dip ?? spread(compiled, body, x, y, snap(width / 2) + PUDDLE_SPREAD);
  const still = [...streams, puddle];
  const bed = bedAt(compiled, x, y);
  if (!bed || bed.bottom - bed.top > DECK_THICK) return { streams: still };
  const middle = dip ? snap((dip.left + dip.right) / 2) : x;
  const from = snap(middle - width / 2), to = from + snap(width);
  // The curtain starts at the highest ground it crosses, so the sides of a dip don't cut it off.
  let top = y;
  for (let at = from; at < to; at += PIXEL) top = Math.min(top, bedAt(compiled, at, y, width / 2, SHORE)?.top ?? y);
  return { streams: still, fall: curtainFall(compiled, bodies, body, from, to, top - PIXEL, y - top + DIP_DEPTH) };
}

/** The water in the dip with its bottom at (`x`, `y`), as deep as its sides hold, or null if they don't. */
function fillDip(compiled, body, x, y) {
  for (let depth = DIP_DEPTH; depth >= DIP_LEAST; depth -= PIXEL) {
    const level = snap(y - depth);
    const sides = [-1, 1].map((side) => {
      const ground = [];
      for (let step = side < 0 ? 1 : 0, height = y; step * PIXEL <= DIP_REACH; step++) {
        const at = x + side * step * PIXEL;
        if (terrainSolidAt(compiled, at + PIXEL / 2, level + 1)) return ground;
        const bed = bedAt(compiled, at, height);
        if (!bed) return null;
        height = bed.top;
        ground.push(height);
      }
      return null;
    });
    const [left, right] = sides;
    if (!left || !right?.length) continue;
    const start = x - left.length * PIXEL;
    const ground = [...left.reverse(), ...right];
    return /** @type {Stream} */ ({
      body, left: start, right: start + ground.length * PIXEL, top: level, bottom: Math.max(...ground), source: x, level, ground, thins: { left: false, right: false },
    });
  }
  return null;
}

/** A puddle that spreads `reach` to both sides of (`x`, `y`), as far as the ground goes. */
function spread(compiled, body, x, y, reach) {
  const [left, right] = [-1, 1].map((side) => {
    const ground = [];
    for (let step = 1, height = y; step * PIXEL <= reach; step++) {
      const bed = bedAt(compiled, x + side * step * PIXEL, height);
      if (!bed) break;
      height = bed.top;
      ground.push(height);
    }
    return ground;
  });
  return { ...stream(body, x - left.length * PIXEL, 1, [...left.reverse(), y, ...right]), source: x, thins: { left: true, right: true } };
}

/** A stream that runs from `source` to one `side` over `ground`, given in that order. */
function stream(body, source, side, ground) {
  const far = source + side * (ground.length - 1) * PIXEL;
  return /** @type {Stream} */ ({
    body, source, level: null, left: Math.min(source, far), right: Math.max(source, far) + PIXEL,
    top: Math.min(...ground) - streamDepth(body), bottom: Math.max(...ground), ground: side < 0 ? ground.toReversed() : ground,
    thins: { left: side > 0, right: side < 0 },
  });
}

const cache = new WeakMap();
const NOTHING = { falls: [], streams: [], ends: [] };

/**
 * `flows`, from a trail's compiled terrain (`terrainGeometry`) and its water
 * bodies, normalized. Kept for as long as both stay the same objects, so a
 * frame can ask for them freely, and worked out again when a pane of glass
 * that held a pool in breaks or a pool has risen.
 * @param {any} compiled
 * @param {Water[]} bodies
 * @returns {{ falls: Waterfall[], streams: Stream[], ends: FlowEnd[] }}
 */
function knownFlows(compiled, bodies) {
  if (!compiled || !bodies?.length) return NOTHING;
  let known = cache.get(compiled);
  if (!known) cache.set(compiled, (known = new WeakMap()));
  let found = known.get(bodies);
  if (!found || found.levels.some((level, index) => level !== bodies[index].y))
    known.set(bodies, (found = { ...flows(compiled, bodies), levels: bodies.map((body) => body.y) }));
  return found;
}

/** Every waterfall on a trail, straight from its pools and further down. */
export const waterfalls = (compiled, bodies) => knownFlows(compiled, bodies).falls;

/** The streams and puddles the waterfalls leave on the ground. */
export const waterStreams = (compiled, bodies) => knownFlows(compiled, bodies).streams;

/** Where the water of a pool that flows on ends up, for the editor: one for each of its falls that gets there. */
export const flowEnds = (compiled, bodies, body) => knownFlows(compiled, bodies).ends.filter((end) => end.body === body);

/** Where the sheet over a pool's end is once it has fallen `drop`: from `near` to `far` out from the edge. */
function sheetAt(fall, drop) {
  const near = drop < fall.thick ? 0 : reachAt(drop - fall.thick);
  return { near, far: Math.max(near + 8, reachAt(drop) + 4) };
}

const sheetX = (fall, out) => snap(fall.edge) + (fall.side > 0 ? out : -out - PIXEL);

/** Trace the curved sheet once, so a rider can meet its side as well as its underside. */
function sheetColumns(fall, compiled, pool) {
  const columns = [];
  for (let y = snap(fall.top); y < snap(fall.bottom); y += PIXEL) {
    const { near, far } = sheetAt(fall, y - fall.top);
    for (let out = snap(near); out < snap(far); out += PIXEL) {
      const column = columns[out / PIXEL] ??= { x: sheetX(fall, out), top: y, bottom: y, pool: false };
      column.bottom = y + PIXEL;
      if (pool && column.bottom === snap(fall.bottom)) {
        column.pool = true;
        column.bottom = fall.bottom;
        const middle = column.x + PIXEL / 2;
        if (middle >= pool.x && middle < pool.x + pool.width) {
          const bed = spansAt(compiled, column.x).find(span => span.bottom > pool.y);
          column.floor = Math.min(bed?.top ?? Infinity, pool.y + pool.depth);
        }
      }
    }
  }
  return fall.side > 0 ? columns : columns.reverse();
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

/** The loudest fall within earshot. A cascade shares one voice rather than stacking its volume. */
export function waterfallLevel(falls, x, y) {
  let level = 0;
  for (const { left, right, top, bottom, kind, thick, columns } of falls) {
    const distance = Math.hypot(x - clamp(x, left, right), y - clamp(y, top, bottom));
    if (distance >= EARSHOT) continue;
    // A curved sheet's horizontal reach isn't its width.
    const width = kind === "end" ? thick : columns.length * PIXEL;
    const flow = Math.min(1, Math.sqrt(width / 80));
    const drop = Math.min(1, Math.sqrt((bottom - top) / 400));
    level = Math.max(level, (0.25 + 0.75 * flow * drop) * (1 - distance / EARSHOT) ** 2);
  }
  return level;
}

// ---- Drawing ---------------------------------------------------------------

// What falls: its `streaks` from a thin one's deep blue to white, its `foam`
// and `spray`, and how fast it all runs. Lava creeps.
const WATER_LOOK = { streaks: ["#5fa9cdcc", "#86c8e0d4", "#b4e2efdc", "#e8f8fbe8"], foam: "#f1fbfc", spray: "#b4e2ef", pace: 1, splashPace: 1 };
const LAVA_LOOK = { streaks: [4, 3, 2, 1].map((step) => LAVA_COLORS[step]), foam: LAVA_COLORS[1], spray: LAVA_COLORS[2], pace: 0.3, splashPace: 0.6 };
const lookOf = (body) => (isLava(body) ? LAVA_LOOK : WATER_LOOK);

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
function streaks(look, seed, top, bottom, time, bright, paint) {
  const fallen = look.pace * time * (210 + noise(seed, 3) * 90), length = 18 + noise(seed, 9) * 16;
  for (let index = Math.floor((top - fallen) / length); ; index++) {
    const from = Math.max(top, snap(index * length + fallen)), to = Math.min(bottom, snap((index + 1) * length + fallen));
    if (from >= bottom) return;
    if (to <= from) continue;
    const light = noise(index, seed) + bright;
    paint(from, to - from, look.streaks[light > 0.92 ? 3 : light > 0.62 ? 2 : light > 0.28 ? 1 : 0]);
  }
}

/** The pool is drawn on the pixel grid but its waves are indexed by the original water level. */
function surfaceY(x, y, offset) {
  return snap(y) + (offset ? offset(snap(x), y) : 0);
}

// Only curtains leaving a pool have waves at the lip. The ends of a pool
// are pinned, and a curtain fed by a stream starts at the bed it spills over.
function curtainLip(fall, x, offset) {
  return surfaceY(x, fall.top, fall.top === fall.body.y && offset);
}

/**
 * A fall, between world heights `viewTop` and `viewBottom`, at `time` (0 holds
 * it still).
 * @param {CanvasRenderingContext2D} ctx in world space
 * @param {Waterfall} fall
 */
export function drawWaterfall(ctx, fall, time, viewTop = -Infinity, viewBottom = Infinity, offset = null) {
  const start = snap(viewTop), limit = snap(viewBottom), look = lookOf(fall.body);
  if (fall.kind === "front") {
    fall.columns.forEach(({ x, bottom, pool }, index) => {
      const lip = curtainLip(fall, x, offset);
      if (lip >= start && lip < limit) {
        ctx.fillStyle = look.streaks[3];
        ctx.fillRect(x, lip, PIXEL, PIXEL);
      }
      const edge = Math.min(index, fall.columns.length - 1 - index);
      // The sides of the curtain are ragged.
      if (edge < 3 && noise(x, 77) > 0.6) return;
      const end = surfaceY(x, bottom, pool && offset);
      streaks(look, x / PIXEL, Math.max(lip + PIXEL, start), Math.min(end, limit), time, edge < 3 ? 0.15 : 0, (y, height, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, PIXEL, height);
      });
    });
    return;
  }
  const top = Math.max(snap(fall.top), start);
  const bottom = snap(fall.bottom);
  const waves = fall.landings[0].pool && offset;
  // Streak by streak along the sheet, each bent the way the sheet bends.
  for (let strand = 0; strand * PIXEL < fall.thick + 8; strand++) {
    let lastX, end = bottom;
    streaks(look, strand + 400, top, Math.min(bottom, limit), time, strand ? 0 : 0.2, (from, height, color) => {
      ctx.fillStyle = color;
      for (let y = from; y < from + height; y += PIXEL) {
        const { near, far } = sheetAt(fall, y - fall.top);
        const out = snap(far) - (strand + 1) * PIXEL;
        if (out < snap(near)) continue;
        const x = sheetX(fall, out);
        if (waves && x !== lastX) {
          lastX = x;
          end = Math.min(limit, surfaceY(x, fall.bottom, waves));
        }
        // Clip at a crest or carry the last pixel down into a trough.
        if (y < end) ctx.fillRect(x, y, PIXEL, y + PIXEL === bottom ? end - y : PIXEL);
      }
    });
  }
}

/**
 * The mist rising where a fall lands, at `time` (0 holds it still). Drawn
 * behind the rider, so it never clouds them. Lava raises none.
 */
export function drawWaterfallMist(ctx, fall, time, offset = null) {
  if (isLava(fall.body)) return;
  ctx.save();
  ctx.fillStyle = WATER_LOOK.foam;
  const total = fall.landings.reduce((sum, { left, right }) => sum + right - left, 0);
  for (const { left, right, ground, pool } of fall.landings) {
    const width = right - left, seed = Math.round(left), share = width / total;
    for (let index = 0; index < 4 * share + width / 12; index++) {
      const life = (time * 0.28 + noise(index, seed + 21)) % 1;
      const size = snap(12 + life * 26), half = size / 2;
      const x = left + noise(index, seed + 22) * width + (noise(index, seed + 23) - 0.5) * 40 * life;
      const y = groundBelow(ground, left, x, pool && offset) - snap(6 + life * 24);
      ctx.globalAlpha = 0.16 * Math.sin(life * Math.PI);
      for (let row = -half; row < half; row += PIXEL) {
        const across = snap(Math.sqrt(half * half - row * row));
        ctx.fillRect(snap(x) - across, y + snap(row * 0.6), across * 2, PIXEL);
      }
    }
  }
  ctx.restore();
}

/** A shallow plume of aerated water, with small bubbles rising back through it. */
function drawChurn(ctx, look, fall, time, offset) {
  for (const { x, bottom, floor } of fall.columns) {
    if (floor === undefined) continue;
    const y = surfaceY(x, bottom, offset) + PIXEL;
    const depth = Math.min(snap(floor) - y, snap(8 + noise(x, 60) * 8));
    if (depth < 2 * PIXEL) continue;
    const life = (time * (0.8 + noise(x, 61)) + noise(x, 62)) % 1;
    ctx.fillStyle = look.spray;
    ctx.globalAlpha = 0.2;
    ctx.fillRect(x, y, PIXEL, snap(depth * (0.35 + 0.25 * life)));
    ctx.fillStyle = look.foam;
    ctx.globalAlpha = 0.65 * life;
    ctx.fillRect(x, y + snap((depth - PIXEL) * (1 - life)), PIXEL, PIXEL);
  }
}

/** The bubbles, foam and spray where a fall lands, at `time` (0 holds it still). */
export function drawWaterfallFoot(ctx, fall, time, offset = null) {
  const look = lookOf(fall.body);
  time *= look.splashPace;
  ctx.save();
  if (fall.landings.some(landing => landing.pool)) drawChurn(ctx, look, fall, time, offset);
  const total = fall.landings.reduce((sum, { left, right }) => sum + right - left, 0);
  for (const { left, right, ground, pool } of fall.landings) {
    const below = x => groundBelow(ground, left, x, pool && offset);
    const width = right - left, seed = Math.round(left), share = width / total;
    for (let index = 0; index < 8 * share + width / 2.5; index++) {
      const life = (time * (0.9 + noise(index, seed + 5)) + noise(index, seed + 2)) % 1;
      const rise = Math.sin(life * Math.PI) * (6 + noise(index, seed + 4) * 18);
      const size = noise(index, seed + 8) > 0.6 ? 4 : 2;
      const x = left - 10 + noise(index, seed + 1) * (width + 20) + (noise(index, seed + 6) - 0.5) * 34 * life;
      ctx.globalAlpha = (1 - life) * 0.8;
      ctx.fillStyle = noise(index, seed + 7) > 0.4 ? look.foam : look.spray;
      ctx.fillRect(snap(x), below(x) - snap(rise), size, size);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.foam;
    for (let x = snap(left - 10); x < right + 10; x += PIXEL)
      if (noise(x, Math.floor(time * 8)) > 0.3) ctx.fillRect(x, below(x) - PIXEL, PIXEL, noise(x, 5) > 0.5 ? 4 : 2);
  }
  ctx.restore();
}

/** The height of a landing's ground at `x`, on the art pixel grid. */
function groundBelow(ground, left, x, offset = null) {
  return surfaceY(x, ground[clamp(Math.floor((x - left) / PIXEL), 0, ground.length - 1)], offset);
}

/**
 * @typedef {{ a: { x: number, y: number }, b: { x: number, y: number }, r: number }} RoundedPart
 * A part of the rider or bike, as the segment from `a` to `b` widened by `r`
 * all round.
 */

/** The frame sits eight units above the axles in the bike's own coordinates. */
export function waterfallFrame({ rear, front, angle }) {
  const dx = 8 * Math.sin(angle), dy = -8 * Math.cos(angle);
  const lift = ({ x, y }) => ({ x: x + dx, y: y + dy });
  return { a: lift(rear), b: lift(front), r: 7 };
}

/**
 * The water `falls` pour onto the rider at `time` (0 holds it still).
 * Spray spreads farther as the bike crosses the sheet faster.
 * @param {CanvasRenderingContext2D} ctx in world space
 * @param {Waterfall[]} falls
 * @param {RoundedPart[]} parts the rider and bike
 * @param {((x: number, y: number) => number) | null} offset the waves at each pool
 * @param {number} speed horizontal bike speed in world units per second
 */
export function drawFallOnRider(ctx, falls, parts, time, offset = null, speed = 0) {
  const flicker = Math.floor(time * 12);
  const rush = clamp((Math.abs(speed) - 100) / 300, 0, 1);
  let left = Infinity, right = -Infinity, highest = Infinity, lowest = -Infinity;
  for (const { a, b, r } of parts) {
    left = Math.min(left, Math.min(a.x, b.x) - r);
    right = Math.max(right, Math.max(a.x, b.x) + r);
    highest = Math.min(highest, Math.min(a.y, b.y) - r);
    lowest = Math.max(lowest, Math.max(a.y, b.y) + r);
  }
  const { streaks: shades, foam, spray } = WATER_LOOK;
  ctx.save();
  for (const fall of falls) {
    if (fall.right <= left || fall.left >= right) continue;
    const struck = [];
    for (const { x, top, bottom, pool } of fall.columns) {
      if (x >= right) break;
      if (x + PIXEL <= left) continue;
      const start = fall.kind === "front" ? curtainLip(fall, x, offset) : top;
      if (start >= lowest) continue;
      const end = surfaceY(x, bottom, pool && offset);
      if (end <= highest) continue;
      const span = partsSpan(parts, x + PIXEL / 2, start, end);
      if (span && span.top > (fall.kind === "front" ? start : fall.top))
        struck.push({ x, top: snap(span.top), bottom: snap(span.bottom), deflect: span.deflect });
    }
    if (!struck.length) continue;
    for (const { x, top, bottom, deflect } of struck) {
      // On a helmet or tyre the water runs out to either side instead of
      // streaking straight across the visor or spokes.
      if (deflect) {
        const out = deflect * PIXEL;
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = spray;
        ctx.fillRect(x + out, top, PIXEL, PIXEL);
        if (noise(x, flicker + 4) > 0.5 && top + PIXEL < bottom)
          ctx.fillRect(x + 2 * out, top + PIXEL, PIXEL, PIXEL);
      } else if (noise(x, 41) > 0.5) {
        ctx.globalAlpha = 0.5;
        streaks(WATER_LOOK, x / PIXEL + 900, top + PIXEL, bottom, time, 0, (y, height, color) => {
          if (noise(y, x) < 0.3) return;
          ctx.fillStyle = color;
          ctx.fillRect(x, y, PIXEL, height);
        });
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = shades[3];
      ctx.fillRect(x, top, PIXEL, PIXEL);
      ctx.fillStyle = foam;
      if (noise(x, flicker) > 0.2) ctx.fillRect(x, top - PIXEL, PIXEL, PIXEL);
      ctx.fillStyle = spray;
      if (noise(x, flicker + 1) > 0.55) ctx.fillRect(x, top - 2 * PIXEL, PIXEL, PIXEL);
      ctx.fillStyle = foam;
      if (noise(x, flicker + 2) > 0.8) ctx.fillRect(x + (noise(x, flicker + 3) > 0.5 ? PIXEL : -PIXEL), top - 3 * PIXEL, PIXEL, PIXEL);
    }
    // Drops flung off sideways from where it strikes, arcing a little up and falling away.
    const drops = 6 + struck.length + Math.round(10 * rush);
    for (let index = 0; index < drops; index++) {
      const phase = time * 2.4 + noise(index, 51), round = Math.floor(phase), life = phase - round;
      const from = struck[Math.floor(noise(index, round * 7 + 52) * struck.length)];
      const out = (noise(index, round * 7 + 53) > 0.5 ? 1 : -1) * (4 + noise(index, round * 7 + 54) * 10) * life * (1 + 2 * rush);
      ctx.globalAlpha = (1 - life) * 0.9;
      ctx.fillStyle = noise(index, round * 7 + 55) > 0.4 ? foam : spray;
      const rise = 8 * life - 18 * life * life + 48 * rush * life * (1 - life);
      ctx.fillRect(snap(from.x + out), snap(from.top - rise), PIXEL, PIXEL);
    }
  }
  ctx.restore();
}

/** Where falling water overlaps the rider and bike at `x`, or null where it misses. */
function partsSpan(parts, x, start, end) {
  let top = Infinity, bottom = -Infinity, deflect = 0;
  for (const { a, b, r } of parts)
    for (let step = 0; step <= (a === b ? 0 : 8); step++) {
      const across = x - (a.x + (b.x - a.x) * step / 8);
      if (Math.abs(across) > r) continue;
      const y = a.y + (b.y - a.y) * step / 8, reach = Math.sqrt(r * r - across * across);
      if (y + reach <= start || y - reach >= end) continue;
      const hit = Math.max(start, y - reach);
      if (hit < top) {
        top = hit;
        deflect = a === b ? (across < 0 ? -1 : 1) : 0;
      }
      bottom = Math.max(bottom, Math.min(end, y + reach));
    }
  return top < bottom ? { top, bottom, deflect } : null;
}

// How fast a stream's streaks run, and how long they are in art pixels.
const STREAM_SPEED = 70, STREAM_STREAK = 5;

/**
 * A stream or puddle at `time` (0 holds it still): light runs along it away
 * from where it is fed. In a dip it lies level instead, and only glitters.
 * @param {CanvasRenderingContext2D} ctx in world space
 * @param {Stream} stream
 */
export function drawStream(ctx, { body, ground, left, source, level, thins }, time) {
  const lava = isLava(body), { streaks: shades, pace } = lookOf(body);
  const last = ground.length - 1;
  for (let index = 0; index <= last; index++) {
    const x = left + index * PIXEL, height = snap(ground[index]);
    if (level !== null) {
      ctx.fillStyle = lava ? shades[1] : WATER_COLORS.body;
      ctx.fillRect(x, level, PIXEL, height - level);
      ctx.fillStyle = lava ? shades[3] : surfaceGlint(x, time) ? WATER_COLORS.foam : WATER_COLORS.shine;
      ctx.fillRect(x, level, PIXEL, PIXEL);
      continue;
    }
    // Thinner towards an end where it runs out.
    const end = Math.min(thins.left ? index : Infinity, thins.right ? last - index : Infinity);
    const deep = end < 6 ? PIXEL : streamDepth(body);
    // Down to the lower of its neighbours, so a steep bed leaves no gaps.
    const below = Math.max(height, snap(ground[Math.min(last, index + 1)]), snap(ground[Math.max(0, index - 1)]));
    ctx.fillStyle = shades[0];
    ctx.fillRect(x, height - deep, PIXEL, deep + below - height);
    const along = (Math.abs(x - source) - time * pace * STREAM_SPEED) / PIXEL;
    const light = noise(Math.floor(along / STREAM_STREAK), 31);
    ctx.fillStyle = shades[light > 0.8 ? 3 : light > 0.4 ? 2 : 1];
    ctx.fillRect(x, height - deep, PIXEL, PIXEL);
  }
}
