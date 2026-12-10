// How the seated rider rises and sinks as drawn: off the seat in the air,
// down into the bike on heavy landings, and a follow-through on bumps. The
// drawn body steps by whole art pixels without ever flickering between two,
// and only the hips and legs move far: the head and shoulders keep within an
// art pixel of where their hitbox is (RIDER_PROBES in ride.js). Drawing only:
// nothing here feeds the simulation.
import { STEP, clamp } from "./config.js";

// How far the hips may rise and sink, from flight, landings and the
// follow-through together: two art pixels up, three down. Any higher and the
// legs couldn't reach the pegs when leaning forward.
export const RIDER_FLEX = [-4, 6];
// How far the head and shoulders follow, an art pixel either way, so they
// stay over their hitbox.
export const RIDER_UPPER_FLEX = [-2, 2];

// The follow-through: a damped spring that the suspension kicks down as it
// compresses and up as it extends, so the body dips a moment after the
// wheels and settles back.
const ABSORB_STIFFNESS = 190,
  ABSORB_DAMPING = 22,
  ABSORB_KICK = 10;
// The drawn body moves an art pixel at a time, no more often than
// FLEX_PIXEL_SECONDS, and only once it should be more than a whole art pixel
// from where it is. Turning back the way it came waits FLEX_REVERSE_SECONDS,
// so it can never flicker between two pixels.
const FLEX_PIXEL_SECONDS = 1 / 30,
  FLEX_REVERSE_SECONDS = 0.15,
  FLEX_DEADBAND = 2.2;
// Both wheels off the ground this long before the rider rises off the seat,
// so a bump that bounces the bike for a moment doesn't lift them.
const AIR_LIFT_SECONDS = 0.12;

/**
 * How far the seated rider's hips sink, in world units, rising where
 * negative: with heavy landings past sag, `absorb`, the follow-through, and
 * lifted in the air, within RIDER_FLEX. It is not on the art grid:
 * riderSeatedPose snaps it, and stepRiderFlex steps it a pixel at a time.
 */
export function riderFlex({ drop = 0, airborne = false, absorb = 0 }) {
  const landing = clamp((drop - 5) / 10, 0, 1) * 4;
  return clamp(landing + absorb - (airborne ? 4 : 0), RIDER_FLEX[0], RIDER_FLEX[1]);
}

/** A drawn rider's rise and sink, starting at rest with the suspension at `drop`. */
export function createRiderFlex(drop) {
  const level = Math.round(riderFlex({ drop }) / 2) * 2;
  return { drop, y: 0, v: 0, time: 0, air: 0, level, held: Infinity, direction: 0 };
}

/** Whether the drawn rider has been in the air long enough to rise off the seat. */
export const riderFlexAirborne = (flex) => flex.air >= AIR_LIFT_SECONDS;

/**
 * Steps `flex` by `dt` seconds with the suspension at `drop` and the wheels
 * `airborne`. The spring steps at the physics rate and is kicked by the
 * suspension's travel since the last call, so it moves the same at any frame
 * rate; `follow` false leaves it out, for reduced motion. `flex.level` is
 * then the hips' drawn sink, a whole number of art pixels.
 */
export function stepRiderFlex(flex, { drop, airborne }, dt, follow = true) {
  if (dt <= 0) return;
  if (follow) flex.v += ABSORB_KICK * (drop - flex.drop);
  flex.drop = drop;
  // A long frame, such as after the tab was hidden, steps a few times at most.
  flex.time = Math.min(flex.time + dt, 6 * STEP);
  for (; flex.time >= STEP; flex.time -= STEP) {
    flex.v -= (ABSORB_STIFFNESS * flex.y + ABSORB_DAMPING * flex.v) * STEP;
    flex.y += flex.v * STEP;
  }
  flex.air = airborne ? flex.air + dt : 0;
  const target = riderFlex({ drop, airborne: riderFlexAirborne(flex), absorb: flex.y });
  flex.held += dt;
  const direction = Math.sign(target - flex.level);
  const wait = direction === -flex.direction ? FLEX_REVERSE_SECONDS : FLEX_PIXEL_SECONDS;
  if (Math.abs(target - flex.level) > FLEX_DEADBAND && flex.held >= wait) {
    flex.level += direction * 2;
    flex.direction = direction;
    flex.held = 0;
  }
}
