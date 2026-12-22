// @ts-check
// The loose rock and the boulder: angular stones in facets, each in two shapes,
// picked by where the prop stands. They take their colour from the ground they
// lie on (see rockFit in prop-placement.js): sandstone on sand, red on red
// rock, grey with a little moss on grass, and plain grey everywhere else.
//
// Like every prop they sit on the 2-unit art grid, have no outlines and are lit
// from the right. prop-sprites.js caches each shape in each colour.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";

/**
 * A stone's facets, darkest first, and the moss on one that grows any.
 * @typedef {{ deep: string, dark: string, base: string, mid: string, light: string, tip: string,
 *   moss?: { dark: string, base: string, light: string } }} StoneColors
 */

/** @type {StoneColors} */
const GREY = { deep: "#56635f", dark: "#697872", base: "#7f8d83", mid: "#8b978c", light: "#a2ab9e", tip: "#bcc2b3" };
/** @type {StoneColors} */
const MOSSY = { ...GREY, moss: { dark: "#477158", base: "#58784d", light: "#729257" } };
/** @type {StoneColors} */
const SANDSTONE = { deep: "#7d5c3c", dark: "#96714a", base: "#ae875a", mid: "#bc9666", light: "#cfae7c", tip: "#e6cfa0" };
/** @type {StoneColors} */
const RED_ROCK = { deep: "#6b3222", dark: "#85432d", base: "#a0563a", mid: "#b06444", light: "#cb7f59", tip: "#e3a17a" };
/** @type {Record<string, StoneColors>} */
const COLORS_ON = { grass: MOSSY, sand: SANDSTONE, sandstone: SANDSTONE, redrock: RED_ROCK };

/** The colours of a stone lying on ground of `material`. */
export const stoneColors = (material = "") => COLORS_ON[material] ?? GREY;

/**
 * Each stone's shapes, as facets painted one over another, and the crack in
 * its face. Moss grows on the shaded shoulder, left of `mossTo`.
 * @type {Record<string, { bounds: number[], mossTo: number, crack: number[][], shapes: [number[][], string][][] }>}
 */
const STONES = {
  rock: {
    bounds: [-20, -22, 20, 4],
    mossTo: -4,
    crack: [[-2, -8], [0, -4], [-2, 0]],
    shapes: [
      [
        [[[-18, 4], [-16, -6], [-6, -18], [8, -16], [12, -8], [18, -4], [18, 4]], "base"],
        [[[-18, 4], [-16, -6], [-6, -18], [-8, -10], [-6, 4]], "dark"],
        [[[-18, 4], [-16, -6], [-12, -11], [-13, -2], [-14, 4]], "deep"],
        [[[-6, -18], [8, -16], [5, -9], [-8, -10]], "light"],
        [[[5, -9], [8, -16], [12, -8], [18, -4], [18, 4], [8, 4]], "mid"],
        [[[-6, -19], [9, -17], [9, -14], [-6, -16]], "tip"],
        [[[12, -9], [19, -5], [19, -1], [12, -5]], "tip"],
      ],
      // Two stones leaning together.
      [
        [[[-18, 4], [-16, -8], [-8, -18], [2, -16], [6, 4]], "base"],
        [[[-18, 4], [-16, -8], [-8, -18], [-10, -9], [-9, 4]], "dark"],
        [[[-8, -18], [2, -16], [0, -8], [-10, -9]], "light"],
        [[[-8, -19], [3, -17], [3, -14], [-8, -16]], "tip"],
        [[[2, 4], [3, -6], [9, -11], [17, -8], [18, 4]], "mid"],
        [[[2, 4], [3, -6], [9, -11], [8, -5], [8, 4]], "deep"],
        [[[9, -12], [18, -9], [17, -5], [9, -8]], "tip"],
      ],
    ],
  },
  boulder: {
    bounds: [-26, -44, 26, 4],
    mossTo: -2,
    crack: [[-4, -22], [0, -16], [-2, -10], [2, -4]],
    shapes: [
      [
        [[[-24, 4], [-21, -18], [-8, -40], [9, -36], [15, -20], [24, -14], [24, 4]], "base"],
        [[[-24, 4], [-21, -18], [-8, -40], [-12, -26], [-9, -6], [-10, 4]], "dark"],
        [[[-24, 4], [-21, -18], [-15, -29], [-17, -12], [-18, 4]], "deep"],
        [[[-8, -40], [9, -36], [5, -24], [-12, -26]], "light"],
        [[[5, -24], [9, -36], [15, -20], [16, 4], [8, 4]], "mid"],
        [[[15, -20], [24, -14], [24, 4], [14, 4]], "mid"],
        [[[14, -14], [18, -10], [18, 4], [13, 4]], "dark"],
        [[[-8, -41], [10, -37], [10, -33], [-8, -37]], "tip"],
        [[[10, -36], [16, -21], [13, -20], [8, -32]], "tip"],
        [[[15, -21], [25, -15], [24, -10], [15, -16]], "tip"],
      ],
      // A tall stone with a smaller one against its lit side.
      [
        [[[-24, 4], [-24, -14], [-15, -36], [-2, -40], [7, -28], [12, 4]], "base"],
        [[[-24, 4], [-24, -14], [-15, -36], [-14, -22], [-11, -6], [-12, 4]], "dark"],
        [[[-24, 4], [-24, -14], [-19, -26], [-19, -8], [-20, 4]], "deep"],
        [[[-15, -36], [-2, -40], [7, -28], [-2, -22], [-14, -22]], "light"],
        [[[-15, -37], [-2, -41], [8, -28], [6, -26], [-3, -36], [-14, -33]], "tip"],
        [[[1, 4], [3, -12], [11, -21], [21, -17], [24, 4]], "mid"],
        [[[1, 4], [3, -12], [11, -21], [9, -10], [10, 4]], "deep"],
        [[[11, -22], [22, -18], [21, -13], [10, -16]], "tip"],
      ],
    ],
  },
};

/** The local bounds of a stone's sprite, [left, top, right, bottom]. */
export const stoneBounds = (type) => STONES[type].bounds;
/** Which of its shapes a stone standing at `x` has. */
export const stoneKind = (type, x) => Math.floor(desertNoise(x, 77) * STONES[type].shapes.length);

/** A stone of prop `type` in shape `kind` (see stoneKind), sunk a little into the ground. */
export function drawStone(tools, type, kind, /** @type {StoneColors} */ colors) {
  const { shapes, crack, mossTo } = STONES[type];
  const sheet = cellSheet();
  for (const [facet, tone] of shapes[kind]) sheet.poly(facet, colors[tone]);
  sheet.line(crack, colors.deep);
  if (colors.moss)
    for (const [x, y] of sheet.tops()) {
      if (x > mossTo || desertNoise(x, 9 + kind) < 0.2) continue;
      sheet.put(x, y, x > -10 ? colors.moss.light : colors.moss.base);
      if (desertNoise(x, 5) > 0.35) sheet.put(x, y + 2, colors.moss.dark);
    }
  sheet.flush(tools);
}
