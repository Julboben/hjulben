// @ts-check
// How lava looks: a bright skin under drifting plates of crust, swirls in the
// melt under it that cool towards the bottom, a glow in the air over it with
// sparks rising through it, and the light it throws on everything near. What
// it pours is drawn by waterfall.js, in the same colours.
import { ART_PIXEL, createCanvas, parseColor, snap } from "./drawing-tools.js";

/** From white-hot to nearly set. */
export const LAVA_COLORS = ["#fff3be", "#ffe39a", "#f9b950", "#ed774e", "#cf5238", "#a63a33", "#7d2b31"];
/** How deep a stream of lava is drawn, which is also how deep it counts as (see lava.js). */
export const LAVA_STREAM_DEPTH = 8;
const CRUST = { body: "#3a2a30", top: "#6f5152", under: "#8f3a33" };
/** What the glow of lava adds onto the air round it. */
export const LAVA_GLOW = "#e0602f";
const LIGHT = /** @type {[number, number, number]} */ ([255, 88, 30]);

// Each colour as one little-endian RGBA pixel, for writing straight into an image.
const PIXELS = LAVA_COLORS.map((color) => {
  const [r, g, b] = parseColor(color);
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
});

/** A repeatable 0…1 value for two integers. */
export function noise(a, b = 0) {
  let hash = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

// The swirls are two sheets of smooth noise, one coarse and one fine, that
// slide over each other. Each is baked once as a square tile that repeats,
// since working them out for every pixel of a lake, every frame, would be far
// too slow. `columns` and `rows` are how many cells of noise fill the tile, and
// `along` and `up` how many art pixels a second it slides. A lake's swirls lie
// flat and drift along it. In a vent, deeper than it is wide, they stand tall
// and climb, and the melt stays hot further down.
const LAKE = {
  swirls: [{ columns: 12, rows: 42, along: 2.2, up: 0 }, { columns: 28, rows: 85, along: 1.1, up: 0 }],
  cooling: 1,
};
const VENT = {
  swirls: [{ columns: 25, rows: 12, along: 0, up: 5.5 }, { columns: 51, rows: 32, along: 0, up: 2.4 }],
  cooling: 0.25,
};
// The side of a tile, a power of two so that wrapping round it is a mask.
const TILE = 256, MASK = TILE - 1;
// How much of a swirl is the coarse sheet, and how strong one must be to make
// the melt a tone hotter or cooler, all out of 100.
const COARSE = 70, HOT = 64, COOL = 33;
const baked = new Map();

/** The swirls of a body of lava, and how fast it cools on the way down. */
function swirlsOf(body) {
  const style = (body.rest?.depth ?? body.depth) > body.width ? VENT : LAKE;
  if (!baked.has(style))
    baked.set(style, style.swirls.map((swirl, index) => ({ ...swirl, tile: bakeSwirl(swirl, index * 1000, index ? 100 - COARSE : COARSE) })));
  return { sheets: baked.get(style), cooling: style.cooling };
}

function bakeSwirl({ columns, rows }, seed, strength) {
  const tile = new Float32Array(TILE * TILE);
  const corner = (c, r) => noise((c % columns) + seed, r % rows);
  const ease = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const across = (x * columns) / TILE, down = (y * rows) / TILE;
      const c = Math.floor(across), r = Math.floor(down);
      const a = ease(across - c), b = ease(down - r);
      const top = corner(c, r) + (corner(c + 1, r) - corner(c, r)) * a;
      const low = corner(c, r + 1) + (corner(c + 1, r + 1) - corner(c, r + 1)) * a;
      tile[y * TILE + x] = (top + (low - top) * b) * strength;
    }
  return tile;
}

// One canvas for every lake, grown to the largest drawn.
/** @type {{ canvas: any, context: any, image: ImageData, pixels: Uint32Array } | null} */
let melt = null;

function meltLayer(width, height) {
  if (!melt || melt.canvas.width < width || melt.canvas.height < height) {
    const canvas = createCanvas(Math.max(width, melt?.canvas.width ?? 0), Math.max(height, melt?.canvas.height ?? 0));
    const context = canvas.getContext("2d");
    const image = context.createImageData(canvas.width, canvas.height);
    melt = { canvas, context, image, pixels: new Uint32Array(image.data.buffer) };
  }
  return melt;
}

/** Whether a column is open at the surface of `body`. */
const isOpen = (body, { segments }) => Math.abs(segments[0][0] - body.y) < 0.5;

/**
 * A body of lava from its open columns (see `waterColumns`), between world
 * heights `view.top` and `view.bottom`. `time` moves it; 0 holds it still.
 * @param {CanvasRenderingContext2D} ctx in world space
 */
export function drawLava(ctx, body, columns, time, view = { top: -Infinity, bottom: Infinity }) {
  if (!columns.length) return;
  const top = Math.max(snap(body.y), snap(view.top)), bottom = Math.min(snap(body.y + body.depth), snap(view.bottom) + ART_PIXEL);
  const left = columns[0].x;
  const width = (columns[columns.length - 1].x - left) / ART_PIXEL + 1, height = (bottom - top) / ART_PIXEL;
  if (height <= 0) return;
  const { sheets: [coarse, fine], cooling } = swirlsOf(body);
  const { canvas, context, image, pixels } = meltLayer(width, height);
  const stride = canvas.width;
  for (let row = 0; row < height; row++) pixels.fill(0, row * stride, row * stride + width);

  // Where each row reads the two sheets, and how far it has swayed sideways.
  const surface = snap(body.y);
  const coarseRows = new Int32Array(height), fineRows = new Int32Array(height), sways = new Int32Array(height);
  const coarseUp = Math.round(time * coarse.up), fineUp = Math.round(time * fine.up);
  for (let row = 0; row < height; row++) {
    const y = top / ART_PIXEL + row;
    coarseRows[row] = ((y + coarseUp) & MASK) * TILE;
    fineRows[row] = ((y + fineUp) & MASK) * TILE;
    sways[row] = Math.round((Math.sin(y * ART_PIXEL * 0.05 + time * 0.3) * 9) / ART_PIXEL);
  }
  const coarseAlong = Math.round(time * coarse.along), fineAlong = Math.round(time * fine.along);
  const coarseTile = coarse.tile, fineTile = fine.tile;
  const rowAt = (depth) => Math.ceil((surface + depth - top) / ART_PIXEL);
  for (const column of columns) {
    const { x, segments } = column;
    const index = (x - left) / ART_PIXEL, across = x / ART_PIXEL;
    // Each tone reaches a little further down or less, in slow waves.
    const wave = Math.sin(x * 0.05 + time * 0.5) * 3 + Math.sin(x * 0.021 - time * 0.3) * 5;
    const reaches = [6 + wave * 0.3, 22 + wave, 52 + wave * 2, 96 + wave * 2].map((depth) => rowAt(depth / cooling));
    for (const [from, to] of segments) {
      const last = Math.min(height, (snap(to) - top) / ART_PIXEL);
      let row = Math.max(0, (snap(from) - top) / ART_PIXEL);
      for (let tone = 2; tone <= 6; tone++) {
        const end = tone < 6 ? Math.min(last, reaches[tone - 2]) : last;
        const hotter = PIXELS[Math.max(2, tone - 1)], same = PIXELS[tone], cooler = PIXELS[Math.min(6, tone + 1)];
        for (; row < end; row++) {
          const at = across + sways[row];
          const swirl = coarseTile[coarseRows[row] + ((at + coarseAlong) & MASK)] + fineTile[fineRows[row] + ((at + fineAlong) & MASK)];
          pixels[row * stride + index] = swirl > HOT ? hotter : swirl < COOL ? cooler : same;
        }
      }
    }
    if (top === surface && isOpen(body, column)) pixels[index] = PIXELS[noise(Math.floor((x + time * 5) / 8), 3) > 0.45 ? 0 : 1];
  }
  context.putImageData(image, 0, 0, 0, 0, width, height);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, 0, 0, width, height, left, top, width * ART_PIXEL, height * ART_PIXEL);
  if (top === surface) for (const column of columns) if (isOpen(body, column)) drawCrust(ctx, column.x, surface, time);
  ctx.restore();
}

// One pixel column of the plates of crust that drift along the surface, lower
// towards their ends.
const PLATE = 46;
function drawCrust(ctx, x, top, time) {
  const along = x + time * 5, cell = Math.floor(along / PLATE), at = along - cell * PLATE;
  const length = 14 + noise(cell, 12) * 30, begin = noise(cell, 13) * (PLATE - length);
  if (noise(cell, 11) >= 0.66 || at < begin || at >= begin + length) return;
  const edge = at < begin + 5 || at >= begin + length - 5;
  const low = edge || noise(Math.floor(at / 6), cell) > 0.6;
  ctx.fillStyle = CRUST.top;
  ctx.fillRect(x, top - (low ? 0 : ART_PIXEL), ART_PIXEL, ART_PIXEL);
  ctx.fillStyle = CRUST.body;
  ctx.fillRect(x, top + (low ? ART_PIXEL : 0), ART_PIXEL, low ? ART_PIXEL : 2 * ART_PIXEL);
  ctx.fillStyle = CRUST.under;
  ctx.fillRect(x, top + 2 * ART_PIXEL, ART_PIXEL, ART_PIXEL);
}

// The glow over open lava, in steps, and how high it stands at most: lower
// towards a bank, and over a small pool.
const GLOW_BANDS = 5, GLOW_LOW = 20, GLOW_REACH = 24;

/**
 * The glow in the air over the open lava of a body, and the sparks rising off
 * it, added onto everything drawn. `strength` is 1 in the dark.
 */
export function drawLavaGlow(ctx, body, columns, time, strength) {
  const open = columns.filter((column) => isOpen(body, column));
  if (!open.length) return;
  const top = snap(body.y);
  const edges = glowEdges(open);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = LAVA_GLOW;
  ctx.globalAlpha = 0.085 * strength;
  for (let band = 1; band <= GLOW_BANDS; band++)
    for (let index = 0, next; index < open.length; index = next) {
      const height = snap(((GLOW_LOW + edges[index] * 2.6) * band) / GLOW_BANDS);
      next = index + 1;
      while (next < open.length && open[next].x === open[next - 1].x + ART_PIXEL && snap(((GLOW_LOW + edges[next] * 2.6) * band) / GLOW_BANDS) === height) next++;
      ctx.fillRect(open[index].x, top - height, open[next - 1].x + ART_PIXEL - open[index].x, height);
    }
  ctx.restore();
  drawSparks(ctx, body, open, time);
}

/** How many open columns there are to the nearer end of its stretch for each of them, up to GLOW_REACH. */
function glowEdges(open) {
  const edges = new Uint8Array(open.length).fill(GLOW_REACH);
  for (let index = 0; index < open.length; index++)
    edges[index] = index && open[index - 1].x === open[index].x - ART_PIXEL ? Math.min(GLOW_REACH, edges[index - 1] + 1) : 1;
  for (let index = open.length - 1; index >= 0; index--)
    edges[index] = Math.min(edges[index], index < open.length - 1 && open[index + 1].x === open[index].x + ART_PIXEL ? edges[index + 1] + 1 : 1);
  return edges;
}

// Sparks keep to stretches of the lava this wide, each with its own, so they
// stay where they are as the view moves along a lake.
const SPARK_STRETCH = 12;
function drawSparks(ctx, body, open, time) {
  ctx.save();
  const over = new Set(open.map(({ x }) => x));
  const last = Math.floor(open[open.length - 1].x / SPARK_STRETCH);
  for (let index = Math.floor(open[0].x / SPARK_STRETCH); index <= last; index++) {
    const phase = time * (0.16 + noise(index, 41) * 0.14) + noise(index, 42), round = Math.floor(phase), life = phase - round;
    const from = index * SPARK_STRETCH + noise(index, round * 7 + 43) * SPARK_STRETCH;
    if (!over.has(Math.floor(from / ART_PIXEL) * ART_PIXEL)) continue;
    const x = from + Math.sin(life * 7 + index) * 10 * life - life * 26;
    const y = body.y - 4 - life * (50 + noise(index, 44) * 150);
    ctx.globalAlpha = life > 0.75 ? (1 - life) * 4 : 1;
    ctx.fillStyle = LAVA_COLORS[life < 0.25 ? 1 : life < 0.6 ? 2 : 3];
    const size = noise(index, 45) > 0.8 && life < 0.5 ? 2 * ART_PIXEL : ART_PIXEL;
    ctx.fillRect(snap(x), snap(y), size, size);
  }
  ctx.restore();
}

/**
 * Fills everywhere lava is drawn with the colour set on `ctx`: the lighting
 * uses it to leave lava as bright as it is, since it shines by itself.
 * @param {CanvasRenderingContext2D} ctx in world space
 * @param {{ pools: { columns: any[] }[], falls: import('./waterfall.js').Waterfall[], streams: import('./waterfall.js').Stream[], fireballs: { cells: import('./fireball-art.js').Cell[] }[] }} lava
 */
export function fillLava(ctx, { pools, falls, streams, fireballs }) {
  for (const { cells } of fireballs) for (const { x, y, width, height } of cells) ctx.fillRect(x, y, width, height);
  for (const { columns } of pools)
    for (const { x, segments } of columns)
      for (const [top, bottom] of segments) ctx.fillRect(x, snap(top), ART_PIXEL, snap(bottom) - snap(top));
  for (const { columns } of falls)
    for (const { x, top, bottom } of columns) ctx.fillRect(x, snap(top), ART_PIXEL, snap(bottom) - snap(top));
  for (const { left, top, ground } of streams)
    ground.forEach((height, index) => ctx.fillRect(left + index * ART_PIXEL, Math.max(top, height - LAVA_STREAM_DEPTH), ART_PIXEL, LAVA_STREAM_DEPTH + ART_PIXEL));
}

// How far apart the lights along lava are, and how far and brightly each shines.
const POOL_LIGHT = { apart: 90, radius: 140, strength: 0.75 };
const FALL_LIGHT = { apart: 80, radius: 90, strength: 0.6 };
const STREAM_LIGHT = { apart: 72, radius: 70, strength: 0.5 };
const FIREBALL_LIGHT = { radius: 130, strength: 0.9 };

const light = (x, y, { radius, strength }) =>
  ({ kind: "lantern", phase: x, x, y, radius, color: LIGHT, strength, faint: true });

/**
 * The lights a body of lava, a fall or a stream of it throws on what is near:
 * they flicker, and show only where it is dark (`faint`).
 */
export const poolLights = (body, columns) => {
  // Each stretch of open surface has its own: rock across the body hides none.
  const stretches = [];
  for (const column of columns) {
    if (!isOpen(body, column)) continue;
    const last = stretches[stretches.length - 1];
    if (last?.right === column.x) last.right += ART_PIXEL;
    else stretches.push({ left: column.x, right: column.x + ART_PIXEL });
  }
  return stretches.flatMap(({ left, right }) => {
    const count = Math.max(1, Math.round((right - left) / POOL_LIGHT.apart));
    return Array.from({ length: count }, (_, index) => light(left + ((index + 0.5) * (right - left)) / count, body.y - 6, POOL_LIGHT));
  });
};
export const fallLights = ({ left, right, top, bottom }) => {
  const lights = [];
  for (let y = top; y < bottom; y += FALL_LIGHT.apart) lights.push(light((left + right) / 2, y, FALL_LIGHT));
  return lights;
};
/** The light of each of a body's fireballs, as strong as it glows. */
export const fireballLights = ({ glows }) =>
  glows.map(({ x, y, reach }) => light(x, y, { radius: FIREBALL_LIGHT.radius, strength: FIREBALL_LIGHT.strength * reach }));
export const streamLights = ({ left, ground }) => {
  const lights = [], every = STREAM_LIGHT.apart / ART_PIXEL;
  for (let index = 0; index < ground.length; index += every) lights.push(light(left + index * ART_PIXEL, ground[index] - LAVA_STREAM_DEPTH, STREAM_LIGHT));
  return lights;
};
