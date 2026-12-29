// Interactions: the interact key acts on the nearest ready thing in reach, and
// on nothing further away.
import assert from 'node:assert/strict';
import { INTERACT_REACH, nearestInteraction } from '../js/interactions.js';
import { createRide } from '../js/ride.js';
import { createScenery } from '../js/scenery.js';
import { createBlankTrail, normalizeTrail } from '../js/trail-schema.js';
import { blockTrail, rectangle } from './lib/terrain-fixtures.mjs';

const spot = (x, y = 300, extra = {}) => ({ x, y, hint: 60, ready: true, ...extra });

assert.equal(nearestInteraction([], 0, 0), null, 'nothing to use');
assert.equal(nearestInteraction([spot(100)], null, null), null, 'no rider');
assert.equal(nearestInteraction([spot(100 + INTERACT_REACH.x + 1)], 100, 300), null, 'too far to the side');
assert.equal(nearestInteraction([spot(100, 300 + INTERACT_REACH.y + 1)], 100, 300), null, 'too far below');
assert.ok(nearestInteraction([spot(100 - INTERACT_REACH.x)], 100, 300), 'right at the edge of reach');
{
  const near = spot(130), nearer = spot(80);
  assert.equal(nearestInteraction([near, nearer], 100, 300), nearer, 'the nearest one');
  assert.equal(nearestInteraction([near, { ...nearer, ready: false }], 100, 300), near, 'skips one that is not ready');
}
assert.ok(nearestInteraction([spot(250, 300, { reach: { x: 200, y: 10 } })], 100, 300), 'its own reach');

{
  const stall = { type: 'stall', x: 100, y: 300 };
  const props = { interactive: [stall], startled: [], vultures: [], corgis: [], balls: [], passable: [] };
  const scenery = createScenery({ bucketProps: () => props, propAnchor: prop => prop.y, inView: () => true });
  const ride = {};
  const frame = (time, rewinding = false) => scenery.step({
    ride, rewinding, focus: stall, scene: { riderX: stall.x, riderY: stall.y, time },
    now: time * 1000, dt: 0, cameraX: 0, width: 400, reducedMotion: false
  });
  scenery.reset({ props: [stall] });
  scenery.startRun();
  frame(1);
  assert.equal(scenery.nearestSpot().prop, stall);
  assert.equal(scenery.interact().sound, 'coin');
  assert.equal(scenery.nearestSpot(), null, 'paying hides the prompt immediately');
  frame(1.1, true);
  assert.equal(scenery.sceneFor(stall).paid.time, 1, 'a rewind keeps the falling coin');
  assert.equal(scenery.interact(), null, 'cannot pay again while the coin falls');
  scenery.startRun();
  frame(1.2);
  assert.equal(scenery.sceneFor(stall).paid, undefined, 'a restart clears the coin');
  assert.equal(scenery.interact().type, 'stall');
}

// A replay moved back takes back what the ride set off since, and only that;
// moved on, the scene stays as it was left.
{
  const [bird, flag, ball] = [{ type: 'bird', x: 100, y: 300 }, { type: 'halfway-flag', x: 140, y: 300 }, { type: 'beach-ball', x: 260, y: 300 }];
  const props = { interactive: [], startled: [bird], vultures: [], corgis: [], balls: [ball], passable: [flag], palms: [] };
  const scenery = createScenery({ bucketProps: () => props, propAnchor: prop => prop.y, inView: () => true });
  const trail = normalizeTrail(createBlankTrail());
  scenery.reset(trail);
  scenery.startRun();
  const ride = createRide(trail);
  ride.started = true;
  const frame = (steps, x) => {
    const by = x - ride.rear.x;
    for (const wheel of [ride.rear, ride.front]) { wheel.x += by; wheel.y = 290; }
    ride.steps = steps;
    scenery.step({ ride, focus: { x, y: 290 }, scene: { time: steps / 120 }, now: steps / .12, dt: 1 / 60, cameraX: 0, width: 400, reducedMotion: false });
  };
  const seen = () => ({ fled: Boolean(scenery.sceneFor(bird)?.flight), passed: scenery.passed(flag), rolled: scenery.ball(ball).x !== ball.x });
  frame(10, 90); frame(20, 130); frame(30, 150); frame(40, 240);
  assert.deepEqual(seen(), { fled: true, passed: true, rolled: true });
  scenery.rewindTo(500); frame(500, 150);
  assert.deepEqual(seen(), { fled: true, passed: true, rolled: true }, 'moved on, all of it stays');
  scenery.rewindTo(20); frame(20, 700);
  assert.deepEqual(seen(), { fled: true, passed: false, rolled: false }, 'moved back, what came later is undone, and passing the flag by jumping over it does not count');
}

// A halfway flag or a mailbox counts as passed on its own level or on a jump
// over it, but not from a level above or below with terrain in between.
for (const type of ['halfway-flag', 'mailbox']) {
  const prop = { type, x: 500, y: 300 };
  const props = { interactive: [], startled: [], vultures: [], corgis: [], balls: [], passable: [prop], palms: [] };
  const level = rectangle(0, 300, 1000, 340, 'grass', 'level');
  const above = rectangle(0, 140, 1000, 170, 'grass', 'above');
  const passes = (blocks, path) => {
    const scenery = createScenery({ bucketProps: () => props, propAnchor: ({ y }) => y, inView: () => true });
    scenery.reset(blockTrail(blocks));
    scenery.startRun();
    for (const [index, [x, y]] of path.entries())
      scenery.step({ ride: { started: true, steps: index, elapsed: index }, focus: { x, y }, scene: { time: index }, now: index * 1000, dt: 1 / 60, cameraX: 0, width: 1000, reducedMotion: false });
    return scenery.sceneFor(prop).passed?.split ?? null;
  };
  assert.equal(passes([level], [[490, 270], [510, 270]]), 1, `${type}: riding past it`);
  assert.equal(passes([level], [[510, 270], [490, 270]]), 1, `${type}: riding past it the other way`);
  assert.equal(passes([level], [[490, 110], [510, 110]]), 1, `${type}: jumping over it in the open`);
  assert.equal(passes([level], [[490, 50], [510, 50]]), null, `${type}: far above it`);
  assert.equal(passes([level], [[490, 400], [510, 400]]), null, `${type}: riding underneath it`);
  assert.equal(passes([level, above], [[490, 110], [510, 110]]), null, `${type}: riding on the level above it`);
  assert.equal(passes([level, above], [[490, 400], [510, 400], [510, 270], [490, 270]]), 3, `${type}: underneath it first, then past it`);
  // At the lip of a drop, a long frame ends below the edge.
  assert.equal(passes([rectangle(0, 300, 505, 340)], [[480, 270], [540, 310]]), 1, `${type}: past it and off the edge in one frame`);
}

console.log('Interaction tests passed.');
