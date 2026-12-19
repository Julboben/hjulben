// @ts-check
import { ART_PIXEL } from "./drawing-tools.js";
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

/**
 * The deciduous tree's crown and upper trunk, its foliage and branches bent
 * by `sway` (world units at the top of the crown; see treeSway). The trunk
 * stays upright.
 */
function drawTreeCanopy(tools, sway = 0) {
  // The trunk stays upright; the branches and foliage bend.
  const { pixelRect } = tools;
  const leaves = bentTools(tools, sway, TREE_CANOPY_BOTTOM, TREE_CANOPY_TOP);
  const { pixelPath, drawPixelDisc } = leaves;
  const leafRect = leaves.pixelRect;
  // Upper trunk, hidden behind the crown.
  pixelRect(-8, -114, 16, TREE_CANOPY_BOTTOM + 114, "#66543f", 2);
  pixelRect(2, -110, 6, TREE_CANOPY_BOTTOM + 110, "#856d4f", 2);
  pixelRect(6, -100, 2, TREE_CANOPY_BOTTOM + 100, "#aa8a60", 2);

  // Branch structure, drawn behind the foliage.
  pixelPath(
    [
      [-2, -72],
      [-8, -104],
      [-28, -128],
    ],
    "#66543f",
    3,
    2,
  );
  pixelPath(
    [
      [2, -84],
      [14, -112],
      [32, -130],
    ],
    "#66543f",
    3,
    2,
  );
  pixelPath(
    [
      [4, -88],
      [16, -112],
      [30, -128],
    ],
    "#856d4f",
    1,
    2,
  );

  // Dark rear foliage forms a connected, uneven silhouette.
  // Offset clusters keep the tree organic without shifting
  // the overall crown away from the trunk.
  drawPixelDisc(-30, -112, 28, "#477158", 2);
  drawPixelDisc(30, -112, 30, "#477158", 2);
  drawPixelDisc(-38, -132, 22, "#477158", 2);
  drawPixelDisc(38, -136, 22, "#477158", 2);
  drawPixelDisc(-18, -152, 24, "#477158", 2);
  drawPixelDisc(14, -154, 24, "#477158", 2);
  drawPixelDisc(0, -124, 34, "#477158", 2);

  // Main leaf masses overlap the rear silhouette,
  // leaving shadow pockets along the underside.
  drawPixelDisc(-30, -132, 24, "#4e785c", 2);
  drawPixelDisc(-10, -148, 26, "#4e785c", 2);
  drawPixelDisc(22, -144, 28, "#568061", 2);
  drawPixelDisc(36, -126, 20, "#568061", 2);
  drawPixelDisc(2, -124, 28, "#568061", 2);
  drawPixelDisc(-20, -112, 20, "#4e785c", 2);

  // Smaller sunlit clusters on the upper-right surfaces.
  // Broad patches read clearly at gameplay zoom.
  drawPixelDisc(14, -158, 16, "#618b66", 2);
  drawPixelDisc(34, -144, 12, "#618b66", 2);
  drawPixelDisc(12, -132, 14, "#618b66", 2);

  // A few chunky leaf accents, rather than scattered noise.
  leafRect(-16, -152, 8, 4, "#568061", 2);
  leafRect(-22, -148, 6, 4, "#568061", 2);
  leafRect(28, -116, 8, 4, "#618b66", 2);
  leafRect(22, -112, 6, 4, "#618b66", 2);
  leafRect(-10, -104, 8, 4, "#568061", 2);

  // Top of the first bark detail; the rest is drawn with the lower trunk.
  pixelRect(-4, -68, 2, TREE_CANOPY_BOTTOM + 68, "#856d4f", 2);
}

/**
 * Bough tiers bent by `sway` (world units at `top`): each tier moves whole by
 * how high its middle stands between `foot` and `top`, so the boughs shift
 * tier by tier rather than row by row. `each(tools, tier)` draws extras that
 * ride on a tier, like its snow.
 */
function drawBentTiers(tools, tiers, sway, foot, top, each = null) {
  const { shift } = bentTools(tools, sway, foot, top);
  for (const tier of tiers) {
    const moved = movedTools(tools, shift((tier.top + tier.bottom) / 2));
    drawPineTiers(moved, [tier]);
    if (each) each(moved, tier);
  }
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

function drawBushCanopy(tools, sway = 0) {
  // Low, broad shrub with overlapping leaf clusters. Its clumps stir in the
  // wind over a base that stays put. Sprite bounds: x -36..36, y -44..0.
  const { pixelRect, drawPixelDisc } = bentTools(tools, sway, 0, -44);

  // Connected shaded base.
  pixelRect(-28, -12, 56, 12, "#477158", 2);
  pixelRect(-30, -8, 60, 6, "#477158", 2);

  // Irregular outer silhouette.
  drawPixelDisc(-20, -16, 12, "#477158", 2);
  drawPixelDisc(18, -16, 12, "#477158", 2);
  drawPixelDisc(-10, -26, 14, "#477158", 2);
  drawPixelDisc(10, -28, 14, "#477158", 2);

  // Broad middle-green leaf masses.
  drawPixelDisc(-20, -18, 10, "#4e785c", 2);
  drawPixelDisc(-8, -26, 12, "#568061", 2);
  drawPixelDisc(10, -28, 12, "#568061", 2);
  drawPixelDisc(20, -18, 10, "#568061", 2);

  // Front foliage overlaps the rear clusters.
  drawPixelDisc(-10, -12, 10, "#4e785c", 2);
  drawPixelDisc(6, -14, 12, "#568061", 2);

  // Sunlight on the upper-right surfaces.
  drawPixelDisc(12, -32, 6, "#618b66", 2);
  drawPixelDisc(22, -20, 4, "#618b66", 2);
  drawPixelDisc(4, -18, 6, "#618b66", 2);

  // A few grouped leaf accents, not scattered noise.
  pixelRect(-14, -30, 6, 2, "#618b66", 2);
  pixelRect(-18, -26, 4, 2, "#568061", 2);
  pixelRect(10, -10, 6, 2, "#4e785c", 2);
  pixelRect(-4, -6, 6, 2, "#477158", 2);
}

// Small props' sprites end at these heights; the part below is drawn live so
// its base follows the slope.
export const SAPLING_CANOPY_BOTTOM = -30;
export const SMALL_PINE_CANOPY_BOTTOM = -14;
export const SMALL_CACTUS_BOTTOM = -8;

function drawSaplingCanopy(tools, sway = 0) {
  // The trunk stays upright; the branch and leaves bend in the wind.
  const { pixelRect } = tools;
  const leaves = bentTools(tools, sway, SAPLING_CANOPY_BOTTOM, -76);
  const { pixelPath, drawPixelDisc } = leaves;
  // Upper trunk, hidden behind the crown.
  pixelRect(-4, -56, 4, SAPLING_CANOPY_BOTTOM + 56, "#66543f", 2);
  pixelRect(0, -56, 2, SAPLING_CANOPY_BOTTOM + 56, "#856d4f", 2);
  pixelRect(2, -52, 2, SAPLING_CANOPY_BOTTOM + 52, "#aa8a60", 2);
  // One young branch, peeking out under the crown.
  pixelPath([[0, -40], [10, -50]], "#66543f", 2, 2);

  // Dark rear silhouette.
  drawPixelDisc(-12, -50, 12, "#477158", 2);
  drawPixelDisc(12, -52, 12, "#477158", 2);
  drawPixelDisc(0, -60, 14, "#477158", 2);
  // Main leaf masses.
  drawPixelDisc(-10, -54, 9, "#4e785c", 2);
  drawPixelDisc(8, -56, 10, "#568061", 2);
  drawPixelDisc(0, -62, 10, "#568061", 2);
  // Sunlit top right.
  drawPixelDisc(8, -64, 6, "#618b66", 2);
  drawPixelDisc(14, -54, 4, "#618b66", 2);
  leaves.pixelRect(-14, -48, 6, 2, "#568061", 2);
}

// The pines' tiered, shaded bough pattern, for any tier list.
function drawPineTiers({ pixelRect }, tiers) {
  for (const { top, bottom, halfWidth } of tiers) {
    const rows = (bottom - top) / 2;
    for (let row = 0; row < rows; row++) {
      const t = row / (rows - 1);
      const half = Math.max(
        2,
        Math.round((2 + (halfWidth - 2) * Math.pow(t, 1.15)) / 2) * 2,
      );
      const py = top + row * 2;
      const underside = row >= rows - 3;
      for (let px = -half; px < half; px += 2) {
        const cellCenter = px + 1;
        const across = (cellCenter + half) / (half * 2);
        const fromCenter = Math.abs(cellCenter);
        if (
          row === rows - 1 &&
          ((fromCenter > half * 0.28 && fromCenter < half * 0.46) ||
            (fromCenter > half * 0.66 && fromCenter < half * 0.82))
        )
          continue;
        let color = "#4e785c";
        if (underside || across < 0.24) color = "#477158";
        else if (across > 0.55 && across < 0.9) color = "#568061";
        if (!underside && row > 3 && row % 9 < 2 && across > 0.64 && across < 0.84)
          color = "#618b66";
        pixelRect(px, py, 2, 2, color, 2);
      }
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

function drawSmallCactusBody(tools) {
  drawCactusStem(tools, -6, 6, -50, SMALL_CACTUS_BOTTOM);
  drawCactusFlower(tools, 0, -52, CACTUS_COLORS.petalLight);
}

// Saguaro body (trunk and arms) is cached like the canopies; only the base is
// drawn live so it seats on the slope. The ground at the trunk never rises
// above this height.
export const CACTUS_BODY_BOTTOM = -12;

const CACTUS_COLORS = {
  deep: "#3d6452",
  shadow: "#477158",
  mid: "#4e785c",
  base: "#568061",
  light: "#618b66",
  spine: "#b9c4af",
  petal: "#e8755b",
  petalLight: "#f1b95d",
  center: "#f4e9d1",
};

// Colour of one 2-unit column across a ribbed stem lit from the right.
// `across` runs from 0 (left edge) to 1 (right edge).
export function cactusStemColor(across, groove) {
  const c = CACTUS_COLORS;
  if (across < 0.2) return groove ? c.deep : c.shadow;
  if (across < 0.5) return groove ? c.shadow : c.mid;
  if (across < 0.9) return groove ? c.mid : across > 0.6 ? c.light : c.base;
  return c.base;
}

// Upright ribbed stem with a rounded crown. `foot` rounds the outer bottom
// corner where an arm bends into its elbow, and shades its underside.
function drawCactusStem({ pixelRect }, left, right, top, bottom, foot = null) {
  const c = CACTUS_COLORS;
  const width = right - left;
  const wide = width >= 16;
  for (let x = left; x < right; x += 2) {
    const index = (x - left) / 2;
    const fromEdge = Math.min(index, (right - 2 - x) / 2);
    const across = (x - left + 1) / width;
    const groove = fromEdge > 0 && index % 3 === 0;
    const start =
      top + (fromEdge === 0 ? (wide ? 4 : 2) : fromEdge === 1 && wide ? 2 : 0);
    const end =
      bottom -
      (foot && fromEdge === 0 && (foot === "left") === (x === left) ? 2 : 0);

    pixelRect(x, start, 2, end - start, cactusStemColor(across, groove), 2);
    // Sun on the crown.
    pixelRect(x, start, 2, 2, across > 0.35 ? c.light : c.base, 2);
    if (foot) pixelRect(x, end - 2, 2, 2, across < 0.2 ? c.deep : c.shadow, 2);

    // Sparse, staggered spines along the ridges, not scattered noise.
    if (index % 3 === 1 && fromEdge > 0)
      for (let y = start + 6 + (index % 2) * 6; y < end - 4; y += 12)
        pixelRect(x, y, 2, 2, c.spine, 2);
  }
}

// Horizontal elbow joining an arm to the trunk: sunlit top, shaded underside.
function drawCactusLimb({ pixelRect }, left, right, top, bottom) {
  const c = CACTUS_COLORS;
  const width = right - left;
  pixelRect(left, top, width, bottom - top, c.mid, 2);
  pixelRect(left, top, width, 2, c.light, 2);
  pixelRect(left, top + 2, width, 2, c.base, 2);
  pixelRect(left, bottom - 2, width, 2, c.shadow, 2);
}

// Same cross-shaped blossom as the flowers prop.
function drawCactusFlower({ pixelRect }, x, y, color) {
  pixelRect(x - 2, y, 6, 2, color, 2);
  pixelRect(x, y - 2, 2, 6, color, 2);
  pixelRect(x, y, 2, 2, CACTUS_COLORS.center, 2);
}

function drawCactusBody(tools) {
  const c = CACTUS_COLORS;
  // Arms first, so the trunk overlaps their inner ends.
  // Left arm: lower and shorter, on the trunk's shaded side.
  drawCactusLimb(tools, -24, -8, -44, -36);
  drawCactusStem(tools, -28, -18, -68, -36, "left");
  // Right arm: higher and taller, facing the sun.
  drawCactusLimb(tools, 8, 24, -58, -48);
  drawCactusStem(tools, 18, 30, -82, -48, "right");

  // Trunk, centred on x = 0.
  drawCactusStem(tools, -10, 10, -96, CACTUS_BODY_BOTTOM);

  drawCactusFlower(tools, 0, -98, c.petal);
  drawCactusFlower(tools, 24, -84, c.petalLight);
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
  bush: {
    bounds: [-36, -44, 36, 0],
    draw: drawBushCanopy,
  },
  cactus: {
    bounds: [-32, -104, 32, CACTUS_BODY_BOTTOM],
    draw: drawCactusBody,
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
  "cactus-small": {
    bounds: [-8, -56, 8, SMALL_CACTUS_BOTTOM],
    draw: drawSmallCactusBody,
  },
  "snow-pine": { bounds: [-54, -188, 54, PINE_CANOPY_BOTTOM], draw: drawSnowPineCanopy },
};
