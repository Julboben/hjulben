// The gull, pigeon, crow and heron: their art stays on the art grid and within
// the bounds it is cached in, they mind their own business until a rider comes
// close, and stand still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { canRotate } from '../js/prop-rules.js';
import {
  BIRD_BOUNDS,
  PIGEON_STRUT,
  crowPose,
  drawCrow,
  drawGull,
  drawHeron,
  drawPigeon,
  gullPose,
  heronFlight,
  heronPose,
  pigeonIdle,
  wingbeat,
} from '../js/bird-props.js';

const BIRDS = {
  gull: { draw: drawGull, pose: gullPose, poses: ['call', 'stand'] },
  pigeon: { draw: drawPigeon, pose: (time, phase) => pigeonIdle(time, phase).pose },
  crow: { draw: drawCrow, pose: crowPose, poses: ['caw', 'stand'] },
  heron: { draw: drawHeron, pose: heronPose, poses: ['rest', 'strike', 'watch'] },
};
const times = Array.from({ length: 4000 }, (_, step) => step / 20);

for (const [type, { draw, pose, poses }] of Object.entries(BIRDS)) {
  // Everything it is seen doing in a few minutes, and its wings up and down.
  const seen = new Set(times.map((time) => pose(time, 0.3)));
  if (poses) assert.deepEqual([...seen].sort(), poses, `the ${type} gets round to everything`);
  else assert.ok(seen.size > 1, `the ${type} does more than stand`);
  const [left, top, right, bottom] = BIRD_BOUNDS[type];
  const pictures = new Set();
  for (const name of [...seen, 'up', 'down']) {
    const rects = [];
    draw({
      pixelRect: (x, y, width, height, color) => {
        for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${type} ${name} is on the art grid`);
        assert.match(color, /^#[0-9a-f]{6}$/, `${type} ${name} draws in a colour`);
        assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${type} ${name} at ${[x, y, width, height]} is within its bounds`);
        rects.push([x, y, width, height, color]);
      },
    }, name);
    assert.ok(rects.length);
    pictures.add(JSON.stringify(rects));
  }
  assert.equal(pictures.size, seen.size + 2, `each pose of the ${type} looks different`);
  assert.deepEqual(new Set(times.slice(0, 40).map((time) => wingbeat(type, time))), new Set(['up', 'down']), `the ${type} beats its wings`);
  assert.ok(canFlip(type) && !canRotate(type));
}

// A pigeon struts about its anchor without jumping, and is at it when still.
assert.equal(pigeonIdle(0, 0.3).dx, 0);
let last = pigeonIdle(times[1], 0.3).dx;
for (const time of times.slice(1)) {
  const { dx, dir } = pigeonIdle(time, 0.3);
  assert.ok(Math.abs(dx) <= PIGEON_STRUT && Math.abs(dx - last) <= 4, `it walks to where it goes (${last} to ${dx})`);
  assert.ok(dir === 1 || dir === -1);
  last = dx;
}

// The heron leaves the ground at its anchor and climbs away from the rider.
assert.deepEqual(['x', 'y'].map((key) => Math.abs(heronFlight(0, -1)[key])), [0, 0]);
assert.ok(heronFlight(2, -1).x < heronFlight(1, -1).x && heronFlight(1, -1).x < 0 && heronFlight(2, -1).y < heronFlight(1, -1).y);

const warnings = validateTrail(normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [], start: { x: 120, y: null, facing: 1 },
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'grass', 'ground')],
  props: Object.keys(BIRDS).map((type, index) => ({ type, x: 400 + index * 200, y: null, layer: 'back' })),
})).filter((message) => /unknown type/.test(message.text));
assert.deepEqual(warnings, [], 'the birds are known prop types');

console.log('Bird tests passed.');
