// What dresses lakes, beaches and dry country: the art stays on the art grid
// and within the bounds it is cached in, what stands on a slope follows it,
// what belongs with water finds it, and all of it is still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { propWallFit } from '../js/prop-placement.js';
import {
  BATHING_HUTS,
  BATHING_HUT_BOUNDS,
  BUOYS,
  BUOY_BOUNDS,
  BUOY_LAMP,
  BUOY_TILTS,
  LOBSTER_POTS_BOUNDS,
  PARASOLS,
  PARASOL_BOUNDS,
  buoyLit,
  buoyTilt,
  drawBathingHut,
  drawBuoy,
  drawBuoyLamp,
  drawLobsterPots,
  drawParasol,
  drawTowel,
} from '../js/beach-props.js';
import {
  AGAVE_BOUNDS,
  DEAD_TREE_BOUNDS,
  PRICKLY_PEAR_BOUNDS,
  SCRUBS,
  SCRUB_BOUNDS,
  drawAgave,
  drawDeadTree,
  drawPricklyPear,
  drawScrub,
} from '../js/dry-props.js';
import {
  FISHING_BOUNDS,
  FISHING_PARTS,
  MOORING_BOUNDS,
  ROD_FLOAT_X,
  ROD_TIP,
  UPTURNED_BOAT_BOUNDS,
  drawFishingLine,
  drawFishingPart,
  drawMooringPosts,
  drawUpturnedBoat,
  floatDip,
} from '../js/lake-props.js';
import { BULRUSHES, BULRUSH_BOUNDS, LYME_GRASS_BOUNDS, drawBulrushes, drawLymeGrass } from '../js/shore-plants.js';
import { FRAMES } from '../js/street-props.js';

/** The rectangles `draw` draws, each checked to be on the art grid and within `bounds`. */
function rects(name, draw, [left, top, right, bottom = Infinity] = [-Infinity, -Infinity, Infinity]) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.ok(width > 0 && height > 0, `${name} draws nothing empty`);
      assert.match(color, /^(#[0-9a-f]{6}|rgba\(.+\))$/, `${name} draws in a colour`);
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${name} at ${[x, y, width, height]} is within its bounds`);
      list.push([x, y, x + width, y + height]);
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}

// Cached art is cut off at its bounds, so all of it has to fit.
for (const type of Object.keys(BATHING_HUTS)) rects(type, (tools) => drawBathingHut(tools, type), BATHING_HUT_BOUNDS);
for (const type of Object.keys(PARASOLS))
  for (const frame of [null, ...Array(FRAMES).keys()]) rects(type, (tools) => drawParasol(tools, type, frame), PARASOL_BOUNDS);
for (const type of Object.keys(BUOYS))
  for (let tilt = -BUOY_TILTS; tilt <= BUOY_TILTS; tilt++) {
    rects(type, (tools) => drawBuoy(tools, type, tilt), BUOY_BOUNDS);
    const lamp = rects(`${type} lamp`, (tools) => drawBuoyLamp(tools, type, tilt), BUOY_BOUNDS);
    assert.ok(lamp.some(([, top, , bottom]) => top <= BUOY_LAMP && bottom >= BUOY_LAMP), `${type}'s lamp is where it shines from`);
  }
rects('lobster pots', drawLobsterPots, LOBSTER_POTS_BOUNDS);
for (const type of SCRUBS) rects(type, (tools) => drawScrub(tools, type), SCRUB_BOUNDS);
for (const type of Object.keys(AGAVE_BOUNDS)) rects(type, (tools) => drawAgave(tools, type), AGAVE_BOUNDS[type]);
rects('dead tree', drawDeadTree, DEAD_TREE_BOUNDS);
rects('prickly pear', drawPricklyPear, PRICKLY_PEAR_BOUNDS);
rects('mooring posts', drawMooringPosts, MOORING_BOUNDS);
for (const { part } of FISHING_PARTS) rects(part, (tools) => drawFishingPart(tools, part), FISHING_BOUNDS[part]);
rects('upturned boat', drawUpturnedBoat, UPTURNED_BOAT_BOUNDS);

// What bends in the wind stays within its bounds at its furthest, and grows
// from the ground under it; a towel lies along it.
for (const lean of [-1, 0, 1]) {
  for (const type of BULRUSHES) rects(type, (tools) => drawBulrushes(tools, type, () => 0, () => lean), BULRUSH_BOUNDS[type]);
  for (const x of [100, 333, 777]) rects('lyme grass', (tools) => drawLymeGrass(tools, x, () => 0, () => lean), LYME_GRASS_BOUNDS);
}
for (const slope of [-0.4, 0.4]) {
  const ground = (x) => x * slope;
  for (const [name, draw] of [
    ['bulrushes', (tools) => drawBulrushes(tools, 'bulrushes', ground, () => 0)],
    ['lyme grass', (tools) => drawLymeGrass(tools, 100, ground, () => 0)],
    ['towel', (tools) => drawTowel(tools, ground)],
  ]) {
    const list = rects(name, draw);
    const lowest = list.reduce((a, b) => (b[3] > a[3] ? b : a));
    assert.ok(Math.abs(lowest[3] - ground((lowest[0] + lowest[2]) / 2)) <= 8, `${name} reaches the ground on a slope of ${slope}`);
  }
}

// At time 0 nothing moves; later the buoy rocks and flashes and the float dips.
const times = Array.from({ length: 2000 }, (_, step) => step / 20);
assert.equal(buoyTilt(0, 1, 0.3), 0);
assert.ok(buoyLit(0, 0.3));
assert.equal(floatDip(0, 0.3), 0);
for (const wind of [0, 1]) {
  const tilts = new Set(times.map((time) => buoyTilt(time, wind, 0.3)));
  assert.ok(Math.max(...tilts) <= BUOY_TILTS && Math.min(...tilts) >= -BUOY_TILTS && tilts.size > 1);
}
assert.deepEqual(new Set(times.map((time) => buoyLit(time, 0.3))), new Set([true, false]));
assert.ok(new Set(times.map((time) => floatDip(time, 0.3))).size > 1);

// A pond from x 1000 to 1600 with its surface at 360 and its bed at 460, in
// ground at 320.
const trail = normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  start: { x: 120, y: null, facing: 1 }, water: [{ x: 1000, y: 360, width: 600, depth: 100 }],
  terrainBlocks: [rectangle(0, 320, 1000, 620, 'sand', 'left'), rectangle(1000, 460, 1600, 620, 'sand', 'bed'), rectangle(1600, 320, 3000, 620, 'sand', 'right')],
  props: [{ type: 'buoy', x: 1300, y: 340, layer: 'back' }, { type: 'mooring-posts', x: 2400, y: null, layer: 'back' }],
});
const fit = (type, x, y = null, extra = {}) => propWallFit(trail, { type, x, y, layer: 'back', ...extra });
assert.equal(fit('buoy', 1300, 340).surface, 20, 'a buoy floats on the surface');
assert.deepEqual(fit('mooring-posts', 1300, 360), { surface: 0, depths: [100, 100] }, 'mooring posts reach down to the bed');

// The line falls to the water under the tip of the rod, whichever way it
// faces, and hangs loose where there is none.
assert.equal(fit('fishing-rod', 1000 - ROD_FLOAT_X + 20).surface, 40);
assert.equal(fit('fishing-rod', 1600 + ROD_FLOAT_X - 20, null, { flip: true }).surface, 40);
assert.equal(fit('fishing-rod', 1600 + ROD_FLOAT_X - 20).surface, null);
assert.equal(fit('fishing-rod', 400).surface, null);
const depthOf = (surface) => Math.max(...rects('fishing line', (tools) => drawFishingLine(tools, ROD_TIP.y, surface)).map(([, , , bottom]) => bottom));
assert.ok(Math.abs(depthOf(40) - 40) <= 6, 'the float lies on the water');
assert.ok(depthOf(null) < 0, 'a loose line stays off the ground');

// They are known prop types, and those that need water are missed out of it.
const warnings = validateTrail(trail).filter((message) => message.type === 'warning').map((message) => message.text);
assert.ok(!warnings.some((text) => /unknown type/.test(text)));
assert.ok(warnings.some((text) => /mooring-posts/.test(text)), `mooring posts on dry land are warned about (${warnings})`);
assert.ok(canFlip('fishing-rod') && canFlip('upturned-boat') && !canFlip('parasol'));

console.log('Shore tests passed.');
