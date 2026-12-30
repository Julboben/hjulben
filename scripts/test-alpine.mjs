// Alpine props: their art stays within the bounds it is cached or culled in,
// snowdrifts follow the ground and the wind, and the goat looks about, turns to
// a rider and leaps away. All of it is visual only and still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { SQUIRREL_TREES, propSpan, propWallFit } from '../js/prop-placement.js';
import { canRotate } from '../js/prop-rules.js';
import {
  BENT_TREE_BOUNDS,
  GOAT_BOUNDS,
  GOAT_FLEE,
  GOAT_HEIGHT,
  GOAT_LEAP_HEIGHT,
  GOAT_RANGE,
  GOAT_STEP,
  GOAT_WATCH,
  PISTE_POLE_BOUNDS,
  SNOWDRIFTS,
  SNOW_CRAG_BOUNDS,
  SNOW_ROCK_BOUNDS,
  SPINDRIFT_WIND,
  drawBentTree,
  drawBentTreeDrifts,
  drawBentTreeFoot,
  drawGoat,
  drawGoatLegs,
  drawPistePole,
  drawSnowCrag,
  drawSnowRock,
  drawSnowdrift,
  goatFlee,
  goatPose,
  goatStance,
  snowdriftCrest,
  spindrift,
} from '../js/alpine-props.js';

// Ground at 320 from 0 to 3000, with a wall rising to 200 from x 1000 to 1100.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'snow', 'ground'), rectangle(1000, 200, 1100, 320, 'stone', 'wall')],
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
function staysWithin(name, draw, [left, top, right, bottom = 2]) {
  for (const [x0, y0, x1, y1] of rects(name, draw))
    assert.ok(x0 >= left && y0 >= top && x1 <= right && y1 <= bottom, `${name} at ${[x0, y0, x1, y1]} is within its bounds`);
}
const flat = () => 0;

// Cached art is cut off at its bounds, so all of it has to fit.
staysWithin('snow rock', drawSnowRock, SNOW_ROCK_BOUNDS);
staysWithin('snow crag', drawSnowCrag, SNOW_CRAG_BOUNDS);
staysWithin('bent tree', drawBentTree, BENT_TREE_BOUNDS);
for (const pose of ['alert', 'back', 'gather', 'bound']) staysWithin(`goat (${pose})`, (tools) => drawGoat(tools, pose), GOAT_BOUNDS);
staysWithin('piste pole', (tools) => drawPistePole(tools, flat), PISTE_POLE_BOUNDS);

// What is drawn live reaches the ground under it on a slope.
{
  const slope = (x) => x * 0.4;
  for (const [name, draw] of [
    ['bent tree foot', (tools) => drawBentTreeFoot(tools, slope)],
    ['bent tree drifts', (tools) => drawBentTreeDrifts(tools, slope)],
    ['piste pole', (tools) => drawPistePole(tools, slope)],
    ...Object.keys(SNOWDRIFTS).map((type) => [type, (tools) => drawSnowdrift(tools, type, slope)]),
  ]) {
    const lowest = new Map();
    for (const [x0, , , y1] of rects(name, draw)) lowest.set(x0, Math.max(lowest.get(x0) ?? -Infinity, y1));
    for (const [x, bottom] of lowest) assert.ok(bottom >= slope(x) - 1, `${name} reaches the ground at ${x} (${bottom})`);
  }
}

// A snowdrift is highest at its crest, and no bigger than it says.
for (const [type, { width, height }] of Object.entries(SNOWDRIFTS)) {
  const list = rects(type, (tools) => drawSnowdrift(tools, type, flat));
  const top = Math.min(...list.map(([, y]) => y));
  assert.equal(top, -height);
  assert.ok(list.some(([x, y]) => y === top && Math.abs(x - snowdriftCrest(type)) < 8), 'the crest is where it says');
  assert.ok(list.every(([x0, , x1]) => x0 >= -width / 2 && x1 <= width / 2));
}

// Snow streams off its crest in a wind, and hangs still at time 0.
{
  assert.deepEqual(spindrift('snowdrift', 3, SPINDRIFT_WIND - 0.01, 0.2), [], 'not in light air');
  assert.deepEqual(spindrift('snowdrift', 0, 0.5, 0.2), spindrift('snowdrift', 0, 1, 0.7), 'still at time 0');
  assert.notDeepEqual(spindrift('snowdrift', 1, 0.5, 0.2), spindrift('snowdrift', 1.3, 0.5, 0.2));
  for (const type of Object.keys(SNOWDRIFTS))
    for (let time = 0; time < 4; time += 0.13)
      for (const { x, y, length } of spindrift(type, time, 1, 0.4)) {
        assert.ok(x >= 0 && y < 0 && length > 0, 'downwind of the crest and above it');
        assert.ok(y >= -10 && snowdriftCrest(type) + x + length <= SNOWDRIFTS[type].width / 2 + 4, 'within what is culled');
      }
}

// A squirrel can hide in the small snowy pine.
{
  const squirrel = prop('squirrel', 600);
  const fit = propWallFit(trail([squirrel, prop('snow-pine-small', 680)]), squirrel);
  assert.deepEqual(fit.tree, { dx: 80, leaves: SQUIRREL_TREES['snow-pine-small'] });
}

// The goat watches ahead at time 0, looks back now and then, and turns to
// whichever side a rider nearby is on.
{
  assert.equal(goatPose(0, 0.4, -100, 0), 'alert');
  const poses = Array.from({ length: 400 }, (_, i) => goatPose(0.05 + i * 0.05, 0.4));
  const back = poses.filter((pose) => pose === 'back').length;
  assert.ok(back > 0 && back < poses.length / 2, 'it mostly watches ahead');
  const ahead = 0.05 + poses.indexOf('alert') * 0.05;
  const behind = 0.05 + poses.indexOf('back') * 0.05;
  assert.equal(goatPose(ahead, 0.4, -200, 0), 'back');
  assert.equal(goatPose(behind, 0.4, 200, 0), 'alert');
  assert.equal(goatPose(ahead, 0.4, -GOAT_WATCH.x - 10, 0), 'alert', 'not at one far off');
  assert.equal(goatPose(ahead, 0.4, -200, GOAT_WATCH.y + 10), 'alert', 'nor far below');
}

// Standing on a slope, it has a hoof on the ground at each end.
{
  const slope = (x) => x * 0.4;
  for (const far of [true, false]) {
    const legs = rects('goat legs', (tools) => drawGoatLegs(tools, slope, goatStance(slope), far));
    const lowest = (from, to) => Math.max(...legs.filter(([x]) => x >= from && x < to).map(([, , , bottom]) => bottom));
    assert.ok(Math.abs(lowest(-30, 0) - slope(-15)) <= 3, 'behind');
    assert.ok(Math.abs(lowest(0, 30) - slope(11)) <= 3, 'in front');
  }
}

// Startled, it freezes, then leaps away from the rider and fades out.
{
  const level = Array(GOAT_RANGE / GOAT_STEP + 1).fill(0);
  const ground = { left: level, right: level };
  assert.equal(goatFlee(ground, 1, 0).pose, 'alert');
  const poses = new Set();
  let peak = 0, last = 0;
  for (let age = 0; age < GOAT_FLEE; age += 1 / 60) {
    const at = goatFlee(ground, 1, age);
    poses.add(at.pose);
    peak = Math.min(peak, at.dy);
    assert.ok(at.dx >= last && at.dx - last < 10, 'always away, and never in a jump');
    last = at.dx;
  }
  assert.ok(last > GOAT_RANGE * 0.7, `it gets well away (${last})`);
  assert.ok(peak < -GOAT_LEAP_HEIGHT + 1 && poses.has('gather') && poses.has('bound'));
  assert.ok(goatFlee(ground, 1, GOAT_FLEE).hidden);
}

// A wall stops it, and culling covers its leaps.
{
  const goat = prop('goat', 900);
  const fit = propWallFit(trail([goat]), goat);
  assert.ok((fit.right.length - 1) * GOAT_STEP <= 100, 'the wall is in the way');
  assert.ok(propSpan('goat', fit)[0] >= GOAT_HEIGHT + GOAT_LEAP_HEIGHT);
}

// They are known prop types. The goat faces a way, and the trees lean one.
{
  const types = ['snow-pine-small', 'snow-rock', 'snow-crag', 'snowdrift', 'snowdrift-small', 'bent-tree', 'bent-tree-leafy', 'piste-pole', 'goat'];
  const warnings = validateTrail(trail(types.map((type, i) => prop(type, 300 + i * 80)))).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)), warnings.map((m) => m.text).join('\n'));
  assert.deepEqual(types.filter(canFlip), ['bent-tree', 'bent-tree-leafy', 'goat']);
  assert.ok(!canRotate('goat'));
}

console.log('Alpine tests passed.');
