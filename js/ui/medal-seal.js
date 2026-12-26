// @ts-check
// The medal a run has just won, landing on the results card's top edge: it
// drops in spinning like a coin, lands with a little bounce, sparkles and
// catches a glint. It is drawn again every frame at its own few pixels, so it
// stays on the game's pixel grid however far it has turned.
import { reducedMotion } from "../state.js";
import { MEDAL_RADIUS, drawMedal, medalShades } from "./medal-art.js";
import { SPARKLE_SIZES, drawSparkle } from "./flourish.js";

// The canvas, in the medal's pixels: room round the medal for the sparkles
// and above it for the drop. The medal comes to rest at REST_X, REST_Y;
// css/game/results.css places the canvas so that sits on the card's edge.
const WIDTH = 31;
const HEIGHT = 34;
const REST_X = 15;
const REST_Y = 22;
const DROP = 20;
// Seconds from the start: the spin slowing to a stop, the fall, when the
// medal has landed (and its rung on the ladder fills), the glint, and the end.
const SPIN = 1.1;
const TURNS = 4;
const FALL = 0.5;
const BOUNCE = 0.3;
const LANDED = 1.15;
const GLINT = 1.3;
const GLINT_FOR = 0.35;
const DONE = 1.7;
// Four sparkles round the medal as it lands: where, and how long after.
const SPARKLES = [[-11, -6, 0], [11, -4, 0.08], [-9, 6, 0.16], [12, 7, 0.06]];
const SPARKLE_FROM = 0.55;
const SPARKLE_FOR = 0.42;

const easeOut = (/** @type {number} */ t) => 1 - (1 - t) ** 3;

/**
 * The canvas a medal lands on, from the results card.
 * @param {HTMLCanvasElement} canvas
 */
export function createMedalSeal(canvas) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  let frame = 0;
  // When the medal has come to rest, by performance.now().
  let restsAt = 0;

  /** Everything as it stands `t` seconds in. @param {import("./medal-art.js").MedalShades} shades */
  function draw(shades, t) {
    context.clearRect(0, 0, WIDTH, HEIGHT);
    const theta = t < SPIN ? -TURNS * 2 * Math.PI * (1 - easeOut(t / SPIN)) : 0;
    const fall = Math.min(t / FALL, 1);
    const lift = fall < 1
      ? Math.round(-DROP * (1 - fall * fall))
      : -Math.round(2 * Math.sin(Math.min((t - FALL) / BOUNCE, 1) * Math.PI));
    const glint = t >= GLINT && t < GLINT + GLINT_FOR
      ? Math.round(-2 * MEDAL_RADIUS - 1 + ((t - GLINT) / GLINT_FOR) * (4 * MEDAL_RADIUS + 2))
      : null;
    drawMedal(context, shades, { x: REST_X, y: REST_Y + lift, turn: theta, glint });
    for (const [x, y, delay] of SPARKLES) {
      const age = t - SPARKLE_FROM - delay;
      if (age < 0 || age >= SPARKLE_FOR) continue;
      drawSparkle(context, REST_X + x, REST_Y + y, SPARKLE_SIZES[Math.floor((age / SPARKLE_FOR) * SPARKLE_SIZES.length)], shades.shine);
    }
  }

  /**
   * Shows `medal` landing, and calls `landed` as it lands. With reduced
   * motion it is simply there, already landed.
   * @param {string} medal
   * @param {() => void} landed
   */
  function play(medal, landed) {
    cancelAnimationFrame(frame);
    canvas.hidden = false;
    canvas.dataset.medal = medal;
    const shades = medalShades(canvas);
    if (reducedMotion) {
      draw(shades, DONE);
      restsAt = 0;
      landed();
      return;
    }
    const start = performance.now();
    restsAt = start + DONE * 1000;
    let down = false;
    const step = (/** @type {number} */ now) => {
      const t = Math.min((now - start) / 1000, DONE);
      draw(shades, t);
      if (!down && t >= LANDED) {
        down = true;
        landed();
      }
      if (t < DONE) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function hide() {
    cancelAnimationFrame(frame);
    restsAt = 0;
    canvas.hidden = true;
  }

  /** How many ms until the medal is at rest, for what should wait its turn. */
  const restsIn = () => Math.max(0, restsAt - performance.now());

  return { play, hide, restsIn };
}
