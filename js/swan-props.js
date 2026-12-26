// @ts-check
// A swan pedal boat as on the Copenhagen Lakes, about 200 long. The boat stands
// behind the rider: tail, raised wing and neck. Its hull is drawn in front of the
// hump of terrain the rider crosses, down to the waterline and a little under it.

import { cellSheet } from "./cell-sheet.js";

const DOWN = { deep: "#7f8fa3", shade: "#a9b6c4", base: "#d3dbe0", light: "#eef2f0", tip: "#ffffff" };
const BEAK = { dark: "#c2502e", base: "#ee7f3a" };
const WATER = { top: "#8fb3cf", near: "#35547c", deep: "#22395c" };

/** The boat's back, down from its crest, matching the terrain it is drawn over. */
export function swanBack(x) {
  const u = Math.abs(x);
  const [a, b, c, d] = u < 70 ? [[0, 0], [34, 0], [36, 3.7], [70, 18]] : [[70, 18], [104, 32.3], [110, 45], [138, 52]];
  let low = 0, high = 1, y = 0;
  for (let i = 0; i < 14; i++) {
    const t = (low + high) / 2, s = 1 - t;
    const px = s * s * s * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t * t * t * d[0];
    y = s * s * s * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t * t * t * d[1];
    if (px < u) low = t; else high = t;
  }
  return y;
}

function drawHull(tools) {
  const sheet = cellSheet();
  for (let x = -140; x < 140; x += 2) {
    const top = swanBack(x + 1);
    for (let y = Math.floor(top / 2) * 2 + 4; y < 56; y += 2) {
      if (y >= 30) { sheet.put(x, y, y === 30 ? WATER.top : y < 38 ? WATER.near : WATER.deep); continue; }
      const row = Math.floor((y + 40) / 8), across = (((x + (row % 2) * 8 + 400) % 16) + 16) % 16, down = (y + 40) % 8;
      const edge = Math.abs(down - (Math.abs(across - 8) < 4 ? 6 : Math.abs(across - 8) < 7 ? 4 : 2)) < 1;
      let color = y > 24 ? DOWN.shade : x > 40 ? DOWN.light : DOWN.base;
      if (edge && Math.abs(x) < 86) color = y > 18 ? DOWN.deep : DOWN.shade;
      if (y - top < 6) color = DOWN.tip;
      sheet.put(x, y, color);
    }
  }
  sheet.flush(tools);
}

function drawBoat(tools) {
  const sheet = cellSheet();
  const shaded = (left, right) => (x) => (x > right - 4 ? DOWN.tip : x > left + 6 ? DOWN.light : DOWN.shade);
  // The tail, a fan of three feathers.
  for (const [tx, ty] of [[-118, 0], [-112, -14], [-100, -24]]) sheet.poly([[-72, 26], [-60, 8], [tx, ty], [tx - 2, ty + 5]], (x, y) => (y < ty + 6 + (x + 100) * 0.1 ? DOWN.tip : DOWN.base));
  // The wing, raised behind the seat in three rows of feathers.
  for (const [lift, color] of /** @type {[number, string][]} */ ([[0, DOWN.shade], [6, DOWN.base], [13, DOWN.light]]))
    sheet.poly([[-84 + lift, -34 + lift * 1.4], [-70 + lift, -24 + lift], [-46 + lift, -20 + lift], [-20, -8 + lift * 0.6], [8, 8], [-8, 26], [-64, 26], [-74 + lift, -4 + lift]], color);
  for (let i = 0; i < 5; i++) sheet.line([[-72 + i * 12, -14 + i * 4], [-58 + i * 12, 8 + i * 2]], DOWN.shade, 1);
  // The neck, bent like an S, and the head looking ahead.
  const spine = [[62, 24], [74, 10], [80, -4], [78, -18], [70, -32], [64, -46], [66, -58], [76, -66], [86, -64]];
  for (let i = 0; i < spine.length - 1; i++) for (let t = 0; t < 1; t += 0.12) {
    const cx = spine[i][0] + (spine[i + 1][0] - spine[i][0]) * t, cy = spine[i][1] + (spine[i + 1][1] - spine[i][1]) * t, r = 11 - 5 * Math.min(1, (24 - cy) / 60);
    for (let y = -r; y <= r; y += 2) for (let x = -r; x <= r; x += 2) if (x * x + y * y <= r * r) sheet.put(cx + x, cy + y, x > r * 0.45 ? DOWN.tip : x < -r * 0.45 ? DOWN.shade : DOWN.light);
  }
  sheet.poly([[76, -74], [90, -74], [98, -66], [96, -58], [80, -56], [74, -64]], shaded(74, 98));
  sheet.poly([[95, -69], [112, -60], [110, -56], [95, -58]], BEAK.base);
  sheet.poly([[95, -60], [110, -57], [108, -55], [95, -57]], BEAK.dark);
  for (const [x, y] of [[88, -68], [90, -68], [94, -66], [94, -64], [94, -62]]) sheet.put(x, y, "#26303a");
  sheet.flush(tools);
}

export const SWAN_BOATS = {
  "swan-boat": { bounds: [-124, -80, 118, 36], draw: drawBoat },
  "swan-hull": { bounds: [-142, 0, 142, 58], draw: drawHull },
};
