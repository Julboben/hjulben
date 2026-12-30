// @ts-check
// Farm props. Each is drawn in the coordinates of its original 2-unit art
// grid, from the top-left corner, and shifted so x = 0 is roughly its centre
// and y = 0 is the ground it stands on.

import { desertNoise } from "./desert-props.js";

// Colours the farm props add to the palette: tyre rubber and shirt cloth.
const RUBBER = { dark: "#3a403d", base: "#4a524d", light: "#5b645e" };
const CLOTH = { dark: "#3f6f78", base: "#568f98", light: "#83d1ce" };
export const FARM_WOOD = {
  dark: "#4d3f2f",
  base: "#66543f",
  plank: "#806244",
  light: "#856d4f",
  tip: "#aa8a60",
  cut: "#c39664",
};
const FARM_STRAW = { dark: "#d9953a", base: "#f1b95d", light: "#ffe39a" };
const FARM_LEAF = { stem: "#3d6452", dark: "#477158", mid: "#568061", light: "#618b66" };
// The start pennant's reds. Darker than a collectible apple, and these never
// glow or bob, so they don't read as something to pick up.
const PROP_APPLE = { base: "#d63b2c", shade: "#a8322a", shine: "#e8755b" };

// Draws [x, y, width, height, colour] rectangles shifted by (dx, dy).
export function drawFarmRects({ pixelRect }, rects, dx, dy) {
  for (const [x, y, width, height, color] of rects)
    pixelRect(x + dx, y + dy, width, height, color, 2);
}

const FARM_APPLE = [
  [2, 2, 4, 8, PROP_APPLE.base],
  [0, 4, 8, 4, PROP_APPLE.base],
  [0, 4, 2, 4, PROP_APPLE.shade],
  [2, 8, 2, 2, PROP_APPLE.shade],
  [4, 4, 2, 2, PROP_APPLE.shine],
  [4, 0, 2, 2, FARM_WOOD.dark],
  [6, 0, 2, 2, FARM_LEAF.light],
];

// Fresher wood than the rest of the farm's, so the boards stand out from the gaps.
const CRATE_WOOD = { gap: "#33281e", nail: "#3a3027", light: "#96764f" };
/**
 * A crate's boards from the top, [y, face, lit edge], and the dark between them.
 * @type {[number, string, string][]}
 */
const CRATE_BOARDS = [
  [2, CRATE_WOOD.light, FARM_WOOD.cut],
  [12, FARM_WOOD.plank, FARM_WOOD.tip],
  [20, FARM_WOOD.plank, CRATE_WOOD.light],
];

// One slatted crate, 40 × 28, its top left at (x, y). `seed` places the grain.
function drawCrate(tools, x, y, seed) {
  const rects = [[0, 0, 40, 28, CRATE_WOOD.gap]];
  CRATE_BOARDS.forEach(([top, face, edge], index) => {
    const grain = Math.floor(desertNoise(seed, index) * 8) * 2;
    rects.push(
      [2, top, 36, 6, face],
      [2, top, 36, 2, edge],
      [2, top + 4, 36, 2, FARM_WOOD.base],
      [8 + grain, top + 2, 8, 2, index ? FARM_WOOD.base : FARM_WOOD.plank],
      [22 - Math.floor(grain / 4) * 2, top + 2, 4, 2, index ? CRATE_WOOD.light : FARM_WOOD.tip],
    );
  });
  // Corner posts over the ends of the boards, a nail through each into every board.
  rects.push(
    [0, 0, 6, 28, FARM_WOOD.base],
    [4, 0, 2, 28, FARM_WOOD.plank],
    [0, 0, 6, 2, FARM_WOOD.tip],
    [34, 0, 6, 28, CRATE_WOOD.light],
    [38, 0, 2, 28, FARM_WOOD.cut],
    [34, 0, 6, 2, FARM_WOOD.cut],
    [32, 2, 2, 24, FARM_WOOD.base],
  );
  for (const nail of [4, 14, 22]) rects.push([2, nail, 2, 2, CRATE_WOOD.nail], [36, nail, 2, 2, FARM_WOOD.dark]);
  drawFarmRects(tools, rects, x, y);
}

// 88 × 56: two crates with a third stacked on top. They are empty, so they
// can hold anything: apple props fill them in the orchard.
export function drawCrates(tools) {
  drawCrate(tools, -48, -28, 1);
  drawCrate(tools, -4, -28, 2);
  drawCrate(tools, -26, -56, 5);
}

// 8 × 10: one small apple, to hang in a tree or fill a crate or barrow.
export function drawSmallApple(tools) {
  drawFarmRects(tools, FARM_APPLE, -4, -10);
}

// 54 × 100: leans to the right, so it rests against something on its right.
export function drawLadder(tools) {
  const ox = -28, oy = -100;
  const rects = [];
  // Rails step 2 units right for every 8 up.
  for (let step = 0; step < 12; step++) {
    const y = 92 - step * 8;
    rects.push([6 + step * 2, y, 4, 8, FARM_WOOD.base]);
    rects.push([26 + step * 2, y, 4, 8, FARM_WOOD.light]);
  }
  // Rungs: lit top, shaded underside.
  for (let rung = 0; rung < 5; rung++) {
    const x = 12 + rung * 4;
    const y = 86 - rung * 16;
    rects.push([x, y, 16, 2, FARM_WOOD.tip]);
    rects.push([x, y + 2, 16, 2, FARM_WOOD.base]);
  }
  rects.push(
    [28, 4, 4, 2, FARM_WOOD.tip],
    [48, 4, 4, 2, FARM_WOOD.tip],
    [6, 98, 4, 2, FARM_WOOD.dark],
    [26, 98, 4, 2, FARM_WOOD.dark],
  );
  drawFarmRects(tools, rects, ox, oy);
}

// 80 × 48: an empty painted barrow, wheel on the right.
export function drawWheelbarrow(tools) {
  // 62 × 32, facing right, the wheel at the front.
  const ox = -32, oy = -32;
  drawFarmRects(
    tools,
    [
      // Handle.
      [0, 8, 8, 2, FARM_WOOD.dark],
      [8, 10, 10, 2, FARM_WOOD.base],
      // Frame and leg.
      [14, 20, 36, 2, FARM_WOOD.plank],
      [22, 22, 4, 8, FARM_WOOD.base],
      [20, 30, 8, 2, FARM_WOOD.dark],
    ],
    ox,
    oy,
  );
  drawFarmRects(
    tools,
    [
      // Painted tub.
      [12, 8, 42, 2, FARM_LEAF.light],
      [14, 10, 38, 2, FARM_LEAF.mid],
      [16, 12, 34, 2, "#4e785c"],
      [18, 14, 30, 2, FARM_LEAF.dark],
      [20, 16, 26, 2, FARM_LEAF.dark],
      [22, 18, 22, 2, FARM_LEAF.dark],
      [14, 10, 2, 2, FARM_LEAF.dark],
      [16, 12, 4, 2, FARM_LEAF.stem],
      [18, 14, 4, 2, FARM_LEAF.stem],
      [48, 12, 2, 2, FARM_LEAF.stem],
      // Wheel: rubber tyre, rock-grey hub.
      [48, 14, 8, 2, RUBBER.dark],
      [46, 16, 12, 2, RUBBER.dark],
      [44, 18, 16, 10, RUBBER.dark],
      [46, 28, 12, 2, RUBBER.dark],
      [48, 30, 8, 2, RUBBER.dark],
      [58, 20, 2, 4, RUBBER.base],
      [48, 20, 8, 6, "#697872"],
      [52, 22, 2, 2, "#a2ab9e"],
    ],
    ox,
    oy,
  );
}

// 64 × 112. The sprite stops above the ground; the post below it is drawn
// live so it follows the slope, and the face is drawn live so it can turn.
export const SCARECROW_OX = -32;
export const SCARECROW_OY = -112;
export const SCARECROW_BODY_BOTTOM = -32;
// Eyes and mouth for each way the head can look, in sprite coordinates.
export const SCARECROW_FACES = {
  left: [[24, 26], [30, 26], [26, 32], [30, 32]],
  front: [[26, 26], [36, 26], [28, 32], [34, 32]],
  right: [[32, 26], [38, 26], [32, 32], [36, 32]],
};
// Straw poking out of the cuffs and hem, in sprite coordinates, drawn live
// so it stirs in the wind (see strawSway).
export const SCARECROW_STRAW = [
  [2, 44, 4, 2, FARM_STRAW.base],
  [4, 52, 2, 2, FARM_STRAW.base],
  [58, 44, 4, 2, FARM_STRAW.base],
  [58, 52, 2, 2, FARM_STRAW.base],
  [22, 72, 2, 6, FARM_STRAW.base],
  [38, 72, 2, 4, FARM_STRAW.base],
  [0, 48, 6, 2, FARM_STRAW.dark],
  [58, 48, 6, 2, FARM_STRAW.dark],
  [26, 72, 2, 4, FARM_STRAW.dark],
  [42, 72, 2, 6, FARM_STRAW.dark],
];

/**
 * How far a wisp of straw blows sideways, in units: `downwind` (-1 left, 1
 * right) the harder the `wind` (0…1) blows, and fluttering while `time`
 * runs (still at 0). `phase` is a fixed 0…1 value per wisp.
 */
export function strawSway(time, wind, downwind, phase) {
  let sway = downwind * wind * 2;
  if (time) sway += Math.sin(time * (3 + wind * 5) + phase * Math.PI * 2) * (0.6 + wind * 2);
  return sway;
}

// Where the scarecrow looks from, in its own frame.
export const SCARECROW_EYES = { x: 0, y: 26 + SCARECROW_OY };

export function drawScarecrow(tools) {
  const s = FARM_STRAW;
  drawFarmRects(
    tools,
    [
      // Post, down to where the live part takes over.
      [30, 40, 2, 40, FARM_WOOD.base],
      [32, 40, 2, 40, FARM_WOOD.light],
      // Sleeves.
      [6, 42, 14, 10, CLOTH.dark],
      [6, 42, 14, 2, CLOTH.base],
      [44, 42, 14, 10, CLOTH.base],
      [44, 50, 14, 2, CLOTH.dark],
      // Plaid shirt with a red patch and a rope belt.
      [20, 42, 24, 30, CLOTH.base],
      [20, 42, 6, 30, CLOTH.dark],
      [20, 54, 24, 2, CLOTH.dark],
      [32, 42, 2, 30, CLOTH.dark],
      [42, 44, 2, 24, CLOTH.light],
      [36, 58, 6, 6, PROP_APPLE.base],
      [36, 62, 2, 2, PROP_APPLE.shade],
      [20, 66, 24, 2, s.dark],
      // Burlap head.
      [24, 20, 16, 20, FARM_WOOD.cut],
      [22, 22, 20, 16, FARM_WOOD.cut],
      [22, 22, 4, 16, FARM_WOOD.tip],
      [24, 38, 16, 2, FARM_WOOD.tip],
      [26, 38, 12, 2, s.dark],
      // Hair and hat.
      [18, 22, 4, 4, s.dark],
      [42, 22, 4, 4, s.base],
      [16, 18, 32, 2, FARM_WOOD.plank],
      [16, 20, 32, 2, FARM_WOOD.dark],
      [22, 8, 20, 10, FARM_WOOD.base],
      [22, 8, 4, 10, FARM_WOOD.dark],
      [38, 8, 4, 6, FARM_WOOD.light],
      [22, 14, 20, 2, PROP_APPLE.base],
    ],
    SCARECROW_OX,
    SCARECROW_OY,
  );
}

// 56 × 72: a straw skep on a stool. The bees are drawn live.
export function drawBeehive(tools) {
  const s = FARM_STRAW;
  const rects = [
    // Stool.
    [10, 54, 4, 18, FARM_WOOD.base],
    [42, 54, 4, 18, FARM_WOOD.light],
    [6, 50, 44, 4, FARM_WOOD.plank],
    [6, 50, 44, 2, FARM_WOOD.tip],
    // Knob on top.
    [24, 10, 8, 4, s.base],
    [24, 10, 2, 4, s.dark],
  ];
  // Coiled bands: [left, top, width], each with a groove, a shaded left end
  // and a lit right shoulder.
  const bands = [
    [20, 14, 16, 4],
    [14, 20, 28, 6],
    [10, 26, 36, 6],
    [8, 32, 40, 6],
    [8, 38, 40, 6],
    [10, 44, 36, 6],
  ];
  for (const [x, y, width] of bands) rects.push([x, y, width, 6, s.base]);
  for (const [x, y, width, shade] of bands) {
    rects.push([x, y + 4, width, 2, s.dark]);
    rects.push([x, y, shade, 6, s.dark]);
  }
  for (const [x, y, width] of bands)
    rects.push([x + width - 8, y, 4, 2, s.light]);
  rects.push([26, 42, 4, 2, FARM_WOOD.dark], [24, 44, 8, 6, FARM_WOOD.dark]);
  drawFarmRects(tools, rects, -28, -72);
}
// Where each bee hovers, relative to the hive's anchor.
export const BEES = [
  [14, -62],
  [-22, -52],
  [6, -32],
];

// 64 × 40: the logo's tyre, a tractor tyre about 1.9 m across, worn and
// sunk in the ground past its middle. It sits a little below its anchor so the
// dirt at its base blends into the ground.
export const TYRE_SINK = 4;
export const TYRE = { hole: 12, wall: 22, outer: 26, lug: 30, centre: -6 };
export function drawTyre({ pixelRect }) {
  const r = RUBBER;
  const cy = TYRE.centre;
  // The ring, cell by cell: the dirt-filled hole, a rim, the sidewall lit at
  // the upper right, and the tread, its lugs standing proud of the edge.
  const lug = (angle) => ((angle / 0.4) % 1 + 1) % 1 < 0.5;
  for (let y = cy - TYRE.lug; y < TYRE_SINK; y += 2)
    for (let x = -TYRE.lug; x < TYRE.lug; x += 2) {
      const dx = x + 1, dy = cy - (y + 1);
      const d = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const lit = (dx * 0.6 + dy * 0.8) / Math.max(d, 1);
      let color = null;
      if (d < TYRE.hole) color = FARM_WOOD.dark;
      else if (d < TYRE.hole + 2) color = r.dark;
      else if (d < TYRE.wall) color = lit > 0.55 ? r.light : lit < -0.45 ? r.dark : r.base;
      else if (d < TYRE.outer) color = lug(angle) ? (lit > 0.6 ? r.light : r.base) : r.dark;
      else if (d < TYRE.lug && lug(angle)) color = lit > 0.6 ? r.base : r.dark;
      if (color) pixelRect(x, y, 2, 2, color, 2);
    }
  // A weed growing in the hole, and dirt and grass heaped at the base.
  pixelRect(0, -8, 2, 10, "#4e785c", 2);
  pixelRect(2, -6, 2, 2, FARM_LEAF.light, 2);
  pixelRect(-2, -4, 2, 2, FARM_LEAF.mid, 2);
  for (const side of [-1, 1]) {
    const x = side < 0 ? -TYRE.lug - 2 : TYRE.lug - 8;
    pixelRect(x, 0, 10, 4, FARM_WOOD.plank, 2);
    pixelRect(x + 2, -2, 2, 2, side < 0 ? FARM_LEAF.mid : FARM_LEAF.light, 2);
    pixelRect(x + 6, -4, 2, 4, side < 0 ? FARM_LEAF.light : FARM_LEAF.mid, 2);
  }
}

// Straw and ears from their shaded side to their lit one, and the twine round them.
const SHEAF_STRAW = ["#8a602a", "#b58539", "#cf9f4a", "#dcae58", "#f2cf80"];
const SHEAF_EARS = ["#a87632", "#cf9f4a", "#e9c36a", "#f7dd97"];
const SHEAF_TWINE = { dark: "#6e4c25", light: "#a06c41" };
// The sheaves, the front one last: where each stands, how far its top leans
// towards the others, its height, and the seed that places its straws.
const SHEAVES = [
  { foot: -20, lean: 9, height: 50, seed: 3 },
  { foot: 20, lean: -9, height: 48, seed: 7 },
  { foot: 0, lean: 0, height: 56, seed: 5 },
];
// How far up a sheaf it is tied.
const SHEAF_WAIST = 0.56;
export const SHEAVES_BODY_BOTTOM = -8;
export const SHEAVES_BOUNDS = [-38, -58, 38, SHEAVES_BODY_BOTTOM];

/**
 * The straws across a sheaf `t` of the way up it, from its foot (0) to its ears (1): [x, colour].
 * @param {{ foot: number, lean: number, seed: number }} sheaf
 * @param {number} t
 */
function sheafRow({ foot, lean, seed }, t) {
  const half = t < SHEAF_WAIST
    ? 12 - 7.5 * (t / SHEAF_WAIST) ** 0.8
    : 4.5 + 8.5 * Math.sin(Math.min(1, (t - SHEAF_WAIST) / 0.3) * (Math.PI / 2));
  const middle = Math.round((foot + lean * t) / 2) * 2;
  const ears = t > 0.66;
  const colours = ears ? SHEAF_EARS : SHEAF_STRAW;
  const columns = Math.round(half / 2);
  /** @type {[number, string][]} */
  const row = [];
  for (let column = -columns; column < columns; column++) {
    // The straws spread out from the waist, and each keeps its shade.
    const straw = Math.round(column / Math.max(0.35, half / 12));
    if (t > 0.8 && desertNoise(straw + 40, seed) < (t - 0.8) * 4.6) continue;
    const across = (column * 2 + half) / (2 * half);
    const speckle = ears ? (desertNoise(straw, seed + t * 60) - 0.5) * 0.35 : 0;
    const lit = (across * 0.75 + desertNoise(straw, seed) * 0.45 + speckle) * colours.length * 0.85;
    row.push([middle + column * 2, colours[Math.min(colours.length - 1, Math.max(0, Math.floor(lit)))]]);
  }
  return row;
}

/** Three sheaves of wheat leaning on each other to dry, 58 tall. Their feet are live (see drawSheavesFeet). */
export function drawSheaves({ pixelRect }) {
  for (const sheaf of SHEAVES) {
    for (let y = SHEAVES_BODY_BOTTOM - 2; y >= -sheaf.height; y -= 2)
      for (const [x, colour] of sheafRow(sheaf, (-y - 2) / sheaf.height)) pixelRect(x, y, 2, 2, colour, 2);
    const y = -Math.round((sheaf.height * SHEAF_WAIST) / 2) * 2;
    const x = Math.round((sheaf.foot + sheaf.lean * SHEAF_WAIST) / 2) * 2;
    pixelRect(x - 6, y - 2, 12, 2, SHEAF_TWINE.light, 2);
    pixelRect(x - 6, y, 12, 2, SHEAF_TWINE.dark, 2);
  }
}

/** The sheaves' cut ends, down to the ground. */
export function drawSheavesFeet({ pixelRect }, groundOffset) {
  for (const sheaf of SHEAVES)
    for (const [x, colour] of sheafRow(sheaf, 0)) {
      const bottom = Math.round(groundOffset(x + 1) / 2) * 2;
      if (bottom > SHEAVES_BODY_BOTTOM) pixelRect(x, SHEAVES_BODY_BOTTOM, 2, bottom - SHEAVES_BODY_BOTTOM, colour, 2);
    }
}
