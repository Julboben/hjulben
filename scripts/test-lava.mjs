// Lava, its fireballs and rising water: what may be written in a trail, what
// ends a run and what doesn't, a level and a beat that are the same in every
// replay, and the volcano's props, which hold still at time 0.
import assert from 'node:assert/strict';
import { STEP } from '../js/config.js';
import { createEffects } from '../js/effects.js';
import { fireballArt } from '../js/fireball-art.js';
import { FIREBALL, MOST_FIREBALLS, SWELL, fireballBeat, fireballFlight, shortestBeat } from '../js/fireballs.js';
import { FIREBALL_RADIUS, flyingFireballs, lavaLevel } from '../js/lava.js';
import { createRide, cloneRide, simulateRun, stepRide } from '../js/ride.js';
import { terrainGeometry } from '../js/terrain.js';
import { trailHash } from '../js/trail-hash.js';
import { normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { VENT, WHEEL_EYE, drawWheelEye, eyeGaze, steamPuffs } from '../js/volcano-props.js';
import { WATER_RISE, createWaterSurface, normalizeWater, raiseWater, risenBy, waterBodies, waterColumns } from '../js/water.js';
import { addFireball, canAddFireball, fireballHint, removeFireball, setFireball, setWaterKind, setWaterRise, toggleWaterRise, waterDepthHint, waterRiseHint } from '../js/editor/water.js';
import { rectangle } from './lib/terrain-fixtures.mjs';

const flatTrail = (overrides = {}) => ({
  name: 'test', terrainBlocks: [rectangle(0, 320, 3000, 620)],
  start: { x: 120, y: null, facing: 1 }, finish: { x: 2800, y: null }, apples: [], spikes: [], ...overrides,
});
// Ground at 320, then a pit from x 600 to 1000 whose floor is at 440.
const pitTrail = (water, overrides = {}) => flatTrail({
  terrainBlocks: [rectangle(0, 320, 600, 620, 'grass', 'a'), rectangle(600, 440, 1000, 620, 'grass', 'b'), rectangle(1000, 320, 3000, 620, 'grass', 'c')],
  water, ...overrides,
});
const hold = (steps, input = {}) => Array.from({ length: steps }, () => ({ facing: 1, leanInput: 0, accelerating: false, braking: false, ...input }));
const gas = steps => hold(steps, { accelerating: true });
const texts = (trail, type) => validateTrail(trail).filter(message => message.type === type).map(message => message.text);
const lava = { x: 600, y: 400, width: 400, depth: 40, kind: 'lava' };
const rise = { height: 100, speed: 40, delay: 1 };

// Format: a kind is only kept when it is lava, a rise only when it climbs, and
// what a rise leaves out is filled in.
{
  assert.equal(normalizeWater({ ...lava }).kind, 'lava');
  assert.ok(!('kind' in normalizeWater({ ...lava, kind: 'water' })) && !('kind' in normalizeWater({ ...lava, kind: 'milk' })));
  assert.deepEqual(normalizeWater({ ...lava, rise: { height: 50 } }).rise, { height: 50, speed: WATER_RISE.speed.initial, delay: WATER_RISE.delay.initial });
  assert.ok(!('rise' in normalizeWater({ ...lava, rise: { height: 0, speed: 30 } })));
  const trail = normalizeTrail(pitTrail([{ ...lava, rise }]));
  assert.deepEqual(normalizeTrail(trail), trail, 'lava normalizes idempotently');
}

// The hash counts lava, a rise and what lava pours, since each can end a run,
// but not what water pours, which is only drawn.
{
  const plain = normalizeTrail(pitTrail([]));
  const hash = water => trailHash({ ...plain, water: [normalizeWater(water)] });
  const { kind, ...water } = lava;
  assert.notEqual(hash(water), hash(lava));
  assert.notEqual(hash(water), hash({ ...water, rise }));
  assert.equal(hash(water), hash({ ...water, pourRight: true, flowsOn: true }));
  assert.notEqual(hash(lava), hash({ ...lava, pourRight: true }));
}

// Validation: a kind and a rise it can't have are errors, and apples and a
// finish in lava are pointed out, where those in water are not.
{
  const plain = normalizeTrail(pitTrail([]));
  const errors = body => texts({ ...plain, water: [body] }, 'error');
  assert.deepEqual(errors(lava), []);
  assert.match(errors({ ...lava, kind: 'milk' }).join(), /kind "water" or "lava"/);
  assert.match(errors({ ...lava, rise: { height: 100, speed: 0 } }).join(), /rise speed/);
  assert.match(errors({ ...lava, rise: {} }).join(), /rise height/);
  const drowned = { apples: [{ x: 800, y: 420 }], finish: { x: 900, y: 420 } };
  const warned = body => texts(normalizeTrail(pitTrail([body], drowned)), 'warning').filter(text => /in lava/.test(text));
  assert.equal(warned(lava).length, 2);
  assert.equal(warned({ ...lava, kind: undefined }).length, 0);
}

// Any touch of lava ends the run, in a film of it far shallower than a ford.
{
  const { ride } = simulateRun(flatTrail({ water: [{ x: 500, y: 312, width: 300, depth: 8, kind: 'lava' }] }), gas(400));
  assert.equal(ride.status, 'crashed');
  assert.equal(ride.crashCause, 'lava');
  const ford = simulateRun(flatTrail({ water: [{ x: 500, y: 312, width: 300, depth: 8 }] }), gas(400));
  assert.notEqual(ford.ride.status, 'crashed', 'where water does no harm');
}

// The crash says it was lava, for the splash, and comes after the apple and
// the bike are where they were; rock between the two keeps the rider safe.
{
  const ride = createRide(normalizeTrail(pitTrail([lava])));
  let crash = null, splash = null;
  for (const input of gas(600)) {
    for (const event of stepRide(ride, input)) {
      if (event.type === 'crash') crash ??= event;
      if (event.type === 'splash') splash ??= event;
    }
    if (crash) break;
  }
  assert.equal(crash?.cause, 'lava');
  assert.equal(splash?.lava, true);
  const under = simulateRun(flatTrail({ water: [{ x: 300, y: 322, width: 900, depth: 100, kind: 'lava' }] }), gas(400));
  assert.notEqual(under.ride.status, 'crashed', 'lava under the ground is out of reach');
}

// What lava pours kills as well, falling and running along the ground, and
// what water pours never does.
{
  // A pool on a deck pours over its right end, onto the ground the rider comes along.
  const falls = kind => flatTrail({
    terrainBlocks: [rectangle(0, 320, 3000, 620, 'grass', 'ground'), rectangle(700, 120, 900, 150, 'rock', 'deck')],
    water: [{ x: 700, y: 110, width: 200, depth: 10, kind, pourRight: true }],
  });
  const { ride } = simulateRun(falls('lava'), gas(500));
  assert.equal(ride.crashCause, 'lava');
  assert.ok(ride.front.x > 860 && ride.front.x < 960, `at the fall, not ${ride.front.x}`);
  assert.notEqual(simulateRun(falls('water'), gas(500)).ride.status, 'crashed');
}

// A level climbs by whole art pixels, after its delay, no further than its height.
{
  const body = { ...lava, rise };
  const at = seconds => risenBy(body, Math.round(seconds / STEP));
  assert.equal(at(0), 0);
  assert.equal(at(1), 0);
  assert.equal(at(2), 40);
  assert.equal(at(100), rise.height);
  for (let step = 0; step < 900; step++) assert.equal(risenBy(body, step) % 2, 0);
  const [pool] = waterBodies({ water: [body] });
  assert.ok(raiseWater([pool], 900) && !raiseWater([pool], 900), 'it says whether the level moved');
  assert.deepEqual([pool.y, pool.y + pool.depth], [lava.y - 100, lava.y + lava.depth], 'the bed stays where it is');
  raiseWater([pool], 0);
  assert.equal(pool.y, lava.y, 'and the level goes back with the run');
}

// It sets off with the timer, catches a rider who waits, and a copy of the
// ride carried on is the same ride.
{
  const trail = normalizeTrail(pitTrail([{ ...lava, rise: { height: 200, speed: 60, delay: 0 } }]));
  const ride = createRide(trail);
  for (const input of hold(300)) stepRide(ride, input);
  assert.equal(ride.water[0].y, lava.y, 'nothing rises before the run starts');
  for (const input of gas(10)) stepRide(ride, input);
  const copy = cloneRide(ride);
  for (const one of [ride, copy]) for (const input of hold(200)) stepRide(one, input);
  assert.ok(ride.water[0].y < lava.y);
  assert.deepEqual(copy.water, ride.water);
  assert.equal(copy.rear.x, ride.rear.x);
  const before = trail.water[0].y;
  assert.equal(before, lava.y, 'the trail itself never changes');

  // A pool under the rider, rising past the ground.
  const flood = kind => flatTrail({ water: [{ x: 0, y: 340, width: 3000, depth: 40, kind, rise: { height: 200, speed: 60, delay: 0 } }] });
  const wait = [...gas(4), ...hold(600)];
  assert.equal(simulateRun(flood('lava'), wait).ride.crashCause, 'lava');
  assert.equal(simulateRun(flood('water'), wait).ride.crashCause, 'water');
}

// The columns of a rising body are those of a body lying still at that level.
{
  const trail = normalizeTrail(pitTrail([{ ...lava, rise }]));
  const compiled = terrainGeometry(trail);
  const [body] = waterBodies(trail);
  for (const steps of [0, 180, 300, 900, 180]) {
    raiseWater([body], steps);
    const { rest, rise: climb, ...still } = body;
    assert.deepEqual(waterColumns(compiled, body), waterColumns(compiled, still), `after ${steps} steps`);
  }
}

// The drawn surface of rising water goes up with it, and ripples stay on it.
{
  const trail = normalizeTrail(pitTrail([{ x: 600, y: 400, width: 400, depth: 40, rise: { height: 60, speed: 40, delay: 0 } }]));
  const bodies = waterBodies(trail), surface = createWaterSurface();
  surface.reset(bodies, terrainGeometry(trail));
  surface.step(0, { wind: 0, windDirection: 'left', rain: 0 });
  surface.disturb(800, 400, 6, 30);
  surface.step(0.05, { wind: 0, windDirection: 'left', rain: 0 });
  const still = surface.offset(800, 400);
  raiseWater(bodies, 120);
  surface.follow();
  assert.equal(surface.offset(800, 400), 0, 'there is no surface left at the old level');
  assert.equal(surface.offset(800, bodies[0].y), still, 'the ripple came along');
  assert.ok(still !== 0);
}

// The effects follow the level of the run they draw.
{
  const trail = normalizeTrail(pitTrail([{ ...lava, rise }]));
  const effects = createEffects();
  effects.reset(trail);
  effects.raise(900);
  effects.splash(800, lava.y - rise.height, 300);
  assert.ok(effects.particles.length > 0, 'gobs of lava fly where something lands in it');
}

// Lava is heard near it and not far away, and water isn't taken for it.
{
  const ride = createRide(normalizeTrail(pitTrail([lava])));
  assert.ok(lavaLevel(ride, 800, 380) > lavaLevel(ride, 500, 300));
  assert.equal(lavaLevel(ride, 2800, 300), 0);
  assert.equal(lavaLevel(createRide(normalizeTrail(pitTrail([{ ...lava, kind: 'water' }]))), 800, 380), 0);
}

// The editor: a body becomes lava and back, and its rise stays within reach.
{
  const body = { x: 0, y: 0, width: 200, depth: 20 };
  setWaterKind(body, 'lava');
  assert.match(waterDepthHint(body), /ends the run/);
  setWaterKind(body, 'water');
  assert.ok(!('kind' in body));
  toggleWaterRise(body, true);
  assert.deepEqual(body.rise, { height: WATER_RISE.height.initial, speed: WATER_RISE.speed.initial, delay: WATER_RISE.delay.initial });
  setWaterRise(body, 'speed', 0);
  setWaterRise(body, 'delay', 3);
  assert.deepEqual([body.rise.speed, body.rise.delay], [WATER_RISE.speed.min, 3]);
  setWaterRise(body, 'speed', 100);
  assert.match(waterRiseHint(body), /7 s/);
  toggleWaterRise(body, false);
  assert.ok(!('rise' in body));
}

// Fireballs: only lava keeps them, with what they leave out filled in and a
// beat they have time for, and the hash counts them.
const fireball = { position: 50, height: 200, every: 3, delay: 1 };
const still = { ...lava, fireballs: [fireball] };
{
  const [filled] = normalizeWater({ ...lava, fireballs: [{}] }).fireballs;
  for (const [key, { initial }] of Object.entries(FIREBALL)) assert.equal(filled[key], initial);
  assert.equal(normalizeWater({ ...lava, fireballs: [{ height: 600, every: 1 }] }).fireballs[0].every, shortestBeat(600));
  assert.equal(normalizeWater({ ...lava, fireballs: Array(50).fill({}) }).fireballs.length, MOST_FIREBALLS);
  assert.ok(!('fireballs' in normalizeWater({ ...still, kind: 'water' })) && !('fireballs' in normalizeWater({ ...lava, fireballs: [] })));
  const trail = normalizeTrail(pitTrail([still]));
  assert.deepEqual(normalizeTrail(trail), trail);
  assert.notEqual(trailHash(trail), trailHash(normalizeTrail(pitTrail([lava]))));
  assert.notEqual(trailHash(trail), trailHash(normalizeTrail(pitTrail([{ ...lava, fireballs: [{ ...fireball, delay: 2 }] }]))));
}

// Validation: settings out of reach and a beat too short are errors, and a
// ball that meets ground, or is on water, is pointed out.
{
  const said = (body, type) => texts({ ...normalizeTrail(pitTrail([])), water: [body] }, type).filter(text => /ireball/.test(text)).join();
  const one = overrides => ({ ...lava, fireballs: [{ ...fireball, ...overrides }] });
  assert.equal(said(still, 'error') + said(still, 'warning'), '');
  assert.match(said(one({ height: 5000 }), 'error'), /height that must be/);
  assert.match(said(one({ height: 600, every: 2 }), 'error'), /soonest/);
  assert.match(said({ ...lava, fireballs: {} }, 'error'), /in a list/);
  assert.match(said({ ...still, kind: undefined }, 'warning'), /only lava/);
  assert.match(said({ ...still, x: 500 - 200 }, 'warning'), /comes up under ground/);
  const roof = normalizeTrail(pitTrail([still], { terrainBlocks: [...pitTrail([]).terrainBlocks, rectangle(700, 240, 900, 260, 'rock', 'roof')] }));
  assert.match(texts(roof, 'warning').join(), /flies through ground 14\d above/);
}

// The beat: a swell before each throw, up to the height it is set to and back
// in time, and the same again every time.
{
  const [body] = waterBodies({ water: [still] });
  const at = seconds => flyingFireballs(body, Math.round(seconds / STEP));
  assert.equal(at(0.99).length, 0);
  assert.equal(at(1)[0].y, lava.y);
  assert.ok(Math.abs(at(1 + fireballFlight(200) / 2)[0].y - (lava.y - 200)) < 0.5);
  assert.equal(at(1 + fireballFlight(200) + 0.02).length, 0);
  assert.deepEqual(at(1.5), at(4.5));
  assert.equal(at(1.5)[0].x, 800);
  const swell = seconds => fireballBeat(fireball, Math.round(seconds / STEP)).swell;
  assert.equal(swell(0), 0, 'nothing stirs before the run starts');
  assert.equal(swell(1 - SWELL), 0);
  assert.ok(swell(0.9) > swell(0.5) && swell(0.5) > 0 && swell(3.9) > 0);
}

// From lava that rises, a ball is thrown from the level it has come to, and is
// gone when the surface is over it.
{
  const [body] = waterBodies({ water: [{ ...still, rise: { height: 300, speed: 100, delay: 0 } }] });
  for (let step = 0; step < 900; step++) {
    raiseWater([body], step);
    for (const { y, age } of flyingFireballs(body, step)) {
      assert.ok(y <= body.y);
      if (age === 0) assert.equal(y, body.y);
    }
  }
}

// A ball kills whatever part of the bike or rider it meets, the frame between
// the wheels too, and a rider who comes by in between is safe.
{
  const ball = { x: 300, y: 330, width: 200, depth: 40, kind: 'lava', fireballs: [{ position: 50, height: 200, every: 20, delay: 1 }] };
  // The rider stands over a slit the ball comes up through.
  const slit = flatTrail({
    terrainBlocks: [rectangle(0, 320, 392, 620, 'grass', 'a'), rectangle(408, 320, 3000, 620, 'grass', 'b')],
    start: { x: 400, y: null, facing: 1 }, water: [ball],
  });
  const ride = createRide(normalizeTrail(slit));
  ride.started = true;
  const ends = [];
  for (const input of hold(360)) for (const event of stepRide(ride, input)) if (event.type === 'fireball') ends.push([event.end, ride.waterSteps]);
  assert.equal(ride.crashCause, 'lava');
  assert.ok(Math.abs(ride.waterSteps - 360) < 1, 'the run goes on after the crash');
  assert.deepEqual(ends.map(([end]) => end), ['up', 'down'], 'and the ball falls back in');
  assert.equal(ends[0][1], 120);

  const beside = simulateRun({ ...slit, start: { x: 400 - 25 - FIREBALL_RADIUS - 60, y: null, facing: 1 } }, [...gas(2), ...hold(300, { braking: true })]);
  assert.notEqual(beside.ride.status, 'crashed', 'out of its way');
}

// The art: nothing before the run, cells inside the ball's reach in the air,
// none under the surface, and the same picture for the same moment.
{
  const [body] = waterBodies({ water: [still] });
  assert.equal(fireballArt(body, 0), null);
  for (let step = 30; step < 800; step += 7) {
    const art = fireballArt(body, step);
    assert.deepEqual(fireballArt(body, step), art);
    for (const { x, y, width, height } of art?.cells ?? []) {
      assert.ok(x % 2 === 0 && y % 2 === 0 && width > 0 && height > 0);
      assert.ok(y + height <= lava.y && y > lava.y - 200 - 120);
    }
  }
}

// In the editor fireballs are added, set within reach and taken away, and a
// body turned back into water has none.
{
  const body = { ...lava };
  assert.equal(addFireball(body), 0);
  assert.equal(addFireball(body), 1);
  setFireball(body, 1, 'height', 600);
  assert.ok(body.fireballs[1].every >= shortestBeat(600));
  assert.deepEqual(normalizeWater(body).fireballs, body.fireballs);
  setFireball(body, 1, 'height', '');
  assert.equal(body.fireballs[1].height, FIREBALL.height.min);
  assert.match(fireballHint(fireball), /1\.5 s, then gone for 1\.5 s/);
  removeFireball(body, 0);
  assert.equal(body.fireballs.length, 1);
  removeFireball(body, 0);
  assert.ok(!('fireballs' in body));
  while (canAddFireball(body)) addFireball(body);
  assert.equal(body.fireballs.length, MOST_FIREBALLS);
  setWaterKind(body, 'water');
  assert.ok(!('fireballs' in body));
}

// The steam leans downwind, more in a stronger wind, and stays inside the
// bounds the prop is given.
{
  const lean = (wind, downwind) => Math.max(...steamPuffs(3, 0.2, wind, downwind).map(({ x }) => x * downwind));
  assert.ok(lean(1, 1) > lean(0.2, 1) && lean(1, -1) > lean(0.2, -1));
  for (let time = 0; time < 12; time += 0.4)
    for (const { x, y, radius, alpha } of steamPuffs(time, 0.7, 1, 1)) {
      assert.ok(Math.abs(x) + radius <= VENT.drift + 30 && -y + radius <= VENT.rise + 24);
      assert.ok(alpha >= 0 && alpha <= 0.34);
    }
}

// The eye looks the rider's way without jumping as they pass, stays inside the
// bounds the prop is given, and leaves its tyre and pupil out of the glow.
{
  assert.ok(eyeGaze(-400, 200).x < -5 && eyeGaze(400, 200).x > 5 && eyeGaze(0, 300).y > 0);
  assert.ok(Math.abs(eyeGaze(4, 60).x - eyeGaze(-4, 60).x) < 1);
  for (const time of [0, 1.3, 7.9]) {
    const cells = glowing => { const drawn = []; drawWheelEye({ pixelRect: (x, y, width, height, color) => drawn.push({ x, y, color }) }, eyeGaze(300, 100), time, glowing); return drawn; };
    const all = cells(false), bright = cells(true);
    assert.ok(all.every(({ x, y }) => Math.abs(x) <= WHEEL_EYE.flames && y >= WHEEL_EYE.hub - WHEEL_EYE.flames));
    assert.ok(bright.length < all.length && !bright.some(({ color }) => color === '#120a0d' || color === '#16110f'));
  }
}

console.log('Lava tests passed.');
