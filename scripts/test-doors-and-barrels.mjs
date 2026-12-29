// The doors that stand against back walls, the oak barrels beside them and the
// props of a harbour:
// their art stays on the grid and within the bounds it is cached in, a footing
// reaches the ground below a slope, and a nisse fits through its own door.
import assert from 'node:assert/strict';
import { BARREL_DEPTH, OAK_BARRELS } from '../js/barrel-props.js';
import { HARBOUR, HARBOUR_DEPTH, HOIST_BOUNDS, HOIST_HANG, HOIST_LOAD_BOUNDS, HOIST_REACH, HOIST_ROPE, TIMBER_RAILING_BOUNDS, TIMBER_RAILING_LENGTH, drawHoist, drawHoistLoad, drawHoistRope, drawTimberRailing } from '../js/harbour-props.js';
import { DOORS, DOOR_DEPTH, NISSE_DOOR_HEART, drawNisseDoorHeart } from '../js/door-props.js';
import { LIGHTHOUSE_BEAM, LIGHTHOUSE_BOUNDS, LIGHTHOUSE_FLASH, LIGHTHOUSE_LAMP, drawLighthouse, lighthouseBeams } from '../js/lighthouse-props.js';
import { NISSE_SPRITE } from '../js/nisse.js';
import { ART } from '../js/player-shape.js';
import { PROP_GLOWS, PROP_HANG, PROP_RISE } from '../js/prop-index.js';
import { hangingSwing } from '../js/dungeon-props.js';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';

/** The rectangles `draw` draws, each checked to be on the art grid and within `bounds`. */
function rects(name, draw, [left, top, right, bottom]) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.ok(width > 0 && height > 0, `${name} draws nothing empty`);
      assert.match(color, /^#[0-9a-f]{6}$/, `${name} draws in a colour`);
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${name} at ${[x, y, width, height]} is within its bounds`);
      list.push([x, y, x + width, y + height]);
    },
  });
  return list;
}

const extent = (list) => [0, 1, 2, 3].map((side) => Math[side < 2 ? 'min' : 'max'](...list.map((rect) => rect[side])));

const props = { ...DOORS, ...OAK_BARRELS, ...HARBOUR };
for (const [type, { bounds, draw }] of Object.entries(props)) {
  const drawn = extent(rects(type, draw, bounds));
  assert.deepEqual(drawn, bounds, `${type} fills its bounds, so none of its sprite is wasted`);
  assert.equal(drawn[3], type in DOORS ? DOOR_DEPTH : type in HARBOUR ? HARBOUR_DEPTH : BARREL_DEPTH, `${type} has a footing for ground that falls away`);
  assert.ok(PROP_RISE[type] >= -bounds[1] && PROP_HANG[type] >= bounds[3], `${type} is not culled while part of it shows`);
}

// The nisse's door is taller than the nisse in its hat, and too small for a person.
const opening = -DOORS['nisse-door'].bounds[1] - 4;
assert.ok(opening > NISSE_SPRITE.length * ART && opening < 48);
// Its light comes from the middle of the heart.
const [left, top, right, bottom] = extent(rects('heart', drawNisseDoorHeart, DOORS['nisse-door'].bounds));
assert.equal((left + right) / 2, NISSE_DOOR_HEART.x);
assert.ok(NISSE_DOOR_HEART.y > top && NISSE_DOOR_HEART.y < bottom);
assert.deepEqual(PROP_GLOWS['nisse-door'].head, [NISSE_DOOR_HEART.x, NISSE_DOOR_HEART.y]);

// Panels of timber railing a length apart share a post: the last post of one is
// drawn just as the first of the next.
{
  assert.deepEqual(extent(rects('timber-railing', drawTimberRailing, TIMBER_RAILING_BOUNDS)), TIMBER_RAILING_BOUNDS);
  const cells = new Map();
  drawTimberRailing({
    pixelRect: (x, y, width, height, color) => {
      for (let u = x; u < x + width; u += 2) for (let v = y; v < y + height; v += 2) cells.set(`${u},${v}`, color);
    },
  });
  for (const [cell, color] of cells) {
    const [x, y] = cell.split(',').map(Number);
    const next = cells.get(`${x - TIMBER_RAILING_LENGTH},${y}`);
    if (next) assert.equal(next, color, `the shared post matches at ${cell}`);
  }
}

// A loft hoist's rope hangs straight down when still, and in the hardest swing
// its load stays within what is culled. It faces the way its beam points.
{
  assert.deepEqual(extent(rects('loft-hoist', drawHoist, HOIST_BOUNDS)), HOIST_BOUNDS);
  assert.deepEqual(extent(rects('hoist-load', drawHoistLoad, HOIST_LOAD_BOUNDS)), HOIST_LOAD_BOUNDS);
  assert.deepEqual(drawHoistRope({ pixelRect() {} }, 0), [HOIST_ROPE.x, HOIST_ROPE.y + HOIST_ROPE.length]);
  const landing = (time) => ({ x: 0, y: 0, time: time - 0.3, strength: 1 });
  const swing = Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(hangingSwing(1 + i / 20, 1, landing(1 + i / 20), 1, 0, 0, 0.8))));
  const [x, y] = drawHoistRope({ pixelRect() {} }, swing);
  assert.ok(x + HOIST_LOAD_BOUNDS[2] <= HOIST_REACH, `the load swings out to ${x + HOIST_LOAD_BOUNDS[2]}`);
  assert.equal(y + HOIST_LOAD_BOUNDS[3], HOIST_HANG);
  assert.ok(canFlip('loft-hoist'));
}

// A lighthouse shines from its lantern after dark, and what is lit stays within its art by day.
{
  assert.deepEqual(extent(rects('lighthouse', drawLighthouse, LIGHTHOUSE_BOUNDS)), LIGHTHOUSE_BOUNDS);
  const cells = (lit) => new Set(rects('lighthouse', (tools) => drawLighthouse(tools, lit), LIGHTHOUSE_BOUNDS).map(String));
  const day = cells(0);
  const night = cells(1);
  assert.ok(night.size < day.size && [...night].every((cell) => day.has(cell)));
  assert.deepEqual(PROP_GLOWS.lighthouse.head, [LIGHTHOUSE_LAMP.x, LIGHTHOUSE_LAMP.y]);
  assert.ok(PROP_RISE.lighthouse >= -LIGHTHOUSE_BOUNDS[1] && PROP_HANG.lighthouse >= LIGHTHOUSE_BOUNDS[3]);
}

// Its beams turn: out to both sides at first and when still, then one over the
// viewer with a flash, and out to the sides again half a turn later. They stay
// on the grid and within what is culled.
{
  const { length, turn } = LIGHTHOUSE_BEAM;
  const reach = ({ strips }) => [Math.min(0, ...strips.map(({ x }) => x)), Math.max(0, ...strips.map(({ x, width }) => x + width))];
  for (let time = 0; time < turn; time += 0.1) {
    const { strips, flash } = lighthouseBeams(time);
    assert.ok(flash >= 0 && flash <= 1);
    for (const { x, y, width, height, alpha } of strips) {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, 'a beam is on the art grid');
      assert.ok(alpha > 0 && alpha < 1);
      assert.ok(Math.max(-x, x + width) <= PROP_GLOWS.lighthouse.reach && y >= LIGHTHOUSE_BOUNDS[1] && y + height <= 0);
    }
  }
  const [left, right] = reach(lighthouseBeams(0));
  assert.ok(left <= -length && right >= length, 'both beams are out to the sides');
  assert.ok(lighthouseBeams(0).flash < 0.01 && lighthouseBeams(turn / 4).flash > 0.99);
  assert.deepEqual(reach(lighthouseBeams(turn / 4)), [0, 0], 'neither shows from the side as one sweeps over the viewer');
  assert.deepEqual(reach(lighthouseBeams(turn / 2)), [left, right]);
  assert.ok(LIGHTHOUSE_FLASH.every(([radius]) => radius <= PROP_GLOWS.lighthouse.reach));
}

const trail = normalizeTrail({
  name: 'Doors and barrels', start: { x: 120, y: null, facing: 1 }, finish: { x: 2800, y: null }, apples: [], spikes: [],
  props: [...Object.keys(props), 'timber-railing', 'loft-hoist', 'lighthouse', 'double-doors-green'].map((type, index) => ({ type, x: 400 + index * 100, y: null, layer: 'back' })),
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'grass', 'ground')],
});
assert.deepEqual(validateTrail(trail).filter(({ text }) => /unknown type/.test(text)), [], 'every one is a known prop');

console.log('Door, barrel and harbour prop tests passed.');
