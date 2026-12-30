// Garden props: their art stays on the art grid and within the bounds it is
// cached in, hanging flowers follow their edge and keep clear of the ground
// below, a column meets the floor and the roof, and a rosette is on the back
// wall or the rock, never both.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { OVERHANGING_PROPS, PAINTED_PROPS, canRotate, isPaintOnly } from '../js/prop-rules.js';
import { paintedBounds } from '../js/painted-props.js';
import { propSpan, propWallFit } from '../js/prop-placement.js';
import {
  CYPRESSES,
  CYPRESS_BODY_BOTTOM,
  FLOWERS_HALF,
  FLOWERS_SLOPE,
  FLOWERS_SWAY_MAX,
  HANGING_FLOWERS,
  HANGING_FLOWERS_BOUNDS,
  PILLAR,
  PILLAR_SIDES,
  ROSETTE_BOUNDS,
  WALL_TORCH,
  WALL_TORCH_BOUNDS,
  cypressBounds,
  drawColumn,
  drawCypressCrown,
  drawCypressFoot,
  drawHangingFlowers,
  drawRosette,
  drawWallTorch,
} from '../js/garden-props.js';

// Ground at 320, a ledge from x 1000 to 1400 with its top at 100 and its
// underside at 140, and a lower one under its right half with its top at 150.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [
    rectangle(0, 320, 3000, 620, 'sandstone', 'ground'),
    rectangle(1000, 100, 1400, 140, 'sandstone', 'ledge'),
    rectangle(1200, 150, 1400, 180, 'sandstone', 'shelf'),
  ],
  start: { x: 120, y: null, facing: 1 }, props,
});
const prop = (type, x, extra = {}) => ({ type, x, y: null, layer: 'back', ...extra });

/** The rectangles `draw` draws, each checked to be on the art grid and within `bounds`. */
function rects(name, draw, [left, top, right, bottom]) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.match(color, /^#[0-9a-f]{6}$/, `${name} draws in a colour`);
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${name} at ${[x, y, width, height]} is within its bounds`);
      list.push([x, y, x + width, y + height]);
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}
const lowest = (list) => Math.max(...list.map(([, , , y]) => y));
const highest = (list) => Math.min(...list.map(([, y]) => y));

// However they grow, lie and blow, the flowers stay in their sprite, hang 40 to
// 80 below the edge and leave most of the surface bare.
for (const type of Object.keys(HANGING_FLOWERS))
  for (let x = 0; x < 3000; x += 97) {
    for (const slope of [-FLOWERS_SLOPE / FLOWERS_HALF, 0, FLOWERS_SLOPE / FLOWERS_HALF])
      for (const sway of [-FLOWERS_SWAY_MAX, FLOWERS_SWAY_MAX])
        rects(type, (tools) => drawHangingFlowers(tools, type, x, (local) => local * slope, () => Infinity, sway), HANGING_FLOWERS_BOUNDS);
    const level = rects(type, (tools) => drawHangingFlowers(tools, type, x, () => 0, () => Infinity), HANGING_FLOWERS_BOUNDS);
    assert.ok(lowest(level) >= 40 && lowest(level) <= 80, `${type} at ${x} hangs ${lowest(level)}`);
    assert.ok(highest(level) >= -16, `${type} at ${x} rises ${-highest(level)}`);
    const covered = new Set(level.filter(([, y]) => y >= -2 && y < 4).map(([left]) => left));
    assert.ok(covered.size < FLOWERS_HALF * 0.4, `${type} at ${x} covers ${covered.size} columns of the surface`);
  }

// They stop where their edge does, and clear of the ground below it.
{
  const short = rects('flowers', (tools) => drawHangingFlowers(tools, 'hanging-flowers', 300, (x) => (x <= 0 ? 0 : null), () => 40), HANGING_FLOWERS_BOUNDS);
  assert.ok(Math.max(...short.map(([, , right]) => right)) <= 20 && lowest(short) <= 40);
}

// Their fit finds the edge and the next ground below it.
{
  const fitOf = (x, extra) => {
    const flowers = prop('hanging-flowers', x, extra);
    return propWallFit(trail([flowers]), flowers);
  };
  const over = fitOf(1100, { y: 110 });
  assert.ok(over.edges.every((edge) => Math.abs(edge + 10) < 1), `the ledge is 10 up (${over.edges[0]})`);
  assert.ok(Math.abs(over.rooms[0] - 220) < 1, 'and the ground 220 below it');
  assert.ok(Math.abs(fitOf(1300, { y: 100 }).rooms[10] - 50) < 1, 'or the shelf 50 below it');
  const end = fitOf(1000, { y: 100 });
  assert.ok(end.edges[0] === null && end.edges.at(-1) !== null, 'it has an end');
  assert.ok(fitOf(600, { y: 100 }).edges.every((edge) => edge === 0), 'level, off the terrain');
  assert.deepEqual(propSpan('hanging-flowers', over), [-HANGING_FLOWERS_BOUNDS[1], HANGING_FLOWERS_BOUNDS[3]]);
}

// A cypress's foot follows the ground under it.
for (const height of Object.values(CYPRESSES)) {
  const bounds = cypressBounds(height);
  assert.ok(Math.abs(highest(rects('cypress', (tools) => drawCypressCrown(tools, height), bounds)) + height) <= 4);
  assert.ok(lowest(rects('cypress foot', (tools) => drawCypressFoot(tools, (x) => x * 2), [-4, -16, 4, 10])) > CYPRESS_BODY_BOTTOM);
}

// A column meets a sloping roof and floor, whatever the height between them.
for (const height of [PILLAR.least, 132, 270, PILLAR.reach]) {
  const roof = (x) => -height - 4 + x * 0.2, floor = (x) => x * -0.2;
  const list = rects('column', (tools) => drawColumn(tools, -height, roof, floor, 400), [PILLAR_SIDES[0], -height - 12, PILLAR_SIDES[1], 8]);
  for (let x = PILLAR_SIDES[0]; x < PILLAR_SIDES[1]; x += 2) {
    const here = list.filter(([left]) => left === x);
    assert.ok(highest(here) <= roof(x + 1) + 1, `it meets the roof at ${x}`);
    assert.ok(lowest(here) >= floor(x + 1) - 1, `and the floor at ${x}`);
  }
}
{
  const under = prop('column', 1100, { y: 320 }), open = prop('column', 600);
  assert.ok(propWallFit(trail([under]), under).roofs.every((roof) => Math.abs(roof + 180) <= 2), 'the ledge is 180 up');
  assert.ok(propWallFit(trail([open]), open).roofs.every((roof) => roof === null));
}

// A rosette is as wide as its bounds, and with no back wall it is on the rock.
{
  const list = rects('rosette', drawRosette, ROSETTE_BOUNDS);
  assert.deepEqual([Math.min(...list.map(([x]) => x)), highest(list), Math.max(...list.map(([, , x]) => x)), lowest(list)], ROSETTE_BOUNDS);
  assert.ok(PAINTED_PROPS.has('rosette') && !isPaintOnly('rosette'));
  assert.deepEqual(paintedBounds('rosette'), ROSETTE_BOUNDS);
  const tile = prop('rosette', 600);
  assert.equal(propWallFit(trail([tile]), tile).paint, null);
}

// A wall torch hangs where it is put, or above the ground, and is culled with its flame.
{
  rects('wall torch', drawWallTorch, WALL_TORCH_BOUNDS);
  const torch = prop('wall-torch', 600), placed = prop('wall-torch', 600, { y: 200 });
  const fit = propWallFit(trail([torch]), torch);
  assert.equal(fit.body, -WALL_TORCH.height);
  assert.equal(propWallFit(trail([placed]), placed).body, 0);
  assert.ok(propSpan('wall-torch', fit)[0] > WALL_TORCH.height - WALL_TORCH.flame + 16);
}

// They are known prop types, and none faces a way.
{
  const types = [...Object.keys(HANGING_FLOWERS), ...Object.keys(CYPRESSES), 'column', 'rosette', 'wall-torch'];
  const warnings = validateTrail(trail(types.map((type, i) => prop(type, 300 + i * 80)))).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)), warnings.map((m) => m.text).join('\n'));
  assert.deepEqual(types.filter(canFlip), []);
  assert.deepEqual(types.filter(canRotate), [...Object.keys(CYPRESSES), 'rosette']);
  assert.ok(Object.keys(HANGING_FLOWERS).every((type) => OVERHANGING_PROPS.has(type)));
}

console.log('Garden tests passed.');
