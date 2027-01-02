// @ts-check
// How a prop that spreads along a cave roof stays on the rock where the roof
// slopes: prop-placement.js measures the roof over each art pixel across the
// prop, and the prop is drawn with tools that start every column of it there.

import { ART_PIXEL } from "./drawing-tools.js";

/** How far left and right of its middle each prop that follows the roof touches it. */
export const ROOF_SPANS = {
  "hanging-roots": [-14, 16],
  stalactites: [-18, 18],
  drip: [-2, 2],
  "falling-dirt": [-24, 24],
  bats: [-12, 16],
  icicles: [-20, 20],
  spiderweb: [-30, 30],
  cobweb: [-32, 34],
  portcullis: [-32, 32],
  "hanging-chains": [-16, 16],
  gibbet: [-6, 6],
  "strip-light": [-40, 40],
};

/** The left edge of every art pixel across a prop in ROOF_SPANS. */
export function roofColumns(type) {
  const [left, right] = ROOF_SPANS[type];
  return Array.from({ length: (right - left) / ART_PIXEL }, (_, index) => left + index * ART_PIXEL);
}

/**
 * What a prop in ROOF_SPANS is drawn with, given the roof over each of its
 * roofColumns (`roofs`, offsets from y = 0, null where the roof ends) or a
 * level roof without them:
 *  - `roofAt(x)`: the roof there on the art grid, or null.
 *  - `along(x, down, width, height, color)`: a strip that follows the roof,
 *    `down` below it.
 *  - `under(x, y, width, height, color)`: a rectangle, less what would be in
 *    the rock.
 * @param {{ pixelRect: Function }} tools
 * @param {string} type
 * @param {(number | null)[]} [roofs]
 */
export function roofLine({ pixelRect }, type, roofs) {
  const [left, right] = ROOF_SPANS[type];
  // Rounded up into the rock, so no daylight shows between it and the prop.
  const roofAt = (x) => {
    const roof = roofs ? roofs[Math.floor((Math.max(left, Math.min(right - ART_PIXEL, x)) - left) / ART_PIXEL)] : 0;
    return roof === null ? null : Math.floor(roof / ART_PIXEL) * ART_PIXEL;
  };
  // Calls draw(x, width, roof) for each stretch of level roof over a width.
  const steps = (x, width, draw) => {
    let from = x;
    for (let to = x + ART_PIXEL; to <= x + width; to += ART_PIXEL) {
      const roof = roofAt(from);
      if (to < x + width && roofAt(to) === roof) continue;
      if (roof !== null) draw(from, to - from, roof);
      from = to;
    }
  };
  return {
    roofAt,
    along: (x, down, width, height, color) =>
      steps(x, width, (from, wide, roof) => pixelRect(from, roof + down, wide, height, color, ART_PIXEL)),
    under: (x, y, width, height, color) =>
      steps(x, width, (from, wide, roof) => {
        const top = Math.max(y, roof);
        if (top < y + height) pixelRect(from, top, wide, y + height - top, color, ART_PIXEL);
      }),
  };
}

/** The highest roof over a width, or null where some of it has none. */
export function highestRoof(roofAt, x, width) {
  let highest = Infinity;
  for (let at = x; at < x + width; at += ART_PIXEL) {
    const roof = roofAt(at);
    if (roof === null) return null;
    highest = Math.min(highest, roof);
  }
  return highest;
}
