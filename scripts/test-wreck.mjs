// What a crash does to the bike (js/wreck.js): nothing breaks while the rider
// is on it or from a soft fall, how hard the bike is hit decides what does,
// and a wheel that comes off rolls on by itself.
//
//   node scripts/test-wreck.mjs
import assert from 'node:assert/strict';
import { RADIUS, STEP } from '../js/config.js';
import { createRide, ridePoints, stepRide } from '../js/ride.js';
import { terrainCollisionsAt } from '../js/terrain.js';
import { bodyPose, posedBodyPoint } from '../js/bike-lamps.js';
import { drawnFrameAxles } from '../js/bike-art.js';
import { loosenWheel, stepVehicle } from '../js/vehicle-physics.js';
import { frameAxles, lightsLevel, startWreck, stepWreck } from '../js/wreck.js';
import { blockTrail, polygonBlock, rectangle } from './lib/terrain-fixtures.mjs';

const flat = (extra = {}) => blockTrail([rectangle(-3000, 320, 3000, 620)], { finish: { x: 2900, y: null }, ...extra });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Steps `ride` until it crashes, then `after` steps more; returns every event with its step. */
function rideOn(ride, input, after = 0, limit = 2400) {
  const events = [];
  const step = now => { for (const event of stepRide(ride, now)) events.push({ ...event, step: ride.steps }); };
  while (ride.status === 'running' && ride.steps < limit) step(input(ride));
  for (let index = 0; index < after; index++) step({});
  return events;
}

// A hard landing the rider rides away from costs nothing.
{
  const ride = createRide(flat({ start: { x: 0, y: -60, facing: 1 } }));
  const events = rideOn(ride, () => ({}), 0, 600);
  assert.ok(Math.max(...events.filter(event => event.type === 'land').map(event => event.impact)) > 300, 'the landing is hard');
  assert.equal(ride.status, 'running');
  assert.deepEqual(ride.wreck.lost, {}, 'nothing breaks while the rider is on the bike');
  assert.deepEqual(ride.wreck.damage, { rear: 0, front: 0 });
}

// Tipping over backward at walking pace leaves the bike whole and its lights on.
{
  const ride = createRide(flat());
  rideOn(ride, ({ steps }) => ({ accelerating: steps < 300, leanInput: -1 }), 600);
  assert.equal(ride.status, 'crashed');
  assert.deepEqual(ride.wreck.lost, {}, 'a soft fall breaks nothing');
  assert.equal(lightsLevel(ride), 1, 'and leaves the lights on');
}

const crashedControls = {
  crashed: true, facing: 1, coasting: true, accelerating: false, braking: false,
  leanControl: 0, throttle: 0, brakePressure: 0,
};

// A wheel above the ledge and one below can leave the suspension resting
// right on the boundary between two drawn positions.
{
  const ride = createRide(flat());
  const { vehicle, rear, front } = ride;
  const middle = (rear.x + front.x) / 2;
  for (const p of vehicle.bikePoints) {
    const x = p.x;
    p.x = p.ox = 200 - (p.y - (320 - RADIUS));
    p.y = p.oy = 332 + x - middle;
  }
  ride.trail = blockTrail([rectangle(-1000, 320, 1000, 344)]);
  startWreck(ride, 200, 320, []);
  const offsets = new Set();
  const travel = new Set();
  for (let i = 0; i < 1200; i++) {
    ride.steps++;
    stepVehicle(vehicle, ride.trail, crashedControls);
    stepWreck(ride, []);
    const drawn = drawnFrameAxles(ride);
    if (i >= 600) {
      travel.add(rear.compression);
      offsets.add(posedBodyPoint([0, 0], bodyPose(drawn.rear, drawn.front, 1))[1]);
    }
  }
  assert.ok(rear.y < 320 && front.y > 344, 'bike still hangs across the ledge');
  assert.ok(travel.size > 1, 'the simulated suspension keeps moving');
  assert.equal(offsets.size, 1, 'settled frame does not flicker between positions');
}

// The same inverted bike can have its frame embedded in solid ground or
// hanging below a thin shelf. Only the first needs lifting out.
for (const shelf of [false, true]) {
  const ride = createRide(flat());
  const { vehicle, rear, front } = ride;
  const axleY = 320 - RADIUS;
  const middle = (rear.x + front.x) / 2;
  for (const p of vehicle.bikePoints) {
    p.x = 2 * middle - p.x;
    p.y = 2 * axleY - p.y;
    p.ox = p.x - 1;
    p.oy = p.y;
  }
  if (shelf) ride.trail = blockTrail([rectangle(-3000, 320, 3000, 324)]);
  startWreck(ride, middle, 320, []);
  for (let i = 0; i < 240; i++) {
    const rearY = rear.y, frontY = front.y;
    stepVehicle(vehicle, ride.trail, crashedControls);
    stepWreck(ride, []);
    assert.ok(Math.max(rearY - rear.y, frontY - front.y) < .8, 'no visible jump between steps');
    if (i === 0 && !shelf)
      assert.ok(Math.max(rearY - rear.y, frontY - front.y) < .25, 'the suspension takes the initial push');
    assert.ok([rear, front].every(wheel => (wheel.oy - wheel.y) / STEP < 100), 'no upward launch');
  }
  assert.deepEqual(ride.wreck.damage, { rear: 0, front: 0 });
  assert.equal(vehicle.framePassThrough, shelf);
  for (const wheel of [rear, front]) {
    if (shelf) assert.ok(Math.abs(wheel.y - axleY) < 1, 'tyre rolls on the shelf');
    else assert.ok(wheel.y + RADIUS < 315, 'tyre is clear of the ground');
  }
  for (const mount of [vehicle.chassis.rearMount, vehicle.chassis.frontMount]) {
    if (shelf) assert.ok(mount.y > 324, 'frame stays under the shelf');
    else assert.ok(mount.y + mount.radius <= 320, 'frame rests above solid ground');
  }
}

// A settled crash keeps its clock but no longer creeps. A fresh impulse
// must wake it, even if the rider is still asleep.
{
  const ride = createRide(flat({ spikes: [{ x: 400, y: 305, radius: 18 }] }));
  rideOn(ride, () => ({ accelerating: true }), 2400);
  assert.ok(ride.wreck.asleep);
  const positions = () => ridePoints(ride).map(p => [p.x, p.y, p.px, p.py]);
  const rest = positions(), steps = ride.steps;
  assert.ok(rest.every(([x, y, px, py]) => x === px && y === py));
  for (let step = 0; step < 120; step++) assert.deepEqual(stepRide(ride, {}), []);
  assert.deepEqual(positions(), rest);
  assert.equal(ride.steps, steps + 120);
  ride.front.oy += 2;
  stepRide(ride, {});
  assert.ok(!ride.wreck.asleep);
  assert.notDeepEqual(positions(), rest);
}

// What hits the rider doesn't hurt the bike: a beam takes the rider by the
// head at full speed.
{
  const ride = createRide(blockTrail([rectangle(0, 320, 3000, 620), rectangle(1200, 100, 1400, 270)], { finish: { x: 2900, y: null } }));
  rideOn(ride, () => ({ accelerating: true }));
  assert.equal(ride.crashCause, 'head');
  assert.deepEqual(ride.wreck.damage, { rear: 0, front: 0 }, 'a hit on the head leaves the bike whole');
}

// A spike hurts the bike at the end that runs into it, and only there; one
// that catches just the rider doesn't.
{
  for (const facing of [1, -1]) {
    const ride = createRide(flat({ start: { x: 0, y: null, facing }, spikes: [{ x: facing * 1500, y: 305, radius: 18, spin: 0 }] }));
    const events = rideOn(ride, () => ({ facing, accelerating: true }));
    const [ahead, behind] = facing > 0 ? ['front', 'rear'] : ['rear', 'front'];
    assert.equal(ride.crashCause, 'spike');
    assert.ok(ride.wreck.lost[ahead], `facing ${facing}: the leading wheel comes off`);
    assert.ok(!ride.wreck.lost[behind], `facing ${facing}: the other stays on`);
    assert.deepEqual(events.filter(event => event.type === 'breakoff').map(event => event.part), ['frontTrim', 'wheel', 'lamp']);
  }
  const ride = createRide(flat({ spikes: [{ x: 1500, y: 268, radius: 10, spin: 0 }] }));
  rideOn(ride, () => ({ accelerating: true }));
  assert.equal(ride.crashCause, 'spike');
  assert.deepEqual(ride.wreck.damage, { rear: 0, front: 0 }, 'a spike in the rider leaves the bike whole');
}

// Rotate the whole crash half a turn: the pieces should leave in the
// opposite direction, and a back-spinning wheel should keep its spin.
{
  const release = (direction, spin) => {
    const ride = createRide(flat());
    const { x, y } = ride.vehicle.chassis.top;
    for (const p of ride.vehicle.bikePoints) {
      p.x = x + (p.x - x) * direction;
      p.y = y + (p.y - y) * direction;
      p.ox = p.x + (p.y - y) * spin * STEP;
      p.oy = p.y - (p.x - x) * spin * STEP;
    }
    ride.front.angularVelocity = -15;
    ride.wreck.recent.push({ end: 'front', speed: 500, step: 0 });
    startWreck(ride, 0, 0, []);
    assert.equal(ride.front.angularVelocity, -15);
    return [ride.front, ...ride.wreck.parts];
  };
  const upright = release(1, 0), inverted = release(-1, 0);
  for (const [index, p] of upright.entries()) {
    const q = inverted[index];
    assert.ok(Math.abs(p.x - p.ox + q.x - q.ox) < 1e-8);
    assert.ok(Math.abs(p.y - p.oy + q.y - q.oy) < 1e-8);
  }
  const [, trim] = release(1, 4);
  assert.ok(trim.y - trim.oy > upright[1].y - upright[1].oy, 'forward rotation carries the fender down');
  assert.ok(Math.abs(trim.angularVelocity - upright[1].angularVelocity - 4) < 1e-8);
}

// Broken trim rocks to rest parallel to the hillside.
{
  const slope = .25;
  const ride = createRide(blockTrail([polygonBlock([[-400, 220], [1200, 620], [1200, 900], [-400, 900]])]));
  ride.wreck.recent.push({ end: 'front', speed: 300, step: 0 });
  startWreck(ride, 0, 0, []);
  const [part] = ride.wreck.parts;
  part.x = part.ox = 0;
  part.y = part.oy = 300;
  for (let step = 0; step < 600; step++) stepWreck(ride, []);
  assert.equal(part.angularVelocity, 0);
  assert.ok(Math.abs(Math.tan(part.spin) - slope) < .02, 'trim follows the slope');
}

// A wheel that comes off rolls away from the frame and stays on the ground,
// the frame comes to rest without it, and the trim lies still.
{
  const run = () => {
    const ride = createRide(flat({ spikes: [{ x: 1500, y: 305, radius: 18, spin: 0 }] }));
    rideOn(ride, () => ({ accelerating: true }));
    const joints = ride.vehicle.constraints.length;
    const lights = [lightsLevel(ride), lightsLevel(ride, true)];
    for (let step = 0; step < 1500; step++) {
      stepRide(ride, {});
      const points = [...ride.vehicle.bikePoints, ...ride.wreck.parts];
      assert.ok(points.every(point => Number.isFinite(point.x + point.y)), 'everything stays finite');
    }
    return { ride, joints, lights };
  };
  const { ride, joints, lights } = run();
  const { front, vehicle, wreck } = ride;
  assert.equal(joints, 8, 'nothing joins the loose wheel to the frame');
  const axles = frameAxles(ride);
  assert.ok(distance(front, axles.front) > 100, 'the wheel rolls away from where it sat');
  assert.ok(terrainCollisionsAt(ride.trail, front.x, front.y, RADIUS).every(contact => contact.penetration < 1), 'and stays on the ground');
  assert.ok(vehicle.chassisPoints.every(point => Math.hypot(point.x - point.ox, point.y - point.oy) / STEP < 20), 'the frame comes to rest');
  for (const part of wreck.parts) {
    assert.equal(part.x, part.px, `the ${part.kind} comes to rest`);
    assert.ok(terrainCollisionsAt(ride.trail, part.x, part.y, part.radius).every(contact => contact.penetration < 1), `the ${part.kind} rests on the ground`);
  }
  assert.ok(lights[0] > 0, 'the lights flicker before they go out');
  assert.equal(lights[1], 0, 'but just go out with reduced motion');
  assert.equal(lightsLevel(ride), 0, 'and stay out');
  assert.deepEqual(run().ride.wreck, wreck, 'the same crash breaks the bike the same way');
}

// What comes off over water splashes in and sinks slowly to the bottom, where
// it lies still.
{
  const ride = createRide(flat({ spikes: [{ x: 1500, y: 305, radius: 18, spin: 0 }] }));
  rideOn(ride, () => ({ accelerating: true }));
  assert.ok(ride.wreck.parts.length, 'the spike breaks something off');
  // Moves the parts over a lake of their own, high above the ground.
  ride.water = [{ x: -3000, y: -400, width: 6000, depth: 720 }];
  for (const part of ride.wreck.parts) {
    const { x, y } = part;
    part.y = part.py = -500;
    part.ox = x;
    part.oy = -500 - Math.abs(y - part.oy);
  }
  let splashed = false;
  const fastest = new Map();
  for (let step = 0; step < 3600; step++) {
    if (stepRide(ride, {}).some(event => event.type === 'splash' && !event.rider)) splashed = true;
    for (const part of ride.wreck.parts)
      if (part.y > -200) fastest.set(part, Math.max(fastest.get(part) ?? 0, (part.y - part.oy) / STEP));
  }
  assert.ok(splashed, 'the parts splash in');
  for (const part of ride.wreck.parts) {
    assert.ok(fastest.get(part) < 100, `the ${part.kind} sinks slowly`);
    assert.equal(part.y, part.py, `the ${part.kind} comes to rest on the bottom`);
  }
}

// A whole bike lying under water keeps its lights for a moment, then drowns.
{
  const ride = createRide(flat());
  rideOn(ride, ({ steps }) => ({ accelerating: steps < 300, leanInput: -1 }), 600);
  ride.water = [{ x: -3000, y: 100, width: 6000, depth: 220 }];
  const wait = seconds => { for (let step = 0; step < seconds / STEP; step++) stepRide(ride, {}); };
  wait(1.5);
  assert.equal(lightsLevel(ride), 1, 'the lights shine on under water at first');
  ride.water[0].y = 310;
  wait(.5);
  ride.water[0].y = 100;
  wait(1.5);
  assert.equal(ride.wreck.diedAt, null, 'separate dips do not drown the engine');
  wait(2);
  assert.equal(lightsLevel(ride), 0, 'and then go out');
  assert.deepEqual(ride.wreck.lost, {}, 'with nothing broken');
}

// One on its back in a puddle doesn't.
{
  const ride = createRide(flat());
  rideOn(ride, ({ steps }) => ({ accelerating: steps < 300, leanInput: -1 }), 600);
  ride.water = [{ x: -3000, y: 308, width: 6000, depth: 12 }];
  for (let step = 0; step < 600; step++) stepRide(ride, {});
  assert.equal(lightsLevel(ride), 1, 'a puddle leaves the lights on');
}

// A loose wheel floats up, while the bike it came off stays on the bottom.
{
  const ride = createRide(flat({ spikes: [{ x: 1500, y: 305, radius: 18, spin: 0 }] }));
  rideOn(ride, () => ({ accelerating: true }));
  ride.water = [{ x: -3000, y: 100, width: 6000, depth: 220 }];
  for (let step = 0; step < 1200; step++) stepRide(ride, {});
  assert.ok(!ride.wreck.lost.rear);
  assert.ok(Math.abs(ride.front.y - 100) < RADIUS, 'the wheel floats at the surface');
  assert.ok(ride.rear.y > 280, 'the bike stays down');
}

// A loose wheel left standing on a slope rolls down it, and one on the flat
// rolls to a stop.
{
  const height = x => 320 + x * Math.tan(10 * Math.PI / 180);
  const slope = polygonBlock([[-4000, height(-4000)], [6000, height(6000)], [6000, height(6000) + 400], [-4000, height(-4000) + 400]]);
  for (const [trail, speed] of [[blockTrail([slope], { start: { x: 0, y: null, facing: 1 }, finish: { x: 5900, y: null } }), 0], [flat(), 60]]) {
    const ride = createRide(trail);
    rideOn(ride, ({ steps }) => ({ accelerating: steps < 300, leanInput: -1 }));
    assert.equal(ride.status, 'crashed');
    const { front: wheel, vehicle, wreck } = ride;
    wreck.lost.front = true;
    loosenWheel(vehicle, wheel);
    // Clear of the bike and the rider.
    wheel.x = 2000;
    wheel.y = (speed ? 320 : height(2000)) - RADIUS * 1.02;
    wheel.ox = wheel.x - speed * STEP;
    wheel.oy = wheel.y;
    for (let step = 0; step < 720; step++) stepRide(ride, {});
    const pace = Math.hypot(wheel.x - wheel.ox, wheel.y - wheel.oy) / STEP;
    if (speed) assert.ok(wheel.x > 2050 && pace < 1, 'the wheel rolls to a stop on the flat');
    else assert.ok(wheel.x > 2200 && pace > 100, 'the wheel rolls down the slope, faster and faster');
  }
}

// A loose wheel dropped on the flat bounces, lower each time, and settles.
{
  const ride = createRide(flat());
  rideOn(ride, ({ steps }) => ({ accelerating: steps < 300, leanInput: -1 }));
  const { front: wheel, vehicle, wreck } = ride;
  wreck.lost.front = true;
  loosenWheel(vehicle, wheel);
  wheel.x = wheel.ox = 2000;
  wheel.y = wheel.oy = 320 - RADIUS - 150;
  const peaks = [], thuds = [];
  let before = 150, rising = false;
  for (let step = 0; step < 600; step++) {
    for (const event of stepRide(ride, {})) if (event.type === 'wheelBounce') thuds.push(event.speed);
    const height = 320 - RADIUS - wheel.y;
    if (rising && height < before && before > 1) peaks.push(before);
    rising = height > before;
    before = height;
  }
  assert.ok(peaks.length >= 2 && peaks[0] > 30 && peaks[0] < 75, 'the wheel bounces, to well below where it fell from');
  assert.ok(peaks.every((peak, index) => !index || peak < peaks[index - 1] / 2), 'lower each time');
  assert.ok(thuds.length >= 2 && thuds.length <= 5, 'it thuds once a bounce, and not as it rolls');
  assert.ok(thuds.every((speed, index) => !index || speed < thuds[index - 1]), 'softer each time');
  assert.ok(Math.abs(wheel.y - wheel.oy) / STEP < 1 && Math.abs(before) < 1, 'and settles on the ground');
}

// The frame is drawn by its wheels until one comes off, and then by itself in
// the same place, so it doesn't jump.
{
  const ride = createRide(flat());
  for (let step = 0; step < 240; step++) stepRide(ride, {});
  const { rear, front } = ride;
  assert.deepEqual(Object.values(frameAxles(ride)), [rear, front]);
  const bare = frameAxles({ ...ride, wreck: { ...ride.wreck, lost: { rear: true, front: true } } });
  for (const [axle, wheel] of [[bare.rear, rear], [bare.front, front]]) {
    assert.ok(Math.abs(axle.x - wheel.x) < 6, 'the axle is under its mount');
    assert.ok(Math.abs(axle.y - wheel.y - wheel.compression) < 2, 'at the height the resting spring holds it');
  }
}

console.log('Wreck tests passed.');
