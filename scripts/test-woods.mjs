// Woodland props: their art stays within the bounds it is cached in, the
// birch is a tree a squirrel can hide in, ferns lean like stiff grass, and the
// deer grazes, looks up at a rider and bounds away. All of it is visual only
// and still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { SQUIRREL_TREES, propSpan, propWallFit } from '../js/prop-placement.js';
import { corgiGround } from '../js/corgi-props.js';
import {
  DEER_BOUND,
  DEER_BOUNDS,
  DEER_BOUND_HEIGHT,
  DEER_FLEE,
  DEER_HEIGHT,
  DEER_RANGE,
  DEER_STEP,
  DEER_WATCH,
  FALLEN_LOG_BOUNDS,
  FERN_FRONDS,
  LOG_PILE_BOUNDS,
  TOADSTOOLS_BOUNDS,
  deerFlee,
  deerPose,
  deerStance,
  drawBirchFoot,
  drawDeer,
  drawDeerLegs,
  drawFallenLog,
  drawFrond,
  drawLogPile,
  drawToadstools,
  fernSize,
  frondBounds,
  frondLean,
  toadstoolKind,
} from '../js/woods-props.js';

// Ground at 320 from 0 to 3000, with a wall rising to 200 from x 1000 to 1100.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'dirt', 'ground'), rectangle(1000, 200, 1100, 320, 'stone', 'wall')],
  start: { x: 120, y: null, facing: 1 }, props,
});
const prop = (type, x, extra = {}) => ({ type, x, y: null, layer: 'back', ...extra });

/** The rectangles `draw` draws, each checked to be on the art grid. */
function rects(name, draw) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.ok(width > 0 && height > 0, `${name} draws nothing empty`);
      list.push([x, y, x + width, y + height]);
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}
function staysWithin(name, draw, [left, top, right, bottom = 0]) {
  for (const [x0, y0, x1, y1] of rects(name, draw))
    assert.ok(x0 >= left && y0 >= top && x1 <= right && y1 <= bottom, `${name} at ${[x0, y0, x1, y1]} is within its bounds`);
}

// Cached art is cut off at its bounds, so all of it has to fit.
staysWithin('fallen log', drawFallenLog, FALLEN_LOG_BOUNDS);
staysWithin('log pile', drawLogPile, LOG_PILE_BOUNDS);
for (const pose of ['graze', 'raise', 'alert', 'gather', 'bound']) staysWithin(`deer (${pose})`, (tools) => drawDeer(tools, pose), DEER_BOUNDS);
for (const size of [1, 0.88, 0.75])
  for (const lean of [-0.7, -0.2, 0, 0.3, 0.7])
    FERN_FRONDS.forEach((_, index) => staysWithin(`frond ${index}`, (tools) => drawFrond(tools, index, size, lean), frondBounds(index, size, lean)));

// Toadstools and ferns vary by where they stand.
{
  const xs = Array.from({ length: 60 }, (_, i) => i * 37);
  assert.equal(new Set(xs.map(toadstoolKind)).size, 2, 'fly agarics and ceps');
  assert.equal(new Set(xs.map(fernSize)).size, 3, 'three sizes of fern');
  for (const x of xs.slice(0, 12)) staysWithin('toadstools', (tools) => drawToadstools(tools, toadstoolKind(x), () => 0), TOADSTOOLS_BOUNDS);
}

// A frond is drawn at few leans, so few sprites cover them all.
assert.equal(frondLean(0.234), 0.2);
assert.ok(Object.is(frondLean(-0.01), 0), 'no negative zero');

// The birch's foot follows the ground, and a squirrel can hide in its crown.
{
  const bottoms = rects('birch foot', (tools) => drawBirchFoot(tools, (x) => x)).map(([, , , bottom]) => bottom);
  assert.equal(Math.max(...bottoms), 6, 'it reaches the ground under its lower side');
  const squirrel = prop('squirrel', 600);
  const fit = propWallFit(trail([squirrel, prop('birch', 680)]), squirrel);
  assert.deepEqual(fit.tree, { dx: 80, leaves: SQUIRREL_TREES.birch });
}

// A deer stands still with its head up at time 0, grazes later, and looks up
// now and then and at a rider nearby.
{
  assert.equal(deerPose(0, 0.4), 'alert');
  const poses = Array.from({ length: 400 }, (_, i) => deerPose(0.05 + i * 0.05, 0.4));
  for (const pose of ['graze', 'raise', 'alert']) assert.ok(poses.includes(pose), pose);
  assert.ok(poses.filter((pose) => pose === 'graze').length > poses.length / 2, 'it mostly grazes');
  poses.forEach((pose, i) => {
    if (i && pose !== poses[i - 1]) assert.ok(pose === 'raise' || poses[i - 1] === 'raise', 'its head never jumps');
  });
  const grazing = 0.05 + poses.indexOf('graze') * 0.05;
  assert.equal(deerPose(grazing, 0.4, DEER_WATCH.x + 10, 0), 'graze');
  assert.equal(deerPose(grazing, 0.4, -DEER_WATCH.x + 10, 0), 'raise');
  assert.equal(deerPose(grazing, 0.4, 200, 0), 'alert');
  assert.equal(deerPose(grazing, 0.4, 200, DEER_WATCH.y + 10), 'graze', 'not at one far below');
}

// Standing on a slope, each hoof is on the ground under it.
{
  const slope = (x) => x * 0.4;
  const stance = deerStance(slope);
  for (const far of [true, false]) {
    const legs = rects('deer legs', (tools) => drawDeerLegs(tools, slope, stance, far));
    for (const [x0, , , y1] of legs.filter(([x, , , y]) => !legs.some(([ox, oy]) => oy === y && Math.abs(ox - x) < 8)))
      assert.ok(Math.abs(y1 - slope(x0 + 2)) <= 2, `a hoof at ${x0} is on the ground (${y1})`);
  }
}

// Startled, it freezes, then bounds away from the rider and fades out.
{
  const level = Array(DEER_RANGE / DEER_STEP + 1).fill(0);
  const flat = { left: level, right: level };
  assert.deepEqual(deerFlee(flat, -1, 0), { dx: -0, dy: 0, dir: -1, pose: 'alert', alpha: 1, hidden: false });
  const poses = new Set();
  let peak = 0, last = 0;
  for (let age = 0; age < DEER_FLEE; age += 1 / 60) {
    const at = deerFlee(flat, -1, age);
    poses.add(at.pose);
    peak = Math.min(peak, at.dy);
    assert.ok(at.dx <= last && last - at.dx < 10, 'always away, and never in a jump');
    last = at.dx;
  }
  assert.ok(last < -DEER_BOUND * 3, `it gets well away (${last})`);
  assert.ok(peak < -DEER_BOUND_HEIGHT + 1, 'in high bounds');
  assert.ok(poses.has('gather') && poses.has('bound'));
  assert.ok(deerFlee(flat, 1, DEER_FLEE - 0.2).alpha < 1 && deerFlee(flat, 1, DEER_FLEE).hidden, 'it fades out and is gone');
}

// A wall stops it, and culling covers its bounds.
{
  const deer = prop('deer', 900);
  const fit = propWallFit(trail([deer]), deer);
  const reach = (fit.right.length - 1) * DEER_STEP;
  assert.ok(reach <= 100, 'the wall is in the way');
  const stuck = deerFlee(fit, 1, 1.2);
  assert.deepEqual([stuck.dx, stuck.dy, stuck.pose], [reach, corgiGround(fit, reach), 'alert'], 'it stands at the wall');
  assert.ok(propSpan('deer', fit)[0] >= DEER_HEIGHT + DEER_BOUND_HEIGHT);
}

// They are known prop types, and only the deer faces a way.
{
  const types = ['birch', 'fern', 'toadstools', 'fallen-log', 'log-pile', 'deer'];
  const warnings = validateTrail(trail(types.map((type, i) => prop(type, 300 + i * 100)))).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)), warnings.map((m) => m.text).join('\n'));
  assert.deepEqual(types.filter(canFlip), ['deer']);
}

console.log('Woods tests passed.');
