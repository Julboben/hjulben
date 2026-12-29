// @ts-check
// The bike's headlight and tail light. Each bike model lists its lamps as
// pixel art on the frame: drawn facing right with the rear axle at (-half, 0)
// and the front axle at (half, 0), -y up, on the 2-unit art grid. Lamps sit on
// the sprung body, so they pitch and drop with the suspension.
//
// bike-art.js draws the lamps, and lighting.js shines the headlight and tail
// light from their lens pixels, so the glow always lands on the lamp. A new
// bike model only needs an entry in BIKE_LAMPS (test-cosmetics checks that
// every model has one).
//
// `x, y` are the top left of the lamp's rows (pieces on the body snap to the
// art grid when drawn); `rows` is pixel art: K housing, G / L / D the bike's
// paint (base, light, dark), h headlight lens, t tail-light lens, T its hot
// spot, which turns white-hot under hard braking.

import { WHEELBASE, clamp } from "./config.js";
import { atan2, cos, hypot, sin } from "./det-math.js";
import { RIDER_UPPER_FLEX, riderFlex } from "./rider-flex.js";

export const BIKE_LAMPS = {
  // A motocross number plate on the forks with a small lamp low in it, and
  // the brake light at the tip of the rear fender.
  elasto: {
    head: {
      x: 16,
      y: -26,
      rows: [
        "LL ",
        "GGK",
        "GKh",
        "GKh",
        "DD ",
      ],
    },
    tail: { x: -36, y: -26, rows: ["T"] },
  },
  // A round lamp on the fork crown, and a block light on the rear rack.
  classic: {
    head: {
      x: 14,
      y: -24,
      rows: [
        "KK ",
        "Khh",
        "Khh",
        "KK ",
      ],
    },
    tail: { x: -23, y: -24, rows: ["Tt", "tt"] },
  },
  // A round lamp on the fork crown, and a block light on the ducktail.
  scrambler: {
    head: {
      x: 14,
      y: -24,
      rows: [
        "KK ",
        "Khh",
        "Khh",
        "KK ",
      ],
    },
    tail: { x: -23, y: -24, rows: ["Tt", "tt"] },
  },
};

const BLACK = "#1b2124";
const HEAD_LENS = { off: "#8f9a92", on: "#fff1c4" };
const TAIL_LENS = { off: "#713c35", on: "#b8392c", brake: "#ff6045", hot: "#ffd0a2" };

/**
 * The colours a lamp's rows use, for the bike's paint, whether the lights are
 * on and how hard the brake is held. The brake light works with the lights off.
 */
export function lampColors(paint, { lights = false, brakePressure = 0 } = {}) {
  const braking = brakePressure > 0.08;
  const tail = braking ? TAIL_LENS.brake : lights ? TAIL_LENS.on : TAIL_LENS.off;
  return {
    K: BLACK,
    G: paint.base,
    L: paint.light,
    D: paint.dark,
    h: lights ? HEAD_LENS.on : HEAD_LENS.off,
    t: tail,
    T: brakePressure > 0.6 ? TAIL_LENS.hot : tail,
  };
}

const lensCache = new WeakMap();

/** The centre of a lamp's lens pixels (any of `keys`), in frame units. */
function lensCentre(lamp, keys) {
  let x = 0,
    y = 0,
    count = 0;
  lamp.rows.forEach((row, r) => {
    [...row].forEach((key, c) => {
      if (!keys.includes(key)) return;
      x += lamp.x + c * 2 + 1;
      y += lamp.y + r * 2 + 1;
      count++;
    });
  });
  return count ? [x / count, y / count] : [lamp.x, lamp.y];
}

/** Where a model's headlight and tail light shine from, in frame units, before the suspension moves them. */
export function lampLenses(lamps) {
  let lenses = lensCache.get(lamps);
  if (!lenses) {
    lenses = { head: lensCentre(lamps.head, "h"), tail: lensCentre(lamps.tail, "tT") };
    lensCache.set(lamps, lenses);
  }
  return lenses;
}

/**
 * How the sprung body sits on its suspension, matching the simulated chassis:
 * its mounts ride straight above the axles, WHEELBASE apart, so the body drops
 * by the mean compression (negative when the springs are stretched and it lifts
 * away from the wheels, as a bike hanging from one wheel does) and pitches
 * nose-down by the difference over the wheelbase. `facing` picks which wheel
 * is at the back.
 */
export function bodyPose(rear, front, facing) {
  const back = (facing > 0 ? rear.compression : front.compression) || 0;
  const ahead = (facing > 0 ? front.compression : rear.compression) || 0;
  return { drop: (back + ahead) / 2, pitch: (ahead - back) / WHEELBASE };
}

/**
 * A point on the sprung body moved by the suspension, as drawBike places a
 * rigid piece of art: turned by the pitch and dropped by whole art pixels.
 */
export function posedBodyPoint([x, y], { drop, pitch }) {
  const c = cos(pitch),
    s = sin(pitch);
  return [x * c - y * s, x * s + y * c + Math.round(drop / 2) * 2];
}

/**
 * Where drawBike centres the rider's head on the bike's body, for the seated
 * pose and the body's pose. It moves with the body as one piece, by whole art
 * pixels, so its own pixels never slip against each other as the body pitches.
 */
export function drawnHeadCentre(seated, { drop, pitch }) {
  const x = RIDER_HEAD[0] + seated.headDX, y = RIDER_HEAD[1] + seated.headDY;
  const [posedX, posedY] = posedBodyPoint([x, y], { drop, pitch });
  return [x + Math.round((posedX - x) / 2) * 2, y + Math.round((posedY - y) / 2) * 2];
}

/**
 * How the thrown rider's head is turned, from a ragdoll's points: `angle`,
 * which follows the neck, and the way it faces. The neck points along
 * (1, -10) with the head level.
 */
export function thrownHead({ head, shoulder }) {
  const facing = head.drawFacing ?? 1;
  return { facing, angle: atan2(head.y - shoulder.y, head.x - shoulder.x) - atan2(-10, facing) };
}

const RIDER_REST_HIP = [-11, -26];
const RIDER_REST_KNEE = [2, -16];
export const RIDER_PEG = [-2, -3];
// The riding pose, in bike body coordinates before lean: where the helmet's
// centre sits at rest, over the collar, and the hand on the handlebar every
// bike model shares. riderSeatedPose moves the joints with lean, braking,
// flight and landing flex, and the root of the hair's tail follows the head.
export const RIDER_HEAD = [-1, -44];
export const RIDER_HAND = [16, -28];
export const RIDER_THIGH = hypot(
  RIDER_REST_KNEE[0] - RIDER_REST_HIP[0],
  RIDER_REST_KNEE[1] - RIDER_REST_HIP[1],
);
export const RIDER_SHIN = hypot(
  RIDER_PEG[0] - RIDER_REST_KNEE[0],
  RIDER_PEG[1] - RIDER_REST_KNEE[1],
);

/**
 * The knee of a leg from `hip` to `ankle` with the thigh and shin the given
 * lengths, bent forward. Uses only deterministic operations so ragdoll setup
 * and rendering agree everywhere.
 */
export function riderKnee(hip, ankle, thigh = RIDER_THIGH, shin = RIDER_SHIN) {
  const dx = ankle[0] - hip[0],
    dy = ankle[1] - hip[1];
  const raw = hypot(dx, dy) || 1;
  const reach = Math.min(thigh + shin - 0.05, raw);
  const along = (reach * reach + thigh * thigh - shin * shin) / (2 * reach);
  const out = Math.sqrt(Math.max(0, thigh * thigh - along * along));
  const ux = dx / raw,
    uy = dy / raw;
  return [hip[0] + ux * along + uy * out, hip[1] + uy * along - ux * out];
}

/**
 * What the seated pose follows on a ride besides its lean: how hard the rider
 * brakes, and whether both wheels are off the ground.
 */
export function riderMotion(ride) {
  return {
    brakePressure: ride.brakePressure,
    airborne: !ride.rear.grounded && !ride.front.grounded,
  };
}

/**
 * The seated rider's joint positions and body offsets in bike-body coordinates
 * (before suspension pitch and drop), shared by drawBike, riderBodyFrame and
 * createRagdoll. Leaning forward rises off the saddle clear of the tank with
 * the arms tucked over the bars; leaning back shifts over the rear fender with
 * braced legs and taut arms; braking slides the hips back too. `flex`, from
 * riderFlex unless the renderer gives its own (see rider-flex.js), sinks or
 * lifts the hips, keeping the shoulders and head within RIDER_UPPER_FLEX
 * of their hitbox. The renderer's optional `limbs` adds a gated forward
 * shift at the hips and bends the elbows without moving the collar.
 * `heel` is 1 with the heel dropped (braking, leaning back or flexed deep), -1
 * with the toes pointed down in the air, and 0 level.
 */
export function riderSeatedPose(
  { leanVisual = 0, drop = 0, brakePressure = 0, airborne = false, flex = riderFlex({ drop, airborne }), limbs = undefined },
  exact = false,
) {
  const snap = (value) => (exact ? value : Math.round(value / 2) * 2);
  const fwd = Math.max(0, leanVisual),
    back = Math.max(0, -leanVisual);
  // Leaning back already puts the hips over the fender, so braking adds to
  // it only as far as the rider is upright.
  const brake = clamp(brakePressure, 0, 1) * (1 - back);
  const sink = snap(flex);
  const upper = clamp(sink, RIDER_UPPER_FLEX[0], RIDER_UPPER_FLEX[1]);
  // Braking slides the hips back three art pixels but the head, over its
  // hitbox, only one.
  const hipDX = snap(fwd * 6 - back * 6 - brake * 6) + (limbs?.sway.level ?? 0);
  const hipDY = snap(-fwd * 2 + back * 2) + sink;
  const torsoDX = snap(fwd * 8 - back * 6 - brake * 2);
  const torsoDY = snap(-fwd * 2 + back * 2) + upper;
  const headDX = torsoDX + snap(fwd * 2);
  const headDY = snap(back * 2) + upper;
  // Fade the bend with continuous lean, not the snapped shoulder. Otherwise
  // the elbow jumps towards the grip for one frame as the rider leans back.
  const brace = (limbs?.brace.level ?? 0) * Math.max(0, 1 - 2 * back - brake / 2);
  const elbowDX = fwd * 3 - back * 4.5 - brake * 2 - brace;
  const elbowDY = -fwd * 3 + back * 0.5 + upper * 0.5 + brace;
  const heel = back > 0.5 || brake > 0.5 || sink >= 4 ? 1 : airborne && fwd < 0.5 ? -1 : 0;
  const hip = [RIDER_REST_HIP[0] + hipDX, RIDER_REST_HIP[1] + hipDY];
  const pegKnee = riderKnee(hip, RIDER_PEG);
  return {
    hip,
    shoulder: [-4 + torsoDX, -36 + torsoDY],
    elbow: [8 + elbowDX, -32 + elbowDY],
    hipDX,
    hipDY,
    torsoDX,
    torsoDY,
    headDX,
    headDY,
    elbowDX,
    elbowDY,
    heel,
    kneeDX: pegKnee[0] - RIDER_REST_KNEE[0],
    kneeDY: pegKnee[1] - RIDER_REST_KNEE[1],
  };
}
