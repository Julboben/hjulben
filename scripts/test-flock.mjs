// Flocks: the V of geese crossing the sky and the sparrows that burst up from
// the ground. All of it is visual only and still at time 0.
import assert from 'node:assert/strict';
import { normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { propSpan, propWallFit } from '../js/prop-placement.js';
import {
  FLOCK, GEESE_COUNT, GEESE_HEIGHT, GEESE_SPAN, flockBird, flockFlight, flockSpread, flockTakeoff, geeseFlight, geeseFormation,
} from '../js/flock-props.js';

// Flat ground at 320 from 0 to 3000.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'grass', 'ground')],
  start: { x: 120, y: null, facing: 1 }, props,
});
const prop = (type, x, extra = {}) => ({ type, x, y: null, layer: 'back', ...extra });

// The V holds still at time 0, its leader in front and the others trailing
// behind it, above and below, and it keeps its shape as it flies.
{
  const still = geeseFormation(0, -1);
  assert.equal(still.length, GEESE_COUNT);
  assert.deepEqual(still[0], { x: 0, y: 0, frame: 2 }, 'the leader, wings level');
  assert.ok(still.slice(1).every((goose) => goose.x > 0), 'flying left, the others trail to the right');
  assert.ok(geeseFormation(0, 1).slice(1).every((goose) => goose.x < 0), 'flying right, to the left');
  assert.ok(still.some((goose) => goose.y < 0) && still.some((goose) => goose.y > 0), 'both arms of the V');
  for (const age of [0.5, 2, 7]) {
    for (const goose of geeseFormation(age, -1)) {
      assert.ok(Math.abs(goose.x) <= GEESE_SPAN.back && Math.abs(goose.y) <= GEESE_SPAN.side, 'within the span the culling uses');
      assert.ok(goose.x % 2 === 0 && goose.y % 2 === 0, 'on the art grid');
    }
  }
  const frames = new Set(Array.from({ length: 30 }, (_, i) => geeseFormation(i * 0.05, 1)[0].frame));
  assert.equal(frames.size, 4, 'the leader beats its wings');
  assert.equal(Math.abs(geeseFlight(0, -1).x), 0, 'the leader sets off from where it was placed');
  assert.ok(geeseFlight(2, -1).x < -300 && geeseFlight(2, 1).x > 300, 'they fly the way they head, quickly');
}

// With no y of their own they fly high over the ground; placed, along the
// anchor; and culling covers the V either way.
{
  const high = prop('geese', 600);
  assert.equal(propWallFit(trail([high]), high).centre, -GEESE_HEIGHT);
  const placed = prop('geese', 600, { y: 100 });
  assert.equal(propWallFit(trail([placed]), placed).centre, 0);
  const [rise, hang] = propSpan('geese', { centre: -GEESE_HEIGHT });
  assert.ok(rise >= GEESE_HEIGHT + GEESE_SPAN.side && hang >= 0);
}

// The sparrows stand still at time 0 and peck and hop later.
{
  for (let i = 0; i < FLOCK.length; i++) {
    const bird = flockBird(i, 0);
    assert.equal(bird.flying, false);
    assert.equal(bird.peck, false);
    assert.equal(bird.hop, 0);
  }
  const pecks = Array.from({ length: 60 }, (_, t) => flockBird(0, t * 0.1).peck);
  assert.ok(pecks.includes(true) && pecks.includes(false), 'it pecks now and then');
}

// Startled, the nearest sparrow goes up first, and all of them fly off away
// from the rider, up and out of the way.
{
  const right = [...FLOCK.keys()].sort((a, b) => flockTakeoff(a, 1) - flockTakeoff(b, 1));
  assert.equal(FLOCK[right[0]].x, Math.min(...FLOCK.map((bird) => bird.x)), 'a rider on the left startles the leftmost first');
  const left = [...FLOCK.keys()].sort((a, b) => flockTakeoff(a, -1) - flockTakeoff(b, -1));
  assert.equal(FLOCK[left[0]].x, Math.max(...FLOCK.map((bird) => bird.x)), 'and one on the right the rightmost');
  assert.ok(Math.max(...FLOCK.map((_, i) => flockTakeoff(i, 1))) < 0.5, 'all are up within half a second');
  for (const dir of [1, -1]) {
    assert.equal(flockBird(0, 3, { age: 0, dir }).flying, false, 'not yet at the moment it was startled');
    for (let i = 0; i < FLOCK.length; i++) {
      const bird = flockBird(i, 3, { age: 2, dir });
      assert.ok(bird.flying && bird.face === dir, 'flying off, away from the rider');
      assert.ok(dir * (bird.x - FLOCK[i].x) > 100 && bird.y < -100, 'away and up');
    }
    const middle = flockFlight(2, dir);
    assert.ok(dir * middle.x > 100 && middle.y < -100, 'the culling follows the flock');
  }
  // Each bird is about a rider's helmet high, some 60 up, half a second
  // after it goes up, and keeps climbing for as long as it is in the air:
  // none comes back down to the rider.
  for (let i = 0; i < FLOCK.length; i++) {
    const bird = flockBird(i, 3, { age: flockTakeoff(i, 1) + 0.5, dir: 1 });
    assert.ok(bird.y <= -56, `sparrow ${i} is up out of the way`);
    for (const haste of [0, 1]) {
      let last = 0;
      for (let age = 1; age <= 12; age++) {
        const { y } = flockBird(i, 3, { age, dir: 1, haste });
        assert.ok(y < last, `sparrow ${i} is still climbing at ${age} s`);
        last = y;
      }
    }
  }
}

// A rider closing fast sends them up steeper and less far ahead, and the
// culling follows them either way.
{
  for (let i = 0; i < FLOCK.length; i++) {
    const calm = flockBird(i, 3, { age: 1.5, dir: 1 });
    const hasty = flockBird(i, 3, { age: 1.5, dir: 1, haste: 1 });
    assert.ok(hasty.y < calm.y && hasty.x - FLOCK[i].x < calm.x - FLOCK[i].x, `sparrow ${i} climbs instead of racing the bike`);
  }
  for (const haste of [0, 1]) {
    for (const age of [0, 0.2, 0.5, 1, 2, 3, 4]) {
      const middle = flockFlight(age, 1, haste);
      for (let i = 0; i < FLOCK.length; i++) {
        const bird = flockBird(i, 3, { age, dir: 1, haste });
        const y = bird.flying ? bird.y : 0;
        assert.ok(Math.abs(bird.x - middle.x) <= flockSpread(age) && Math.abs(y - middle.y) <= flockSpread(age), `within the culling reach at ${age} s`);
      }
    }
  }
}

// They are known prop types.
{
  const warnings = validateTrail(trail([prop('flock', 400), prop('geese', 800)])).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)), warnings.map((m) => m.text).join('\n'));
}

console.log('Flock tests passed.');
