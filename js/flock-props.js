// @ts-check
// Flocks: a V of geese that crosses the sky once the rider comes near, and a
// flock of sparrows pecking on the ground that bursts up as the rider rides
// in. Everything here is a pure function of time, on the 2-unit art grid, so
// it looks the same on every replay and holds still at time 0. The sparrows
// are the street bird's art (city-props.js); the geese are drawn here.

const snap = (value) => Math.round(value / 2) * 2;

// A tiny repeatable noise in [0, 1) for per-bird variety.
const birdNoise = (i, n) => {
  const s = Math.sin(n * 127.1 + i * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// Draws [x, y, width, height, colour] rectangles.
function rects({ pixelRect }, list) {
  for (const [x, y, width, height, color] of list) pixelRect(x, y, width, height, color, 2);
}

// ---------------------------------------------------------------------------
// Geese
// ---------------------------------------------------------------------------

// A greylag goose: grey-brown, a pale belly and an orange beak.
const GOOSE = { dark: "#4d4a43", base: "#6f6a5e", light: "#9a937f", belly: "#c8bfa6", head: "#5a564c", beak: "#e3913f", eye: "#1f1e1b" };

// Geese placed on the ground (no y) fly this high above it; placed in the
// air, they fly along their anchor's height.
export const GEESE_HEIGHT = 240;
// How fast they fly, in world units a second: faster than a rider cruising,
// so a V crossing the rider's way passes over quickly.
export const GEESE_SPEED = 200;
// How many geese fly in the V, the leader first, then pairs.
export const GEESE_COUNT = 7;
// Each pair flies this far behind the one before, and this far further out
// above and below the leader.
const GEESE_GAP = { x: 40, y: 13 };
// How far the V reaches behind its leader and either side of its line.
export const GEESE_SPAN = {
  back: GEESE_GAP.x * Math.ceil((GEESE_COUNT - 1) / 2) + 24,
  side: GEESE_GAP.y * Math.ceil((GEESE_COUNT - 1) / 2) + 28,
};
// They set off from this far outside the view, so the whole V flies in.
export const GEESE_ENTRY = 40;

/**
 * Where each goose in the V is, from its leader, `age` seconds after the V
 * set off, flying `dir` (1 right, -1 left): `{ x, y, frame }`, with `frame`
 * the wing pose for drawGoose. At age 0 (and in the editor) the V holds still
 * with its wings level.
 */
export function geeseFormation(age, dir) {
  const moving = age > 0;
  const birds = [];
  for (let i = 0; i < GEESE_COUNT; i++) {
    const rank = Math.ceil(i / 2);
    const side = i % 2 ? -1 : 1;
    // Each keeps its place loosely, drifting a little in the line.
    const driftX = moving ? 3 * Math.sin(age * 0.9 + i * 2) : 0;
    const driftY = moving ? 3 * Math.sin(age * 1.3 + i) + 6 * Math.sin(age * 0.6) : 0;
    birds.push({
      x: snap(-dir * (GEESE_GAP.x * rank + driftX)),
      y: snap(side * GEESE_GAP.y * rank + driftY),
      // Each beats its wings on its own rhythm.
      frame: moving ? GOOSE_BEAT[Math.floor(age * 9 + i * 1.7) % GOOSE_BEAT.length] : 2,
    });
  }
  return birds;
}

/** How far the V's leader has flown `age` seconds after setting off. */
export const geeseFlight = (age, dir) => ({ x: dir * GEESE_SPEED * age, y: 0 });

// One wingbeat: up, half up, level, down, and back.
const GOOSE_BEAT = [0, 1, 2, 3, 2, 1];
const GOOSE_BODY = [
  [-16, -4, 4, 4, GOOSE.dark],
  [-14, 0, 4, 2, GOOSE.belly],
  [-12, -4, 18, 6, GOOSE.base],
  [-10, 0, 14, 2, GOOSE.belly],
  [-12, -4, 18, 2, GOOSE.light],
  [6, -4, 4, 4, GOOSE.base],
  [10, -6, 4, 4, GOOSE.head],
  [14, -8, 6, 4, GOOSE.head],
  [16, -8, 2, 2, GOOSE.eye],
  [20, -6, 4, 2, GOOSE.beak],
];
const GOOSE_WINGS = [
  [[-6, -8, 10, 4, GOOSE.dark], [-4, -14, 8, 6, GOOSE.dark], [-2, -20, 6, 6, GOOSE.base], [0, -24, 4, 4, GOOSE.light]],
  [[-8, -8, 14, 4, GOOSE.dark], [-6, -12, 10, 4, GOOSE.base], [-4, -14, 6, 2, GOOSE.light]],
  [[-8, -4, 16, 4, GOOSE.dark], [-4, -2, 10, 2, GOOSE.light]],
  [[-6, -2, 10, 4, GOOSE.dark], [-4, 2, 8, 6, GOOSE.dark], [-2, 8, 6, 4, GOOSE.base], [0, 12, 4, 2, GOOSE.light]],
];

/**
 * A goose in flight, side-on, its body centred on (0, 0) and facing right,
 * about 40 units from tail to beak. `frame` 0 to 3 is its wings' pose, from
 * raised to lowered.
 */
export function drawGoose(tools, frame = 2) {
  rects(tools, GOOSE_BODY);
  rects(tools, GOOSE_WINGS[frame] ?? GOOSE_WINGS[2]);
}

// ---------------------------------------------------------------------------
// A flock on the ground
// ---------------------------------------------------------------------------

// The sparrows, by where each stands from the anchor and which way it faces.
export const FLOCK = [
  { x: -42, face: 1 },
  { x: -28, face: -1 },
  { x: -16, face: 1 },
  { x: -2, face: 1 },
  { x: 10, face: -1 },
  { x: 24, face: 1 },
  { x: 40, face: -1 },
];
// How far the flock reaches either side of its anchor, standing.
export const FLOCK_HALF = 52;
// The nearest bird goes up first, and each of the others a moment after the
// one before it, so the whole flock is up within about half a second.
const FLOCK_STAGGER = 0.055;
// A rider closing on the flock this fast, in world units a second, or faster
// makes it climb as steeply as it does (see flockBird's `haste`).
export const FLOCK_HASTE_SPEED = 600;
// A sparrow's flight, in world units a second: it flutters up at `climb`,
// easing over about `ease` seconds into a steady `cruise` climb, never down,
// while it gathers speed from `start` to `speed` the way it is heading.
const FLOCK_WINGS = { climb: 220, cruise: 110, ease: 0.4, start: 40, speed: 330, gather: 0.8 };

/**
 * When sparrow `i` takes off, in seconds after the flock was startled by a
 * rider on the side away from `dir` (the way the flock flies off): the one
 * nearest the rider first.
 */
export function flockTakeoff(i, dir) {
  const order = [...FLOCK.keys()].sort((a, b) => dir * (FLOCK[a].x - FLOCK[b].x));
  return order.indexOf(i) * FLOCK_STAGGER + birdNoise(i, 3) * 0.08;
}

/**
 * Where the flock's middle has flown `age` seconds after it was startled,
 * flying off `dir` in `haste` (see flockBird), from its anchor: the path the
 * culling follows.
 */
export const flockFlight = (age, dir, haste = 0) => flockPath(age, dir, 1, haste);

/**
 * How far any sparrow can be from the flock's middle (flockFlight) `age`
 * seconds after it was startled: the flock spreads out as it flies.
 */
export const flockSpread = (age) => FLOCK_HALF + 80 * Math.max(0, age);

// How far something has gone `age` seconds after setting off at `from` and
// easing towards `to` over about `ease` seconds.
const eased = (age, from, to, ease) => to * age + (from - to) * ease * (1 - Math.exp(-age / ease));

function flockPath(age, dir, speed, haste) {
  // A flutter up first, then on the way it is heading, still climbing a
  // little. A sparrow can't outfly a fast bike, so in haste it goes up a
  // little steeper and heads off a little less, and the bike passes under.
  const wings = FLOCK_WINGS;
  return {
    x: dir * speed * (1 - 0.3 * haste) * eased(age, wings.start, wings.speed, wings.gather),
    y: -speed * (1 + 0.25 * haste) * eased(age, wings.climb, wings.cruise, wings.ease),
  };
}

/**
 * Sparrow `i` of the flock, from the anchor, at `time` (0 holds still), or
 * `flight` seconds after the flock was startled to fly off `dir`, in `haste`
 * from 0 (a rider rolling up) to 1 (one closing at FLOCK_HASTE_SPEED or more):
 * `{ x, y, face, flying, up }` while it flies, its wings `up` or down, and
 * `{ x, face, flying: false, peck, hop }` while it stands, `hop` how far it
 * is off the ground.
 */
export function flockBird(i, time, flight = null) {
  const bird = FLOCK[i];
  const age = flight ? flight.age - flockTakeoff(i, flight.dir) : -1;
  if (age > 0) {
    // Each flies a little faster or slower, and the flock spreads out.
    const speed = 0.85 + birdNoise(i, 7) * 0.3;
    const haste = flight.haste ?? 0;
    const path = flockPath(age, flight.dir, speed, haste);
    return {
      x: snap(bird.x + path.x - 18 * age * ((i % 3) - 1)),
      y: snap(path.y + 3 * Math.sin(age * 12 + i)),
      face: flight.dir,
      flying: true,
      up: Math.floor(age * 14 + i) % 2 === 0,
    };
  }
  // Pecking at the ground, and hopping now and then.
  const still = !(time > 0);
  return {
    x: bird.x,
    face: bird.face,
    flying: false,
    peck: !still && Math.floor(time * 3 + birdNoise(i, 1) * 11) % 4 === 0,
    hop: !still && Math.floor(time * 2 + birdNoise(i, 5) * 9) % 7 === 0 ? 2 : 0,
  };
}
