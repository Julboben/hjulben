// @ts-check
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
// The hips trail a quick lean back, but not small balance corrections.
const LEAN_LAG_SECONDS = 0.125, LEAN_SWAY_THRESHOLD = 0.4;
// The suspension sits near five at rest. Another ten units uses the full
// landing pose, with the last pixel of knee bend reserved for hard impacts.
const SAG = 5, LANDING_TRAVEL = 10;
// Only a deep compression should carry the hips forward on its own.
const BRACE_SWAY = 0.5;
// Ease the elbows through brief changes in wheel contact before pixel rounding.
const BRACE_EASE_SECONDS = 0.1;
// Cross the half-pixel mark by a tenth of a pixel before changing the
// drawn bend. This leaves a gap between engaging and releasing the brace.
const BRACE_DEADBAND = 1.2;
const compressionAt = (drop) => clamp((drop - SAG) / LANDING_TRAVEL, 0, 1);

/**
 * How far the seated rider's hips sink, in world units, rising where
 * negative: with heavy landings past sag, `absorb`, the follow-through, and
 * lifted in the air, within RIDER_FLEX. It is not on the art grid:
 * riderSeatedPose snaps it, and stepRiderFlex steps it a pixel at a time.
 */
export function riderFlex({ drop = 0, airborne = false, absorb = 0 }) {
  const landing = compressionAt(drop) * 4;
  return clamp(landing + absorb - (airborne ? 4 : 0), RIDER_FLEX[0], RIDER_FLEX[1]);
}

function pixelMotion(level) {
  return { level, held: Infinity, direction: 0 };
}

// Each offset advances one art pixel per step and waits before reversing.
function stepPixel(axis, target, dt, deadband) {
  axis.held += dt;
  const direction = Math.sign(target - axis.level);
  const wait = direction === -axis.direction ? FLEX_REVERSE_SECONDS : FLEX_PIXEL_SECONDS;
  if (Math.abs(target - axis.level) > deadband && axis.held >= wait) {
    axis.level += direction * 2;
    axis.direction = direction;
    axis.held = 0;
  }
}

/** Start at the current suspension `drop` and visual `lean` so a rewind has no trailing motion. */
export function createRiderFlex(drop, lean = 0) {
  const level = Math.round(riderFlex({ drop }) / 2) * 2;
  return {
    drop, y: 0, v: 0, time: 0, air: 0, ...pixelMotion(level),
    lean, sway: pixelMotion(0), brace: { ...pixelMotion(0), eased: 0 },
  };
}

/** Whether the drawn rider has been in the air long enough to rise off the seat. */
export const riderFlexAirborne = (flex) => flex.air >= AIR_LIFT_SECONDS;

/**
 * Steps `flex` by `dt` seconds with the suspension at `drop` and the wheels
 * `airborne`. `lean` is the drawn lean the hips follow. The spring steps
 * at the physics rate and is kicked by suspension travel since the last
 * call. Turning `follow` off omits the spring and extra limb motion for
 * reduced motion. `flex.level` is the hips' drawn sink, `sway.level` their
 * forward shift and `brace.level` the elbow bend after easing and snapping.
 */
export function stepRiderFlex(flex, { drop, airborne, lean = 0 }, dt, follow = true) {
  if (dt <= 0) return;
  if (follow) flex.v += ABSORB_KICK * (drop - flex.drop);
  else flex.v = flex.y = 0;
  flex.drop = drop;
  // A long frame, such as after the tab was hidden, steps a few times at most.
  flex.time = Math.min(flex.time + dt, 6 * STEP);
  for (; flex.time >= STEP; flex.time -= STEP) {
    flex.v -= (ABSORB_STIFFNESS * flex.y + ABSORB_DAMPING * flex.v) * STEP;
    flex.y += flex.v * STEP;
  }
  flex.air = airborne ? flex.air + dt : 0;
  const flying = riderFlexAirborne(flex);
  // Fold the extra knee bend into the sink before snapping. The spring
  // supplies the rebound in proportion to the travel on impact.
  const compression = follow ? compressionAt(drop) : 0;
  const target = riderFlex({ drop, airborne: flying, absorb: flex.y + compression * 2 });
  stepPixel(flex, target, dt, FLEX_DEADBAND);
  flex.lean = follow ? lean + (flex.lean - lean) * Math.exp(-dt / LEAN_LAG_SECONDS) : lean;
  // The jersey already ends at the back of the trousers. A rearward
  // offset would draw the leg's square cap outside the hem.
  const forward = flex.lean - lean > LEAN_SWAY_THRESHOLD || compression > BRACE_SWAY;
  if (follow) stepPixel(flex.sway, forward ? 2 : 0, dt, 0);
  else flex.sway.level = 0;
  const { brace } = flex;
  if (follow) {
    const bend = Math.max(flying ? 2 : 0, Math.round(compression * 3));
    brace.eased = bend + (brace.eased - bend) * Math.exp(-dt / BRACE_EASE_SECONDS);
    stepPixel(brace, brace.eased, dt, BRACE_DEADBAND);
  } else {
    brace.eased = brace.level = 0;
  }
}
