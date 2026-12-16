// @ts-check
// Things people leave by a lake: a pair of mooring posts with a rope between
// them, a fishing rod set up on the bank with a stool and a bucket, and a
// rowing boat turned keel up on trestles.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. Each is drawn once
// into a sprite. Decoration only: they never touch the simulation.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";

const snap = (value) => Math.round(value / 2) * 2;
const WOOD = { deep: "#3a3128", dark: "#4d3f2f", base: "#66543f", light: "#856d4f", tip: "#aa8a60" };
const STEEL = { deep: "#4a524d", dark: "#697872", base: "#8b978c", light: "#aeb5a7", tip: "#d9dccb" };
const WHITE = { dark: "#b5bcae", base: "#f4e9d1", light: "#fffdf4" };
const INK = "#3a403d";
const ROPE = { dark: "#aa8a60", light: "#e6d2a3" };

/** Fills a rectangle; `color` is a colour, or picks one from how far across and down it a cell is. */
function rect(sheet, x, y, width, height, color) {
  for (let row = 0; row < height; row += 2)
    for (let column = 0; column < width; column += 2)
      sheet.put(x + column, y + row, typeof color === "function" ? color(column, row) : color);
}

/** An upright post, shaded on the left and lit on the right. */
const post = (sheet, x, y, width, height) =>
  rect(sheet, x, y, width, height, (across) => (across === 0 ? WOOD.dark : across >= width - 2 ? WOOD.light : WOOD.base));

// ------------------------------------------------------------ mooring posts

/** The posts' left edges and their width: each goes down to the bed under it. */
export const MOORING_POSTS = { xs: [-38, 24], width: 10 };
/** The deepest water the posts are drawn down through, in world units. */
export const MOORING_DEPTH = 240;
/** Bounds of the posts' sprite, with their waterline at y = 0. */
export const MOORING_BOUNDS = [-40, -46, 36, MOORING_DEPTH];

/** Two mooring posts standing in water that is level with y = 0, with a rope slung between them. drawing.js cuts their feet to the bed. */
export function drawMooringPosts(tools) {
  const sheet = cellSheet();
  const { xs, width } = MOORING_POSTS;
  xs.forEach((x, index) => {
    const height = [44, 36][index];
    post(sheet, x, -height, width, height + MOORING_DEPTH);
    // A sawn top, gone white under the gulls.
    rect(sheet, x, -height, width, 2, WOOD.tip);
    rect(sheet, x + 2, -height + 2, width - 4, 2, WHITE.dark);
    for (let y = -height + 6; y < MOORING_DEPTH; y += 2)
      if (desertNoise(x + y, 4) > 0.72) sheet.put(x + 2 + snap(desertNoise(y, x) * (width - 6)), y, WOOD.deep);
    // Weed round the waterline.
    rect(sheet, x, -4, width, 12, (across, down) =>
      desertNoise(across + x, down) > 0.35 + down * 0.03
        ? ["#3d6452", "#477158", "#618b66"][Math.min(2, Math.floor(across / 4))]
        : across === 0 ? WOOD.deep : WOOD.dark);
    rect(sheet, x, -height + 8, width, 6, (across, down) => (down === 2 || across === 0 ? ROPE.dark : ROPE.light));
  });
  const rope = [[-28, -32], [-20, -20], [-8, -14], [6, -16], [16, -20], [24, -24]];
  sheet.line(rope.map(([x, y]) => [x, y + 2]), ROPE.dark);
  sheet.line(rope, ROPE.light);
  sheet.line([[-34, -30], [-36, -18], [-34, -8]], ROPE.light);
  rect(sheet, -36, -8, 4, 4, "#c2a674");
  sheet.flush(tools);
}

// ------------------------------------------------------------- fishing rod

/** The rod's tip, and how far past it the float lies, from the prop's anchor. */
export const ROD_TIP = { x: 96, y: -88 };
export const ROD_FLOAT_X = 104;
/** How far below its anchor the water under the tip may be for the line to reach it. */
export const ROD_REACH = 200;
/** Where the float hangs with no water to lie on. */
const REELED_IN = -46;
/** The parts of the set, each drawn at the ground under its `x`: the rod on its forked stick, the stool and the bucket. */
export const FISHING_PARTS = [{ part: "stool", x: -36 }, { part: "bucket", x: -8 }, { part: "rod", x: 22 }];
/** Bounds of each part's sprite. */
export const FISHING_BOUNDS = { stool: [-50, -26, -22, 2], bucket: [-18, -32, 4, 2], rod: [0, -92, 100, 2] };

/** One `part` of a fishing set: see FISHING_PARTS. */
export function drawFishingPart(tools, part) {
  const sheet = cellSheet();
  if (part === "stool") {
    // A folding stool with a canvas seat.
    sheet.line([[-44, -20], [-28, 0]], WOOD.tip);
    sheet.line([[-28, -20], [-44, 0]], WOOD.light);
    rect(sheet, -48, -24, 24, 4, (_, down) => (down ? "#3d6452" : "#618b66"));
  } else if (part === "bucket") {
    // The day's catch, tail up.
    sheet.line([[-16, -18], [-12, -26], [-4, -26], [0, -18]], STEEL.dark);
    sheet.poly([[-10, -18], [-12, -26], [-8, -24], [-4, -18]], "#568f98");
    sheet.poly([[-14, -28], [-6, -28], [-8, -22], [-12, -22]], "#3f6f78");
    sheet.put(-10, -24, "#83d1ce");
    rect(sheet, -16, -18, 18, 20, (across, down) =>
      down < 2 ? STEEL.tip : across < (down < 10 ? 2 : 4) ? STEEL.deep : across > 12 ? STEEL.light : down === 6 ? STEEL.dark : STEEL.base);
  } else {
    sheet.line([[22, 0], [22, -24]], WOOD.base);
    sheet.line([[22, -24], [18, -30]], WOOD.base);
    sheet.line([[22, -24], [26, -30]], WOOD.light);
    sheet.line([[2, -10], [22, -26]], "#c39664");
    sheet.line([[2, -8], [14, -18]], WOOD.base);
    sheet.line([[22, -26], [60, -56], [ROD_TIP.x, ROD_TIP.y]], "#d9953a");
    for (const [x, y] of [[40, -40], [60, -56], [80, -74]]) sheet.put(x, y, "#d63b2c");
    // The reel under the grip.
    for (let y = -20; y < -8; y += 2)
      for (let x = 10; x < 22; x += 2)
        if ((x + 1 - 16) ** 2 + (y + 1 + 14) ** 2 < 26) sheet.put(x, y, x > 16 ? STEEL.tip : STEEL.dark);
    rect(sheet, 22, -14, 2, 2, INK);
  }
  sheet.flush(tools);
}

/** How far a nibble pulls the float under at `time`, in world units: a tug or two now and then. */
export function floatDip(time, phase) {
  const into = (time + phase * 9) % 9;
  return time > 0 && into < 1.1 && into % 0.55 < 0.2 ? 4 : 0;
}

/**
 * The line from the tip of the rod, at `tipY`, down to the float. `surface` is
 * the y of the water it lies on, or null to hang it in the air.
 */
export function drawFishingLine({ pixelRect }, tipY, surface) {
  const floatY = snap(surface ?? REELED_IN);
  const top = tipY + 2;
  // It falls almost straight, so it is a few upright runs, each a cell further out.
  const length = floatY - 4 - top;
  const runs = (ROD_FLOAT_X - ROD_TIP.x) / 2 + 1;
  for (let i = 0; i < runs; i++) {
    const from = snap(top + (length * i) / runs);
    const to = snap(top + (length * (i + 1)) / runs);
    if (to > from) pixelRect(ROD_TIP.x + i * 2, from, 2, to - from, STEEL.tip, 2);
  }
  const x = ROD_FLOAT_X;
  pixelRect(x, floatY - 8, 2, 4, INK, 2);
  pixelRect(x - 2, floatY - 4, 6, 4, "#d63b2c", 2);
  pixelRect(x - 2, floatY, 6, 4, WHITE.light, 2);
}

// ------------------------------------------------------------ upturned boat

export const UPTURNED_BOAT_BOUNDS = [-68, -50, 78, 4];
const PAINT = { dark: "#3f6f78", base: "#568f98", light: "#7fb3b4", tip: "#a9d3cf" };
// Grass left long round it, as [x, height, which way it leans].
const LONG_GRASS = [[-62, 12, -1], [-56, 18, 1], [-50, 10, -1], [-20, 8, 1], [4, 10, -1], [12, 6, 1], [50, 16, 1], [56, 12, -1], [62, 18, 1], [68, 8, 1]];

/** A clinker-built rowing boat laid up for the winter, keel up on two trestles, its bow to the right. */
export function drawUpturnedBoat(tools) {
  const sheet = cellSheet();
  for (const x of [-38, 30]) {
    post(sheet, x, -16, 6, 20);
    rect(sheet, x - 4, -18, 14, 4, (_, down) => (down ? WOOD.base : WOOD.tip));
  }
  // The planks, each overlapping the next, drawing in to the bow.
  for (let y = -46; y < -18; y += 2) {
    const down = y + 46;
    const left = snap(-54 - down * 0.1);
    const right = 30 + Math.sqrt(Math.max(0, (down - 2) / 28)) * 38;
    for (let x = left; x < right; x += 2) {
      const lap = down % 8 === 6;
      let color = lap ? PAINT.dark : down % 8 === 0 ? PAINT.light : PAINT.base;
      if (x < left + 4) color = PAINT.dark;
      else if (x > right - 6) color = lap ? PAINT.base : PAINT.tip;
      // Weathered patches in the paint.
      else if (!lap && desertNoise(x >> 3, down >> 3) > 0.86 && (x + y) % 8 < 4 && desertNoise(x, y) > 0.4) color = PAINT.dark;
      sheet.put(x, y, color);
    }
  }
  rect(sheet, -58, -20, 128, 4, (_, down) => (down ? WHITE.dark : WHITE.light));
  // The keel, running down into the stem.
  rect(sheet, -54, -48, 86, 4, (_, down) => (down ? WOOD.light : WOOD.tip));
  sheet.line([[32, -48], [44, -44], [56, -36]], WOOD.tip);
  rect(sheet, -54, -46, 4, 26, (across) => (across ? WOOD.light : WOOD.base));
  for (const [x, height, way] of LONG_GRASS)
    sheet.line([[x, 2], [x + way, -height * 0.6], [x + way * 4, -height]], height > 11 ? "#618b66" : "#477158");
  sheet.flush(tools);
}
