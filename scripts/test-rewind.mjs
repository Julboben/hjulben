// The rewind's recorder (js/rewind.js): every moment of a run it rides again
// from its copies must be the moment as it was, before a crash, through it
// and after, a long run must keep few copies and stay exact, and one cut short
// and carried on must replay as one run.
//
//   node scripts/test-rewind.mjs
import { createRide, stepRide } from '../js/ride.js';
import { createRewindRecorder, goBackSpeed, rewindStep } from '../js/rewind.js';
import { loadCatalogTrails } from './lib/trails.mjs';

let failures = 0;
const check = (label, condition, detail = '') => {
  if (!condition) { failures++; console.log('FAIL', label, detail); }
  else console.log('ok  ', label);
};

const { trail } = loadCatalogTrails('official').find(entry => entry.id === 'official:the-orchard');
const SEED = 7;

/** Where everything that moves is: the wheels, the bike, the thrown rider and what has broken off. */
const pose = ride => JSON.stringify([
  ride.rear.x, ride.rear.y, ride.front.x, ride.front.y, ride.facing, ride.collected, ride.status,
  ride.ragdoll && Object.values(ride.ragdoll.points).map(point => [point.x, point.y]),
  ride.wreck,
]);

/**
 * Rides `inputs`, keeping the run with a recorder, and the pose at each of
 * `moments` (steps) from the ride itself.
 */
function ride(inputs, moments) {
  const live = createRide(trail, { seed: SEED });
  const recorder = createRewindRecorder();
  recorder.start(live, SEED);
  const poses = new Map();
  if (moments.has(0)) poses.set(0, pose(live));
  inputs.forEach((input, index) => {
    stepRide(live, input);
    recorder.note(live, input);
    if (moments.has(index + 1)) poses.set(index + 1, pose(live));
  });
  return { recorder, poses, live };
}

// Gas, then gas and leaning back until the bike loops over and throws the
// rider, who tumbles on: a run with a crash in it.
const crashing = [];
{
  const probe = createRide(trail, { seed: SEED });
  for (let step = 0; step < 1800 && !(probe.ragdoll && step > 600); step++) {
    const input = probe.ragdoll ? { facing: probe.facing } : { facing: probe.facing, accelerating: true, leanInput: step > 190 ? -1 : 0 };
    crashing.push(input);
    stepRide(probe, input);
  }
  // A second on, the rider still tumbling.
  for (let step = 0; step < 120; step++) crashing.push({ facing: probe.facing });
}
const crashAt = (() => {
  const probe = createRide(trail, { seed: SEED });
  return crashing.findIndex(input => { stepRide(probe, input); return Boolean(probe.ragdoll); }) + 1;
})();
check('the scripted run crashes', crashAt > 0, `crash at step ${crashAt}`);

const moments = new Set([0, 1, 59, 60, 61, 150, crashAt - 1, crashAt, crashAt + 1, crashAt + 37, crashing.length]);
const run = ride(crashing, moments);
const wrong = [...moments].filter(step => pose(run.recorder.at(step)) !== run.poses.get(step));
check('every moment of a run with a crash comes back as it was', !wrong.length, `wrong at steps ${wrong.join(', ')}`);
check('and going back to one leaves the ride itself alone', pose(run.live) === run.poses.get(crashing.length));

// Ten minutes of standing at the line: far more copies than are kept.
const standing = Array.from({ length: 72_000 }, () => ({ facing: 1 }));
const longMoments = new Set([0, 1234, 36_001, 71_999, 72_000]);
const long = ride(standing, longMoments);
check('a long run keeps few copies', long.recorder.copies <= 256, `${long.recorder.copies} copies`);
const longWrong = [...longMoments].filter(step => pose(long.recorder.at(step)) !== long.poses.get(step));
check('and still comes back exactly', !longWrong.length, `wrong at steps ${longWrong.join(', ')}`);

const steps = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map(t => rewindStep(200, 1000, t));
check('a rewind runs from the end of the run back to where it set off', steps[0] === 1000 && steps.at(-1) === 200 && steps.every((step, index) => !index || step <= steps[index - 1]), steps.join(' '));

{
  // Seconds of riding a hold of `held` seconds goes back, at 60 frames a second.
  const goesBack = held => { let total = 0; for (let frame = 0; frame < held * 60; frame++) total += goBackSpeed(frame / 60) / 60; return total; };
  const far = [1, 2, 3].map(goesBack);
  check('holding longer goes back ever further', Math.abs(far[0] - 3) < .1 && Math.abs(far[1] - 10) < .2 && far[2] > 19, far.map(x => x.toFixed(1)).join(' '));
}

// Waiting at the line, then riding: the riding starts where the bike set off.
{
  const waiting = [...Array.from({ length: 300 }, () => ({ facing: 1 })), ...Array.from({ length: 120 }, () => ({ facing: 1, accelerating: true }))];
  const { recorder } = ride(waiting, new Set());
  check('the riding starts where the bike set off, not at the wait', recorder.setOff === 300, `set off at step ${recorder.setOff}`);
}

// Going back from a crash and carrying on: what is left must be one run that
// replays from the start, the crash gone, and can go back again.
{
  const { recorder } = ride(crashing, new Set());
  // Before the bike leans back into its loop.
  const back = 180;
  let live = recorder.cut(back);
  check('a run cut before its crash is the ride as it was then', recorder.steps === back && live.status === 'running' && live.steps === back, `${recorder.steps} steps, ${live.status}`);
  const inputs = crashing.slice(0, back);
  const carryOn = steps => {
    for (let step = 0; step < steps; step++) {
      const input = { facing: live.facing };
      stepRide(live, input);
      recorder.note(live, input);
      inputs.push(input);
    }
  };
  carryOn(300);
  live = recorder.cut(back + 130);
  inputs.length = back + 130;
  carryOn(90);
  const again = createRide(trail, { seed: SEED });
  for (const input of inputs) stepRide(again, input);
  check('and carried on, twice over, it replays as one run', pose(again) === pose(live) && again.status === 'running' && pose(recorder.at(inputs.length)) === pose(live), again.status);
  recorder.cut(0);
  check('cut to the line, it has not set off', recorder.steps === 0 && recorder.setOff === 0 && recorder.copies === 1, `${recorder.steps} steps, ${recorder.copies} copies`);
}

if (failures) {
  console.error(`Rewind test failed: ${failures} check${failures === 1 ? '' : 's'}.`);
  process.exit(1);
}
console.log('Rewind test passed.');
