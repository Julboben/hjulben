// Trees, saplings, bushes, pines, vines, cacti, loose stones, crates and the
// crowd at an event: every shape stays on the art grid and within the bounds
// it is cached in, however far the wind bends it, stones match their ground,
// and groups of spectators seen together have nobody in common.
import assert from 'node:assert/strict';
import { TREE_SWAY_MAX } from '../js/forest-props.js';
import { CACTUS_BOUNDS, SMALL_CACTUS_BOUNDS, cactusKind, drawCactus, drawSmallCactus } from '../js/cactus-props.js';
import { createDrawingTools } from '../js/drawing-tools.js';
import { spectatorGroup } from '../js/event-props.js';
import { drawCrates } from '../js/farm-props.js';
import { PLANT_SPRITES, crownKind, vineClump } from '../js/plant-props.js';
import { propWallFit } from '../js/prop-placement.js';
import { LOOSE_STONES } from '../js/prop-rules.js';
import { drawStone, stoneBounds, stoneColors, stoneKind } from '../js/stone-props.js';
import { normalizeTrail } from '../js/trail-schema.js';
import { blockTrail, polygonBlock, rectangle } from './lib/terrain-fixtures.mjs';

const xs = Array.from({ length: 200 }, (_, i) => i * 13);
/** Every value `pick` gives along a trail. */
const kinds = (pick) => [...new Set(xs.map(pick))].sort();

/** Draws with `draw`, checking every rectangle is on the art grid and within `bounds`; returns the colours used. */
function colorsOf(name, draw, [left, top, right, bottom]) {
  const colors = new Set();
  const context = {
    fillRect(x, y, width, height) {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${name} stays within its bounds (${x}, ${y}, ${width}, ${height})`);
      assert.match(this.fillStyle, /^#[0-9a-f]{6}$/, `${name} draws in a colour`);
      colors.add(this.fillStyle);
    },
  };
  draw(createDrawingTools(context));
  assert.ok(colors.size > 0, `${name} draws something`);
  return colors;
}

for (const type of ['tree', 'sapling', 'bush', 'pine', 'pine-small', 'snow-pine', 'snow-pine-small', 'bent-tree-leafy']) {
  const { bounds, draw } = PLANT_SPRITES[type];
  for (const kind of kinds((x) => crownKind(type, x)))
    for (let sway = -TREE_SWAY_MAX; sway <= TREE_SWAY_MAX; sway++)
      colorsOf(`${type} ${kind} bent by ${sway}`, (tools) => draw(tools, sway, kind), bounds);
}
assert.deepEqual(['tree', 'sapling', 'bush', 'pine'].map((type) => kinds((x) => crownKind(type, x)).length), [3, 2, 2, 1], 'every crown shape turns up');
for (const clump of kinds(vineClump)) colorsOf(`vines ${clump}`, (tools) => PLANT_SPRITES.vines.draw(tools, clump), PLANT_SPRITES.vines.bounds);
assert.equal(kinds(cactusKind).length, 2, 'both saguaros turn up');
for (const kind of kinds(cactusKind)) colorsOf(`cactus ${kind}`, (tools) => drawCactus(tools, kind), CACTUS_BOUNDS);
colorsOf('cactus-small', drawSmallCactus, SMALL_CACTUS_BOUNDS);
colorsOf('crates', drawCrates, [-50, -72, 50, 0]);

// A stone takes its colour from the ground, and only one on grass is mossy.
for (const type of LOOSE_STONES) {
  assert.equal(kinds((x) => stoneKind(type, x)).length, 2, `both shapes of ${type} turn up`);
  const on = (material) => {
    const prop = { type, x: 600, y: null, layer: 'back' };
    const { colors } = propWallFit(normalizeTrail({
      name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [], props: [prop],
      start: { x: 120, y: null, facing: 1 }, terrainBlocks: [rectangle(0, 320, 3000, 620, material, 'ground')],
    }), prop);
    assert.equal(colors, stoneColors(material), `a ${type} on ${material} matches it`);
    for (const kind of [0, 1]) colorsOf(`${type} ${kind} on ${material}`, (tools) => drawStone(tools, type, kind, colors), stoneBounds(type));
    return colors;
  };
  assert.equal(new Set(['sand', 'redrock', 'grass', 'stone'].map(on)).size, 4, `a ${type} looks different on each`);
  assert.equal(on('sand'), on('sandstone'));
  assert.ok(on('grass').moss && !on('stone').moss, 'moss grows only on grass');
}

// Groups close enough to be seen together have nobody in common.
for (const x of xs)
  for (const apart of [66, 100, 130, 210]) {
    const crowd = [x, x + apart].flatMap((at) => spectatorGroup(at).map(({ look }) => look));
    assert.ok(crowd.every(Boolean), `three people stand at ${x}`);
    assert.equal(new Set(crowd).size, 6, `nobody stands twice at ${x} and ${x + apart}`);
  }

// Roots grow out of the rock on every row, however the face slants and however
// they are turned, and where the face ends they end too.
{
  const rows = Array.from({ length: 11 }, (_, row) => row * 2 - 9);
  const facesOn = (points, prop) => propWallFit(normalizeTrail(blockTrail([polygonBlock(points, 'rock')])), { type: 'roots', layer: 'back', ...prop });
  const slanted = facesOn([[50, 0], [300, 0], [300, 200], [150, 200]], { x: 100, y: 100 });
  rows.forEach((down, row) => assert.ok(Math.abs(slanted.faces[row] + down / 2) <= 3, `the roots are on the slanted face ${down} from their middle`));
  const turned = facesOn([[50, 0], [300, 0], [300, 200], [150, 200]], { x: 100, y: 100, rotation: -26.6 });
  assert.ok(turned.faces.every((face) => Math.abs(face) <= 4), 'roots turned with the face lie flat against it');
  const edge = facesOn([[100, 96], [300, 96], [300, 300], [100, 300]], { x: 100, y: 100 });
  rows.forEach((down, row) => assert.equal(edge.faces[row] === null, down < -4, `the roots end with the rock ${down} from their middle`));
}

console.log('Plant and stone tests passed.');
