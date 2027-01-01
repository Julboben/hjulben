// @ts-check
// Props for a working harbour: a timber railing in panels to stand side by
// side, a cast-iron bollard with a rope made fast to it, a rack of fish hung up
// to dry, an old ship's anchor, and the hoist over a warehouse's loft door. The
// railing and the hoist suit a mill, a farm or a mine as well.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right. Each
// is a cached sprite, except for the hoist's rope and load, which swing.

import { lanternSway } from "./cave-props.js";
import { cellSheet, rect } from "./cell-sheet.js";
import { onRim, RIM } from "./drawing-tools.js";

const WOOD = { deep: "#4c3323", dark: "#664730", base: "#86603f", plank: "#a17850", light: "#b98f63", tip: "#d0aa7c" };
const IRON = { deep: "#22282b", dark: "#333b3e", base: "#475154", light: "#66726f", tip: "#8a9690" };
const ROPE = { dark: "#8d7448", base: "#b89a62", light: "#dcc48c" };
const FISH = { dark: "#94815f", base: "#b9a47c", light: "#d8c79f", tip: "#ece0bf" };
const SACK = { deep: "#8a7654", dark: "#a8926b", base: "#c4af86", light: "#dccaa2" };

/** How far the footing of what stands on a quay reaches below its anchor, for ground that falls away. */
export const HARBOUR_DEPTH = 12;

/** A post 6 wide from `top` down to `bottom`, lit on its right. */
function drawPost(box, x, top, bottom) {
  box(x, top, 2, bottom - top, WOOD.dark);
  box(x + 2, top, 2, bottom - top, WOOD.base);
  box(x + 4, top, 2, bottom - top, WOOD.light);
}

// ---------------------------------------------------------------- railing

/** How far apart panels of timber railing stand to share a post. */
export const TIMBER_RAILING_LENGTH = 84;
export const TIMBER_RAILING_BOUNDS = [-48, -36 - RIM, 46, 2];

/** A panel of timber railing, 36 tall: two rails bolted to three capped posts. */
export function drawTimberRailing(tools) {
  const box = onRim(tools);
  for (const [y, height] of [[-32, 6], [-18, 4]])
    for (let x = -40; x < 38; x += 2) {
      // A knot here and there in the grain.
      box(x, y, 2, 2, (x * 7) % 26 === 0 ? WOOD.plank : WOOD.light);
      box(x, y + 2, 2, height - 2, (x * 5) % 34 === 0 ? WOOD.dark : WOOD.base);
      box(x, y + height, 2, 2, WOOD.deep);
    }
  for (const x of [-46, -4, 38]) {
    drawPost(box, x, -32, RIM + 2);
    box(x - 2, -36, 8, 2, WOOD.light);
    box(x + 6, -36, 2, 2, WOOD.tip);
    box(x - 2, -34, 10, 2, WOOD.dark);
    for (const y of [-30, -16]) box(x + 2, y, 2, 2, IRON.dark);
  }
}

// ---------------------------------------------------------------- bollard

/** A cast-iron bollard about 26 tall, with three turns of rope round it and the rest coiled at its foot. */
function drawBollard(tools) {
  const box = onRim(tools);
  const drum = (y, height, half) => {
    for (let x = -half; x < half; x += 2) {
      const across = (x + half) / (2 * half);
      box(x, y, 2, height, across < 0.2 ? IRON.deep : across < 0.45 ? IRON.dark : across < 0.7 ? IRON.base : across < 0.88 ? IRON.light : IRON.tip);
    }
  };
  drum(-26, 2, 6);
  drum(-24, 4, 10);
  drum(-20, 2, 8);
  drum(-18, 12, 6);
  drum(-6, 2, 8);
  drum(-4, 4 + RIM + HARBOUR_DEPTH, 12);
  box(-6, -26, 10, 2, IRON.light);
  for (const y of [-16, -12, -8]) {
    box(-8, y, 10, 2, ROPE.base);
    box(2, y, 6, 2, ROPE.light);
    box(-8, y + 2, 16, 2, ROPE.dark);
    for (const x of [-6, 0, 6]) box(x, y, 2, 2, ROPE.dark);
  }
  box(6, -10, 6, 2, ROPE.base);
  box(10, -8, 4, 2, ROPE.dark);
  for (const [y, from, to] of [[-6, 14, 34], [-4, 12, 38], [-2, 12, 36]])
    for (let x = from; x < to; x += 2) box(x, y, 2, 2, (x + y) % 6 === 0 ? ROPE.dark : y === -6 ? ROPE.light : ROPE.base);
}

// -------------------------------------------------------------- fish rack

/** The fish on each rail of the rack: the rail's height, and where each hangs and how long it is. */
const CATCH = [
  { y: -58, fish: [[-44, 14], [-28, 16], [-14, 12], [16, 16], [30, 12], [46, 14]] },
  { y: -26, fish: [[-44, 16], [-30, 12], [-14, 14], [14, 14], [30, 16], [44, 12]] },
];

/** A fish split down the middle and tied by its tail at (x, y), `length` long, to dry head down. */
function drawDryingFish(box, x, y, length) {
  box(x - 2, y - 2, 4, 2, ROPE.dark);
  box(x - 4, y, 8, 2, FISH.light);
  box(x - 2, y + 2, 4, 2, FISH.base);
  for (let down = 0; down < length; down += 2) {
    const half = down < 2 ? 4 : down < length - 4 ? 6 : down < length - 2 ? 4 : 2;
    box(x - half, y + 4 + down, half, 2, FISH.dark);
    if (half > 2) box(x - half + 2, y + 4 + down, half - 2, 2, FISH.base);
    box(x, y + 4 + down, half, 2, FISH.light);
    box(x + half - 2, y + 4 + down, 2, 2, FISH.tip);
    if (down > 0 && down < length - 4) box(x, y + 4 + down, 2, 2, FISH.dark);
  }
}

/** A rack 140 wide and 76 tall, two rails lashed to three posts, with split fish hung up to dry. */
function drawFishRack(tools) {
  const box = onRim(tools);
  for (const y of [-68, -36]) {
    box(-70, y, 140, 2, WOOD.light);
    box(-70, y + 2, 140, 4, WOOD.base);
    box(-70, y + 6, 140, 2, WOOD.deep);
  }
  for (const x of [-60, -2, 56]) {
    drawPost(box, x, -74, RIM + HARBOUR_DEPTH);
    box(x, -76, 6, 2, WOOD.tip);
    for (const y of [-66, -34]) {
      box(x - 2, y, 10, 4, ROPE.base);
      box(x - 2, y + 4, 10, 2, ROPE.dark);
    }
  }
  for (const { y, fish } of CATCH) for (const [x, length] of fish) drawDryingFish(box, x, y, length);
}

// ----------------------------------------------------------------- anchor

/** A ship's anchor put ashore, about 100 tall: leaning on its wooden stock, its crown on the ground. */
function drawAnchor(tools) {
  const sheet = cellSheet();
  const iron = (across, width) => (across === 0 ? IRON.tip : across + 2 >= width ? IRON.deep : across < width / 2 ? IRON.light : IRON.base);
  // The arms, a bow from fluke to fluke, thickest at the crown where the shank meets them.
  sheet.limb([[-8, -20], [4, -10], [18, -4]], iron, 6, 12);
  sheet.limb([[60, -46], [56, -28], [46, -14], [32, -6], [18, -4]], iron, 4, 12);
  sheet.poly([[-18, -30], [-6, -26], [10, -12], [2, -10], [-12, -16]], IRON.light);
  sheet.line([[-16, -30], [-4, -26], [8, -14]], IRON.tip);
  sheet.line([[-12, -18], [2, -10]], IRON.dark);
  sheet.poly([[62, -52], [66, -36], [58, -20], [50, -22], [54, -38]], IRON.base);
  sheet.line([[62, -50], [64, -36], [58, -22]], IRON.tip);
  sheet.line([[56, -40], [52, -24]], IRON.dark);
  // The shank, from the stock down to the crown.
  sheet.limb([[-30, -50], [26, -8]], iron, 10, 12);
  // The stock: two baulks of oak round the shank, held by iron bands.
  const top = [-10, -100], foot = [-50, HARBOUR_DEPTH - 2];
  const at = (along) => [top[0] + (foot[0] - top[0]) * along, top[1] + (foot[1] - top[1]) * along];
  const oak = (across, width) => (across === 0 ? WOOD.deep : across + 2 >= width ? WOOD.light : across < width / 2 - 1 ? WOOD.dark : WOOD.base);
  sheet.limb([at(0), at(0.45)], oak, 8, 14);
  sheet.limb([at(0.45), at(1)], oak, 14, 8);
  for (const along of [0.1, 0.3, 0.62, 0.84]) {
    const [x, y] = at(along);
    // Square across the stock, which leans.
    for (let across = 0; across < 16; across += 2) {
      sheet.put(x - 8 + across, y - 2 + across * 0.35, across > 10 ? IRON.tip : IRON.light);
      sheet.put(x - 8 + across, y + across * 0.35, across > 10 ? IRON.base : IRON.deep);
    }
  }
  // The eye through the shank's head, and the ring hanging in it.
  const [x, y] = at(0.45);
  rect(sheet, x - 6, y - 6, 12, 12, (across, down) => (down === 0 || across === 10 ? IRON.tip : across === 0 || down === 10 ? IRON.deep : IRON.base));
  for (const [dx, dy] of [[-10, -4], [-12, -2], [-14, 0], [-14, 2], [-14, 4], [-12, 6], [-10, 8], [-8, 8], [-6, 6]]) {
    sheet.put(x + dx, y + dy, IRON.light);
    sheet.put(x + dx, y + dy + 2, IRON.dark);
  }
  sheet.flush(tools);
}

/**
 * What stands upright on a quay, by its prop type: the bounds of its sprite, and how it is drawn.
 * @type {Record<string, { bounds: number[], draw: (tools: any) => void }>}
 */
export const HARBOUR = {
  bollard: { bounds: [-12, -26 - RIM, 38, HARBOUR_DEPTH], draw: drawBollard },
  "fish-rack": { bounds: [-70, -76 - RIM, 70, HARBOUR_DEPTH], draw: drawFishRack },
  anchor: { bounds: [-54, -100, 66, HARBOUR_DEPTH], draw: drawAnchor },
};

// ------------------------------------------------------------- loft hoist

/** The hoist's beam, from where it comes out of the wall at (0, 0). */
export const HOIST_BOUNDS = [-14, -12, 62, 42];
/** Where the rope comes off the hoist's pulley, and how long it hangs. */
export const HOIST_ROPE = { x: 52, y: 10, length: 66 };
/** The bounds of the hoist's load, from the end of its rope. */
export const HOIST_LOAD_BOUNDS = [-20, 0, 22, 44];
/** How far to its right a hoist's load can swing. */
export const HOIST_REACH = 98;
/** How far below its beam a hoist's load hangs. */
export const HOIST_HANG = HOIST_ROPE.y + HOIST_ROPE.length + HOIST_LOAD_BOUNDS[3];

/** A braced beam sticking out of a wall, with a pulley under its end and the rope's free end hanging from it. */
export function drawHoist(tools) {
  const sheet = cellSheet();
  rect(sheet, -14, -12, 76, 8, (across, down) => (down === 0 ? WOOD.tip : down === 6 ? WOOD.dark : across === 0 ? WOOD.base : across === 74 ? WOOD.light : WOOD.plank));
  // The post up the wall, and the brace from its foot out to the beam.
  rect(sheet, -6, -4, 8, 34, (across) => (across === 0 ? WOOD.dark : across === 6 ? WOOD.light : WOOD.base));
  for (let out = 0; out < 30; out += 2) {
    rect(sheet, 2 + out, 26 - out, 4, 2, WOOD.plank);
    rect(sheet, 2 + out, 28 - out, 4, 2, WOOD.dark);
  }
  for (let y = 10; y < 40; y += 2) sheet.put(42, y, y % 6 ? ROPE.base : ROPE.dark);
  rect(sheet, 40, 40, 6, 2, ROPE.light);
  rect(sheet, 46, -4, 2, 4, IRON.dark);
  for (const [y, half] of [[0, 4], [2, 6], [4, 6], [6, 6], [8, 4]]) rect(sheet, 48 - half, y, half * 2, 2, y < 4 ? IRON.light : IRON.base);
  sheet.put(46, 4, IRON.tip);
  sheet.flush(tools);
}

/** Three sacks in a sling on a pallet, hanging from a hook at (0, 0). */
export function drawHoistLoad(tools) {
  const sheet = cellSheet();
  rect(sheet, -2, 0, 6, 4, IRON.dark);
  sheet.put(0, 4, IRON.light);
  for (let out = 0; out <= 14; out += 2) {
    sheet.put(-out, 6 + out / 2, ROPE.dark);
    sheet.put(out, 6 + out / 2, ROPE.base);
  }
  // Each tied at the neck, the one on top leaning over the other two.
  for (const [middle, top] of [[-10, 16], [10, 16], [0, 12]])
    for (let down = 0; down < 26; down += 2) {
      const half = down < 4 ? 4 : down < 8 || down > 22 ? 8 : 10;
      rect(sheet, middle - half, top + down, half * 2 + 2, 2, (x) => {
        const across = x / (half * 2 + 2);
        return down === 4 ? ROPE.dark : across < 0.15 ? SACK.deep : across < 0.4 ? SACK.dark : across < 0.8 ? SACK.base : SACK.light;
      });
    }
  rect(sheet, -20, 40, 42, 2, WOOD.light);
  rect(sheet, -20, 42, 42, 2, WOOD.dark);
  sheet.flush(tools);
}

/** The rope down to the hoist's load, swung `swing` radians from straight down. Returns where its end is. */
export function drawHoistRope({ pixelRect }, swing) {
  for (let down = 0; down < HOIST_ROPE.length; down += 2)
    pixelRect(HOIST_ROPE.x + lanternSway(down, swing), HOIST_ROPE.y + down, 2, 2, (down / 2) % 3 ? ROPE.base : ROPE.dark, 2);
  return [HOIST_ROPE.x + lanternSway(HOIST_ROPE.length, swing), HOIST_ROPE.y + HOIST_ROPE.length];
}
