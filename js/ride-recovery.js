// @ts-check
import { STEP } from './config.js';
import { HOLD_ACTIONS } from './input.js';
import { FLOURISH_SECONDS, GO_BACK_TAP, GO_BACK_TUMBLE, REWIND_SECONDS, SHORTEST_REWIND, goBackSpeed, rewindStep } from './rewind.js';
import { session, reducedMotion } from './state.js';

export function createRideRecovery({ game, input, sounds, overlay, rewindable, restartRide, drawKept, focusGame, onRewind, onCut }) {
  // Restarting with the hands off the controls plays the run back to the
  // start first (see js/rewind.js): the run as kept, and the rewind under
  // way, with how far it has got and the time it shows. With a hand on them,
  // or once one is pressed, the run starts again at once under the flourish:
  // how far it has got, and the time the timer spins down from.
  /** @type {{ time: number, shown: number } | null} */
  let rewind = null;
  /** @type {{ time: number, from: number } | null} */
  let flourish = null;
  // The tape look keeps the rewind's time, and the flourish's.
  game.style.setProperty('--rewind-seconds', `${REWIND_SECONDS}s`);
  game.style.setProperty('--flourish-seconds', `${FLOURISH_SECONDS}s`);

  function startRewind() {
    rewind = { time: 0, shown: session.ride.elapsed };
    onRewind();
    // The rider is getting back on: no more `Rider down`.
    overlay.clearToast();
    game.dataset.rewinding = '';
    sounds.rewind(REWIND_SECONDS);
    focusGame();
  }

  /**
   * Starts the run again at once, under the flourish of the tape look, the
   * timer spinning down from `from`.
   */
  function restartRewound(from) {
    restartRide();
    flourish = { time: 0, from };
    game.dataset.rewound = '';
  }

  /** Spins the timer down with the flourish `dt` seconds on, over `ride`, the new run, and ends it. */
  function stepFlourish(dt, ride) {
    flourish.time += dt;
    const left = Math.max(0, 1 - flourish.time / FLOURISH_SECONDS);
    overlay.setTimer(Math.max(ride.elapsed, flourish.from * left ** 2));
    if (left) return;
    flourish = null;
    delete game.dataset.rewound;
  }

  /** Draws the rewind `dt` seconds on, and starts the run once it is back at the start or a ride control is pressed. */
  function stepRewind(dt) {
    rewind.time += dt;
    if (rewind.time >= REWIND_SECONDS) { restartRide(); return; }
    if (HOLD_ACTIONS.some(action => input.down(action))) { restartRewound(rewind.shown); return; }
    rewind.shown = drawKept(rewindStep(rewindable.setOff, rewindable.steps, rewind.time / REWIND_SECONDS), dt).elapsed;
  }

  function retry() {
    // Pressed again during a rewind, it skips to the run.
    if (rewind) { restartRewound(rewind.shown); return; }
    if (reducedMotion || session.ride.elapsed < SHORTEST_REWIND) { restartRide(); return; }
    // A run worth rewinding is played back to the start first, unless a
    // hand is on the controls, ready to go again: then it starts at once.
    if (HOLD_ACTIONS.some(action => input.down(action))) {
      sounds.rewind(FLOURISH_SECONDS);
      restartRewound(session.ride.elapsed);
    } else startRewind();
  }

  function reset() {
    rewind = null;
    flourish = null;
    delete game.dataset.rewinding;
    delete game.dataset.rewound;
  }

  /**
   * Going back, under way: the step it has reached, the step it must reach
   * (a tap's worth, and before any crash), how long it has been going and
   * when the tape is next heard.
   * @type {{ step: number, least: number, held: number, nextSpool: number } | null}
   */
  let goingBack = null;
  const SPOOL_INTERVAL = .1;

  /**
   * Plays the run backwards for as long as the key is held, from mid-ride or
   * after a crash, then waits there for the rider to carry on. It makes a bot
   * reference of a long, hard trail possible to ride, so only the dev server
   * has it. What is left is one run from the start, which replays as any
   * other does.
   */
  function startGoingBack(ridden) {
    if (ridden <= rewindable.setOff) return false;
    goingBack = {
      step: Math.min(rewindable.steps, ridden + Math.round(GO_BACK_TUMBLE / STEP)),
      least: Math.max(rewindable.setOff, ridden - Math.round(GO_BACK_TAP / STEP)),
      held: 0, nextSpool: 0,
    };
    game.dataset.goingBack = '';
    return true;
  }

  /** Draws the run `dt` seconds further back, and stops once the key is let go of or the start is reached. */
  function stepGoingBack(dt, backKeyHeld) {
    const speed = goBackSpeed(goingBack.held);
    goingBack.held += dt;
    goingBack.step = Math.max(rewindable.setOff, goingBack.step - speed * dt / STEP);
    const holding = backKeyHeld || input.down('tab-prev');
    if (goingBack.step <= rewindable.setOff || (!holding && goingBack.step <= goingBack.least)) { stopGoingBack(); return; }
    if (goingBack.held >= goingBack.nextSpool) {
      sounds.spool(speed);
      goingBack.nextSpool = goingBack.held + SPOOL_INTERVAL;
    }
    drawKept(Math.round(goingBack.step), dt);
  }

  /** Cuts the run where going back has got to, and waits there for a ride control. */
  function stopGoingBack() {
    if (!goingBack) return;
    const step = Math.min(Math.round(goingBack.step), goingBack.least);
    goingBack = null;
    delete game.dataset.goingBack;
    const ride = rewindable.cut(step);
    onCut(ride, step);
  }

  return {
    retry, reset, stepRewind, stepFlourish, startGoingBack, stopGoingBack, stepGoingBack,
    get rewinding() { return rewind !== null; },
    get flourishing() { return flourish !== null; },
    get goingBack() { return goingBack !== null; },
  };
}
