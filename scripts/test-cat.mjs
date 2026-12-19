// The cat strolls, sits, washes and naps near its anchor, arches its back at a
// rider who comes close and runs off, along the ground and never over a drop.
// All of it is visual only and still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { canRotate } from '../js/prop-rules.js';
import { catPropAt, propSpan, propWallFit } from '../js/prop-placement.js';
import {
  CAT_ARCH,
  CAT_BOUNDS,
  CAT_FLEE,
  CAT_HEIGHT,
  CAT_POSES,
  CAT_RANGE,
  CAT_STEP,
  CAT_WANDER,
  catFlee,
  catIdle,
  catPhase,
  drawCat,
} from '../js/cat-props.js';

// Ground at 320 from 0 to 3000, with a wall rising to 200 from x 1000 to 1100.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'brick', 'ground'), rectangle(1000, 200, 1100, 320, 'brick', 'wall')],
  start: { x: 120, y: null, facing: 1 }, props,
});
const cat = (x, extra = {}) => ({ type: 'cat', x, y: null, layer: 'back', ...extra });
const level = Array(CAT_RANGE / CAT_STEP + 1).fill(0);
const open = { left: level, right: level };

// Every pose is on the art grid, within its bounds, and stands on the ground.
for (const pose of CAT_POSES) {
  for (const slope of [0, 0.4]) {
    const list = [];
    drawCat({
      pixelRect: (x, y, width, height, color) => {
        for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${pose} is on the art grid`);
        assert.match(color, /^#[0-9a-f]{6}$/, `${pose} draws in a colour`);
        list.push([x, y, x + width, y + height]);
      },
    }, pose, (x) => x * slope);
    const bottom = Math.max(...list.map(([, , , y]) => y));
    assert.ok(Math.abs(bottom) <= 2 + slope * CAT_BOUNDS[2], `${pose} has its feet on the ground`);
    if (!slope) assert.ok(list.every(([x0, y0, x1, y1]) => x0 >= CAT_BOUNDS[0] && y0 >= CAT_BOUNDS[1] && x1 <= CAT_BOUNDS[2] && y1 <= CAT_BOUNDS[3]), `${pose} is within its bounds`);
  }
}

// At time 0 it sits at its anchor, the way it was placed facing.
assert.deepEqual(catIdle(0, 0.3, open, -1), { dx: 0, dir: -1, pose: 'sit' });

// It gets round to everything, near its anchor, and never in a jump.
{
  const poses = new Set();
  let last = null;
  for (let time = 1; time < 400; time += 1 / 30) {
    const at = catIdle(time, 0.3, open);
    poses.add(at.pose);
    assert.ok(Math.abs(at.dx) <= CAT_WANDER);
    if (last !== null) assert.ok(Math.abs(at.dx - last) < 4, `it walks to where it goes (${last} to ${at.dx})`);
    last = at.dx;
  }
  for (const pose of ['sit', 'lick', 'washed', 'sleep', 'walkA', 'walkB', 'walkC']) assert.ok(poses.has(pose), `it is seen to ${pose}`);
}

// Startled, it arches its back at the rider, then runs the other way and fades out.
{
  const arched = catFlee(open, 10, 1, CAT_ARCH / 2);
  assert.deepEqual([arched.pose, arched.dx, arched.dir], ['arch', 10, -1], 'it faces the rider');
  const poses = new Set();
  let last = 10;
  for (let age = CAT_ARCH; age < CAT_FLEE; age += 1 / 60) {
    const at = catFlee(open, 10, 1, age);
    poses.add(at.pose);
    assert.ok(at.dx >= last && at.dx - last < 8 && at.dir === 1);
    last = at.dx;
  }
  assert.deepEqual([...poses].sort(), ['runA', 'runB']);
  assert.ok(last > 300 && last < CAT_RANGE, `it gets well away (${last})`);
  assert.ok(catFlee(open, 10, 1, CAT_FLEE).hidden);
}

// A wall stops it, and cornered it arches its back again.
{
  const cornered = cat(900);
  const fit = propWallFit(trail([cornered]), cornered);
  const at = catFlee(fit, 0, 1, 1.4);
  assert.ok(at.dx <= 100 && at.pose === 'arch' && at.dir === -1);
  assert.ok(propSpan('cat', fit)[0] >= CAT_HEIGHT);
}

// It is startled where it has strolled to.
{
  const prop = cat(600);
  const at = catPropAt(trail([prop]), prop, 33);
  assert.equal(at.from, catIdle(33, catPhase(600), open).dx);
  assert.deepEqual([at.x, at.y], [600 + at.from, 320]);
}

// It is a known prop type that faces a way.
{
  const warnings = validateTrail(trail([cat(600)])).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)));
  assert.ok(canFlip('cat') && !canRotate('cat'));
}

console.log('Cat tests passed.');
