// @ts-check
// Oak barrels for a farm, an orchard or a mill: one with its lid on, one full
// of apples, and a stack of three. The mine's dark casks are in mine-props.js.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. Each is a cached
// sprite whose staves run on below its foot, so that prop-art.js can cut it
// off along the ground and it stands upright on a slope.

import { onRim, RIM } from "./drawing-tools.js";
import { drawSmallApple } from "./farm-props.js";

const OAK = { deep: "#5e3d27", dark: "#7a5233", base: "#99693f", plank: "#b5834d", light: "#c7965f", tip: "#dcb483" };
const HOOP = { dark: "#4a524d", base: "#737d7a", light: "#9aa5a0", tip: "#b5bcae" };

const HEIGHT = 34;
/** How far a barrel's staves run on below its anchor, for ground that falls away. */
export const BARREL_DEPTH = 12;
// Where the two hoops start, down from the lid.
const HOOPS = [8, 24];
// An apple's foot in a full barrel, from the middle of the rim, back to front.
const HEAP = [[-2, 0], [6, 0], [-8, 4], [0, 4], [8, 4]];

/** The colour of a stave at `x` from the barrel's middle, `across` it from 0 to 1. */
function staveColor(x, y, across) {
  const stave = Math.floor((x + 14) / 6);
  if ((x + 14) % 6 === 0 && Math.abs(x + 1) < 10) return across < 0.45 ? OAK.deep : OAK.dark;
  // A short streak of grain in each stave.
  if ((stave * 7 + y) % 26 === 14 && across > 0.2 && across < 0.8) return across < 0.5 ? OAK.dark : OAK.base;
  return across < 0.12 ? OAK.deep : across < 0.32 ? OAK.dark : across < 0.6 ? OAK.base : across < 0.86 ? OAK.plank : OAK.tip;
}

/** A barrel 34 tall and 28 across its bulge, its foot at (`cx`, `foot`), its staves running on `below` it. */
function drawOakBarrel(tools, cx, foot, { below = 0, apples = false } = {}) {
  const rect = onRim(tools);
  const top = foot - HEIGHT;
  for (let y = 4; y < HEIGHT + below; y += 2) {
    const half = y < 8 || y >= 28 ? 12 : 14;
    const hoop = HOOPS.find((start) => y >= start && y < start + 4);
    for (let x = -half; x < half; x += 2) {
      const across = (x + half + 1) / (half * 2);
      let color = staveColor(x, y, across);
      if (y === 4) color = across < 0.7 ? OAK.deep : OAK.dark;
      if (hoop !== undefined) color = across < 0.15 || (y > hoop && across < 0.65) ? HOOP.dark : across < 0.65 ? HOOP.base : across < 0.88 ? HOOP.light : HOOP.tip;
      rect(cx + x, top + y, 2, 2, color);
    }
  }
  if (apples)
    for (const [x, y] of HEAP)
      drawSmallApple({ pixelRect: (left, above, width, height, color) => rect(cx + x + left, top + y + above, width, height, color) });
  // The lid, or the rim in front of the apples.
  rect(cx - 12, top, 24, 2, OAK.light);
  rect(cx - 12, top + 2, 24, 2, apples ? OAK.dark : OAK.light);
  rect(cx - 12, top, 2, 4, OAK.base);
  rect(cx + 8, top, 4, 2, OAK.tip);
}

const below = RIM + BARREL_DEPTH;
// Apples stand this far above the rim of a full barrel.
const HEAPED = 10;

/**
 * Every oak barrel by its prop type: the bounds of its sprite, and how it is drawn.
 * @type {Record<string, { bounds: number[], draw: (tools: any) => void }>}
 */
export const OAK_BARRELS = {
  "oak-barrel": {
    bounds: [-14, -HEIGHT - RIM, 14, BARREL_DEPTH],
    draw: (tools) => drawOakBarrel(tools, 0, 0, { below }),
  },
  "oak-barrel-apples": {
    bounds: [-14, -HEIGHT - HEAPED - RIM, 14, BARREL_DEPTH],
    draw: (tools) => drawOakBarrel(tools, 0, 0, { below, apples: true }),
  },
  "oak-barrels": {
    bounds: [-30, -HEIGHT * 2 - HEAPED - RIM, 30, BARREL_DEPTH],
    draw: (tools) => {
      for (const x of [-16, 16]) drawOakBarrel(tools, x, 0, { below });
      drawOakBarrel(tools, 0, -HEIGHT, { apples: true });
    },
  },
};
