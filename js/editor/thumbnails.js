// @ts-check
// Small pictures of each prop and material for the pickers, drawn with the
// game's own art and terrain renderer.
import { ART_PIXEL } from "../drawing-tools.js";
import { createGameArt } from "../drawing.js";
import { createTerrainRenderer } from "../terrain-render.js";
import { createBlankTrail } from "../trail-schema.js";

// Big enough for the crane and the dripping water, with the anchor placed so
// ceiling props (drawn upwards) and hanging ones (drawn downwards) both fit.
const SCRATCH_SIZE = 640;
const ANCHOR_X = 320;
const ANCHOR_Y = 420;
const PADDING = 2;

// A material is drawn as a small block, this many art pixels wide and tall:
// shown pixel for pixel beside a name, and at twice the size on a tile.
const SWATCH = { columns: 24, rows: 24 };
const TILE_SWATCH = { columns: 40, rows: 28 };
// Room above the block for tufts of grass, and beside it for its rim.
const SWATCH_TOP = 5;
const SWATCH_MARGIN = 1;
// Tufts grow at fixed places in the world: from here, one stands near the
// middle of a swatch and two on a tile.
const SWATCH_X = 26;

let scratch = null;
const cache = new Map();
const materialCache = new Map();

/** A data URL of the prop drawn on its own and cropped to its art, or null. */
export function propThumbnail(type) {
  if (cache.has(type)) return cache.get(type);
  if (!scratch) {
    const canvas = document.createElement("canvas");
    canvas.width = SCRATCH_SIZE;
    canvas.height = SCRATCH_SIZE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    scratch = { canvas, context, art: createGameArt(context) };
  }
  const { canvas, context, art } = scratch;
  let url = null;
  try {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, SCRATCH_SIZE, SCRATCH_SIZE);
    art.drawProp(type, ANCHOR_X, ANCHOR_Y, 1, 0, () => 0, type === "sign" ? "SIGN" : "");
    const { data } = context.getImageData(0, 0, SCRATCH_SIZE, SCRATCH_SIZE);
    let left = SCRATCH_SIZE,
      top = SCRATCH_SIZE,
      right = -1,
      bottom = -1;
    for (let y = 0; y < SCRATCH_SIZE; y++)
      for (let x = 0; x < SCRATCH_SIZE; x++) {
        if (data[(y * SCRATCH_SIZE + x) * 4 + 3] === 0) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    if (right >= 0) {
      const width = right - left + 1;
      const height = bottom - top + 1;
      const crop = document.createElement("canvas");
      crop.width = width + PADDING * 2;
      crop.height = height + PADDING * 2;
      crop
        .getContext("2d")
        .drawImage(canvas, left, top, width, height, PADDING, PADDING, width, height);
      url = crop.toDataURL();
    }
  } catch (_) {
    url = null;
  }
  cache.set(type, url);
  return url;
}

/** A data URL of a small block of the material; `tile` makes it wider, to fill a picker tile. */
export function materialThumbnail(material, tile = false) {
  const key = `${material}|${tile}`;
  if (materialCache.has(key)) return materialCache.get(key);
  const { columns, rows } = tile ? TILE_SWATCH : SWATCH;
  const left = SWATCH_X + SWATCH_MARGIN * ART_PIXEL,
    right = SWATCH_X + (columns - SWATCH_MARGIN) * ART_PIXEL,
    top = SWATCH_TOP * ART_PIXEL,
    bottom = (rows - SWATCH_MARGIN) * ART_PIXEL;
  const corners = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
  const nodes = corners.map(([x, y], index) => ({
    id: `n${index + 1}`,
    x,
    y,
    mode: "corner",
    in: null,
    out: null,
    edge: "straight",
  }));
  const trail = {
    ...createBlankTrail(),
    // Away from the block, so no start sign is drawn on it.
    start: { x: -1000, y: null, facing: 1 },
    terrainBlocks: [{ id: "block-1", material, outer: { id: "boundary-1", nodes }, holes: [] }],
  };
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext("2d");
  context.scale(1 / ART_PIXEL, 1 / ART_PIXEL);
  context.translate(-SWATCH_X, 0);
  createTerrainRenderer({ still: true }).draw(context, trail, SWATCH_X, 0, columns * ART_PIXEL, rows * ART_PIXEL);
  const url = canvas.toDataURL();
  materialCache.set(key, url);
  return url;
}
