// @ts-check
import { GRAFFITI_BOUNDS, drawGraffiti } from "./city-props.js";
import { GRAFFITI_PIECES } from "./graffiti-props.js";
import {
  TUTORIAL_BOUNDS,
  drawTutorialLean,
  drawTutorialFlip,
  drawTutorialRotate,
  drawTutorialRestart,
  drawTutorialLedge,
  drawTutorialGas,
  drawTutorialBrake,
  drawTutorialLight,
  drawTutorialLeanForward,
} from "./event-props.js";
import { TALLY_BOUNDS, drawTallyMarks } from "./prison-props.js";
import { VEIN_BOUNDS, drawGoldVein, veinGlints } from "./mine-props.js";
import { ROSETTE_BOUNDS, drawRosette } from "./garden-props.js";
import { GLAZED_LION_BOUNDS, drawGlazedLion } from "./palace-props.js";
import { terrainAt, terrainCollisionsAt, terrainGeometry, backWallGeometry } from "./terrain.js";
import { WALL_TILES, propRotation } from "./prop-rules.js";
import { canFlip } from "./trail-schema.js";
import { ART_PIXEL, createCanvas, createDrawingTools } from "./drawing-tools.js";
import { terrainSolidAt } from "./terrain-runtime.js";

// The art of each painted prop: its local bounds and how to draw it, given the
// world x it is at.
const PAINTED_ART = {
  graffiti: { bounds: GRAFFITI_BOUNDS, draw: drawGraffiti },
  ...GRAFFITI_PIECES,
  "tutorial-lean": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialLean },
  "tutorial-flip": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialFlip },
  "tutorial-rotate": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialRotate },
  "tutorial-restart": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialRestart },
  "tutorial-ledge": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialLedge },
  "tutorial-gas": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialGas },
  "tutorial-brake": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialBrake },
  "tutorial-light": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialLight },
  "tutorial-lean-forward": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialLeanForward },
  "tally-marks": { bounds: TALLY_BOUNDS, draw: drawTallyMarks },
  "gold-vein": { bounds: VEIN_BOUNDS, draw: drawGoldVein },
  rosette: { bounds: ROSETTE_BOUNDS, draw: drawRosette },
  "glazed-lion": { bounds: GLAZED_LION_BOUNDS, draw: drawGlazedLion },
};
/** A painted prop's art, mirrored about its anchor when it is flipped. */
function paintedArt(prop) {
  const art = PAINTED_ART[prop.type] ?? PAINTED_ART.graffiti;
  if (!prop.flip || !canFlip(prop.type)) return art;
  const [left, top, right, bottom] = art.bounds;
  return {
    bounds: [-right, top, -left, bottom],
    draw: ({ pixelRect }, x) => art.draw({ pixelRect: (px, py, width, ...rest) => pixelRect(-px - width, py, width, ...rest) }, x),
  };
}
/** A painted prop's local bounds, [left, top, right, bottom]. */
export const paintedBounds = (type) => (PAINTED_ART[type] ?? PAINTED_ART.graffiti).bounds;
// Props whose `text` the author sets: signs, banners and pit boards.

// How far below the surface graffiti goes when its prop has no y of its own.
const GRAFFITI_DEPTH = 40;
// How close paint may come to the open air, so it stays off the surface lip
// and the edges of a face.
const GRAFFITI_INSET = { top: 8, side: 4, bottom: 4 };
const graffitiPaint = new WeakMap();

/** Where a painted prop's middle is: its own y, or a little into the rock below it. */
export function paintedPropY(trail, prop) {
  if (Number.isFinite(prop.y)) return prop.y;
  const surface = terrainAt(trail, prop.x);
  return surface?.solid ? surface.y + GRAFFITI_DEPTH : null;
}

/**
 * A painted prop's sprite with every pixel `kept(x, y)` turns down cleared.
 * Cached per prop in `cache` until it moves or `geometry`, the terrain it is
 * tested against, changes.
 */
function clippedPaint(trail, prop, cache, geometry, kept) {
  const y = paintedPropY(trail, prop);
  if (y === null) return null;
  const angle = propRotation(prop);
  const cached = cache.get(prop);
  if (cached && cached.x === prop.x && cached.y === y && cached.angle === angle
    && cached.flip === prop.flip && cached.type === prop.type && cached.geometry === geometry)
    return cached.sprite;

  const art = paintedArt(prop);
  const [left, top, right, bottom] = angle ? graffitiTurnedBounds(prop.type) : art.bounds;
  const columns = (right - left) / ART_PIXEL;
  const rows = (bottom - top) / ART_PIXEL;
  const canvas = createCanvas(columns, rows);
  const context = canvas.getContext("2d");
  if (angle) context.putImageData(turnedGraffiti(art, prop.x, angle, columns, rows, left, top), 0, 0);
  else {
    context.setTransform(1 / ART_PIXEL, 0, 0, 1 / ART_PIXEL, -left / ART_PIXEL, -top / ART_PIXEL);
    art.draw(createDrawingTools(context), prop.x);
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  const anchorX = Math.round(prop.x / ART_PIXEL) * ART_PIXEL;
  const anchorY = Math.round(y / ART_PIXEL) * ART_PIXEL;
  const { data } = context.getImageData(0, 0, columns, rows);
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      if (!data[(row * columns + column) * 4 + 3]) continue;
      if (!kept(anchorX + left + column * ART_PIXEL + 1, anchorY + top + row * ART_PIXEL + 1)) context.clearRect(column, row, 1, 1);
    }
  const sprite = { canvas, left: anchorX + left, top: anchorY + top, width: right - left, height: bottom - top, glints: [] };
  if (prop.type === "gold-vein") {
    // Where the gold left showing can catch the light.
    const c = Math.cos(angle), n = Math.sin(angle);
    sprite.glints = veinGlints(prop.x)
      .map(([gx, gy]) => [gx * c - gy * n, gx * n + gy * c].map((value) => Math.round(value / ART_PIXEL) * ART_PIXEL))
      .map(([gx, gy]) => [anchorX + gx, anchorY + gy])
      .filter(([gx, gy]) => kept(gx + 1, gy + 1));
  }
  cache.set(prop, { x: prop.x, y, angle, flip: prop.flip, type: prop.type, geometry, sprite });
  return sprite;
}

/**
 * The sprite of a painted prop with only what is on solid rock left, so the
 * paint stays on the rock face.
 */
export function graffitiSprite(trail, prop) {
  if (WALL_TILES.has(prop.type) && onBackWall(trail, prop)) return null;
  const solid = (px, py) => terrainCollisionsAt(trail, px, py, 1).length > 0;
  const { top, side, bottom } = GRAFFITI_INSET;
  return clippedPaint(trail, prop, graffitiPaint, terrainGeometry(trail), (px, py) =>
    solid(px, py) && solid(px, py - top) && solid(px - side, py) && solid(px + side, py) && solid(px, py + bottom));
}

const wallPaint = new WeakMap();

/** The sprite of a painted prop with only what is on a back wall left, or null where the trail has none. */
export function backWallPaint(trail, prop) {
  const backWalls = backWallGeometry(trail);
  return backWalls && clippedPaint(trail, prop, wallPaint, backWalls, (px, py) => terrainSolidAt(backWalls, px, py));
}

/**
 * Whether a wall tile is on a back wall rather than on the rock: in the back
 * layer, with its middle on one. It is only ever on one of them, so a row
 * along a wall goes on behind whatever stands in front of it.
 */
export function onBackWall(trail, prop) {
  const backWalls = prop.layer === "front" ? null : backWallGeometry(trail);
  const y = paintedPropY(trail, prop);
  return Boolean(backWalls) && y !== null && terrainSolidAt(backWalls, prop.x, y);
}

/** A square around the anchor that holds a painted prop at any angle. */
export function graffitiTurnedBounds(type = "graffiti") {
  const [left, top, right, bottom] = paintedBounds(type);
  const reach = Math.ceil(Math.hypot(Math.max(-left, right), Math.max(-top, bottom)) / ART_PIXEL) * ART_PIXEL;
  return [-reach, -reach, reach, reach];
}

/**
 * The graffiti turned clockwise by `angle` about its anchor, one art pixel per
 * canvas pixel, each taken from the nearest pixel of the upright art so the
 * paint stays crisp.
 */
function turnedGraffiti(art, worldX, angle, columns, rows, left, top) {
  const [artLeft, artTop, artRight, artBottom] = art.bounds;
  const artColumns = (artRight - artLeft) / ART_PIXEL;
  const artRows = (artBottom - artTop) / ART_PIXEL;
  const upright = createCanvas(artColumns, artRows).getContext("2d");
  upright.setTransform(1 / ART_PIXEL, 0, 0, 1 / ART_PIXEL, -artLeft / ART_PIXEL, -artTop / ART_PIXEL);
  art.draw(createDrawingTools(upright), worldX);
  const source = upright.getImageData(0, 0, artColumns, artRows).data;
  const turned = upright.createImageData(columns, rows);
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      // The centre of this pixel, turned back onto the upright art.
      const x = left + (column + 0.5) * ART_PIXEL;
      const y = top + (row + 0.5) * ART_PIXEL;
      const sx = Math.floor((x * c + y * s - artLeft) / ART_PIXEL);
      const sy = Math.floor((-x * s + y * c - artTop) / ART_PIXEL);
      if (sx < 0 || sy < 0 || sx >= artColumns || sy >= artRows) continue;
      const from = (sy * artColumns + sx) * 4, to = (row * columns + column) * 4;
      for (let k = 0; k < 4; k++) turned.data[to + k] = source[from + k];
    }
  }
  return turned;
}
