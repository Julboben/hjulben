// @ts-check
import { desertNoise } from "./desert-props.js";
import { BENT_TREE_BODY_BOTTOM, LEAFY_BENT_TREE_BOUNDS, drawLeafyBentTree } from "./alpine-props.js";
import { ART_PIXEL, snap } from "./drawing-tools.js";
import { PINE_TIERS, SMALL_PINE_TIERS } from "./forest-props.js";
import { drawPineSnow, drawPineSnowCap, drawSmallPineSnowCap } from "./mountain-props.js";
import { BIRCH_BODY_BOTTOM, BIRCH_BOUNDS, BIRCH_TOP, drawBirchCrown } from "./woods-props.js";
import { CYPRESSES, CYPRESS_BODY_BOTTOM, cypressBounds, drawCypressCrown } from "./garden-props.js";

// Tree canopies are drawn once into sprites, down to these heights above the
// ground anchor; the trunk below is drawn live so its base follows the slope.
// The canopy never reaches below them, and the ground at the trunk never
// rises above them.
export const TREE_CANOPY_BOTTOM = -64;
export const PINE_CANOPY_BOTTOM = -26;

/**
 * Tools that draw bent by the wind: everything is moved along x by `sway`
 * times how far up the crown it is (0 at `foot`, 1 at `top`, to a power so
 * the top moves most), snapped to the art grid. Each shape moves whole, so a
 * crown drawn from overlapping clumps bends without tearing.
 */
function bentTools(tools, sway, foot, top) {
  const shift = (y) => {
    const up = Math.max(0, Math.min(1, (foot - y) / (foot - top)));
    return Math.round((sway * up ** 1.3) / ART_PIXEL) * ART_PIXEL;
  };
  return {
    ...tools,
    shift,
    pixelRect: (x, y, w, h, color, pixel) => tools.pixelRect(x + shift(y + h / 2), y, w, h, color, pixel),
    drawPixelDisc: (x, y, r, color, pixel) => tools.drawPixelDisc(x + shift(y), y, r, color, pixel),
    pixelPath: (points, color, thickness, pixel) =>
      tools.pixelPath(points.map(([x, y]) => [x + shift(y), y]), color, thickness, pixel),
  };
}

/** Tools that draw everything moved along x by `dx`, for a pine tier that bends whole. */
function movedTools(tools, dx) {
  return {
    ...tools,
    pixelRect: (x, y, w, h, color, pixel) => tools.pixelRect(x + dx, y, w, h, color, pixel),
    drawPixelDisc: (x, y, r, color, pixel) => tools.drawPixelDisc(x + dx, y, r, color, pixel),
    pixelPath: (points, color, thickness, pixel) =>
      tools.pixelPath(points.map(([x, y]) => [x + dx, y]), color, thickness, pixel),
  };
}

// The crown's top, for bending it in the wind.
const TREE_CANOPY_TOP = -182;
// Where the tree's leaves let go from, inside its crown.
export const TREE_LEAF_CROWN = { left: -54, right: 54, top: -166, bottom: -96 };

// The bark at the foot of the tree, drawn live down to the slope: the roots
// flaring out either side, [x, how far they climb, colour], and the ridges and
// knot in the trunk, [x, top, height, colour].
export const TREE_ROOTS = [
  [-14, 2, "#5a4937"], [-12, 6, "#5a4937"], [-10, 14, "#5a4937"],
  [8, 14, "#856d4f"], [10, 6, "#856d4f"], [12, 2, "#aa8a60"],
];
export const TREE_BARK = [
  [-4, -60, 18, "#7a6248"], [-6, -34, 14, "#7a6248"], [0, -46, 12, "#5a4937"], [2, -24, 14, "#66543f"],
  [-2, -18, 10, "#7a6248"], [4, -58, 8, "#66543f"], [-2, -38, 4, "#4d3f2f"], [-4, -36, 2, "#4d3f2f"],
];

// Leaves from the shaded underside of a crown to the sun on its top right.
const LEAVES = ["#34594a", "#416a53", "#4e785c", "#5c8860", "#75a067", "#8db26f"];

/**
 * Leaves in overlapping clumps, each [x, y, radius], the later ones in front.
 * `middle` and `reach` are the whole crown's, for the light falling on it.
 * @typedef {{ middle: number[], reach: number[], clumps: number[][] }} Foliage
 */

/**
 * The shapes a plant's crown comes in (see crownKind).
 * @type {Record<string, Foliage[]>}
 */
const CROWNS = {
  tree: [
    { middle: [0, -126], reach: [60, 52], clumps: [[0, -118, 30], [-34, -106, 26], [35, -106, 26], [-42, -128, 17], [44, -130, 16], [-18, -144, 25], [20, -148, 25], [2, -156, 22], [-30, -98, 18], [30, -98, 18], [-12, -118, 21], [16, -120, 21], [-30, -124, 17], [38, -120, 16], [-6, -142, 18], [22, -142, 18]] },
    { middle: [2, -128], reach: [56, 54], clumps: [[0, -118, 30], [-31, -102, 23], [33, -104, 25], [-36, -122, 18], [40, -126, 17], [-16, -140, 24], [20, -142, 25], [6, -160, 19], [-28, -96, 17], [32, -98, 18], [-14, -116, 20], [14, -118, 21], [36, -118, 15], [-20, -140, 16], [12, -140, 19], [8, -160, 13]] },
    { middle: [-2, -122], reach: [62, 46], clumps: [[0, -118, 30], [-38, -108, 24], [38, -106, 25], [-46, -120, 14], [48, -118, 13], [-26, -136, 23], [16, -138, 24], [-6, -148, 20], [38, -130, 17], [-34, -98, 19], [28, -98, 18], [-8, -116, 21], [14, -120, 19], [40, -108, 15], [-30, -132, 16], [2, -140, 17]] },
  ],
  sapling: [
    { middle: [0, -56], reach: [26, 20], clumps: [[-12, -50, 11], [12, -52, 11], [0, -58, 13], [2, -66, 9], [-8, -54, 9], [10, -56, 9]] },
    { middle: [0, -56], reach: [24, 20], clumps: [[-10, -48, 10], [12, -48, 9], [2, -56, 13], [-4, -66, 9], [-10, -56, 8], [8, -58, 9]] },
  ],
  bush: [
    { middle: [0, -20], reach: [34, 24], clumps: [[-22, -12, 13], [21, -13, 13], [-10, -25, 14], [11, -29, 14], [0, -12, 14], [-20, -14, 9], [16, -14, 11], [-6, -22, 10], [14, -30, 8]] },
    { middle: [0, -18], reach: [36, 22], clumps: [[-20, -14, 14], [22, -10, 12], [-12, -28, 13], [10, -20, 14], [2, -10, 13], [-22, -12, 10], [18, -14, 10], [-8, -26, 9], [8, -18, 9]] },
  ],
};

/** Which of its shapes the crown of a plant of prop `type` standing at `x` has; 0 for one with a single shape. */
export const crownKind = (type, x) => Math.floor(desertNoise(x, 77) * (CROWNS[type]?.length ?? 1));

/**
 * Draws foliage cell by cell: each clump lit from the top right, with ragged
 * edges and leaves a tone lighter or darker, scattered by `seed`. `shift` moves
 * each row along x, to bend it in the wind (see bentTools). Nothing is drawn
 * below `floor`.
 */
function drawFoliage({ pixelRect }, /** @type {Foliage} */ { middle, reach, clumps }, seed, shift = (_y) => 0, floor = Infinity) {
  clumps.forEach(([cx, cy, radius], index) => {
    const dx = shift(cy);
    for (let y = snap(cy - radius) - 2; y <= cy + radius + 2 && y < floor; y += 2) {
      const row = y / 2;
      let from = 0, color = "";
      const end = snap(cx + radius) + 4;
      for (let x = snap(cx - radius) - 2; x <= end; x += 2) {
        const u = (x + 1 - cx) / radius, v = (y + 1 - cy) / radius;
        const leaf = desertNoise(Math.floor((x / 2 + (row & 1)) / 2) + seed * 31 + index * 7, row * 0.37 + 3);
        let next = "";
        if (Math.hypot(u, v) < 1 + ((leaf - 0.35) * 3.4 - 1.6) / radius) {
          const clumpLight = u * 0.6 - v * 0.8;
          const crownLight = ((x - middle[0]) / reach[0]) * 0.6 - ((y - middle[1]) / reach[1]) * 0.7;
          const lit = 0.6 * clumpLight + 0.4 * crownLight + (leaf - 0.5) * 0.3;
          next = LEAVES[lit < -0.44 ? 0 : lit < -0.17 ? 1 : lit < 0.1 ? 2 : lit < 0.34 ? 3 : lit < 0.58 ? 4 : 5];
        }
        if (next === color) continue;
        if (color) pixelRect(from + dx, y, x - from, 2, color, 2);
        [from, color] = [x, next];
      }
    }
  });
}

/**
 * The deciduous tree's crown and upper trunk, its foliage and boughs bent
 * by `sway` (world units at the top of the crown; see treeSway). The trunk
 * stays upright.
 */
function drawTreeCanopy(tools, sway = 0, kind = 0) {
  const { pixelRect } = tools;
  const { pixelPath, shift } = bentTools(tools, sway, TREE_CANOPY_BOTTOM, TREE_CANOPY_TOP);
  // Upper trunk, going into the shade of the crown.
  pixelRect(-6, -110, 10, 28, "#5a4937", 2);
  pixelRect(-8, -84, 16, 20, "#66543f", 2);
  pixelRect(2, -84, 4, 20, "#856d4f", 2);
  pixelRect(6, -80, 2, 16, "#aa8a60", 2);
  // It forks into two boughs under the leaves.
  pixelPath([[-4, -72], [-14, -90], [-30, -108]], "#5a4937", 4, 2);
  pixelPath([[4, -72], [14, -90], [30, -110]], "#66543f", 4, 2);
  pixelPath([[8, -76], [16, -91], [32, -110]], "#aa8a60", 1, 2);
  pixelPath([[-4, -76], [-12, -90]], "#856d4f", 1, 2);
  drawFoliage(tools, CROWNS.tree[kind], kind + 1, shift);
}

/**
 * Bough tiers bent by `sway` (world units at `top`): each tier moves whole by
 * how high its middle stands between `foot` and `top`, so the boughs shift
 * tier by tier rather than row by row. `each(tools, tier)` draws extras that
 * ride on a tier, like its snow.
 */
function drawBentTiers(tools, tiers, sway, foot, top, each = null) {
  const { shift } = bentTools(tools, sway, foot, top);
  tiers.forEach((tier, index) => {
    const moved = movedTools(tools, shift((tier.top + tier.bottom) / 2));
    drawPineTier(moved, tier, tiers[index + 1]?.bottom);
    if (each) each(moved, tier);
  });
}

function drawPineCanopy(tools, sway = 0) {
  const { pixelRect } = tools;
  // Upper trunk, hidden behind the boughs.
  pixelRect(-6, -100, 12, PINE_CANOPY_BOTTOM + 100, "#66543f", 2);
  pixelRect(2, -100, 4, PINE_CANOPY_BOTTOM + 100, "#856d4f", 2);
  pixelRect(4, -96, 2, PINE_CANOPY_BOTTOM + 96, "#aa8a60", 2);
  // Broad lower boughs first; smaller tiers overlap them. They bend in the wind.
  drawBentTiers(tools, PINE_TIERS, sway, PINE_CANOPY_BOTTOM, -186);
  // Small highlight on the central leader.
  const { shift } = bentTools(tools, sway, PINE_CANOPY_BOTTOM, -186);
  pixelRect(shift(-177), -180, 2, 6, "#618b66", 2);
}

/** A low, broad shrub. Its clumps stir in the wind over a base that stays put. */
function drawBushCanopy(tools, sway = 0, kind = 0) {
  tools.pixelRect(-28, -8, 56, 8, LEAVES[0], 2);
  drawFoliage(tools, CROWNS.bush[kind], kind + 11, bentTools(tools, sway, 0, -44).shift, 0);
}

// Small props' sprites end at these heights; the part below is drawn live so
// its base follows the slope.
export const SAPLING_CANOPY_BOTTOM = -30;
export const SMALL_PINE_CANOPY_BOTTOM = -14;

function drawSaplingCanopy(tools, sway = 0, kind = 0) {
  // The trunk stays upright; the branches and leaves bend in the wind.
  const { pixelRect } = tools;
  const { pixelPath, shift } = bentTools(tools, sway, SAPLING_CANOPY_BOTTOM, -76);
  // Upper trunk, hidden behind the crown.
  pixelRect(-4, -56, 4, SAPLING_CANOPY_BOTTOM + 56, "#66543f", 2);
  pixelRect(0, -56, 2, SAPLING_CANOPY_BOTTOM + 56, "#856d4f", 2);
  pixelRect(2, -52, 2, SAPLING_CANOPY_BOTTOM + 52, "#aa8a60", 2);
  // Young branches, peeking out under the crown.
  pixelPath([[0, -36], [10, -48]], "#66543f", 2, 2);
  pixelPath([[-2, -34], [-10, -44]], "#5a4937", 2, 2);
  drawFoliage(tools, CROWNS.sapling[kind], kind + 21, shift);
}

const NEEDLES = ["#365c4b", "#416a53", "#4e785c", "#5c8860", "#75a067"];

/**
 * One tier of a pine's boughs: needles drooping away from the trunk in rows,
 * dark under each row and catching the light on the right, with a ragged skirt.
 * The tier above, down to `above`, throws its shade on the top of this one.
 */
function drawPineTier({ pixelRect }, { top, bottom, halfWidth }, above = -Infinity) {
  const rows = (bottom - top) / 2;
  for (let row = 0; row < rows; row++) {
    const half = Math.max(
      2,
      Math.round((2 + (halfWidth - 2) * Math.pow(row / (rows - 1), 1.15)) / 2) * 2,
    );
    const y = top + row * 2;
    for (let x = -half; x < half; x += 2) {
      const fromCenter = Math.abs(x + 1);
      if (
        row === rows - 1 &&
        ((fromCenter > half * 0.28 && fromCenter < half * 0.46) ||
          (fromCenter > half * 0.66 && fromCenter < half * 0.82))
      )
        continue;
      const across = (x + 1 + half) / (half * 2);
      // How far down its row of needles this is, 0…1.
      const drop = row * 2 - fromCenter * 0.42 + desertNoise(Math.floor(x / 4), top) * 5;
      const down = (((drop % 13) + 13) % 13) / 13;
      let tone = across < 0.2 ? 1 : across < 0.55 ? 2 : 3;
      if (down > 0.72) tone -= 1;
      else if (down < 0.2 && across > 0.35) tone += 1;
      if (y >= bottom - 6 || y < above + 6) tone = Math.min(tone, 1);
      if (y >= bottom - 2) tone = 0;
      pixelRect(x, y, 2, 2, NEEDLES[tone], 2);
    }
  }
}

// The big pine under a load of snow. Each tier gets its snow before the tier
// above is drawn, so the tier above covers it.
function drawSnowPineCanopy(tools, sway = 0) {
  const { pixelRect } = tools;
  // Upper trunk, hidden behind the boughs.
  pixelRect(-6, -100, 12, PINE_CANOPY_BOTTOM + 100, "#66543f", 2);
  pixelRect(2, -100, 4, PINE_CANOPY_BOTTOM + 100, "#856d4f", 2);
  pixelRect(4, -96, 2, PINE_CANOPY_BOTTOM + 96, "#aa8a60", 2);
  // Each tier and the snow on it bend together in the wind.
  drawBentTiers(tools, PINE_TIERS, sway, PINE_CANOPY_BOTTOM, -188, drawPineSnow);
  const { shift } = bentTools(tools, sway, PINE_CANOPY_BOTTOM, -188);
  drawPineSnowCap(movedTools(tools, shift(-185)));
}

// The small pine's upper trunk, hidden behind the boughs.
function drawSmallPineTrunk({ pixelRect }) {
  pixelRect(-4, -60, 4, SMALL_PINE_CANOPY_BOTTOM + 60, "#66543f", 2);
  pixelRect(0, -60, 2, SMALL_PINE_CANOPY_BOTTOM + 60, "#856d4f", 2);
  pixelRect(2, -60, 2, SMALL_PINE_CANOPY_BOTTOM + 60, "#aa8a60", 2);
}

function drawSmallPineCanopy(tools, sway = 0) {
  drawSmallPineTrunk(tools);
  drawBentTiers(tools, SMALL_PINE_TIERS, sway, SMALL_PINE_CANOPY_BOTTOM, -88);
  // Highlight on the leader.
  const { shift } = bentTools(tools, sway, SMALL_PINE_CANOPY_BOTTOM, -88);
  tools.pixelRect(shift(-82), -84, 2, 4, "#618b66", 2);
}

function drawSmallSnowPineCanopy(tools, sway = 0) {
  drawSmallPineTrunk(tools);
  drawBentTiers(tools, SMALL_PINE_TIERS, sway, SMALL_PINE_CANOPY_BOTTOM, -90, drawPineSnow);
  const { shift } = bentTools(tools, sway, SMALL_PINE_CANOPY_BOTTOM, -90);
  drawSmallPineSnowCap(movedTools(tools, shift(-88)));
}

// The leaves creeping over the edge that vines hang from, scattered in a few ways.
const VINE_CLUMP = { middle: [0, -2], reach: [16, 9], clumps: [[-9, 1, 6], [9, 1, 6], [0, -2, 8], [-5, -4, 5], [6, -4, 6]] };
const VINE_CLUMPS = 3;
/** Which way the leaves over the edge are scattered for vines at `x`. */
export const vineClump = (x) => Math.floor(desertNoise(x, 78) * VINE_CLUMPS);

// Each strand's x along the edge, and how much of the drop it hangs down at most.
const VINE_STRANDS = [[-9, 0.7], [7, 0.55], [-4, 1], [3, 0.8]];
const VINE = { stem: "#3d5a43", deep: "#34594a", dark: "#416a53", mid: "#568061", light: "#75a067", tip: "#97b975" };

/**
 * The strands of vines at world `x`, hanging `length` from an edge at y = 0 and
 * moved `lean` out from it. `swing` (radians, see hangingSwing) swings them from
 * the edge, a little out of step with each other.
 */
export function drawVineStrands({ pixelRect }, x, lean, length, swing) {
  VINE_STRANDS.forEach(([offset, most], index) => {
    const reach = snap(length * (most - desertNoise(x, index) * 0.22));
    const out = Math.sin(swing * (1 - index * 0.12));
    const front = index > 1;
    const at = (y) => Math.round(Math.sin((y + index * 11) * 0.09) * 1.3) * 2 + snap(out * y) + snap(offset + lean);
    // The stem, in one piece for as long as it hangs straight.
    for (let y = 0; y < reach; ) {
      let end = y + 2;
      while (end < reach && at(end) === at(y)) end += 2;
      pixelRect(at(y), y, 2, end - y, front ? VINE.stem : VINE.deep, 2);
      y = end;
    }
    // Leaves to either side in turn, a few on the front strands in the sun.
    for (let y = 4 + index * 2, leaf = 0; y < reach - 2; y += 6, leaf++) {
      const right = leaf % 2 === 0;
      const bright = front && leaf % 4 === 0;
      const stem = at(y);
      pixelRect(stem + (right ? 2 : -4), y, 4, 2, bright ? VINE.light : right ? VINE.mid : VINE.dark, 2);
      pixelRect(stem + (right ? 2 : -2), y + 2, 2, 2, right ? VINE.dark : VINE.deep, 2);
      if (bright) pixelRect(stem + 4, y, 2, 2, VINE.tip, 2);
    }
    pixelRect(at(reach), reach, 2, 2, VINE.light, 2);
  });
}

export const PLANT_SPRITES = {
  // Room either side for the crown bending in the wind (TREE_SWAY_MAX).
  tree: { bounds: [-68, -182, 68, TREE_CANOPY_BOTTOM], draw: drawTreeCanopy },
  pine: { bounds: [-52, -186, 52, PINE_CANOPY_BOTTOM], draw: drawPineCanopy },
  birch: {
    bounds: BIRCH_BOUNDS,
    draw: (tools, sway = 0) => drawBirchCrown(tools, bentTools(tools, sway, BIRCH_BODY_BOTTOM, BIRCH_TOP)),
  },
  ...Object.fromEntries(Object.entries(CYPRESSES).map(([type, height]) => [type, {
    bounds: cypressBounds(height),
    draw: (tools, sway = 0) => drawCypressCrown(bentTools(tools, sway, CYPRESS_BODY_BOTTOM, -height), height),
  }])),
  "bent-tree-leafy": {
    bounds: LEAFY_BENT_TREE_BOUNDS,
    draw: (tools, sway = 0) => drawLeafyBentTree(bentTools(tools, sway, BENT_TREE_BODY_BOTTOM, LEAFY_BENT_TREE_BOUNDS[1]), LEAVES),
  },
  bush: {
    bounds: [-36, -44, 36, 0],
    draw: drawBushCanopy,
  },
  // Its variant is how the leaves are scattered (see vineClump).
  vines: {
    bounds: [-18, -14, 18, 10],
    draw: (tools, clump = 0) => drawFoliage(tools, VINE_CLUMP, clump),
  },
  sapling: {
    bounds: [-32, -76, 32, SAPLING_CANOPY_BOTTOM],
    draw: drawSaplingCanopy,
  },
  "pine-small": {
    bounds: [-28, -88, 28, SMALL_PINE_CANOPY_BOTTOM],
    draw: drawSmallPineCanopy,
  },
  "snow-pine-small": {
    bounds: [-30, -90, 30, SMALL_PINE_CANOPY_BOTTOM],
    draw: drawSmallSnowPineCanopy,
  },
  "snow-pine": { bounds: [-54, -188, 54, PINE_CANOPY_BOTTOM], draw: drawSnowPineCanopy },
};
