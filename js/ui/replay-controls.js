// @ts-check
// The controls of a replay: a timeline with the apples where they were picked
// up, buttons to pause, step and go from apple to apple, and its speed. The
// bike's own controls show what the rider is doing meanwhile (`mirror` in
// js/input.js), or small icons do where they don't fit (css/game/replay.css).
import { STEP } from '../config.js';
import { $, timeText } from '../state.js';

const SPEEDS = [.25, .5, 1, 2];
// Steps a press of the step buttons moves: a thirtieth of a second, as a
// single step barely shows.
const STEP_SIZE = Math.round(1 / 30 / STEP);
// With more apples than this, icons would cover each other, so each is a tick.
const MOST_ICONS = 12;

/**
 * @param {{
 *   seek: (step: number) => void,
 *   play: () => void,
 *   pause: () => void,
 *   playing: () => boolean,
 *   ride: () => void,
 *   focusGame: () => void,
 * }} hooks `seek` shows a moment of the run, `ride` leaves it for a run of the
 *   player's own, and the rest play and pause it
 */
export function createReplayControls({ seek, play, pause, playing, ride, focusGame }) {
  const root = $('replay-controls'), marks = $('replay-marks');
  const timeline = /** @type {HTMLInputElement} */ ($('replay-timeline'));
  const speedButtons = /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[data-speed]'));
  const inputIcons = /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[data-shows-input]'));

  /** @type {ReturnType<typeof import('../replay-run.js').createReplayRun> | null} */
  let run = null;
  let step = 0, speed = 1;
  /** Whether to play on once the timeline is let go of; null while nobody holds it. @type {boolean | null} */
  let playAfter = null;

  function setSpeed(next) {
    speed = next;
    for (const button of speedButtons) button.setAttribute('aria-pressed', String(Number(button.dataset.speed) === speed));
  }

  /** How far along the timeline a step is, from 0 to 1. */
  const along = at => (at - run.first) / Math.max(1, run.last - run.first);

  function addMarks() {
    for (const apple of run.apples.slice(marks.children.length)) {
      const mark = document.createElement('span');
      if (!marks.hasAttribute('data-ticks')) mark.dataset.icon = 'apple';
      mark.style.setProperty('--along', String(along(apple)));
      marks.append(mark);
    }
  }

  /** @param {boolean} on */
  function showPlaying(on) {
    const button = $('replay-play');
    const label = on ? 'Pause' : 'Play';
    if (button.getAttribute('aria-label') === label) return;
    button.setAttribute('aria-label', label);
    /** @type {HTMLElement} */ (button.firstElementChild).dataset.icon = on ? 'pause' : 'play';
  }

  const actions = {
    toggle() {
      if (playing()) pause();
      else {
        // At the end there is nothing left to play but the run again.
        if (step >= run.last) seek(run.first);
        play();
      }
    },
    /** @param {number} direction */
    step(direction) {
      pause();
      seek(step + direction * STEP_SIZE);
    },
    /** @param {number} direction */
    apple(direction) {
      seek(direction < 0 ? run.previousApple(step) : run.nextApple(step));
    },
    /** @param {number} direction */
    speed(direction) {
      const next = SPEEDS[SPEEDS.indexOf(speed) + direction];
      if (next) setSpeed(next);
    },
  };

  /** @param {string} id @param {() => void} act */
  const onClick = (id, act) => $(id).addEventListener('click', () => { act(); focusGame(); });
  onClick('replay-play', actions.toggle);
  onClick('replay-step-back', () => actions.step(-1));
  onClick('replay-step-forward', () => actions.step(1));
  onClick('replay-previous', () => actions.apple(-1));
  onClick('replay-next', () => actions.apple(1));
  onClick('replay-ride', ride);
  for (const button of speedButtons) {
    button.addEventListener('click', () => { setSpeed(Number(button.dataset.speed)); focusGame(); });
  }

  // The replay waits while the timeline is held, and plays on from where it
  // is let go. A key on it moves it without holding it.
  timeline.addEventListener('pointerdown', () => { playAfter = playing(); pause(); });
  timeline.addEventListener('input', () => seek(Number(timeline.value)));
  const letGo = () => {
    if (playAfter === null) return;
    const on = playAfter;
    playAfter = null;
    if (on) play();
    focusGame();
  };
  timeline.addEventListener('pointerup', letGo);
  timeline.addEventListener('pointercancel', letGo);

  return {
    /** How many times faster than it was ridden the replay plays. */
    get speed() { return speed; },

    /**
     * Shows the controls for a run.
     * @param {NonNullable<typeof run>} next
     * @param {{ time: number, apples: number }} about its time, and how many apples the trail has
     */
    open(next, { time, apples }) {
      run = next;
      playAfter = null;
      timeline.min = String(run.first);
      timeline.max = String(run.last);
      marks.replaceChildren();
      marks.toggleAttribute('data-ticks', apples > MOST_ICONS);
      $('replay-length').textContent = timeText(time);
      setSpeed(1);
      root.hidden = false;
    },

    close() {
      run = null;
      root.hidden = true;
    },

    /**
     * Shows where the replay has got to.
     * @param {number} at the step
     * @param {number} seconds the run's clock there
     * @param {Set<string>} held what the rider holds (see heldAt in js/replay-run.js)
     */
    update(at, seconds, held) {
      step = run.clamp(at);
      timeline.value = String(step);
      root.style.setProperty('--played', String(along(step)));
      const time = timeText(seconds);
      if ($('replay-time').textContent !== time) $('replay-time').textContent = time;
      const on = playing();
      // Read out as the timeline is moved, not over and over as it plays.
      if (!on) timeline.setAttribute('aria-valuetext', time);
      showPlaying(on);
      addMarks();
      run.apples.forEach((apple, index) => marks.children[index].toggleAttribute('data-ahead', apple > step));
      for (const icon of inputIcons) icon.classList.toggle('held', held.has(icon.dataset.showsInput));
    },

    /**
     * Takes a key's or a gamepad's press meant for the replay: the ride
     * controls work it, as the bike has a rider.
     * @param {string} action
     * @param {{ repeat?: boolean, shift?: boolean }} [how]
     * @returns {boolean} whether it was one
     */
    press(action, { repeat = false, shift = false } = {}) {
      const direction = { back: -1, forward: 1, 'nav-left': -1, 'nav-right': 1 }[action];
      if (direction) {
        if (!shift) actions.step(direction);
        else if (!repeat) actions.apple(direction);
      } else if (repeat) return ['flip', 'up', 'down'].includes(action);
      else if (action === 'flip' || action === 'confirm') actions.toggle();
      else if (action === 'up' || action === 'nav-up') actions.speed(1);
      else if (action === 'down' || action === 'nav-down') actions.speed(-1);
      else if (action === 'tab-prev') actions.apple(-1);
      else if (action === 'tab-next') actions.apple(1);
      else return false;
      return true;
    },
  };
}
