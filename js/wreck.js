// @ts-check
// What a crash does to the bike. How hard the bike itself is hit decides it,
// never what happens to the rider, and nothing breaks before the rider is off:
// knocks can shake the trim loose, but only a single hard blow tears off
// a wheel, which rolls on by itself and takes the engine and the lights
// with it. Water breaks nothing, but a bike left lying in it drowns.
//
// All of it is part of the ride and stepped with it, so a ghost's bike breaks
// as it did and a rewind puts it together again. A run is over by the time
// anything breaks, so no result depends on it.
import { GRAVITY, RADIUS, STEP, clamp } from "./config.js";
import { atan2, cos, hypot, sin } from "./det-math.js";
import { FRAME_REACH, distanceToSegment } from "./finish.js";
import { angularVelocity, collideFreePoint, deepestFrameContact, loosenWheel } from "./vehicle-physics.js";
import { applyWater, waterAt } from "./water.js";

/** @typedef {import('./types.js').Ride} Ride */
/** @typedef {import('./types.js').RideEvent} RideEvent */
/** @typedef {import('./types.js').Wreck} Wreck */
/** @typedef {import('./types.js').BikePart} BikePart */
/** @typedef {'rear' | 'front'} End */

// Speeds into the surface, in units/s. Only the excess over HIT_FLOOR
// adds to trim damage. A wheel pressing against a wall for several steps
// must not count as a harder impact than hitting it once.
const HIT_FLOOR = 130;
const TRIM_STRENGTH = 100;
const WHEEL_BREAK_SPEED = 430;
// The frame takes the edge off a hit before it reaches the nearest end.
const FRAME_SHARE = 0.75;
// The bike often lands just before the rider's head does, so the hits of the
// last tenth of a second of riding count once the rider is off.
const RECENT_STEPS = Math.round(0.1 / STEP);
// How softly the frame may touch the ground without a spark.
const SCRAPE_SPEED = 90;
// How softly a loose wheel may touch the ground without a thud: about where
// its tyre stops bouncing.
const THUD_SPEED = 40;

// Where each part sits on the bike, in units ahead of its middle and above its
// axles, how it is thrown off, ahead and up in units/s, and how fast it turns.
const PART_PLACES = {
  frontTrim: { ahead: 34, above: 18, throwAhead: 70, throwUp: 105, turn: 11 },
  rearTrim: { ahead: -28, above: 18, throwAhead: -80, throwUp: 85, turn: -9 },
  lamp: { ahead: 19, above: 21, throwAhead: 110, throwUp: 130, turn: 11 },
};
const PART_RADIUS = 3;
const PART_SURFACE = { bounce: 0.38, friction: 0.05, grip: 0.5 };
// Light and flat, the parts sink slower than the bike does, and turn slowly
// as they go. They settle at the surface as something a little bigger than
// what touches the ground.
const PART_WATER = { buoyancy: 0.6, drag: 2, quadratic: 0.006, spin: 2.5 };
const PART_WATER_RADIUS = 6;
// A part this slow on the ground rocks flat, and sleeps once it has been all
// but still for a while.
const PART_ROCK_SPEED = 60;
const PART_STILL_SPEED = 8;
const PART_SLEEP_STEPS = 40;
const WRECK_SLEEP_STEPS = Math.round(.5 / STEP);

// How long the engine and the lights last under water, long enough for the
// lights to be seen going down with the bike.
const DROWN_STEPS = Math.round(2 / STEP);

// Dying lights stutter before they give up: [until this many seconds, how bright].
const DYING_LIGHTS = [
  [0.1, 1], [0.17, 0.1], [0.32, 0.85], [0.42, 0], [0.52, 0.6], [0.66, 0], [0.74, 0.4], [0.8, 0.12],
];

/** @returns {Wreck} a whole bike */
export function createWreck() {
  return {
    damage: { rear: 0, front: 0 }, lost: {}, parts: [], recent: [],
    underWater: 0, diedAt: null, still: 0, asleep: false,
  };
}

// Only skip the whole solver when nothing can come back and hit the bike.
// Use actual travel as well as velocity: contact corrections can move a
// point without changing its velocity. Water can keep a still wheel afloat.
/** @param {Ride} ride */
export function wreckSleeping(ride) {
  const { wreck, ragdoll, vehicle, rear, front } = ride;
  if (ride.water.length ||
      Math.abs(rear.angularVelocity) > .1 || Math.abs(front.angularVelocity) > .1 ||
      vehicle.bikePoints.some(p =>
        Math.abs(p.x - p.px) > .01 || Math.abs(p.y - p.py) > .01 ||
        Math.abs(p.x - p.ox) > .01 || Math.abs(p.y - p.oy) > .01)) {
    wreck.still = 0;
    wreck.asleep = false;
    return false;
  }
  if (wreck.still < WRECK_SLEEP_STEPS) wreck.still++;
  if (wreck.still < WRECK_SLEEP_STEPS) return false;
  if (!ragdoll.asleep || (ragdoll.helmet && !ragdoll.helmet.asleep) ||
      wreck.parts.some(part => part.still <= PART_SLEEP_STEPS)) {
    wreck.asleep = false;
    return false;
  }
  if (wreck.asleep) return true;
  wreck.asleep = true;
  const points = [...vehicle.bikePoints, ...ragdoll.list, ...wreck.parts];
  if (ragdoll.helmet) points.push(ragdoll.helmet);
  for (const p of points) {
    p.ox = p.px = p.x;
    p.oy = p.py = p.y;
  }
  for (const part of wreck.parts) part.angularVelocity = 0;
  for (const wheel of [rear, front]) {
    wheel.angularVelocity = 0;
    wheel.pcompression = wheel.compression;
    wheel.impactSpeed = 0;
  }
  vehicle.frameHit = null;
  return true;
}

/** While riding: keeps the last hard hits on the wheels, in case a crash follows. @param {Ride} ride */
export function rememberHits({ wreck, rear, front, steps }) {
  for (const [end, wheel] of /** @type {const} */ ([["rear", rear], ["front", front]]))
    if (wheel.impactSpeed > HIT_FLOOR) wreck.recent.push({ end, speed: wheel.impactSpeed, step: steps });
  while (wreck.recent.length && steps - wreck.recent[0].step > RECENT_STEPS) wreck.recent.shift();
}

/**
 * The rider has just come off: deals the hits that came right before, and a
 * spike's, if it was the bike rather than the rider that ran into it at (x, y).
 * @param {Ride} ride
 * @param {RideEvent[]} events
 */
export function startWreck(ride, x, y, events) {
  const { wreck, rear, front } = ride;
  // The frame didn't collide while riding. Pushing an embedded fork out
  // on the first step would turn the overlap into a second, much harder hit.
  ride.vehicle.framePassThrough = Boolean(deepestFrameContact(ride.vehicle, ride.trail));
  for (const { end, speed } of wreck.recent) hit(ride, end, speed, events);
  wreck.recent = [];
  if (ride.crashCause !== "spike") return;
  const toRear = hypot(x - rear.x, y - rear.y),
    toFront = hypot(x - front.x, y - front.y);
  const touchesBike =
    Math.min(toRear, toFront) < RADIUS + FRAME_REACH ||
    distanceToSegment(x, y, rear.x, rear.y, front.x, front.y) < 1;
  if (!touchesBike) return;
  const end = toRear < toFront ? "rear" : "front";
  hit(ride, end, hypot(ride[end].x - ride[end].ox, ride[end].y - ride[end].oy) / STEP, events);
}

/**
 * One step of the crashed bike, after its physics: breaks off what this step's
 * hits were too much for, tells where a loose wheel bounces, and moves the
 * parts lying about.
 * @param {Ride} ride
 * @param {RideEvent[]} events
 */
export function stepWreck(ride, events) {
  const { wreck, vehicle, trail } = ride;
  for (const end of /** @type {const} */ (["rear", "front"])) {
    const { x, y, impactSpeed: speed } = ride[end];
    if (!wreck.lost[end]) hit(ride, end, speed, events);
    else if (speed > THUD_SPEED) events.push({ type: "wheelBounce", x, y, speed });
  }
  const { frameHit } = vehicle;
  if (frameHit) {
    const { x, y, speed } = frameHit;
    if (speed > SCRAPE_SPEED) events.push({ type: "scrape", x, y, speed });
    const { rearMount, frontMount } = vehicle.chassis;
    const nearRear = hypot(x - rearMount.x, y - rearMount.y) < hypot(x - frontMount.x, y - frontMount.y);
    hit(ride, nearRear ? "rear" : "front", speed * FRAME_SHARE, events);
  }
  for (const part of wreck.parts) stepPart(part, trail, ride.water);
  if (wreck.diedAt !== null) return;
  if (!ride.water.length) {
    wreck.underWater = 0;
    return;
  }
  // Its axles too: on its back in a puddle, only the middle of the frame is wet.
  const { rear, front } = frameAxles(ride);
  const under = [frameMiddle(ride), rear, front].every(({ x, y }) => waterAt(ride.water, x, y));
  wreck.underWater = under ? wreck.underWater + 1 : 0;
  if (wreck.underWater > DROWN_STEPS) wreck.diedAt = ride.steps;
}

/** @param {Ride} ride @param {End} end @param {number} speed @param {RideEvent[]} events */
function hit(ride, end, speed, events) {
  if (speed <= HIT_FLOOR) return;
  const { wreck } = ride;
  const { damage, lost } = wreck;
  damage[end] += speed - HIT_FLOOR;
  const leading = (end === "front") === ride.facing > 0;
  const trim = leading ? "frontTrim" : "rearTrim";
  if (damage[end] > TRIM_STRENGTH && !lost[trim]) breakPart(ride, trim, speed, events);
  if (speed <= WHEEL_BREAK_SPEED || lost[end]) return;
  breakWheel(ride, end, speed, events);
  // The lamp sits on the fork, and goes with it.
  if (leading) breakPart(ride, "lamp", speed, events);
  wreck.diedAt ??= ride.steps;
}

/** @param {Ride} ride @param {BikePart['kind']} kind @param {number} speed @param {RideEvent[]} events */
function breakPart(ride, kind, speed, events) {
  const { facing, wreck } = ride;
  const { rear, front } = frameAxles(ride);
  const { top } = ride.vehicle.chassis;
  const { ahead, above, throwAhead, throwUp, turn } = PART_PLACES[kind];
  const angle = atan2(front.y - rear.y, front.x - rear.x);
  const c = cos(angle),
    s = sin(angle);
  const x = (rear.x + front.x) / 2 + c * ahead * facing + s * above,
    y = (rear.y + front.y) / 2 + s * ahead * facing - c * above;
  const force = clamp(speed / 450, 0.6, 1.4);
  // Each part inherits the frame's velocity where it was attached. The
  // break throws it out from the bike, even when the bike is upside down.
  const spin = angularVelocity(ride.vehicle.chassisPoints);
  const vx = (top.x - top.ox) / STEP - spin * (y - top.y) +
      (c * throwAhead * facing + s * throwUp) * force,
    vy = (top.y - top.oy) / STEP + spin * (x - top.x) +
      (s * throwAhead * facing - c * throwUp) * force;
  wreck.lost[kind] = true;
  wreck.parts.push({
    kind,
    facing,
    x,
    y,
    px: x,
    py: y,
    ox: x - vx * STEP,
    oy: y - vy * STEP,
    radius: PART_RADIUS,
    spin: angle,
    angularVelocity: spin + turn * facing * force,
    grounded: false,
    still: 0,
  });
  events.push({ type: "breakoff", part: kind, x, y, speed });
}

/** @param {Ride} ride @param {End} end @param {number} speed @param {RideEvent[]} events */
function breakWheel(ride, end, speed, events) {
  const wheel = ride[end];
  ride.wreck.lost[end] = true;
  loosenWheel(ride.vehicle, wheel);
  const away = end === "front" ? 1 : -1;
  const force = clamp(speed / 500, 0.7, 1.5);
  // The axle releases the wheel without changing its spin.
  const { rearMount, frontMount } = ride.vehicle.chassis;
  const angle = atan2(frontMount.y - rearMount.y, frontMount.x - rearMount.x);
  const c = cos(angle), s = sin(angle);
  wheel.ox -= (away * 60 * c + 150 * s) * force * STEP;
  wheel.oy -= (away * 60 * s - 150 * c) * force * STEP;
  events.push({ type: "breakoff", part: "wheel", x: wheel.x, y: wheel.y, speed });
}

/** @param {BikePart} part @param {import('./types.js').Trail} trail @param {import('./types.js').Water[]} water */
function stepPart(part, trail, water) {
  part.px = part.x;
  part.py = part.y;
  if (part.still > PART_SLEEP_STEPS) {
    part.angularVelocity = 0;
    return;
  }
  if (water.length) applyWater(part, PART_WATER_RADIUS, water, PART_WATER);
  const vx = part.x - part.ox,
    vy = part.y - part.oy;
  part.ox = part.x;
  part.oy = part.y;
  part.x += vx;
  part.y += vy + GRAVITY * STEP * STEP;
  part.grounded = false;
  const contact = collideFreePoint(trail, part, true, PART_SURFACE);
  if (contact) {
    const slide = (-(part.x - part.ox) * contact.ny + (part.y - part.oy) * contact.nx) / STEP;
    const slope = atan2(contact.nx, -contact.ny);
    const flat = slope + Math.round((part.spin - slope) / Math.PI) * Math.PI;
    part.angularVelocity =
      Math.abs(slide) < PART_ROCK_SPEED ? (flat - part.spin) * 14 : part.angularVelocity * 0.8 + slide * 0.025;
  }
  // Tiny rebounds can skip a contact, especially under water. Count only
  // slow contacts, but reset the count if the part starts moving again.
  if (hypot(part.x - part.ox, part.y - part.oy) / STEP >= PART_STILL_SPEED) part.still = 0;
  else if (contact) part.still++;
  part.spin += part.angularVelocity * STEP;
}

/**
 * The two axles the frame is drawn and lit by. A wheel that has come off no
 * longer says where the frame is, so its axle is worked out from the frame:
 * square below its mount, the spring at rest.
 * @param {Pick<Ride, 'rear' | 'front' | 'vehicle' | 'wreck'>} ride
 */
export function frameAxles({ rear, front, vehicle, wreck }) {
  if (!wreck.lost.rear && !wreck.lost.front) return { rear, front };
  const { rearMount, frontMount, top } = vehicle.chassis;
  const dx = frontMount.x - rearMount.x,
    dy = frontMount.y - rearMount.y;
  const length = hypot(dx, dy) || 1;
  // Away from the top, whichever way up the bike is.
  const side = (top.x - rearMount.x) * -dy + (top.y - rearMount.y) * dx > 0 ? -1 : 1;
  const reach = (side * vehicle.restLength) / length;
  const below = mount => ({ x: mount.x - dy * reach, y: mount.y + dx * reach, compression: 0 });
  return {
    rear: wreck.lost.rear ? below(rearMount) : rear,
    front: wreck.lost.front ? below(frontMount) : front,
  };
}

/**
 * How brightly the bike's lights burn, 0 … 1: in full until it loses a wheel
 * or drowns, then they flicker out, or with `still` (reduced motion) just go out.
 * @param {Pick<Ride, 'steps' | 'wreck'>} ride
 */
export function lightsLevel({ steps, wreck }, still = false) {
  if (wreck.diedAt === null) return 1;
  if (still) return 0;
  const age = (steps - wreck.diedAt) * STEP;
  return DYING_LIGHTS.find(([until]) => age < until)?.[1] ?? 0;
}

/** The middle of the frame, whichever way up it lies: where a dead engine smokes. @param {Ride} ride */
export function frameMiddle({ vehicle }) {
  const { chassisPoints } = vehicle;
  const mean = key => chassisPoints.reduce((sum, point) => sum + point[key], 0) / chassisPoints.length;
  return { x: mean("x"), y: mean("y") };
}
