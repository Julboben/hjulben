// @ts-check
// Fireworks for a new world record, on a layer of their own between the
// results' dimming and their card, in pixels as big as the scene's. The scene
// is at rest behind the results, so its outline is taken once and hides the
// fireworks like land in front of the sky, and nothing else is drawn again.
// Each star's place follows from its burst's age, so the show is the same at
// any frame rate. Purely cosmetic, outside the simulation, so it may use
// Math.random and Math.sin.
import { TAU } from './config.js';
import { KINDS, SHOW, planShow } from './fireworks-plan.js';
import { reducedMotion } from './state.js';

/**
 * @typedef {import('./fireworks-plan.js').Outline} Outline
 * @typedef {import('./fireworks-plan.js').View} View
 */

/**
 * Each burst's colours: a star burns down through them, and goes out before
 * it gets dark, as a dark star is a speck of dirt against the sky.
 * @type {Record<import('./fireworks-plan.js').Hue, string[]>}
 */
const NIGHT_RAMPS = {
  gold: ['#fffbe6', '#ffe58a', '#ffc23d', '#e08a2e'],
  red: ['#fff0ea', '#ff9a86', '#ff5a4a', '#d63c44'],
  blue: ['#f0fbff', '#a8e4ff', '#58bdf5', '#3d8fd6'],
  green: ['#f4ffe8', '#bdf59a', '#74d968', '#46ad5a'],
  violet: ['#faf2ff', '#d6b8ff', '#ab82ff', '#8562dc'],
  pink: ['#fff2f6', '#ffb0c8', '#ff7aa2', '#dc5288'],
};
/** Deeper, for a bright sky, which washes pale colours out. @type {typeof NIGHT_RAMPS} */
const DAY_RAMPS = {
  gold: ['#ffffff', '#ffe04a', '#ffb31a', '#e87612'],
  red: ['#ffffff', '#ff7a5e', '#f8332c', '#c81f2c'],
  blue: ['#ffffff', '#8fe0ff', '#2ea6ff', '#1a6cd2'],
  green: ['#ffffff', '#b2ff7a', '#3fd648', '#189a3c'],
  violet: ['#ffffff', '#d3a6ff', '#9a55ff', '#6a30d0'],
  pink: ['#ffffff', '#ff9cc4', '#ff4a90', '#cf2468'],
};
const FLASH = '#fffbe6';
/** A climbing rocket's sparks, from its head down: how many of each colour. @type {[number, string][]} */
const ROCKET_SPARKS = [[1, FLASH], [2, '#ffd46a'], [3, '#f0983c'], [4, '#c86a34']];
/** Seconds between a rocket's sparks. */
const SPARK_GAP = .022;

/**
 * @typedef {{ vx: number, vy: number, life: number, ramp: string[] }} Star
 * @typedef {{ at: number, x: number, y: number, from: number, flight: number, sway: number, radius: number,
 *   kind: keyof typeof KINDS, glow: string, stars: Star[] }} Rocket `from` is how far down it leaves
 */

/**
 * The show's rockets, for a plan of where they burst.
 * @param {ReturnType<typeof planShow>} plan
 * @param {View} view
 * @param {boolean} bright whether they burst in a bright sky
 * @returns {Rocket[]}
 */
function buildRockets({ setting, outline, places }, { width, height }, bright) {
  const ramps = bright && setting === 'sky' ? DAY_RAMPS : NIGHT_RAMPS;
  return SHOW.map(([at, , kind, hue, core], index) => {
    const { x, y, radius } = places[index], spec = KINDS[kind];
    let from = y + 150;
    if (outline) {
      // It climbs out from behind what is under it.
      from = Math.round(y);
      while (from < height && !outline.solid[from * width + Math.round(x)]) from++;
      from = setting === 'cave' ? Math.max(from + 3, y + 10) : Math.max(from + 12, y + 60);
    }
    /** @type {Star[]} */ const stars = [];
    const add = (/** @type {number} */ count, /** @type {string[]} */ ramp, /** @type {(i: number) => number} */ out) => {
      for (let i = 0; i < count; i++) {
        const angle = TAU * (i + (kind === 'ring' ? 0 : Math.random() * .5)) / count;
        // Stars come to rest about speed / drag from the centre.
        const speed = out(i) * radius * spec.drag;
        stars.push({ vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: spec.life * (.78 + Math.random() * .22), ramp });
      }
    };
    add(spec.count, ramps[hue], i => {
      if (kind === 'ring') return 1;
      // A shell seen from the side: most of its stars near the rim.
      if (kind === 'peony') return i % 3 ? .9 + Math.random() * .1 : .55 + Math.random() * .2;
      return .55 + Math.random() * .45;
    });
    add(spec.core, ramps[core], () => .32 + Math.random() * .12);
    return { at, x, y, from: Math.min(height, from), flight: .75 + Math.random() * .2, sway: (Math.random() - .5) * 10, radius, kind, glow: ramps[hue][1], stars };
  });
}

/** Noise from a number, 0 to 1: a star that twinkles by it does so alike at any frame rate. */
const noise = (/** @type {number} */ n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** @param {OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D} ctx @param {number} cx @param {number} cy @param {number} radius */
function disc(ctx, cx, cy, radius) {
  const r = Math.round(radius), x = Math.round(cx), y = Math.round(cy);
  for (let row = -r; row <= r; row++) {
    const half = Math.round(Math.sqrt(r * r - row * row));
    ctx.fillRect(x - half, y + row, half * 2 + 1, 1);
  }
}

/** A rocket `t` seconds into its climb, braking to a stop at the top and shedding sparks. @param {CanvasRenderingContext2D} ctx @param {Rocket} rocket @param {number} t */
function drawClimb(ctx, { x, y, from, flight, sway }, t) {
  let spark = 0;
  for (const [count, color] of ROCKET_SPARKS) {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++, spark++) {
      const then = t - spark * SPARK_GAP;
      if (then < 0) return;
      const left = (1 - then / flight) ** 2;
      const drift = spark > 3 ? Math.round((noise(Math.floor(then * 45)) - .5) * 3) : 0;
      ctx.fillRect(Math.round(x + sway * left) + drift, Math.round(y + (from - y) * left), 1, spark < 2 ? 2 : 1);
    }
  }
}

/** A burst's stars, `t` seconds after it opened. @param {CanvasRenderingContext2D} ctx @param {Rocket} rocket @param {number} t @param {boolean} bright */
function drawBurst(ctx, { x, y, kind, stars }, t, bright) {
  const { drag, fall, trail, steps } = KINDS[kind];
  if (t < .07) {
    ctx.fillStyle = FLASH;
    disc(ctx, x, y, 4);
  }
  // Every tail before any head, so no head is under another star's tail.
  for (let step = steps; step >= 0; step--) {
    const back = step / steps, then = t - trail * back;
    if (then < 0) continue;
    const slowed = (1 - Math.exp(-drag * then)) / drag, drop = fall * (then - slowed) / drag;
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i], age = t / star.life;
      if (age > 1) continue;
      // Dying stars twinkle out, and a long tail is glitter rather than a line.
      if (age > .68 && noise(i * 7 + step + Math.floor(t * 15) * 13) < (age - .6) * 2.1) continue;
      if (steps > 6 && back > .35 && noise(i * 5 + Math.floor(then * 30)) < back * (kind === 'palm' ? .4 : .75)) continue;
      const shade = (age < .12 ? 0 : age < .4 ? 1 : 2) + (back > .66 ? 2 : back > .15 ? 1 : 0);
      ctx.fillStyle = star.ramp[Math.min(3, shade)];
      const big = step === 0 && age < .55 && kind !== 'willow' && (kind === 'palm' || i % (bright ? 2 : 3) === 0);
      const side = big ? 2 : 1;
      ctx.fillRect(Math.round(x + star.vx * slowed), Math.round(y + star.vy * slowed + drop), side, side);
    }
  }
}

/** A burst's flash on the air round it and the land under it, in flat steps like the lamps' light. @param {CanvasRenderingContext2D} ctx @param {Rocket} rocket @param {number} t */
function drawGlow(ctx, { x, y, radius, glow }, t) {
  const strength = Math.max(0, 1 - t / .7) ** 2;
  if (strength < .02) return;
  ctx.fillStyle = glow;
  ctx.globalAlpha = .045 * strength;
  for (let ring = 1; ring <= 7; ring++) disc(ctx, x, y, radius * (.1 + 1.5 * ring / 7));
  ctx.globalAlpha = 1;
}

/**
 * What the show is staged in. `rider` is in device pixels of `scene` from its
 * top left, `pixel` how many of them the art's pixels take, `pills` are the
 * counters over the scene, which the fireworks go behind, and `notices` what
 * lies over the results.
 * @typedef {{ scene: HTMLCanvasElement, card: Element, pills: Iterable<Element>, notices: Element[],
 *   rider: { x: number, y: number }, pixel: number, bright: boolean, outline: (cave: boolean) => Outline }} Stage
 */

/**
 * @param {HTMLCanvasElement} canvas the layer, over the results' dimming and under their card
 * @param {{ onLaunch?: (x: number, flight: number) => void, onBurst?: (x: number) => void }} [sounds]
 *   called as a rocket goes up, with how long (s) it climbs, and as it
 *   bursts, with where across the view (0 … 1), so the sound can come from there
 */
export function createFireworks(canvas, { onLaunch = () => {}, onBurst = () => {} } = {}) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  /** How long the show has been going (s), or null when there is none. @type {number | null} */
  let time = null;
  /** @type {{ rockets: Rocket[], hidden: OffscreenCanvas | null, bright: boolean } | null} */
  let staged = null;

  /** Starts a show, from the top if one is going. */
  function play() {
    // A flashing sky is the kind of motion reduced-motion riders opt out of.
    if (reducedMotion) return;
    time = 0;
    staged = null;
  }

  function stop() {
    time = null;
    staged = null;
    canvas.hidden = true;
  }

  /** Sizes the layer to the scene, pixel for pixel, and plans the show for what is in view. @param {Stage} stage */
  function setUp({ scene, card, pills, notices, rider, pixel, bright, outline }) {
    const frame = scene.getBoundingClientRect(), unit = pixel * frame.width / scene.width;
    const inScene = (/** @type {Element} */ element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { left: (left - frame.left) / unit, right: (right - frame.left) / unit, top: (top - frame.top) / unit, bottom: (bottom - frame.top) / unit };
    };
    const width = Math.ceil(scene.width / pixel), height = Math.ceil(scene.height / pixel);
    const pillBoxes = [...pills].map(inScene);
    const view = {
      width, height, card: inScene(card), notices: notices.map(inScene), rider: { x: rider.x / pixel, y: rider.y / pixel },
      outline: (/** @type {boolean} */ cave) => {
        const taken = outline(cave), mask = /** @type {OffscreenCanvasRenderingContext2D} */ (taken.canvas.getContext('2d'));
        for (const box of pillBoxes) {
          const left = Math.max(0, Math.floor(box.left)), top = Math.max(0, Math.floor(box.top)), right = Math.min(width, Math.ceil(box.right)), bottom = Math.min(height, Math.ceil(box.bottom));
          mask.fillRect(left, top, right - left, bottom - top);
          for (let y = top; y < bottom; y++) taken.solid.fill(1, y * width + left, y * width + right);
        }
        return taken;
      },
    };
    const plan = planShow(view);
    canvas.width = width;
    canvas.height = height;
    Object.assign(canvas.style, { left: `${frame.left}px`, top: `${frame.top}px`, width: `${width * unit}px`, height: `${height * unit}px` });
    canvas.hidden = false;
    staged = { rockets: buildRockets(plan, view, bright), hidden: plan.outline?.canvas ?? null, bright: bright && plan.setting === 'sky' };
  }

  /**
   * Carries the show on by `dt` seconds. `stage` is only asked for when the
   * show has to be planned.
   * @param {number} dt @param {() => Stage} stage
   */
  function step(dt, stage) {
    if (time === null) return;
    if (!staged) setUp(stage());
    const { rockets, hidden, bright } = /** @type {NonNullable<typeof staged>} */ (staged);
    const before = time;
    time += dt;
    const passed = (/** @type {number} */ moment) => moment >= before && moment < /** @type {number} */ (time);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let burning = false;
    for (const rocket of rockets) {
      const age = time - rocket.at, burst = age - rocket.flight;
      if (passed(rocket.at)) onLaunch(rocket.x / canvas.width, rocket.flight);
      if (passed(rocket.at + rocket.flight)) onBurst(rocket.x / canvas.width);
      if (burst < KINDS[rocket.kind].life) burning = true;
      if (burst >= 0) drawBurst(ctx, rocket, burst, bright);
      else if (age >= 0) drawClimb(ctx, rocket, age);
    }
    if (!burning) { stop(); return; }
    if (hidden) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(hidden, 0, 0);
    }
    // Under the stars, and over the land as well, which it lights.
    ctx.globalCompositeOperation = 'destination-over';
    for (const rocket of rockets) {
      const burst = time - rocket.at - rocket.flight;
      if (burst >= 0) drawGlow(ctx, rocket, burst);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    play, stop, step,
    /** Whether a show is going. */
    active: () => time !== null,
    /** The view has changed size: the show is planned again for it, and goes on from where it is. */
    refit() { staged = null; },
  };
}
