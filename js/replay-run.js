// @ts-check
// A recorded run being watched, kept so that any moment of it can be shown:
// it is ridden through ahead of the picture, a little each frame, with a copy
// of the ride kept every so often, as the rewind does (see js/rewind.js).
// Moments are counted in steps of the recording, from `first`, where the idle
// lead-in ends.
import { STEP } from './config.js';
import { createRewindRecorder } from './rewind.js';
import { stepRide } from './ride.js';

// How far back Previous looks past the apple just picked up, so pressing it
// again while the replay plays on reaches the one before.
const PREVIOUS_REACH = Math.round(.5 / STEP);
// Turning around takes a single step, so its button stays lit this long.
const TURN_SHOWN = Math.round(.2 / STEP);
// How long before a moment it is ridden to for what follows the ride as drawn,
// enough for the rider's hair to swing as it did.
const LEAD_IN = Math.round(.5 / STEP);

/**
 * @param {import('./types.js').Ride} ride a fresh ride on the run's trail, with its seed, which reading ahead uses up
 * @param {import('./types.js').RideInput[]} inputs the recording, one input a step
 * @param {number} first the step the replay starts at
 * @param {(wet: import('./cosmetics.js').Wetness, ride: import('./types.js').Ride) => void} soak
 *   steps how wet the rider is (soakRider in js/effects.js), which takes too long to dry to be ridden to
 */
export function createReplayRun(ride, inputs, first, soak) {
  const recorder = createRewindRecorder();
  recorder.start(ride, ride.seed);
  // The last moment that can be shown: the step before the finish, so playing
  // on from it still ends the replay.
  const last = Math.max(first, inputs.length - 1);
  /** The steps the apples were picked up at, as far as the run has been read. @type {number[]} */
  const apples = [];
  const wet = { boots: 0, legs: 0, body: 0, head: 0 };
  /** How wet the rider is after each step from `first`. */
  const wetness = [{ ...wet }];

  function readStep() {
    const input = inputs[recorder.steps];
    stepRide(ride, input);
    recorder.note(ride, input);
    if (recorder.steps > first) {
      soak(wet, ride);
      wetness.push({ ...wet });
    }
    while (apples.length < ride.collected) apples.push(recorder.steps);
  }

  function readTo(step) {
    while (recorder.steps < step) readStep();
  }

  return {
    first, last, apples,

    /** Reads on for `budget` milliseconds, or to the end of the run. */
    readAhead(budget) {
      const until = performance.now() + budget;
      while (recorder.steps < inputs.length && performance.now() < until) readStep();
    },

    /** The nearest moment to `step` that can be shown. */
    clamp: step => Math.min(last, Math.max(first, Math.round(step))),

    /**
     * The ride as it was after `step` steps. `follow` is shown the ride on
     * its way there, with the seconds since it last was, 0 at first.
     * @param {number} step
     * @param {(ride: import('./types.js').Ride, dt: number) => void} [follow]
     */
    at(step, follow) {
      readTo(step);
      if (!follow) return recorder.at(step);
      const from = Math.max(first, step - LEAD_IN);
      const ride = recorder.at(from);
      follow(ride, 0);
      for (let at = from; at < step; at++) {
        stepRide(ride, inputs[at]);
        follow(ride, STEP);
      }
      return ride;
    },

    /** How wet the rider is after `step` steps. */
    wetnessAt(step) {
      readTo(step);
      return wetness[step - first];
    },

    /** The moment the apple before `step` was picked up, or the start. */
    previousApple(step) {
      readTo(step);
      return apples.findLast(apple => apple < step - PREVIOUS_REACH) ?? first;
    },

    /** The moment the next apple after `step` is picked up, or the end. */
    nextApple(step) {
      const next = () => apples.find(apple => apple > step);
      while (next() === undefined && recorder.steps < inputs.length) readStep();
      return Math.min(last, next() ?? last);
    },

    /** The ride controls the rider held at `step`, by action, and the turn they just made. */
    heldAt(step) {
      const at = Math.min(inputs.length, Math.max(first + 1, step)) - 1;
      const input = inputs[at];
      /** @type {Set<string>} */
      const held = new Set();
      if (!input) return held;
      if (input.accelerating) held.add('up');
      if (input.braking) held.add('down');
      if (input.leanInput < 0) held.add('back');
      if (input.leanInput > 0) held.add('forward');
      const before = inputs.slice(Math.max(first, at - TURN_SHOWN), at);
      if (before.some(({ facing }) => facing !== input.facing)) held.add('flip');
      return held;
    },
  };
}
