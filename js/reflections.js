// @ts-check
// Lights mirrored in water after dark: neon, lamps and lit windows drawn out
// into broken streaks under the surface, swaying with the waves. They are taken
// from the finished picture above the water, so whatever shines there shows,
// with nothing to place by hand.

import { ART_PIXEL, createCanvas } from "./drawing-tools.js";

/** How deep under the surface the streaks reach, and how high over it they look, in world units. */
const DEPTH = 120, HEIGHT = 460;
/** Water mirrors higher up the deeper a row lies, so a sign high over a lake still shows in it. */
const mirroredHeight = (depth) => depth + (depth * depth) / 42;
/** The streaks are broken up into pieces this wide, each riding its own ripple. */
const PIECE = 14;
/** The brightness of the open sky over which nothing shows in the water, and under which everything does. */
const DAY = 225, DARK = 185;

/** How strongly lights show in the water under a `sky` of [r, g, b] light: 0 by day and 1 at night. */
export function reflectionStrength(sky) {
  const light = (sky[0] + sky[1] + sky[2]) / 3;
  return Math.max(0, Math.min(1, (DAY - light) / (DAY - DARK)));
}

/**
 * The open `columns` of a body of water below `top` as [x, y, width, height],
 * with neighbours of one shape joined: open water is then one rectangle rather
 * than hundreds, which cost a good deal to clip to.
 */
function openWater(columns, top) {
  /** @type {[number, number, number, number][]} */
  const areas = [];
  /** The areas that end at the column before, by their top and bottom. @type {Map<string, [number, number, number, number]>} */
  let growing = new Map();
  for (const { x, segments } of columns) {
    const next = new Map();
    for (const [segmentTop, bottom] of segments) {
      const y = Math.max(segmentTop, top);
      if (bottom <= y) continue;
      const key = `${y},${bottom}`;
      let area = growing.get(key);
      if (area && area[0] + area[2] === x) area[2] += ART_PIXEL;
      else areas.push((area = [x, y, ART_PIXEL, bottom - y]));
      next.set(key, area);
    }
    growing = next;
  }
  return areas;
}

/** Draws reflections onto the picture in `canvas`, whose context is `ctx`. */
export function createReflections(canvas, ctx) {
  // What stands over the water, and the streaks made from it, both one pixel to a cell of the art grid.
  const scene = createCanvas(1, 1), streaks = createCanvas(1, DEPTH / ART_PIXEL);

  /**
   * The lights over a body of water, in the open `columns` of it that are in
   * view (see waterColumns), between `left` and `right` of the view; `top` is
   * the top of the view and `strength` how dark it is, from reflectionStrength.
   */
  return function drawReflections(body, columns, { left, right, top, time, strength }) {
    const from = Math.floor((Math.max(body.x, left) - 8) / ART_PIXEL) * ART_PIXEL;
    const to = Math.min(body.x + body.width, right) + 8;
    const height = Math.min(HEIGHT, body.y - top);
    const depth = Math.min(body.depth, DEPTH);
    if (strength <= 0 || to <= from || height < 20) return;
    const matrix = ctx.getTransform();
    const cells = Math.ceil((to - from) / ART_PIXEL), rows = Math.ceil(height / ART_PIXEL);
    if (scene.width < cells || scene.height < rows) {
      scene.width = streaks.width = Math.max(scene.width, cells);
      scene.height = Math.max(scene.height, rows);
    }
    const copy = scene.getContext("2d");
    // Multiplied by itself twice, so walls and sky sink away and the lights stay.
    for (const operation of /** @type {const} */ (["copy", "multiply", "multiply"])) {
      copy.globalCompositeOperation = operation;
      copy.drawImage(
        canvas,
        from * matrix.a + matrix.e, (body.y - rows * ART_PIXEL) * matrix.d + matrix.f, cells * ART_PIXEL * matrix.a, rows * ART_PIXEL * matrix.d,
        0, 0, cells, rows,
      );
    }
    const paint = streaks.getContext("2d");
    paint.clearRect(0, 0, streaks.width, streaks.height);
    paint.globalCompositeOperation = "lighter";
    for (let row = 1; row * ART_PIXEL < depth; row++) {
      const down = row * ART_PIXEL;
      const near = mirroredHeight(down) / ART_PIXEL, far = mirroredHeight(down + ART_PIXEL) / ART_PIXEL;
      if (far > rows) break;
      const sway = Math.round(Math.sin(row * 0.9 + time * 1.7) * (1 + down / 26) + Math.sin(row * 2.3 - time) * (down / 44));
      // Every few rows a wave turns away from the light, and the view's top edge never shows as a line.
      const facing = row % 4 === 3 ? 0.25 : 1;
      const shine = facing * Math.min(1, down / 8) * (1 - down / depth) ** 0.35 * Math.min(1, (rows - far) / 20);
      // Squeezing several rows into one dims a thin tube of neon, so they are laid on more than once.
      for (let coats = 1.7 * Math.sqrt(far - near); coats > 0; coats--) {
        paint.globalAlpha = shine * Math.min(1, coats);
        paint.drawImage(scene, 0, rows - far, cells, far - near, sway, row, cells, 1);
      }
    }
    ctx.save();
    ctx.beginPath();
    for (const [x, y, width, height] of openWater(columns, body.y + ART_PIXEL)) ctx.rect(x, y, width, height);
    ctx.clip();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.5 * strength;
    ctx.imageSmoothingEnabled = false;
    // The pieces are counted from the body's own edge, so they stay put as the view moves.
    for (let piece = Math.floor((from - body.x) / PIECE); body.x + piece * PIECE < to; piece++) {
      const start = Math.round((body.x + piece * PIECE) / ART_PIXEL) * ART_PIXEL;
      const ripple = Math.round(Math.sin(piece * 2.4 + time * 1.3) * 2.2 + Math.sin(piece * 5.1 - time * 0.8) * 1.8) * ART_PIXEL;
      const cell = (start - from) / ART_PIXEL;
      const first = Math.max(0, cell), last = Math.min(cells, cell + PIECE / ART_PIXEL);
      if (last > first)
        ctx.drawImage(streaks, first, 0, last - first, depth / ART_PIXEL, from + first * ART_PIXEL, body.y + ripple, (last - first) * ART_PIXEL, depth);
    }
    ctx.restore();
  };
}
