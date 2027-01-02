// Loose earth: dirt falling from under a roof or an island, and the clods
// hovering below one. All of it is visual only and still at time 0.
import assert from 'node:assert/strict';
import { normalizeTrail, validateTrail, canFlip } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { propSpan, propWallFit, rockColors } from '../js/prop-placement.js';
import { CLODS_BOUNDS, DIRT_FALL, SHOWER_SECONDS, clodBobs, drawFallingDirt, drawFloatingClods, fallingCrumbs, shakesDirt } from '../js/earth-props.js';
import { createScenery } from '../js/scenery.js';

// An island of dirt at 200 to 240 over flat ground at 400, which ends at 1000, under the island's right end.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 800, y: null }, apples: [], spikes: [],
  terrainBlocks: [rectangle(0, 400, 1000, 700, 'grass', 'ground'), rectangle(600, 200, 1400, 240, 'dirt', 'island')],
  start: { x: 120, y: null, facing: 1 }, props,
});
const prop = (type, x, y) => ({ type, x, y, layer: 'back' });
const noise = (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
const level = { roofAt: () => 0 };
const record = (draw) => {
  const rects = [];
  draw((x, y, width, height) => rects.push({ x, y, width, height }));
  return rects;
};

// Dirt comes off the underside of the island in its colours and lands on the
// ground under it, or falls out of sight past the ground's end.
{
  const over = prop('falling-dirt', 800, 250), past = prop('falling-dirt', 1200, 250);
  const fit = propWallFit(trail([over]), over);
  assert.equal(fit.ceiling, -10);
  assert.deepEqual(fit.colors, rockColors('dirt'));
  assert.ok(fit.roofs.every((roof) => roof === 0) && fit.floors.every((floor) => floor === 160));
  assert.ok(propSpan('falling-dirt', fit)[1] >= 400 - 250, 'drawn all the way down');
  const open = propWallFit(trail([past]), past);
  assert.ok(open.floors.every((floor) => floor === null));
  assert.ok(propSpan('falling-dirt', open)[1] >= DIRT_FALL - 10);
}

// Still at time 0; later crumbs trickle now and then, on the art grid, and
// never below the floor.
{
  assert.deepEqual(fallingCrumbs(0, [{ time: 0, strength: 1 }], noise), []);
  const at = Array.from({ length: 200 }, (_, i) => record((pixelRect) =>
    drawFallingDirt({ pixelRect, ...level }, () => 160, rockColors('dirt'), 1 + i * 0.1, [], noise)));
  const holes = Math.min(...at.map((rects) => rects.length));
  assert.ok(at.some((rects) => rects.length === holes) && at.some((rects) => rects.length > holes + 5), 'they come and go');
  for (const { x, y, width, height } of at.flat())
    assert.ok([x, y, width, height].every((value) => value % 2 === 0) && y + height <= 160, 'on the grid, above the floor');
}

// A hard landing shakes more loose, the harder the more, all of it gone in time.
{
  const count = (strength, age) => fallingCrumbs(50 + age, [{ time: 50, strength }], noise).length - fallingCrumbs(50 + age, [], noise).length;
  assert.ok(count(1, 1) > count(0.4, 1) && count(0.4, 1) >= 9);
  const after = (showers) => record((pixelRect) => drawFallingDirt({ pixelRect, ...level }, () => null, rockColors('dirt'), 50 + SHOWER_SECONDS, showers, noise)).length;
  assert.equal(after([{ time: 50, strength: 1 }]), after([]), 'nothing is cut short when a shower is forgotten');
  assert.ok(shakesDirt({ x: 850, y: 190 }, 800, 250) && shakesDirt({ x: 800, y: 360 }, 800, 250));
  assert.ok(!shakesDirt({ x: 1100, y: 190 }, 800, 250) && !shakesDirt({ x: 800, y: 0 }, 800, 250) && !shakesDirt({ x: 800, y: 400 }, 800, 250));
}

// Each roof keeps the showers of its own landings; a second landing doesn't
// stop the first's, a rewind takes them back and a new run starts without any.
{
  const near = prop('falling-dirt', 800, 250), far = prop('falling-dirt', 1200, 250);
  const buckets = { palms: [], crumbling: [near, far] };
  const scenery = createScenery({ bucketProps: () => buckets, propAnchor: ({ y }) => y, inView: () => true });
  const showers = (roof) => (scenery.sceneFor(roof)?.showers ?? []).map(({ time }) => time);
  scenery.reset(trail([near, far]));
  scenery.land({ x: 800, y: 180, step: 100, time: 1, strength: 1 });
  scenery.land({ x: 820, y: 180, step: 160, time: 1.5, strength: 0.5 });
  assert.deepEqual(showers(near), [1, 1.5]);
  assert.deepEqual(showers(far), []);
  scenery.rewindTo(120);
  assert.deepEqual(showers(near), [1]);
  scenery.land({ x: 800, y: 180, step: 900, time: 1 + SHOWER_SECONDS, strength: 1 });
  assert.deepEqual(showers(near), [1 + SHOWER_SECONDS], 'the first has landed');
  scenery.startRun();
  assert.deepEqual(showers(near), []);
}

// The clods are bits of the island above them, hold still at time 0, and bob
// slowly, each in its own time, within their bounds.
{
  const clods = prop('floating-clods', 800, 270), alone = prop('floating-clods', 300, 100);
  assert.deepEqual(propWallFit(trail([clods]), clods).colors, rockColors('dirt'));
  assert.deepEqual(propWallFit(trail([alone]), alone).colors, rockColors('dirt'), 'dirt with nothing above them');
  assert.ok(clodBobs(0, noise).every((bob) => bob === 0));
  const bobs = Array.from({ length: 120 }, (_, i) => clodBobs(1 + i * 0.1, noise));
  assert.ok(bobs.some(([big, small]) => big !== small) && bobs.some(([big]) => big < 0) && bobs.some(([big]) => big > 0));
  const [left, top, right, bottom] = CLODS_BOUNDS;
  for (let i = 0; i < 120; i++)
    for (const { x, y, width, height } of record((pixelRect) => drawFloatingClods({ pixelRect }, rockColors('dirt'), 1 + i * 0.1, noise)))
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom && x % 2 === 0 && y % 2 === 0);
}

// Both are known to the format and keep their own angle and side.
{
  const placed = [prop('falling-dirt', 800, 250), prop('floating-clods', 900, 270)];
  assert.deepEqual(validateTrail(trail(placed)).filter(({ message }) => /dirt|clods/.test(message)), []);
  for (const { type } of placed) assert.ok(!canFlip(type));
}
