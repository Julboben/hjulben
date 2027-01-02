// Palace props: their art stays on the art grid and within the bounds it is
// cached in, a lion is laid in the back wall behind it or in the rock, a water
// screw turns, and a peacock opens its tail for a rider who comes close.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { PAINTED_PROPS, WALL_TILES, canRotate, isPaintOnly } from '../js/prop-rules.js';
import { onBackWall, paintedBounds } from '../js/painted-props.js';
import {
  GLAZED_LION_BOUNDS,
  PEACOCK_BOUNDS,
  PEACOCK_FAN,
  SCREW_DEPTH,
  WATER_SCREW,
  WATER_SCREW_BOUNDS,
  drawGlazedLion,
  drawPeacock,
  drawWaterScrew,
  drawWaterScrewPosts,
  drawWaterScrewPour,
  peacockPose,
  waterScrewFrame,
} from '../js/palace-props.js';

/** What `draw` draws, each rectangle checked to be on the art grid and within `bounds`. */
function rects(name, draw, [left, top, right, bottom]) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${[x, y, width, height]})`);
      assert.match(color, /^#[0-9a-f]{6}$/, `${name} draws in a colour`);
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${name} at ${[x, y, width, height]} is within its bounds`);
      list.push([x, y, width, height, color]);
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}
const trail = (props, blocks = []) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [], start: { x: 120, y: null, facing: 1 },
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'sandstone', 'ground'), ...blocks], props,
});

// The lion is a wall tile: in the back wall behind it, or else in the rock.
rects('the lion', drawGlazedLion, GLAZED_LION_BOUNDS);
assert.deepEqual(paintedBounds('glazed-lion'), GLAZED_LION_BOUNDS);
assert.ok(WALL_TILES.has('glazed-lion') && PAINTED_PROPS.has('glazed-lion') && !isPaintOnly('glazed-lion'));
{
  const wall = { ...rectangle(400, 100, 900, 320, 'glazed', 'wall'), layer: 'back' };
  const inWall = { type: 'glazed-lion', x: 600, y: 200, layer: 'back' }, inRock = { type: 'glazed-lion', x: 1500, y: 420, layer: 'back' };
  const walled = trail([inWall, inRock], [wall]);
  assert.ok(onBackWall(walled, inWall));
  assert.ok(!onBackWall(walled, inRock));
}

// The screw turns steadily through every frame, and no two look alike.
{
  const frames = new Set(Array.from({ length: 400 }, (_, i) => waterScrewFrame(i / 50, 0.4)));
  assert.equal(frames.size, WATER_SCREW.frames);
  assert.equal(waterScrewFrame(0, 0), 0);
  const pictures = new Set([...frames].map((frame) => JSON.stringify(rects(`frame ${frame}`, (tools) => drawWaterScrew(tools, frame), WATER_SCREW_BOUNDS))));
  assert.equal(pictures.size, WATER_SCREW.frames);
  for (const time of [0, 0.3, 1.7]) rects('its water', (tools) => drawWaterScrewPour(tools, time), WATER_SCREW_BOUNDS);
  // Its posts reach the ground, and no deeper than the art is culled.
  const [left, top, right] = WATER_SCREW_BOUNDS;
  for (const ground of [30, 4000]) {
    const posts = rects('its posts', (tools) => drawWaterScrewPosts(tools, () => ground), [left, top, right, SCREW_DEPTH]);
    assert.equal(Math.max(...posts.map(([, y, , height]) => y + height)), Math.min(ground, SCREW_DEPTH));
  }
}

// The peacock's fan opens step by step as the rider comes near, and it gets
// round to pecking and showing off by itself.
{
  const quiet = Array.from({ length: 2000 }, (_, i) => i / 20).find((time) => peacockPose(time, 0.3) === 'stand');
  const nearing = Array.from({ length: 60 }, (_, i) => peacockPose(quiet, 0.3, 300 - i * 5, 0));
  const steps = nearing.map((pose) => (pose.startsWith('fan-') ? Number(pose[4]) : 0));
  assert.deepEqual([...new Set(steps)], Array.from({ length: PEACOCK_FAN + 1 }, (_, step) => step), 'it opens one step at a time');
  assert.deepEqual(steps, steps.toSorted((a, b) => a - b), 'and never closes as the rider nears');
  assert.equal(peacockPose(quiet, 0.3, 0, 400), 'stand', 'a rider on another storey does not count');
  assert.equal(peacockPose(0, 0.3), 'stand');
  const seen = new Set(Array.from({ length: 2000 }, (_, i) => peacockPose(i / 20, 0.3)));
  assert.equal(seen.size, PEACOCK_FAN + 3, [...seen].join());
  const pictures = new Set([...seen].map((pose) => JSON.stringify(rects(pose, (tools) => drawPeacock(tools, pose), PEACOCK_BOUNDS))));
  assert.equal(pictures.size, seen.size, 'each pose looks different');
}

// They are known prop types that can face either way; only the lion turns.
{
  const types = ['glazed-lion', 'water-screw', 'peacock'];
  const warnings = validateTrail(trail(types.map((type, i) => ({ type, x: 400 + i * 500, y: null, layer: 'back' })))).filter((message) => /unknown type/.test(message.text));
  assert.deepEqual(warnings, []);
  assert.deepEqual(types.filter(canFlip), types);
  assert.deepEqual(types.filter(canRotate), ['glazed-lion']);
}

console.log('Palace tests passed.');
