// The optimiser: looks for the fastest run of a trail, for setting medals and
// for finding lines the trail didn't mean to have. The replay bot (see
// replay-bot.mjs) only finds a way through; this starts from a winning run,
// the bot's or a person's, and makes it faster in two passes:
//
// - A beam search rides the trail again from the start, a few steps at a
//   time, keeping the riders furthest along the reference run's route (and
//   fastest along it) at each moment. Following the route rather than the
//   x axis lets it handle trails that turn back, and an apple the route takes
//   rules out every rider who gets well past it without it.
// - A hill climb then nudges the best run found: a little earlier or later
//   between two inputs, another lean, gas on or off, or a short new input
//   inside a long one. It keeps a change that still wins and is faster, and
//   early on sometimes one that is a little slower (simulated annealing), so
//   it doesn't stop at the first small improvement.
//
// Like the bot, it counts its work in simulation steps, so the same trail,
// reference and budget give the same run on any machine.
import { STEP } from '../../js/config.js';
import { atan2, exp } from '../../js/det-math.js';
import { cloneRide, createRide, seededRandom, stepRide } from '../../js/ride.js';
import { decodeInputs, encodeInputs } from '../../js/replay-codec.js';

// The beam's share of the budget; the hill climb gets the rest.
const BEAM_SHARE = .4;
const BEAM_STEPS = 6;                 // steps each input is held for in the beam, half a decision of the bot's
const BEAM_LEANS = [-1, 0, 1];
const BEAM_MIN_WIDTH = 50;
const BEAM_MAX_WIDTH = 4000;
const BEAM_SPEED_WEIGHT = .15;        // seconds of route ahead a rider's speed along it is worth
const BEAM_OFF_ROUTE = 150;           // how far from the route a rider may stray and still count as on it
const BEAM_APPLE_MARGIN = 60;         // how far along the route past an apple a rider may get without it
const BEAM_LOOK_BACK = 120;           // steps of the route behind a rider's last place on it to look for it
const BEAM_LOOK_AHEAD = 240;          // and ahead
const BEAM_SLOWEST = 1.5;             // how much longer than the reference the beam may ride before giving up

const CHECKPOINT_STEPS = 24;          // the hill climb's saved rides, so a change only rides again from where it starts
const CLIMB_LEANS = [-1, -.5, 0, .5, 1];
const CLIMB_TEMPERATURE = .01;        // seconds a slower change may cost and still be kept now and then, at first
const CLIMB_TAIL = 240;               // steps the last input is held past a run's end, for when a change makes it end later

const midpoint = ride => ({ x: (ride.rear.x + ride.front.x) / 2, y: (ride.rear.y + ride.front.y) / 2 });
const velocity = ride => ({
  x: (ride.rear.x - ride.rear.ox + ride.front.x - ride.front.ox) / (2 * STEP),
  y: (ride.rear.y - ride.rear.oy + ride.front.y - ride.front.oy) / (2 * STEP),
});

/**
 * Rides one step of `input` on `ride`, changed first by the course's rule when it has one (a skill
 * taken away, as with playtest's --without), and returns the input ridden.
 */
function ridden(course, ride, input) {
  const used = course.constrain ? course.constrain(ride, input) : input;
  stepRide(ride, used);
  return used;
}

/** Where the reference run goes: its place, distance along the way and facing at every step, and when it takes each apple. */
function routeOf(course, inputs) {
  const ride = createRide(course.trail, { seed: course.seed });
  const places = [], along = [], facings = [], appleSteps = course.trail.apples.map(() => Infinity);
  let distance = 0, previous = midpoint(ride);
  for (const input of inputs) {
    ridden(course, ride, input);
    const place = midpoint(ride);
    distance += Math.hypot(place.x - previous.x, place.y - previous.y);
    places.push(place); along.push(distance); facings.push(ride.facing);
    ride.apples.forEach((apple, index) => { if (apple.taken && appleSteps[index] === Infinity) appleSteps[index] = places.length - 1; });
    previous = place;
    if (ride.status !== 'running') break;
  }
  if (ride.status !== 'won') throw new Error('the reference run does not finish the trail');
  return { places, along, facings, appleSteps, time: ride.elapsed };
}

/** The step of the route nearest a rider, searched around where it last was, and how far off the route it is. */
function placeOnRoute(route, ride, last) {
  const place = midpoint(ride);
  let best = last, bestDistance = Infinity;
  const end = Math.min(route.places.length - 1, last + BEAM_LOOK_AHEAD);
  for (let index = Math.max(0, last - BEAM_LOOK_BACK); index <= end; index++) {
    const point = route.places[index];
    const distance = Math.hypot(point.x - place.x, point.y - place.y);
    if (distance < bestDistance) { best = index; bestDistance = distance; }
  }
  return { index: best, distance: bestDistance };
}

/** Rides the trail from the start, keeping the riders furthest along the route, and returns the fastest that finished. */
function beamSearch(course, route, budget) {
  const actions = [];
  for (const accelerating of [true, false]) for (const leanInput of BEAM_LEANS) actions.push({ leanInput, accelerating, braking: false });
  const width = Math.max(BEAM_MIN_WIDTH, Math.min(BEAM_MAX_WIDTH, Math.floor(budget / (actions.length * route.places.length))));
  let beam = [{ ride: createRide(course.trail, { seed: course.seed }), inputs: [], index: 0 }];
  let work = 0, best = null;
  for (let depth = 0; beam.length && !best && depth * BEAM_STEPS < route.places.length * BEAM_SLOWEST && work < budget; depth++) {
    const next = [];
    for (const rider of beam) for (const action of actions) {
      const ride = cloneRide(rider.ride);
      const input = { facing: route.facings[rider.index], ...action };
      const inputs = rider.inputs.slice();
      for (let step = 0; step < BEAM_STEPS && ride.status === 'running'; step++) { inputs.push(ridden(course, ride, input)); work++; }
      if (ride.status === 'won') { if (!best || ride.elapsed < best.time) best = { time: ride.elapsed, inputs }; continue; }
      if (ride.status !== 'running') continue;
      const { index, distance } = placeOnRoute(route, ride, rider.index);
      if (distance > BEAM_OFF_ROUTE) continue;
      const missed = ride.apples.some((apple, which) => !apple.taken
        && route.appleSteps[which] < index && route.along[index] - route.along[route.appleSteps[which]] > BEAM_APPLE_MARGIN);
      if (missed) continue;
      // Progress is the distance along the route, plus a little for speed along it, so of two riders
      // level with each other the one carrying more speed is kept.
      const ahead = route.places[Math.min(index + 1, route.places.length - 1)], here = route.places[index];
      const length = Math.hypot(ahead.x - here.x, ahead.y - here.y) || 1;
      const { x: vx, y: vy } = velocity(ride);
      const speedAlong = (vx * (ahead.x - here.x) + vy * (ahead.y - here.y)) / length;
      next.push({ ride, inputs, index, value: route.along[index] + BEAM_SPEED_WEIGHT * speedAlong });
    }
    next.sort((a, b) => b.value - a.value);
    // Riders in much the same state are one: keep the furthest along of each, so the beam stays varied.
    const seen = new Set();
    beam = [];
    for (const rider of next) {
      const { ride } = rider, place = midpoint(ride), { x: vx, y: vy } = velocity(ride);
      const angle = atan2(ride.front.y - ride.rear.y, ride.front.x - ride.rear.x);
      const key = [Math.round(place.x / 4), Math.round(place.y / 8), Math.round(vx / 25), Math.round(vy / 40),
        Math.round(angle / .15), ride.facing, ride.collected].join();
      if (seen.has(key)) continue;
      seen.add(key);
      beam.push(rider);
      if (beam.length >= width) break;
    }
  }
  return { best, work, width };
}

/** Rides a run, from the latest checkpoint before `from` when given some; the time it wins in, or Infinity. */
function rideRun(course, inputs, from = 0, checkpoints = null) {
  let ride = null, start = 0, work = 0;
  if (checkpoints) {
    for (let index = Math.min(Math.floor(from / CHECKPOINT_STEPS), checkpoints.length - 1); index >= 0 && !ride; index--) {
      if (checkpoints[index]) { ride = cloneRide(checkpoints[index]); start = index * CHECKPOINT_STEPS; }
    }
  }
  ride ??= createRide(course.trail, { seed: course.seed });
  const saved = Array(Math.floor(start / CHECKPOINT_STEPS)).fill(null);
  const last = inputs[inputs.length - 1];
  for (let step = start; step < inputs.length + CLIMB_TAIL; step++) {
    if (step % CHECKPOINT_STEPS === 0 && step < inputs.length) saved[step / CHECKPOINT_STEPS] = cloneRide(ride);
    ridden(course, ride, inputs[step] ?? last);
    work++;
    if (ride.status === 'won') return { time: ride.elapsed, steps: step + 1, checkpoints: saved, from: start, work };
    if (ride.status !== 'running') break;
  }
  return { time: Infinity, work };
}

/** Changes one row of a run-length encoded run at random; null when the change doesn't fit there. */
function mutate(rows, random) {
  const changed = rows.map(row => row.slice());
  const at = Math.floor(random() * changed.length);
  const row = changed[at], kind = random();
  if (kind < .5) {
    // Move the boundary with the next row a few steps either way.
    const next = changed[at + 1];
    const shift = (random() < .5 ? -1 : 1) * (1 + Math.floor(random() * 4));
    if (!next || row[0] + shift < 1 || next[0] - shift < 1) return null;
    row[0] += shift; next[0] -= shift;
  } else if (kind < .75) row[2] = CLIMB_LEANS[Math.floor(random() * CLIMB_LEANS.length)];
  else if (kind < .9) row[3] = 1 - row[3];
  else {
    // Split off the end of a long row as a short input of its own.
    if (row[0] < 3) return null;
    const kept = 1 + Math.floor(random() * (row[0] - 1));
    const piece = row.slice();
    piece[0] = row[0] - kept;
    row[0] = kept;
    piece[2] = BEAM_LEANS[Math.floor(random() * BEAM_LEANS.length)];
    piece[3] = random() < .7 ? 1 : 0;
    changed.splice(at + 1, 0, piece);
  }
  let from = 0;
  for (let index = 0; index < at; index++) from += changed[index][0];
  return { rows: changed, from };
}

/** Nudges a winning run's inputs, keeping changes that make it faster, and returns the fastest found. */
function hillClimb(course, inputs, budget, random, progress) {
  let rows = encodeInputs(inputs);
  let current = rideRun(course, inputs);
  let work = current.work;
  let best = { time: current.time, rows };
  let checkpoints = current.checkpoints;
  while (work < budget) {
    const change = mutate(rows, random);
    if (!change) continue;
    const tried = rideRun(course, decodeInputs(change.rows), change.from, checkpoints);
    work += tried.work;
    if (tried.time === Infinity) continue;
    const temperature = CLIMB_TEMPERATURE * (1 - work / budget);
    const keep = tried.time < current.time
      || (tried.time === current.time && change.rows.length < rows.length)
      || (temperature > 0 && random() < exp(-(tried.time - current.time) / temperature));
    if (!keep) continue;
    // Keep only the steps to the finish, holding the last input on where the change made the run end later.
    const inputs = decodeInputs(change.rows);
    while (inputs.length < tried.steps) inputs.push(inputs[inputs.length - 1]);
    rows = encodeInputs(inputs.slice(0, tried.steps));
    // The checkpoints before the change still hold; the ride just now saved the rest.
    checkpoints = tried.checkpoints.map((checkpoint, index) => index < tried.from / CHECKPOINT_STEPS ? checkpoints[index] : checkpoint);
    current = tried;
    if (current.time < best.time) {
      best = { time: current.time, rows };
      progress?.(best.time, work / budget);
    }
  }
  // The inputs as ridden, with the course's rule applied, so the run replays without it.
  const ride = createRide(course.trail, { seed: course.seed });
  const run = decodeInputs(best.rows).map(input => ridden(course, ride, input));
  return { time: best.time, inputs: run, work };
}

/**
 * Looks for a faster run of `trail` than `reference`, a run that finishes it.
 * @param {object} trail a normalized trail
 * @param {object[]} reference the run's per-step inputs
 * @param {{ seed?: number, steps: number, constrain?: (ride: any, input: any) => any,
 *   progress?: (time: number, done: number) => void }} options
 *   the ride's seed, the search budget in simulation steps, a rule that changes each input before it
 *   is ridden (as the replay bot takes one), and a callback for each faster run found
 * @returns {{ time: number, inputs: object[], referenceTime: number, beamTime: number | null, beamWidth: number }}
 */
export function optimiseRun(trail, reference, { seed = 1, steps: budget, constrain = null, progress = null }) {
  const course = { trail, seed, constrain };
  const route = routeOf(course, reference);
  const beam = beamSearch(course, route, budget * BEAM_SHARE);
  const start = beam.best && beam.best.time < route.time ? beam.best.inputs : reference.slice(0, route.places.length);
  const startTime = Math.min(beam.best?.time ?? Infinity, route.time);
  progress?.(startTime, beam.work / budget);
  const random = seededRandom(seed);
  const climbed = hillClimb(course, start, budget - beam.work, random, progress && ((time, done) => progress(time, (beam.work + done * (budget - beam.work)) / budget)));
  return { ...climbed, referenceTime: route.time, beamTime: beam.best?.time ?? null, beamWidth: beam.width };
}
