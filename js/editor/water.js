// Water bodies in the editor: drawing them with the Water tool, and where
// their handle sits. A body is grabbed and moved by the middle of its surface.
import { WATER_SIZE, WATER_WIPEOUT_DEPTH, deepWater, normalizeWater } from "../water.js";
import { FALL_MIN_DROP, poolEnd } from "../waterfall.js";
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

/**
 * Set how wide (`width`, 0 for not at all) the water pours over the body's
 * front, or where (`position`, 0 at the left end to 100 at the right).
 */
export function setWaterSpill(body, key, value) {
  const { spill } = normalizeWater({ ...body, spill: { ...body.spill, [key]: value } });
  if (spill) body.spill = { width: tidy(spill.width), position: tidy(spill.position) };
  else delete body.spill;
}

/** What a body of this depth does to a rider, for the inspector. */
export function waterDepthHint(depth) {
  return deepWater(depth)
    ? `Deep (over ${WATER_WIPEOUT_DEPTH}): wipes the rider out.`
    : `Shallow (up to ${WATER_WIPEOUT_DEPTH}): the bike rides through, slowed.`;
}

const END_HINTS = {
  pours: ({ drop }) => `pours over, falls ${Math.round(drop)}.`,
  bank: () => "held in by terrain.",
  water: () => "joins more water.",
  short: ({ drop }) => `open, but the drop is too small (${Math.round(drop)} of ${FALL_MIN_DROP}).`,
  nowhere: () => "open, but nothing below to land on.",
  kept: () => "open, but kept from pouring over.",
};

/**
 * What the water does at an end of a body (`side` -1 left, 1 right) and why,
 * for the inspector. `bodies` are the trail's, normalized.
 */
export function waterEndHint(compiled, bodies, body, side) {
  const end = poolEnd(compiled, bodies, body, side);
  return `${side < 0 ? "Left" : "Right"} end: ${END_HINTS[end.state](end)}`;
}
