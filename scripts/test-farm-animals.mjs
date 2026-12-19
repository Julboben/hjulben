// Cows, sheep and lambs graze and watch the rider, and sheep and lizards run
// off along the ground and never over a drop. All of it is visual only and
// still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { canRotate } from '../js/prop-rules.js';
import { propWallFit } from '../js/prop-placement.js';
import { LIZARD_BOUNDS, LIZARD_FLEE, LIZARD_RANGE, drawLizard, lizardFlee, lizardPose } from '../js/dry-props.js';
import {
  FARM_ANIMALS,
  FARM_BOUNDS,
  FARM_RANGE,
  FARM_WATCH,
  SHEEP_FLEE,
  drawCow,
  drawFarmLegs,
  drawLamb,
  drawSheep,
  farmPose,
  farmStance,
  lambSkip,
  sheepFlee,
  tailSwings,
} from '../js/farm-animal-props.js';

// Ground at 320 from 0 to 3000, with a wall rising to 200 from x 1000 to 1100.
const trail = normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [], props: [],
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'grass', 'ground'), rectangle(1000, 200, 1100, 320, 'grass', 'wall')],
  start: { x: 120, y: null, facing: 1 },
});
const fitAt = (type, x) => propWallFit(trail, { type, x, y: null, layer: 'back' });

/** The rectangles `draw` draws, each checked to be on the art grid and within `bounds`. */
function rects(name, draw, bounds = [-Infinity, -Infinity, Infinity, Infinity]) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid`);
      assert.match(color, /^#[0-9a-f]{6}$/, `${name} draws in a colour`);
      assert.ok(x >= bounds[0] && y >= bounds[1] && x + width <= bounds[2] && y + height <= bounds[3], `${name} at ${[x, y, width, height]} is within its bounds`);
      list.push([x, y, x + width, y + height]);
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}

for (const type of ['cow', 'cow-black'])
  for (const pose of ['graze', 'up', 'lie', 'graze-swing', 'up-swing', 'lie-swing']) rects(`${type} ${pose}`, (tools) => drawCow(tools, type, pose), FARM_BOUNDS[type]);
for (const pose of ['graze', 'up', 'lie', 'trotA', 'trotB']) rects(`sheep ${pose}`, (tools) => drawSheep(tools, pose), FARM_BOUNDS.sheep);
for (const pose of ['up', 'trotA', 'trotB']) rects(`lamb ${pose}`, (tools) => drawLamb(tools, pose), FARM_BOUNDS.lamb);
for (const pose of ['bask', 'push', 'runA', 'runB']) rects(`lizard ${pose}`, (tools) => drawLizard(tools, pose), LIZARD_BOUNDS);

// On a slope each hoof still reaches the ground under it.
for (const type of FARM_ANIMALS) {
  for (const slope of [-0.4, 0, 0.4]) {
    const ground = (x) => x * slope;
    for (const far of [false, true]) {
      const feet = rects(`${type} legs`, (tools) => drawFarmLegs(tools, type, ground, farmStance(type, ground), far));
      for (const end of [Math.min, Math.max]) {
        const x = end(...feet.map(([x0]) => x0));
        const [left, , right, bottom] = feet.filter(([x0]) => Math.abs(x0 - x) <= 6).reduce((a, b) => (b[3] > a[3] ? b : a));
        assert.ok(Math.abs(bottom - ground((left + right) / 2)) <= 6, `${type}'s hoof at ${x} is on a slope of ${slope} (${bottom})`);
      }
    }
  }
}

// They graze, look up and lie down, but only where it is level, and watch a
// rider who is close.
const times = Array.from({ length: 8000 }, (_, step) => step / 20);
const poses = (level, ...rider) => [...new Set([0.1, 0.5, 0.9].flatMap((phase) => times.map((time) => farmPose(time, phase, level, ...rider))))].sort();
assert.deepEqual(poses(true), ['graze', 'lie', 'up']);
assert.deepEqual(poses(false), ['graze', 'up']);
assert.deepEqual(poses(false, FARM_WATCH.x - 10, 0), ['up'], 'it watches a rider close by');
assert.deepEqual(poses(false, FARM_WATCH.x + 10, 0), ['graze', 'up'], 'and not one further off');
assert.ok(!tailSwings(0, 0.3) && times.some((time) => tailSwings(time, 0.3)), 'a cow swings its tail now and then');
assert.ok(lambSkip(0, 0.3) === 0 && times.some((time) => lambSkip(time, 0.3) > 4), 'a lamb skips now and then');
assert.equal(lizardPose(0, 0.3), 'bask');
assert.ok(times.some((time) => lizardPose(time, 0.3) === 'push'), 'a lizard does push-ups');

// Startled, they run away from the rider without a jump, and are gone.
for (const [type, flee, gone, range] of [['sheep', sheepFlee, SHEEP_FLEE, FARM_RANGE], ['lamb', sheepFlee, SHEEP_FLEE, FARM_RANGE], ['lizard', lizardFlee, LIZARD_FLEE, LIZARD_RANGE]]) {
  for (const dir of [-1, 1]) {
    let last = 0;
    for (let age = 0; age < gone; age += 1 / 60) {
      const at = flee(fitAt(type, 2000), dir, age);
      assert.ok(at.dx * dir >= last && at.dx * dir - last < 12, `the ${type} runs (${last} to ${at.dx})`);
      last = at.dx * dir;
    }
    assert.ok(last > range / 2 && last <= range, `the ${type} gets well away (${last})`);
    assert.ok(flee(fitAt(type, 2000), dir, gone).hidden);
  }
  // A wall stops it, and so does the end of the ground.
  assert.ok(flee(fitAt(type, 900), 1, gone - 0.05).dx <= 100, `a wall stops the ${type}`);
  assert.ok(flee(fitAt(type, 60), -1, gone - 0.05).dx >= -60, `a drop stops the ${type}`);
  assert.ok(canFlip(type) && !canRotate(type));
}
for (const type of ['cow', 'cow-black']) assert.ok(canFlip(type) && !canRotate(type));

console.log('Farm animal tests passed.');
