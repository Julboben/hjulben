// @ts-check
// Statues for squares and parks: Hans Christian Andersen telling a story, after
// August Saabye's bronze of 1880 in Kongens Have in Copenhagen, and the Lur
// Blowers on their column by the City Hall there, by Siegfried Wagner and Anton
// Rosen (1914). A statue is its sculptor's work until 70 years after their
// death, so draw only old ones.
//
// Drawn on a 2-unit art grid in local coordinates, standing on y = 0 and lit
// from the right. Each is a cached sprite.

import { cellSheet, rect } from "./cell-sheet.js";
import { snap as snapTo } from "./drawing-tools.js";

/** Bronze that has stood out in the rain until it is green. */
const BRONZE = { deep: "#1d453f", dark: "#2c6157", base: "#45877a", light: "#6fb09a", tip: "#a6d6bd" };
const GRANITE = { deep: "#5b3a35", dark: "#75504a", base: "#936a60", light: "#b08677", tip: "#cba595" };
const STEP = { deep: "#6f6d65", dark: "#8d8a80", base: "#aeaa9e", light: "#cdc9bc", tip: "#e2dfd3" };

/** How far a statue's lowest step reaches below its anchor, for ground that falls away. */
export const STATUE_DEPTH = 12;

/** A course of stone `half` wide to each side from `top` down to `bottom`, its upper edge catching the light. */
function course(sheet, half, top, bottom, stone) {
  rect(sheet, -half, top, half * 2, bottom - top, (across, down) => {
    if (down === 0) return across > half * 1.5 ? stone.tip : stone.light;
    if (across < 4) return stone.deep;
    if (across >= half * 2 - 4) return stone.light;
    return down + 2 === bottom - top ? stone.dark : stone.base;
  });
}

/** Andersen on his plinth, about 145 tall: a cloak over his shoulders, a book on his knee and a hand raised to the children. */
function drawAndersen(tools) {
  const sheet = cellSheet();
  const { poly, line, limb, put } = sheet;

  course(sheet, 42, -6, STATUE_DEPTH, STEP);
  course(sheet, 36, -14, -6, STEP);
  course(sheet, 30, -20, -14, GRANITE);
  course(sheet, 26, -56, -20, GRANITE);
  course(sheet, 28, -60, -56, GRANITE);
  course(sheet, 32, -64, -60, GRANITE);
  // The bronze wreath on its front.
  for (const [x, y] of [[-8, -36], [-10, -40], [-10, -44], [-8, -48], [-4, -32], [-2, -30], [0, -30]]) put(x, y, BRONZE.base);
  for (const [x, y] of [[6, -36], [8, -40], [8, -44], [6, -48], [2, -32]]) put(x, y, BRONZE.light);
  course(sheet, 28, -68, -64, BRONZE);

  // The chair's back, and the cloak falling from his shoulders behind it.
  poly([[-22, -68], [-20, -100], [-14, -118], [-4, -122], [2, -96], [-2, -68]], (x, y) => (x < -17 + (y + 100) * -0.06 ? BRONZE.deep : BRONZE.dark));
  line([[-12, -112], [-16, -92], [-16, -70]], BRONZE.deep);
  line([[-8, -112], [-10, -92], [-10, -70]], BRONZE.base);
  line([[-4, -96], [-4, -70]], BRONZE.deep);

  // The far leg stretched out, and the near one drawn in, with the coat hanging from the knee.
  limb([[0, -94], [20, -94], [24, -72]], (across) => (across ? BRONZE.base : BRONZE.dark), 8, 6);
  poly([[20, -74], [32, -72], [32, -68], [20, -68]], BRONZE.base);
  line([[26, -74], [30, -72]], BRONZE.light);
  poly([[-4, -100], [14, -98], [18, -90], [14, -74], [2, -76], [-4, -84]], BRONZE.base);
  line([[2, -90], [4, -78]], BRONZE.dark);
  line([[8, -90], [8, -78]], BRONZE.dark);
  line([[-2, -98], [14, -96]], BRONZE.light);
  limb([[13, -92], [12, -72]], (across, width) => (across === 0 ? BRONZE.dark : across + 2 >= width ? BRONZE.light : BRONZE.base), 6);
  poly([[8, -74], [20, -71], [20, -68], [8, -68]], BRONZE.base);
  line([[14, -74], [18, -72]], BRONZE.light);

  // His coat, open over the shirt, and his near arm down to the book.
  poly([[-10, -98], [-12, -112], [-8, -122], [0, -126], [8, -122], [10, -110], [8, -96]], (x) => (x < -5 ? BRONZE.dark : x > 5 ? BRONZE.light : BRONZE.base));
  line([[2, -122], [4, -114], [4, -100]], BRONZE.deep);
  line([[4, -122], [6, -114]], BRONZE.tip);
  poly([[-14, -112], [-10, -122], [-4, -124], [-4, -98], [-12, -94]], BRONZE.dark);
  line([[-6, -120], [-6, -100]], BRONZE.base);
  limb([[-4, -116], [-6, -104], [8, -102]], (across) => (across ? BRONZE.base : BRONZE.light), 6, 4);
  poly([[6, -106], [20, -108], [22, -102], [8, -100]], BRONZE.light);
  line([[8, -100], [20, -102]], BRONZE.deep);
  line([[12, -106], [18, -108]], BRONZE.tip);

  // The far arm, raised with its palm open.
  limb([[8, -118], [18, -112], [24, -122]], (across, width) => (across + 2 >= width ? BRONZE.light : BRONZE.base), 8, 4);
  rect(sheet, 22, -128, 6, 6, BRONZE.light);
  for (const [x, y] of [[22, -130], [24, -132], [26, -130], [28, -126], [26, -128]]) put(x, y, BRONZE.tip);

  // His head, bare, with the curls at the back of it and that nose.
  poly([[-4, -124], [-6, -134], [-4, -142], [0, -146], [6, -146], [10, -142], [10, -130], [6, -124]], BRONZE.base);
  line([[0, -146], [4, -146], [8, -142]], BRONZE.tip);
  line([[8, -140], [8, -130]], BRONZE.light);
  for (const [x, y] of [[10, -136], [10, -134], [12, -134], [8, -128]]) put(x, y, BRONZE.light);
  for (const [x, y] of [[4, -138], [6, -138]]) put(x, y, BRONZE.dark);
  for (const [x, y] of [[6, -136], [8, -130]]) put(x, y, BRONZE.deep);
  for (const [x, y] of [[-6, -138], [-8, -136], [-6, -134], [-8, -132], [-6, -130], [-4, -128], [-4, -140]]) put(x, y, BRONZE.dark);
  for (const [x, y] of [[-4, -138], [-4, -134], [-4, -132]]) put(x, y, BRONZE.deep);
  sheet.flush(tools);
}

/** Bronze paler still, high up where the rain reaches it. */
const PALE = { dark: "#6a9a86", base: "#8dbba2", light: "#b9dcc4" };
const TILE = { deep: "#4a1b1a", dark: "#6a2523", base: "#8a332d", light: "#a8493c", tip: "#c2644f" };

/** Where the two stand, on top of their column. */
const LUR_FEET = -232;

/**
 * The Lur Blowers, about 335 tall: two Bronze Age men in cloaks, back to back
 * on a tall tiled column, blowing their curved horns over the square.
 */
function drawLurBlowers(tools) {
  const sheet = cellSheet();
  const { poly, line, limb, put } = sheet;
  // The steps, the column of glazed tiles and the bands round it.
  course(sheet, 34, -6, STATUE_DEPTH, STEP);
  course(sheet, 28, -14, -6, STEP);
  course(sheet, 20, -34, -14, GRANITE);
  course(sheet, 16, -38, -34, GRANITE);
  rect(sheet, -12, -200, 24, 162, (x, down) => {
    const row = Math.floor(down / 10);
    if (down % 10 === 8 || (x + (row % 2) * 6) % 12 === 10) return x < 12 ? TILE.deep : TILE.dark;
    return x < 4 ? TILE.dark : x < 12 ? TILE.base : x < 20 ? TILE.light : TILE.tip;
  });
  for (const y of [-120, -194]) course(sheet, 14, y, y + 6, GRANITE);
  // The capital: scrolls under a block that widens upwards.
  course(sheet, 16, -206, -200, GRANITE);
  for (const x of [-20, 14]) {
    rect(sheet, x, -212, 6, 8, (across, down) => (across === 2 && down > 1 && down < 6 ? GRANITE.deep : x < 0 ? GRANITE.base : GRANITE.light));
  }
  for (let y = -228; y < -212; y += 2) course(sheet, 16 + snapTo((-212 - y) / 1.6), y, y + 2, GRANITE);
  rect(sheet, -26, -220, 52, 2, GRANITE.dark);
  course(sheet, 26, LUR_FEET, LUR_FEET + 4, STEP);

  for (const side of [-1, 1]) {
    // Seen from the square the two lean apart, each with the arm nearest the other's shoulder on his mouthpiece.
    const at = (points) => points.map(([x, y]) => [x * side, LUR_FEET + y]);
    const shade = side < 0 ? { deep: BRONZE.dark, dark: BRONZE.base, base: PALE.dark, light: PALE.base } : { deep: BRONZE.dark, dark: PALE.dark, base: PALE.base, light: PALE.light };
    // The cloak hanging from his shoulders, behind him.
    poly(at([[6, -60], [18, -58], [24, -40], [26, -10], [20, -6], [16, -12], [6, -12]]), side < 0 ? BRONZE.dark : BRONZE.base);
    line(at([[21, -48], [23, -12]]), shade.dark);
    // His bare legs, apart, and the tunic to his knees.
    limb(at([[8, -26], [7, -12], [6, 0]]), (across, width) => (across + 2 >= width ? shade.light : shade.base), 6, 4);
    limb(at([[15, -26], [16, -12], [17, 0]]), (across, width) => (across + 2 >= width ? shade.light : shade.base), 6, 4);
    poly(at([[4, 0], [12, 0], [12, -4], [4, -4]]), shade.base);
    poly(at([[14, 0], [22, 0], [20, -4], [14, -4]]), shade.base);
    poly(at([[3, -58], [18, -58], [18, -42], [20, -22], [4, -22], [5, -42]]), shade.base);
    line(at([[10, -56], [10, -24]]), shade.dark);
    line(at([[16, -40], [17, -24]]), side < 0 ? shade.dark : shade.light);
    line(at([[4, -40], [18, -40]]), shade.deep);
    // His head in a round cap, tipped back to the mouthpiece.
    poly(at([[5, -60], [5, -72], [9, -76], [15, -74], [16, -66], [13, -60]]), shade.base);
    line(at([[5, -71], [15, -71]]), shade.dark);
    line(at([[8, -74], [13, -74]]), shade.light);
    put(14 * side - (side < 0 ? 2 : 0), LUR_FEET - 68, shade.deep);
    // The horn winds from his lips, down and out, then up over his shoulder to the disc at its mouth.
    line(at([[14, -66], [20, -64], [25, -68], [28, -76], [30, -86], [30, -96]]), BRONZE.tip);
    line(at([[16, -65], [21, -62], [27, -67], [30, -76], [32, -86]]), shade.dark);
    limb(at([[16, -56], [25, -60], [28, -76]]), (across, width) => (across + 2 >= width ? shade.light : shade.base), 6, 4);
    const [[cx, cy]] = at([[31, -98]]);
    for (let y = -8; y < 8; y += 2) {
      const half = snapTo(Math.sqrt(64 - (y + 1) ** 2) * 0.8 + 0.5);
      rect(sheet, cx - half, cy + y, half * 2, 2, (x) => (Math.abs(x - half + 1) < 3 && Math.abs(y + 1) < 3 ? BRONZE.deep : x < half ? shade.base : BRONZE.tip));
    }
  }
  sheet.flush(tools);
}

/**
 * The statues by their prop type: the bounds of each one's sprite, and how it is drawn.
 * @type {Record<string, { bounds: number[], draw: (tools: any) => void }>}
 */
export const STATUES = {
  "statue-andersen": { bounds: [-42, -146, 42, STATUE_DEPTH], draw: drawAndersen },
  "statue-lur-blowers": { bounds: [-36, LUR_FEET - 106, 38, STATUE_DEPTH], draw: drawLurBlowers },
};
