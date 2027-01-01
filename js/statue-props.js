// @ts-check
// Statues for squares and parks: Hans Christian Andersen telling a story, after
// August Saabye's bronze of 1880 in Kongens Have in Copenhagen. A statue is its
// sculptor's work until 70 years after their death, so draw only old ones.
//
// Drawn on a 2-unit art grid in local coordinates, standing on y = 0 and lit
// from the right. Each is a cached sprite.

import { cellSheet, rect } from "./cell-sheet.js";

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

/**
 * The statues by their prop type: the bounds of each one's sprite, and how it is drawn.
 * @type {Record<string, { bounds: number[], draw: (tools: any) => void }>}
 */
export const STATUES = {
  "statue-andersen": { bounds: [-42, -146, 42, STATUE_DEPTH], draw: drawAndersen },
};
