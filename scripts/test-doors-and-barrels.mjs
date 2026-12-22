// The doors that stand against back walls, and the oak barrels beside them:
// their art stays on the grid and within the bounds it is cached in, a footing
// reaches the ground below a slope, and a nisse fits through its own door.
import assert from 'node:assert/strict';
import { BARREL_DEPTH, OAK_BARRELS } from '../js/barrel-props.js';
import { DOORS, DOOR_DEPTH, NISSE_DOOR_HEART, drawNisseDoorHeart } from '../js/door-props.js';
import { NISSE_SPRITE } from '../js/nisse.js';
import { ART } from '../js/player-shape.js';
import { PROP_GLOWS, PROP_HANG, PROP_RISE } from '../js/prop-index.js';
import { normalizeTrail, validateTrail } from '../js/trail-schema.js';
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

const props = { ...DOORS, ...OAK_BARRELS };
for (const [type, { bounds, draw }] of Object.entries(props)) {
  const drawn = extent(rects(type, draw, bounds));
  assert.deepEqual(drawn, bounds, `${type} fills its bounds, so none of its sprite is wasted`);
  assert.equal(drawn[3], type in DOORS ? DOOR_DEPTH : BARREL_DEPTH, `${type} has a footing for ground that falls away`);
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

const trail = normalizeTrail({
  name: 'Doors and barrels', start: { x: 120, y: null, facing: 1 }, finish: { x: 2800, y: null }, apples: [], spikes: [],
  props: Object.keys(props).map((type, index) => ({ type, x: 400 + index * 100, y: null, layer: 'back' })),
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'grass', 'ground')],
});
assert.deepEqual(validateTrail(trail).filter(({ text }) => /unknown type/.test(text)), [], 'every door and barrel is a known prop');

console.log('Door and barrel tests passed.');
