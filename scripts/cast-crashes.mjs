// Finds spectacular crashes to film: rides the saved replays with a rider who
// gets clumsy at a random moment, and keeps the crashes that make the best
// show, one per trail and kind.
//
//   node scripts/cast-crashes.mjs                 every shipped trail with a replay
//   node scripts/cast-crashes.mjs windfall mine   only trails whose id or file name contains one of these
//
// Options:
//   --tries N   crashes tried on each trail (default 200)
//   --top N     how many to keep of each kind (default 6)
//   --from S, --to S   only lose it between these seconds of the replay, to
//               crash in many ways at one jump
//   --out DIR   where to write the runs (default .playtest/crashes/)
//
// Each run is written as a file scripts/film.mjs can film, with what happens
// in it. The replays and the clumsiness are the same every time, so the same
// crashes are found until the physics or the trails change.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { STEP } from '../js/config.js';
import { ragdollCenter } from '../js/ragdoll.js';
import { decodeInputs, encodeInputs } from '../js/replay-codec.js';
import { cloneRide, createRide, seededRandom, stepRide } from '../js/ride.js';
import { fallLine } from '../js/terrain.js';
import { normalizeTrail } from '../js/trail-schema.js';
import { wreckSleeping } from '../js/wreck.js';
import { loadCatalogTrails, replayFile, repoRoot } from './lib/trails.mjs';

const steps = seconds => Math.round(seconds / STEP);
// A crash needs a ride before it, for the viewer to believe in.
const EARLIEST = steps(4);
// How often the good run is copied, for the clumsy ones to begin from.
const COPY_EVERY = steps(0.25);
// How long the rider has to crash once clumsy, and how long the fall is watched.
const CLUMSY_FOR = steps(3.5);
const TUMBLE_FOR = steps(5);

/**
 * The kinds of crash to look for, each by what makes one of its kind better.
 * `at` is the least it takes to be one at all.
 */
const KINDS = {
  'runaway wheel': { at: 250, score: crash => crash.wheelRoll },
  'cannonball': { at: 170, score: crash => crash.thrownUp },
  'long tumble': { at: 450, score: crash => crash.thrownFar },
  'washing machine': { at: 1, score: crash => crash.spins },
  'big drop': { at: 350, score: crash => crash.drop },
  'splash': { at: 1, score: crash => (crash.cause === 'water' ? crash.speed / 100 : 0) },
  'spikes': { at: 1, score: crash => (crash.cause === 'spike' ? crash.speed / 100 : 0) },
  'pinball': { at: 6, score: crash => crash.knocks },
};

/** The angle of the rider's back, to count how often the fall turns them over. */
const backAngle = ({ points: { hip, shoulder } }) => Math.atan2(shoulder.y - hip.y, shoulder.x - hip.x);

/** Rides on from `ride` with `inputs`, then lets the rider fall, and tells how it went; null without a crash worth watching. */
function watchCrash(ride, inputs, floor) {
  let index = 0, takeoff = null, top = Infinity;
  while (ride.status === 'running' && index < inputs.length) {
    const events = stepRide(ride, inputs[index++]);
    if (ride.rear.grounded || ride.front.grounded) { takeoff = null; top = Infinity; }
    else { takeoff ??= ride.steps; top = Math.min(top, ride.rear.y); }
    for (const event of events) if (event.type === 'crash') return tumble(ride, event, index, takeoff ? { seconds: (ride.steps - takeoff) * STEP, top } : null, floor);
  }
  return null;
}

function tumble(ride, crash, ridden, flight, floor) {
  // Off the edge of the world there is nothing to see.
  if (crash.cause === 'fall') return null;
  const { rear, front } = ride;
  const speed = Math.hypot(rear.x - rear.ox, rear.y - rear.oy) / STEP;
  const start = ragdollCenter(ride.ragdoll);
  let highest = start.y, spun = 0, angle = backAngle(ride.ragdoll), knocks = 0, wheel = null, wheelRoll = 0, helmet = false;
  for (let step = 0; step < TUMBLE_FOR && !wreckSleeping(ride); step++) {
    for (const event of stepRide(ride)) {
      if (event.type === 'scrape' || event.type === 'wheelBounce') knocks++;
      if (event.type === 'helmet') helmet = true;
      if (event.type === 'breakoff' && event.part === 'wheel' && !wheel) {
        const loose = ride.wreck.lost.front ? front : rear;
        wheel = { loose, x: loose.x };
      }
    }
    const middle = ragdollCenter(ride.ragdoll);
    if (middle.y > floor) return null;
    highest = Math.min(highest, middle.y);
    const next = backAngle(ride.ragdoll);
    spun += Math.atan2(Math.sin(next - angle), Math.cos(next - angle));
    angle = next;
    if (wheel) wheelRoll = Math.max(wheelRoll, Math.abs(wheel.loose.x - wheel.x));
  }
  const end = ragdollCenter(ride.ragdoll);
  return {
    cause: crash.cause, ridden, elapsed: ride.elapsed, helmet, knocks, x: Math.round(crash.x), y: Math.round(crash.y),
    speed: Math.round(speed), airborne: Number((flight?.seconds ?? 0).toFixed(2)),
    wheelRoll: Math.round(wheelRoll), thrownUp: Math.round(start.y - highest), thrownFar: Math.round(Math.abs(end.x - start.x)),
    spins: Number((Math.abs(spun) / (2 * Math.PI)).toFixed(1)), drop: Math.round(flight ? crash.y - flight.top : 0),
  };
}

/** What a rider does who has lost it: a few random controls, each held too long. */
function clumsyInputs(random, facing) {
  const inputs = [];
  while (inputs.length < CLUMSY_FOR) {
    const pick = random();
    const input = {
      facing, leanInput: [-1, -1, -0.5, 0, 0.5, 1, 1][Math.floor(random() * 7)],
      accelerating: pick < 0.7 ? 1 : 0, braking: pick > 0.85 ? 1 : 0,
    };
    const held = steps(0.2 + random() * 1.4);
    for (let step = 0; step < held; step++) inputs.push(input);
  }
  return inputs.slice(0, CLUMSY_FOR);
}

/** The best crash of each kind on one trail. */
function castTrail(entry, { tries, from: first, to: last }) {
  const trail = normalizeTrail(entry.trail);
  const replay = JSON.parse(readFileSync(entry.replay, 'utf8'));
  const seed = replay.seed ?? 1;
  const good = decodeInputs(replay.inputs);
  const floor = fallLine(trail) - 60;
  const copies = [];
  const ride = createRide(trail, { seed });
  for (let step = 0; step < good.length && ride.status === 'running'; step++) {
    if (step >= Math.max(EARLIEST, steps(first)) && step <= steps(last) && step % COPY_EVERY === 0) copies.push({ step, ride: cloneRide(ride) });
    stepRide(ride, good[step]);
  }
  const best = {};
  if (!copies.length) return best;
  const random = seededRandom(7);
  for (let attempt = 0; attempt < tries; attempt++) {
    const from = copies[Math.floor(random() * copies.length)];
    const inputs = clumsyInputs(random, from.ride.facing);
    const crash = watchCrash(cloneRide(from.ride), inputs, floor);
    if (!crash) continue;
    for (const [kind, { at, score }] of Object.entries(KINDS)) {
      const points = score(crash);
      if (points < at || points <= (best[kind]?.points ?? 0)) continue;
      best[kind] = {
        points, trail: entry.id, name: trail.name, kind, crash: { ...crash, time: Number(((from.step + crash.ridden) * STEP).toFixed(2)) },
        seed, inputs: encodeInputs([...good.slice(0, from.step), ...inputs.slice(0, crash.ridden)]),
      };
    }
  }
  return best;
}

if (isMainThread) await main();
else parentPort.on('message', ({ entry, options }) => parentPort.postMessage(castTrail(entry, options)));

async function main() {
  const args = process.argv.slice(2);
  const option = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const tries = Number(option('--tries')) || 200, top = Number(option('--top')) || 6;
  const options = { tries, from: Number(option('--from') ?? 0), to: Number(option('--to') ?? Infinity) };
  const outDir = (option('--out') ?? repoRoot + '.playtest/crashes').replace(/\/?$/, '/');
  const names = args.filter((arg, index) => !arg.startsWith('--') && !args[index - 1]?.startsWith('--'));
  const entries = [...loadCatalogTrails('official'), ...loadCatalogTrails('bonus')]
    .filter(entry => !names.length || names.some(name => entry.id.includes(name) || entry.file.includes(name)))
    .map(entry => ({ ...entry, replay: repoRoot + 'tests/replays/' + replayFile(entry) }))
    .filter(entry => existsSync(entry.replay));
  if (!entries.length) throw new Error('No trail with a replay in tests/replays/ matches.');

  const found = [];
  // The longest runs first, so none is left to finish alone at the end.
  const queue = entries.toSorted((a, b) => statSync(b.replay).size - statSync(a.replay).size);
  await Promise.all(Array.from({ length: Math.min(queue.length, Math.max(1, availableParallelism() - 1)) }, async () => {
    const worker = new Worker(new URL(import.meta.url));
    while (queue.length) {
      const best = await new Promise((resolve, reject) => {
        worker.once('message', resolve);
        worker.once('error', reject);
        worker.postMessage({ entry: queue.shift(), options });
      });
      worker.removeAllListeners('error');
      found.push(...Object.values(best));
    }
    await worker.terminate();
  }));

  mkdirSync(outDir, { recursive: true });
  // Crashes from an earlier casting would be mistaken for this one's.
  const kindFiles = Object.keys(KINDS).map(kind => kind.replace(/ /g, '-') + '_');
  for (const file of readdirSync(outDir)) if (file.endsWith('.json') && kindFiles.some(prefix => file.startsWith(prefix))) unlinkSync(outDir + file);
  console.log(`Crashes on ${entries.length} trails, ${tries} tries each, in ${outDir.replace(repoRoot, '')}:`);
  for (const kind of Object.keys(KINDS)) {
    const best = found.filter(run => run.kind === kind).sort((a, b) => b.points - a.points).slice(0, top);
    console.log(`\n${kind}${best.length ? '' : ': none'}`);
    for (const { points, ...run } of best) {
      const file = `${kind.replace(/ /g, '-')}_${run.trail.replace(/^\w+:/, '')}.json`;
      writeFileSync(outDir + file, JSON.stringify(run));
      const { crash } = run;
      console.log(`  ${file}: ${crash.cause} at ${crash.time} s, ${crash.speed} units/s after ${crash.airborne} s of flight; rider ${crash.thrownUp} up, ${crash.thrownFar} away, ${crash.spins} spins; wheel rolls ${crash.wheelRoll}${crash.helmet ? '; helmet off' : ''}; ${crash.knocks} knocks`);
    }
  }
}
