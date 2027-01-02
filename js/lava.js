// @ts-check
// What lava does to a rider: any touch of it ends the run, however shallow,
// and so does a touch of what it pours, falling or running along the ground.
// If it glows, it kills. Lava is a body of water of another kind (see
// water.js), so it fills the open air in its rectangle, may pour and may rise,
// and it may throw fireballs (see fireballs.js), which kill like the rest.
//
// This is part of the simulation: plain arithmetic only, so rides and replays
// stay deterministic. Only how loud it sounds, at the end, is not.
import { RADIUS, clamp } from "./config.js";
import { FRAME_REACH, distanceToSegment } from "./finish.js";
import { fireballBeat, fireballLift } from "./fireballs.js";
import { LAVA_STREAM_DEPTH } from "./lava-art.js";
import { terrainGeometry } from "./terrain.js";
import { terrainSolidAt } from "./terrain-runtime.js";
import { isLava, risenBy } from "./water.js";
import { hypot } from "./det-math.js";
import { inWaterfall, waterStreams, waterfalls } from "./waterfall.js";

// How far into the lava a wheel or the rider may go before it counts: a
// pixel's graze that nobody would see as a touch.
const GRAZE = 2;
/** The ball of a fireball; the flames behind it do no harm. */
export const FIREBALL_RADIUS = 17;

/**
 * Where the player touches lava, or null. Lava lies level, so the lowest part
 * of the wheels and the rider's own hitboxes meet it first, and the frame
 * between them needs no check. A fireball can come up under the frame.
 * @param {import('./types.js').Ride} ride
 * @param {{ rear: { x: number, y: number }, front: { x: number, y: number }, probes: Array<{ x: number, y: number, radius: number }> }} player
 */
export function touchedLava(ride, { rear, front, probes }) {
  const bodies = ride.water.filter(isLava);
  if (!bodies.length) return null;
  for (const body of bodies)
    for (const ball of flyingFireballs(body, ride.waterSteps)) {
      const touch = touchesFireball(ball, rear, front, probes);
      if (touch) return touch;
    }
  const compiled = terrainGeometry(ride.trail);
  const parts = [{ ...pick(rear), radius: RADIUS }, { ...pick(front), radius: RADIUS }, ...probes];
  for (const part of parts)
    for (const body of bodies) {
      const touch = touchesPool(compiled, body, part);
      if (touch) return touch;
    }
  if (!bodies.some((body) => body.spill || body.pourLeft || body.pourRight)) return null;
  const falls = waterfalls(compiled, ride.water).filter((fall) => isLava(fall.body));
  const streams = waterStreams(compiled, ride.water).filter((stream) => isLava(stream.body));
  for (const part of parts) {
    const touch = touchesFall(falls, part) ?? touchesStream(streams, part);
    if (touch) return touch;
  }
  return null;
}

const pick = ({ x, y }) => ({ x, y });

/**
 * The fireballs a body has in the air `steps` physics steps into a run. Each is
 * thrown from the level the lava was at then, and is gone once it is back
 * under the level it is at now.
 * @param {import('./types.js').Water} body
 * @param {number} steps
 */
export function flyingFireballs(body, steps) {
  const flying = [];
  for (const fireball of body.fireballs ?? []) {
    const { age } = fireballBeat(fireball, steps);
    if (age === null) continue;
    const { lift, speed } = fireballLift(fireball, age);
    const rest = body.rest?.y ?? body.y;
    const y = rest - risenBy(body, steps - age) - lift;
    if (lift >= 0 && y <= rest - risenBy(body, steps)) flying.push({ x: fireballX(body, fireball), y, speed, age });
  }
  return flying;
}

export const fireballX = (body, { position }) => body.x + (body.width * position) / 100;

/** Where the player touches a fireball, or null. */
function touchesFireball({ x, y }, rear, front, probes) {
  const ball = FIREBALL_RADIUS - GRAZE;
  const parts = [{ ...pick(rear), radius: RADIUS }, { ...pick(front), radius: RADIUS }, ...probes];
  if (parts.some((part) => hypot(part.x - x, part.y - y) < ball + part.radius) || distanceToSegment(x, y, rear.x, rear.y, front.x, front.y) < ball + FRAME_REACH)
    return { x, y };
  return null;
}

/**
 * The fireballs leaving the lava or falling back into it in this step of a ride.
 * @param {import('./types.js').Ride} ride
 */
export function fireballEvents(ride) {
  /** @type {import('./types.js').RideEvent[]} */
  const events = [];
  const steps = ride.waterSteps;
  for (const body of ride.water) {
    if (!body.fireballs) continue;
    const before = flyingFireballs(body, steps - 1);
    const now = flyingFireballs(body, steps);
    for (const { x, age } of now) if (age === 0) events.push({ type: "fireball", end: "up", x, y: body.y });
    for (const { x, age } of before)
      if (!now.some((ball) => ball.x === x && ball.age === age + 1)) events.push({ type: "fireball", end: "down", x, y: body.y });
  }
  return events;
}

/** Where a disc dips into a pool, or null, with no rock between the two. */
function touchesPool(compiled, body, { x, y, radius }) {
  const nearX = Math.max(body.x, Math.min(x, body.x + body.width));
  const across = Math.abs(x - nearX);
  if (across >= radius) return null;
  const reach = Math.sqrt(radius * radius - across * across);
  if (y + reach <= body.y + GRAZE || y - reach >= body.y + body.depth) return null;
  const nearY = Math.max(body.y + GRAZE, Math.min(y, body.y + body.depth));
  return compiled && terrainSolidAt(compiled, nearX, nearY) ? null : { x: nearX, y: nearY };
}

/** Where a disc is in falling lava, or null, tried at its middle and round its rim. */
function touchesFall(falls, { x, y, radius }) {
  if (!falls.length) return null;
  const rim = radius - GRAZE, slant = rim * Math.SQRT1_2;
  for (const [dx, dy] of [[0, 0], [rim, 0], [-rim, 0], [0, rim], [0, -rim], [slant, slant], [-slant, slant], [slant, -slant], [-slant, -slant]])
    if (inWaterfall(falls, x + dx, y + dy)) return { x: x + dx, y: y + dy };
  return null;
}

/** Where a disc stands in a stream of lava, or null. */
function touchesStream(streams, { x, y, radius }) {
  for (const { left, right, ground, level, thins } of streams) {
    if (x < left || x >= right) continue;
    const index = Math.floor((x - left) / ((right - left) / ground.length));
    const bed = ground[index];
    const end = Math.min(thins.left ? index : Infinity, thins.right ? ground.length - 1 - index : Infinity);
    // It runs out to nothing at an end, which is no deeper than a graze.
    const top = level ?? bed - (end < 6 ? GRAZE : LAVA_STREAM_DEPTH);
    if (y + radius > top + GRAZE && y < bed) return { x, y: top };
  }
  return null;
}

const EARSHOT = 600;

/** How near a spot is to a listener, 0 out of earshot … 1, as loud as it sounds. */
export const lavaNearness = (spot, { x, y }) => Math.max(0, 1 - Math.hypot(x - spot.x, y - spot.y) / EARSHOT) ** 2;

/** How loud lava sounds at (`x`, `y`), 0 … 1: by the nearest of it, whether it lies or falls. */
export function lavaLevel(ride, x, y) {
  let nearest = EARSHOT;
  const near = (left, right, top, bottom) => {
    nearest = Math.min(nearest, Math.hypot(x - clamp(x, left, right), y - clamp(y, top, bottom)));
  };
  for (const body of ride.water) if (isLava(body)) near(body.x, body.x + body.width, body.y, body.y + body.depth);
  for (const { body, left, right, top, bottom } of waterfalls(terrainGeometry(ride.trail), ride.water))
    if (isLava(body)) near(left, right, top, bottom);
  return (1 - nearest / EARSHOT) ** 2;
}
