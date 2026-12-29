// @ts-check
// Doors to set against a back wall: a plank door for a mill or a cottage, a
// panelled Copenhagen street door with a fanlight, and a nisse's own front
// door. Like every prop they sit on the 2-unit art grid, have no outlines, and
// are lit from the right: shaded on the left and underneath.
//
// Each is a cached sprite, with a footing under its step that prop-art.js cuts
// off along the ground, so a door stands level on a slope. The light from the
// nisse's hearth is drawn again as a glow.

import { onRim, RIM } from "./drawing-tools.js";

const STONE = { dark: "#4a524d", base: "#697872", mid: "#8b978c", light: "#aeb5a7" };
const TIMBER = { dark: "#4d3f2f", base: "#66543f", mid: "#806244", light: "#aa8a60" };
const IRON = { dark: "#3a403d", light: "#697872" };
const BRASS = { base: "#d9953a", light: "#ffe39a" };
const GLASS = { dark: "#3f5a5c", base: "#5b7f80", light: "#a9c4c0" };
const CLOG = { opening: "#66543f", base: "#c39664", light: "#ecc38b" };
const HEARTH = { flame: "#ffe39a", core: "#fff3be" };

/** @typedef {{ gap: string, dark: string, base: string, light: string }} Paint */
/** @type {Record<string, Paint>} */
const PAINT = {
  green: { gap: "#365345", dark: "#477158", base: "#568061", light: "#6f9a74" },
  blue: { gap: "#2f4f5a", dark: "#3f6f78", base: "#568f98", light: "#7fb4b4" },
  red: { gap: "#6b2420", dark: "#8a2f29", base: "#a8413a", light: "#c96a55" },
  wood: { gap: "#4d3f2f", dark: "#66543f", base: "#806244", light: "#aa8a60" },
  nisse: { gap: "#7d2620", dark: "#a8322a", base: "#c9433a", light: "#e8755b" },
};

/** How far a door's footing reaches below its anchor, for ground that falls away. */
export const DOOR_DEPTH = 16;

/** A doorway 54 tall and 28 wide between its posts: a timber frame over a stone doorstep and its footing. */
export function drawDoorway(rect) {
  rect(-18, -56, 2, 52, TIMBER.dark);
  rect(-16, -56, 2, 52, TIMBER.base);
  rect(14, -56, 2, 52, TIMBER.mid);
  rect(16, -56, 2, 52, TIMBER.light);
  rect(-20, -62, 40, 2, TIMBER.light);
  rect(-20, -60, 40, 2, TIMBER.mid);
  rect(-20, -58, 40, 2, TIMBER.dark);
  rect(-22, -4, 44, 2, STONE.light);
  rect(-22, -2, 44, 4, STONE.base);
  for (const x of [-22, -6, 10]) rect(x, -2, 2, 2, STONE.dark);
  rect(-22, 2, 44, RIM + DOOR_DEPTH - 2, STONE.dark);
}

/** A plank door on iron strap hinges. */
function drawPlankDoor(tools, paint) {
  const rect = onRim(tools);
  drawDoorway(rect);
  // The planks, each lit along its right edge, in shade under the lintel.
  rect(-14, -56, 28, 52, paint.base);
  for (const x of [-14, -8, -2, 4, 10]) rect(x, -56, 2, 52, paint.gap);
  for (const x of [-4, 2, 8, 12]) rect(x, -52, 2, 48, paint.light);
  rect(-14, -56, 28, 2, paint.gap);
  rect(-14, -54, 28, 2, paint.dark);
  rect(-12, -8, 26, 4, paint.dark);
  for (const y of [-46, -18]) {
    rect(-14, y, 20, 2, IRON.light);
    rect(-14, y + 2, 20, 2, IRON.dark);
    rect(6, y, 2, 2, IRON.dark);
  }
  // The latch.
  rect(8, -32, 4, 2, IRON.light);
  rect(8, -30, 2, 4, IRON.dark);
  rect(10, -30, 2, 4, IRON.light);
}

/** A panelled double door under a three-paned fanlight, in a stone surround up two steps. */
function drawStreetDoor(tools, paint) {
  const rect = onRim(tools);
  // Pilasters on plinths, under a cornice.
  rect(-26, -82, 4, 76, STONE.base);
  rect(-22, -82, 2, 76, STONE.dark);
  rect(20, -82, 4, 76, STONE.mid);
  rect(24, -82, 2, 76, STONE.light);
  rect(-28, -14, 8, 8, STONE.base);
  rect(20, -14, 6, 8, STONE.mid);
  rect(26, -14, 2, 8, STONE.light);
  rect(-28, -92, 56, 2, STONE.mid);
  rect(-30, -90, 60, 4, STONE.light);
  rect(-30, -86, 60, 2, STONE.dark);
  rect(-26, -84, 52, 4, STONE.mid);
  // The fanlight, over its transom.
  rect(-20, -80, 40, 14, paint.dark);
  rect(-20, -80, 40, 2, paint.gap);
  for (const x of [-18, -4, 10]) {
    rect(x, -78, 8, 12, GLASS.dark);
    rect(x + 4, -78, 4, 4, GLASS.light);
    rect(x + 2, -74, 4, 4, GLASS.base);
  }
  rect(-20, -66, 40, 2, paint.light);
  rect(-20, -64, 40, 2, paint.gap);
  // Two leaves with two raised panels each.
  rect(-20, -62, 40, 56, paint.base);
  rect(-20, -62, 2, 56, paint.dark);
  rect(18, -62, 2, 56, paint.light);
  for (const x of [-16, 4])
    for (const [y, height] of [[-58, 24], [-28, 16]]) {
      rect(x, y, 12, height, paint.gap);
      rect(x + 2, y + 2, 10, height - 2, paint.light);
      rect(x + 2, y + 2, 8, height - 4, paint.base);
      rect(x + 2, y + 2, 2, height - 4, paint.dark);
    }
  rect(-2, -62, 2, 56, paint.light);
  rect(0, -62, 2, 56, paint.gap);
  rect(-20, -10, 40, 4, paint.dark);
  // The letter slot and the handle.
  rect(-14, -32, 8, 2, BRASS.light);
  rect(-14, -30, 8, 2, BRASS.base);
  rect(2, -34, 2, 4, BRASS.light);
  rect(2, -30, 2, 2, BRASS.base);
  // Granite steps and their footing.
  rect(-26, -6, 52, 2, STONE.light);
  rect(-26, -4, 52, 2, STONE.base);
  rect(-30, -2, 60, 2, STONE.mid);
  rect(-30, 0, 60, RIM + DOOR_DEPTH, STONE.dark);
}

/** The middle of the heart in a nisse's door, where its light comes from. */
export const NISSE_DOOR_HEART = { x: 0, y: -26 - RIM };

/** The heart cut in a nisse's door, with the light of the hearth behind it. */
export function drawNisseDoorHeart(tools) {
  const rect = onRim(tools);
  for (const x of [-6, 2]) rect(x, -30, 4, 2, HEARTH.flame);
  rect(-6, -28, 12, 4, HEARTH.core);
  for (const x of [-6, 4]) rect(x, -26, 2, 2, HEARTH.flame);
  rect(-4, -24, 8, 2, HEARTH.flame);
  rect(-2, -22, 4, 2, HEARTH.flame);
}

/** A round-topped red door just taller than a nisse in its hat, with its clogs left outside. */
function drawNisseDoor(tools, paint) {
  const rect = onRim(tools);
  // The frame and the arch over it.
  rect(-14, -36, 2, 34, TIMBER.dark);
  rect(-12, -36, 2, 34, TIMBER.base);
  rect(10, -36, 2, 34, TIMBER.mid);
  rect(12, -36, 2, 34, TIMBER.light);
  rect(-12, -38, 20, 2, TIMBER.base);
  rect(8, -38, 4, 2, TIMBER.light);
  rect(-10, -40, 14, 2, TIMBER.mid);
  rect(4, -40, 6, 2, TIMBER.light);
  rect(-6, -42, 12, 2, TIMBER.light);
  // The planks, narrowing under the arch.
  for (let y = -38; y < 0; y += 2) {
    const half = y === -38 ? 4 : y === -36 ? 8 : 10;
    for (let x = -half; x < half; x += 2) {
      const across = ((x + 10) / 2) % 5;
      rect(x, y, 2, 2, x === -half || y === -38 ? paint.dark : across === 0 ? paint.gap : across === 4 ? paint.light : paint.base);
    }
  }
  rect(-10, -6, 20, 2, paint.dark);
  rect(-8, -34, 6, 2, IRON.dark);
  rect(-10, -12, 8, 2, IRON.dark);
  drawNisseDoorHeart(tools);
  rect(6, -18, 2, 2, BRASS.light);
  rect(6, -16, 2, 2, BRASS.base);
  // The step and its footing.
  rect(-16, -4, 32, 2, TIMBER.light);
  rect(-16, -2, 32, 2, TIMBER.base);
  rect(-16, 0, 32, RIM + DOOR_DEPTH, TIMBER.dark);
  for (const x of [18, 22]) {
    rect(x, -4, 2, 2, CLOG.light);
    rect(x + 2, -4, 2, 2, CLOG.opening);
    rect(x, -2, 4, 2, CLOG.base);
  }
}

/** The bounds of a door in a doorway (see drawDoorway). */
export const DOORWAY_BOUNDS = [-22, -62 - RIM, 22, DOOR_DEPTH];
const STREET_BOUNDS = [-30, -92 - RIM, 30, DOOR_DEPTH];

/**
 * Every door by its prop type: the bounds of its sprite, and how it is drawn.
 * @type {Record<string, { bounds: number[], draw: (tools: any) => void }>}
 */
export const DOORS = {
  door: { bounds: DOORWAY_BOUNDS, draw: (tools) => drawPlankDoor(tools, PAINT.green) },
  "door-blue": { bounds: DOORWAY_BOUNDS, draw: (tools) => drawPlankDoor(tools, PAINT.blue) },
  "door-wood": { bounds: DOORWAY_BOUNDS, draw: (tools) => drawPlankDoor(tools, PAINT.wood) },
  "street-door": { bounds: STREET_BOUNDS, draw: (tools) => drawStreetDoor(tools, PAINT.green) },
  "street-door-blue": { bounds: STREET_BOUNDS, draw: (tools) => drawStreetDoor(tools, PAINT.blue) },
  "street-door-red": { bounds: STREET_BOUNDS, draw: (tools) => drawStreetDoor(tools, PAINT.red) },
  "nisse-door": { bounds: [-16, -42 - RIM, 26, DOOR_DEPTH], draw: (tools) => drawNisseDoor(tools, PAINT.nisse) },
};
