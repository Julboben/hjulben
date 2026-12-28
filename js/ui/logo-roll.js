// @ts-check
// The logo's wheel rolling into the menu as the game opens: in from the left
// edge, braking beside the title in a puff of dirt, a little past its spot
// and back. It picks up from the tyre rolling on the start-up screen. Like
// the rest of the game's art it moves by whole pixels of its own.
import { reducedMotion } from "../state.js";

// How far the wheel rolls, in its own pixels, between two frames of the
// `logo-roll` icon: its rim turns 11.25 degrees in three, so it never skids.
const FRAME_TRAVEL = 3;
const ROLL_FRAMES = 4;
// Seconds it takes to roll in from beside a wide window's column, about
// ROLL_DISTANCE pixels away, and at most from farther off: a centred title
// on a wide, short window.
const ROLL_SECONDS = 0.6;
const ROLL_DISTANCE = 54;
const MOST_ROLL_SECONDS = 1.2;
// Pixels it rolls past its spot, and where it is as it rocks back, each until
// so many seconds after the roll.
const OVERSHOOT = 3;
/** @type {[x: number, until: number][]} */
const ROCKING = [[OVERSHOOT, 0.08], [2, 0.13], [1, 0.18], [0, 0.24], [-1, 0.3]];
const ROCK_SECONDS = 0.3;
// The dirt flies as the wheel brakes, this long before the roll ends.
const DUST_LEAD = 0.14;
const DUST_SECONDS = 0.5;
const DUST_FRAMES = 6;

/**
 * How the wheel rolls in from `distance` of its own pixels away: how long it
 * takes, and, `t` seconds in, how many pixels it is from its spot and which
 * frame of the `logo-dust` icon flies, or null for none. The trailers roll it
 * the same way (scripts/lib/cutting-page.mjs).
 * @param {number} distance
 */
export function logoRoll(distance) {
  const rollSeconds = Math.min(MOST_ROLL_SECONDS, Math.max(ROLL_SECONDS, (distance / ROLL_DISTANCE) * ROLL_SECONDS));
  const dustFrom = rollSeconds - DUST_LEAD;
  return {
    seconds: rollSeconds + ROCK_SECONDS,
    dustFrom,
    wheelAt(/** @type {number} */ t) {
      if (t < rollSeconds) return Math.round(OVERSHOOT - (distance + OVERSHOOT) * (1 - t / rollSeconds) ** 1.8);
      return ROCKING.find(([, until]) => t - rollSeconds < until)?.[0] ?? 0;
    },
    dustAt(/** @type {number} */ t) {
      const frame = Math.floor(((t - dustFrom) / DUST_SECONDS) * DUST_FRAMES);
      return frame >= 0 && frame < DUST_FRAMES ? frame : null;
    },
  };
}

/** Which frame of the `logo-roll` icon shows the wheel turned as far as it is at `x`. */
export function rollFrame(/** @type {number} */ x) {
  return ((Math.round(x / FRAME_TRAVEL) % ROLL_FRAMES) + ROLL_FRAMES) % ROLL_FRAMES;
}

/** Which frame of a strip of `count` shows, as the icons' background-position. */
const frameAt = (index, count) => `${(index / (count - 1)) * 100}% 0`;

/**
 * Rolls the wheel in `logo` from the left edge of `screen` to its spot, and
 * runs `stopped` once it stands still. With reduced motion it stays put.
 * @param {HTMLElement} logo
 * @param {HTMLElement} screen
 * @param {() => void} stopped
 */
export function rollLogoIn(logo, screen, stopped) {
  if (reducedMotion) return;
  const wheel = /** @type {HTMLElement} */ (logo.firstElementChild);
  const pixel = parseFloat(getComputedStyle(logo).getPropertyValue("--px"));
  const distance = Math.ceil((logo.getBoundingClientRect().right - screen.getBoundingClientRect().left) / pixel);
  const { seconds, dustFrom, wheelAt } = logoRoll(distance);
  // One keyframe for each pixel it moves, held until the next.
  /** @type {Keyframe[]} */
  const keyframes = [];
  let last = NaN;
  for (let t = 0; t < seconds; t += 1 / 240) {
    const x = wheelAt(t);
    if (x === last) continue;
    last = x;
    keyframes.push({
      offset: t / seconds, easing: "step-end",
      transform: `translateX(calc(${x} * var(--px)))`,
      backgroundPosition: frameAt(rollFrame(x), ROLL_FRAMES),
    });
  }
  keyframes.push({ offset: 1, transform: "none", backgroundPosition: frameAt(0, ROLL_FRAMES) });

  const dust = document.createElement("span");
  dust.className = "menu-logo-dust";
  dust.dataset.icon = "logo-dust";
  logo.append(dust);
  const puff = dust.animate(
    Array.from({ length: DUST_FRAMES + 1 }, (_, index) => ({
      offset: index / DUST_FRAMES, easing: "step-end", visibility: "visible",
      backgroundPosition: frameAt(Math.min(index, DUST_FRAMES - 1), DUST_FRAMES),
    })),
    { delay: dustFrom * 1000, duration: DUST_SECONDS * 1000 },
  );

  logo.classList.add("rolling");
  wheel.dataset.icon = "logo-roll";
  const roll = wheel.animate(keyframes, { duration: seconds * 1000 });
  Promise.all([roll.finished, puff.finished]).then(() => {
    dust.remove();
    wheel.dataset.icon = "logo";
    logo.classList.remove("rolling");
    stopped();
  });
}
