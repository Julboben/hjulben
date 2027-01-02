// Water bodies in the editor: drawing them with the Water tool, and where
// their handle sits. A body is grabbed and moved by the middle of its surface.
import { FIREBALL, MOST_FIREBALLS, fireballFlight, normalizeFireballs } from "../fireballs.js";
import { WATER_RISE, WATER_SIZE, WATER_WIPEOUT_DEPTH, deepWater, isLava, normalizeWater } from "../water.js";
import { FALL_MIN_DROP, flowEnds, poolEnd } from "../waterfall.js";
import { editor, waters } from "./state.js";

/** Screen pixels a Water drag must cover to draw a body rather than count as a click. */
const CLICK_SIZE = 6;

/** The handle of a body: the middle of its surface. */
export function waterHandle(body) {
  return [body.x + body.width / 2, body.y];
}

/** Move a body so its handle lands on (x, y). */
export function moveWaterTo(body, x, y) {
  body.x = x - body.width / 2;
  body.y = y;
}

const tidy = (value) => Math.round(value * 10) / 10;

/** A width or depth for a body, clamped to the smallest allowed. */
export function waterSize(value, key) {
  const min = key === "width" ? WATER_SIZE.minWidth : WATER_SIZE.minDepth;
  const number = Number(value);
  return tidy(Math.max(min, Number.isFinite(number) ? number : WATER_SIZE[key]));
}

/**
 * Add a body from a finished Water drag, the dragged rectangle, and select
 * it. A click adds nothing, so it returns null.
 */
export function commitWater(shape) {
  const [sx, sy] = shape.points[0];
  const [ex, ey] = shape.points[2];
  if (
    Math.abs(ex - sx) * editor.zoom < CLICK_SIZE &&
    Math.abs(ey - sy) * editor.zoom < CLICK_SIZE
  )
    return null;
  const width = waterSize(Math.abs(ex - sx), "width");
  const depth = waterSize(Math.abs(ey - sy), "depth");
  const body = { x: tidy(Math.min(sx, ex)), y: tidy(Math.min(sy, ey)), width, depth };
  waters().push(body);
  editor.selection = { kind: "water", index: waters().length - 1 };
  return body;
}

/** How wide a waterfall down the front starts out. */
const SPILL_WIDTH = 64;

/** Make the water pour down the body's front, from its middle, or stop it. */
export function toggleWaterSpill(body, on) {
  if (on) setWaterSpill(body, "width", SPILL_WIDTH);
  else delete body.spill;
}

/**
 * Set how wide (`width`) the water pours down the body's front, or where
 * (`position`, 0 at the left end to 100 at the right).
 */
export function setWaterSpill(body, key, value) {
  // No width at all would stop the water, which is the checkbox's to do.
  const wanted = key === "width" ? Math.max(Number(value) || 0, WATER_SIZE.minSpill) : value;
  const { spill } = normalizeWater({ ...body, spill: { ...body.spill, [key]: wanted } });
  body.spill = { width: tidy(spill.width), position: tidy(spill.position) };
}

/** Make a body lava, or water again, which throws no fireballs. */
export function setWaterKind(body, kind) {
  if (kind === "lava") {
    body.kind = kind;
    return;
  }
  delete body.kind;
  delete body.fireballs;
}

export const canAddFireball = (body) => (body.fireballs?.length ?? 0) < MOST_FIREBALLS;

/** Give a body of lava one more fireball, and say which it is. */
export function addFireball(body) {
  body.fireballs = normalizeFireballs([...(body.fireballs ?? []), {}]);
  return body.fireballs.length - 1;
}

export function removeFireball(body, index) {
  body.fireballs.splice(index, 1);
  if (!body.fireballs.length) delete body.fireballs;
}

/** Set one of a fireball's settings (see FIREBALL); a beat too short for how high it goes is raised to fit. */
export function setFireball(body, index, key, value) {
  const wanted = Math.max(Number(value) || 0, FIREBALL[key].min);
  const [set] = normalizeFireballs([{ ...body.fireballs[index], [key]: wanted }]);
  body.fireballs[index] = { position: tidy(set.position), height: tidy(set.height), every: Math.ceil(set.every * 10 - 1e-6) / 10, delay: tidy(set.delay) };
}

/** How long a fireball is in the way, for the inspector. */
export function fireballHint({ height, every }) {
  const flight = fireballFlight(height);
  return `In the air for ${tidy(flight)} s, then gone for ${tidy(every - flight)} s.`;
}

/** Make the surface climb during a run, or hold it still. */
export function toggleWaterRise(body, on) {
  if (on) setWaterRise(body, "height", WATER_RISE.height.initial);
  else delete body.rise;
}

/** Set how far (`height`) or how fast (`speed`) the surface climbs, or how long it waits first (`delay`). */
export function setWaterRise(body, key, value) {
  const wanted = Math.max(Number(value) || 0, WATER_RISE[key].min);
  const { rise } = normalizeWater({ ...body, rise: { ...body.rise, [key]: wanted, height: key === "height" ? wanted : body.rise.height } });
  body.rise = { height: tidy(rise.height), speed: tidy(rise.speed), delay: tidy(rise.delay) };
}

/** When the surface gets to the top of its climb, for the inspector. */
export function waterRiseHint({ rise }) {
  return rise ? `At the top ${tidy(rise.delay + rise.height / rise.speed)} s into the run.` : "";
}

/** What a body does to a rider, for the inspector. */
export function waterDepthHint(body) {
  if (isLava(body)) return "Any touch of it, or of what it pours or throws, ends the run.";
  return deepWater(body.depth)
    ? `Deep (over ${WATER_WIPEOUT_DEPTH}): wipes the rider out.`
    : `Shallow (up to ${WATER_WIPEOUT_DEPTH}): the bike rides through, slowed.`;
}

const END_HINTS = {
  still: () => "",
  pours: ({ drop }) => `Falls ${Math.round(drop)}.`,
  bank: () => "Held in by terrain, so nothing pours.",
  water: () => "Joins more water, so nothing pours.",
  short: ({ drop }) => `The drop is too small to pour (${Math.round(drop)} of ${FALL_MIN_DROP}).`,
  nowhere: () => "Nothing below to land on, so nothing pours.",
};

/**
 * What comes of pouring over an end of a body (`side` -1 left, 1 right), for
 * the inspector; empty where it isn't set to. `bodies` are the trail's,
 * normalized.
 */
export function waterEndHint(compiled, bodies, body, side) {
  const end = poolEnd(compiled, bodies, body, side);
  return END_HINTS[end.state](end);
}

const FLOW_ENDS = {
  pool: ({ pool }, bodies) => `in Water ${bodies.indexOf(pool) + 1}`,
  puddle: () => "in a puddle on the ground",
  joins: () => "in another waterfall",
  lost: () => "over an edge with nothing below",
};

/**
 * Where the water a body pours ends up when it flows on, for the inspector;
 * empty when it doesn't.
 */
export function waterFlowHint(compiled, bodies, body) {
  const ends = new Set(flowEnds(compiled, bodies, body).map((end) => FLOW_ENDS[end.kind](end, bodies)));
  return ends.size ? `Ends ${[...ends].join(" and ")}.` : "";
}
