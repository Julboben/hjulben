// @ts-check
// Tall plants of the water's edge and the dunes: bulrushes, a wide stand or a
// narrow one, and lyme grass. Each leaf and stalk grows from the ground under
// it and bends on its own, downwind and out of the rider's way, so they are
// drawn live, as grass is.
//
// Like every prop they sit on the 2-unit art grid and have no outlines.
// Decoration only: they never touch the simulation, and they are still at
// time 0.

import { desertNoise } from "./desert-props.js";

const snap = (value) => Math.round(value / 2) * 2;

/**
 * A blade growing up from (x, ground), `height` tall and pushed `push` units
 * across at its tip, which hangs over by `droop`. `colors` are its foot, its
 * middle and its tip, and `thick` how far up it is two cells wide. Each run of
 * cells of one colour straight above one another is drawn as one rectangle.
 * Returns where its tip is.
 */
function drawBlade({ pixelRect }, x, ground, height, push, colors, { thick = 0, droop = 0 } = {}) {
  let run = null;
  const flush = () => {
    if (run) pixelRect(run.x, run.top, run.width, run.bottom - run.top, run.color, 2);
  };
  let tip = { x, y: ground };
  for (let up = 0; up < height; up += 2) {
    const t = up / height;
    const px = snap(x + push * t * t);
    const top = snap(ground - up - 2 + Math.max(0, t - 0.75) ** 2 * droop * 16);
    const color = colors[t < 0.35 ? 0 : t < 0.75 ? 1 : 2];
    const width = t < thick ? 4 : 2;
    if (run && run.x === px && run.color === color && run.width === width && top <= run.top) run.top = top;
    else {
      flush();
      run = { x: px, top, bottom: top + 2, width, color };
    }
    tip = { x: px, y: top };
  }
  flush();
  return tip;
}

// ---------------------------------------------------------------- bulrushes

// Each stalk as [x, height].
const STALKS = {
  bulrushes: [[-34, 58], [-26, 78], [-18, 66], [-8, 92], [0, 74], [8, 86], [18, 62], [26, 76], [34, 54]],
  "bulrushes-small": [[-12, 62], [-4, 84], [4, 70], [12, 56]],
};
export const BULRUSHES = Object.keys(STALKS);
/** Local bounds of each stand, with room for it bent over: [left, top, right]. */
export const BULRUSH_BOUNDS = { bulrushes: [-84, -122, 84], "bulrushes-small": [-62, -114, 62] };
const BACK_LEAF = ["#2f5a52", "#3d6452", "#477158"];
const FRONT_LEAF = ["#477158", "#568061", "#86a56a"];
const STALK = ["#618b66", "#618b66", "#618b66"];
const HEAD = { dark: "#4d3f2f", base: "#71503a", light: "#9a6a44", spike: "#c39664" };
// How far a lean of 1 (see grassLean) pushes a leaf's and a stalk's tip.
const LEAF_GIVE = 16;
const STALK_GIVE = 12;

/** A stand of bulrushes on the ground under it (`groundOffset(localX)`), each stem bent by `leanAt(localX)`, a grassLean. */
export function drawBulrushes(tools, type, groundOffset, leanAt) {
  const { pixelRect } = tools;
  const stalks = STALKS[type];
  const leaf = (x, height, way, colors) =>
    drawBlade(tools, x, snap(groundOffset(x + 1)), height, way * 14 + leanAt(x) * LEAF_GIVE, colors, { thick: 0.7, droop: 8 });
  stalks.forEach(([x, height], i) => leaf(x - 4, height * 0.8, i % 2 ? 1 : -1, BACK_LEAF));
  stalks.forEach(([x, height], i) => {
    const tip = drawBlade(tools, x, snap(groundOffset(x + 1)), height, leanAt(x) * STALK_GIVE, STALK);
    const length = 14 + (i % 3) * 2;
    // The brown head, and the thin spike above it.
    pixelRect(tip.x - 2, tip.y - length, 2, length, HEAD.dark, 2);
    pixelRect(tip.x, tip.y - length, 2, length, HEAD.base, 2);
    pixelRect(tip.x + 2, tip.y - length, 2, length, HEAD.light, 2);
    pixelRect(tip.x, tip.y - length - 8, 2, 8, HEAD.spike, 2);
  });
  stalks.forEach(([x, height], i) => leaf(x + 2, height * (0.45 + 0.1 * (i % 3)), i % 2 ? -1 : 1, FRONT_LEAF));
}

// --------------------------------------------------------------- lyme grass

/** Local bounds of a tuft of lyme grass, with room for it bent over: [left, top, right]. */
export const LYME_GRASS_BOUNDS = [-78, -94, 78];
// Blue-green leaves, from the back of the tuft to the front.
const LYME = [["#3a6560", "#4a7a72", "#5d8d82"], ["#4f7f76", "#6f9c8c", "#93b5a0"], ["#6a947f", "#97b799", "#c9d3ab"]];
const STRAW = { stem: "#b59a66", shade: "#a98e61", base: "#c2a674", tip: "#d8c08e", light: "#f4e3b4" };
// Its flowering stems as [x, height, how far they splay].
const EARS = [[-12, 58, -14], [-2, 70, -4], [8, 62, 10], [16, 50, 20]];
const LYME_GIVE = 22;

/** A tuft of lyme grass at world `x`, drawn as drawBulrushes draws its stand. */
export function drawLymeGrass(tools, x, groundOffset, leanAt) {
  const { pixelRect } = tools;
  const leaf = (lx, height, splay, colors) =>
    drawBlade(tools, snap(lx), snap(groundOffset(lx + 1)), height, splay + leanAt(lx) * LYME_GIVE, colors, { thick: 0.6, droop: height / 8 });
  for (let i = 0; i < 9; i++) leaf(-24 + i * 6, 34 + desertNoise(i + x, 4) * 14, (i - 4) * 6, LYME[0]);
  for (const [lx, height, splay] of EARS) {
    const push = splay + leanAt(lx) * LYME_GIVE;
    const tip = drawBlade(tools, lx, snap(groundOffset(lx + 1)), height, push, [STRAW.stem, STRAW.stem, STRAW.stem]);
    // The ear carries on the way its stem leans.
    for (let up = 0; up < 18; up += 2) {
      const px = snap(tip.x + push * up * 0.025);
      const full = up > 2 && up < 14;
      pixelRect(px, tip.y - up, 2, 2, full ? STRAW.base : STRAW.tip, 2);
      if (!full) continue;
      pixelRect(px + 2, tip.y - up, 2, 2, STRAW.light, 2);
      pixelRect(px - 2, tip.y - up, 2, 2, STRAW.shade, 2);
    }
  }
  for (let i = 0; i < 8; i++) leaf(-20 + i * 5.6, 26 + desertNoise(i + x, 6) * 14, (i - 3.5) * 7, LYME[1]);
  for (let i = 0; i < 5; i++) leaf(-12 + i * 7, 18 + desertNoise(i + x, 7) * 12, (i - 1.6) * 8, LYME[2]);
}
