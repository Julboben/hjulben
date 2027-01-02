// @ts-check
// How a fireball looks: the lava swells under it, it bursts out in a splash
// and flies with a tail of flames behind it, and splashes back in. All of it
// follows from how long the run has lasted, so a rewind and a replay show each
// ball just as it was, and it moves with reduced motion too.
import { STEP } from "./config.js";
import { ART_PIXEL, snap } from "./drawing-tools.js";
import { FIREBALL_RADIUS, fireballX, flyingFireballs } from "./lava.js";
import { LAVA_COLORS, LAVA_GLOW, noise } from "./lava-art.js";
import { fireballBeat } from "./fireballs.js";

// Sizes below are in art pixels, as the ball is drawn.
const RADIUS = FIREBALL_RADIUS / ART_PIXEL;
const SPLASH_SECONDS = 0.7;
const FASTEST = 420;

/** @typedef {{ x: number, y: number, width: number, height: number, tone: number }} Cell a rectangle of one of LAVA_COLORS, in world space */
/** @typedef {{ x: number, y: number, reach: number }} Glow */

/**
 * What a body's fireballs look like `steps` physics steps into a run: the
 * rectangles to fill, and where they glow. Null while there is nothing to see.
 * @param {import('./types.js').Water} body
 * @param {number} steps
 * @returns {{ cells: Cell[], glows: Glow[] } | null}
 */
export function fireballArt(body, steps) {
  /** @type {Cell[]} */
  const cells = [];
  /** @type {Glow[]} */
  const glows = [];
  const surface = snap(body.y), time = steps * STEP;
  for (const fireball of body.fireballs ?? []) {
    const x = snap(fireballX(body, fireball));
    // Cells are counted from the ball's column and from the surface, and
    // whatever is under the surface is hidden by the lava.
    const put = (across, up, width, height, tone) => {
      const shown = Math.min(height, up);
      if (width > 0 && shown > 0)
        cells.push({ x: x + across * ART_PIXEL, y: surface - up * ART_PIXEL, width: width * ART_PIXEL, height: shown * ART_PIXEL, tone });
    };
    const { age, swell } = fireballBeat(fireball, steps);
    if (swell > 0) {
      drawSwell(put, swell, time, x);
      glows.push({ x, y: surface - 6, reach: 0.9 * swell });
    }
    if (age === null) continue;
    splash(put, age * STEP, x);
    splash(put, secondsSinceLanding(body, fireball, steps, age), x + 1);
  }
  for (const { x, y, speed, age } of flyingFireballs(body, steps)) {
    drawBall(cells, snap(x), snap(y), surface, speed, time, age * STEP);
    glows.push({ x, y, reach: 1 });
  }
  return cells.length ? { cells, glows } : null;
}

/** How long ago a ball fell back in, for its splash; negative while it is in the air or once the splash is over. */
function secondsSinceLanding(body, fireball, steps, age) {
  const alone = { ...body, fireballs: [fireball] };
  const over = Math.min(age, Math.ceil(SPLASH_SECONDS / STEP));
  const inAir = (ago) => flyingFireballs(alone, steps - ago).length > 0;
  if (inAir(0) || !inAir(over)) return -1;
  // It was in the air and no longer is, so halve the time between the two.
  let landed = 0, flying = over;
  while (flying - landed > 1) {
    const middle = (landed + flying) >> 1;
    if (inAir(middle)) flying = middle;
    else landed = middle;
  }
  return landed * STEP;
}

/** The pale dome that says a ball is coming, with sparks leaping off it. */
function drawSwell(put, swell, time, seed) {
  const across = 3 + swell * 9, tall = across * 0.75;
  for (let row = 0; row < tall; row++) {
    const half = Math.round(Math.sqrt(1 - (row / tall) ** 2) * across);
    put(-half, row + 1, 2 * half, 1, row > across * 0.5 ? 1 : row > across * 0.25 ? 2 : 3);
  }
  put(-Math.round(across * 0.4), Math.round(across * 0.5), 2, 1, 0);
  for (let index = 0; index < 5; index++) {
    const life = (time * 1.6 + index / 5) % 1;
    put(Math.round((noise(index, seed) - 0.5) * 26), Math.round(life * 18 * swell) + 1, 1, 1, 2);
  }
}

/** Gobs of melt thrown up as a ball breaks the surface, `seconds` ago. */
function splash(put, seconds, seed) {
  if (seconds < 0 || seconds > SPLASH_SECONDS) return;
  for (let index = 0; index < 14; index++) {
    const aside = (noise(index, seed) - 0.5) * 90, thrown = 60 + noise(index, seed + 3) * 90;
    const up = thrown * seconds - 175 * seconds * seconds;
    put(Math.round(aside * seconds + (noise(index, seed + 7) - 0.5) * 8), Math.round(up) + 1, noise(index, 4) > 0.5 ? 2 : 1, 2, 1 + (index % 4));
  }
}

function drawBall(cells, x, y, surface, speed, time, age) {
  const put = (across, down, width, tone) => {
    const top = y + down * ART_PIXEL;
    if (width > 0 && top < surface) cells.push({ x: x + across * ART_PIXEL, y: top, width: width * ART_PIXEL, height: ART_PIXEL, tone });
  };
  // The flames trail behind the way it flies, and gather round it at the top.
  const behind = speed > 0 ? 1 : -1, long = Math.round(12 + Math.min(1, Math.abs(speed) / FASTEST) * 26), flicker = Math.floor(time * 12);
  for (let back = long; back >= 0; back--) {
    const along = back / long, half = (1 - along) ** 0.8 * 9;
    const left = Math.round(half - noise(back >> 1, flicker) * 3 * (along + 0.2));
    const right = Math.round(half - noise(back >> 1, flicker + 9) * 3 * (along + 0.2));
    const sway = Math.round(Math.sin(time * 9 + back * 0.35) * 2.2 * along);
    put(sway - left, behind * back, left + right, along < 0.45 ? 4 : 5);
    const inner = Math.round((left + right) * (along < 0.6 ? 0.62 : 0.3));
    put(sway - (inner >> 1), behind * back, inner, along < 0.3 ? 2 : along < 0.6 ? 3 : 4);
  }
  // Sparks left behind on the way.
  for (let index = 1; index <= 6; index++) {
    const ago = 0.08 * index + 0.03 * noise(index, 5);
    if (ago < age) put(Math.round((noise(index, 7) - 0.5) * 14), Math.round((speed * ago) / ART_PIXEL), 1, 1 + (index % 3));
  }
  // The ball itself, white-hot towards the way it flies, with flecks of crust
  // turning on it. Each row is filled a stretch of one tone at a time.
  const edge = Math.ceil(RADIUS);
  for (let down = -edge; down < edge; down++) {
    let from = -edge, held = -1;
    for (let across = -edge; across <= edge; across++) {
      const tone = across < edge ? ballTone(across + 0.5, down + 0.5, behind, time) : -1;
      if (tone === held) continue;
      if (held >= 0) put(from, down, across - from, held);
      from = across;
      held = tone;
    }
  }
}

/** Which of LAVA_COLORS a pixel of the ball is, -1 outside it. */
function ballTone(across, down, behind, time) {
  const out = Math.hypot(across, down);
  if (out > RADIUS + 0.1) return -1;
  const turned = Math.atan2(down, across) + time * 1.5;
  if (out > 5.5 && noise(Math.floor(turned * 3.2), 2) > 0.72) return 6;
  const fromFront = Math.hypot(across, down + behind * 3);
  return fromFront < 3.6 ? 0 : fromFront < 5.6 ? 1 : fromFront < 7.6 ? 2 : fromFront < 9.6 ? 3 : 4;
}

/** @param {CanvasRenderingContext2D} ctx in world space */
export function drawFireballs(ctx, { cells }) {
  for (const { x, y, width, height, tone } of cells) {
    ctx.fillStyle = LAVA_COLORS[tone];
    ctx.fillRect(x, y, width, height);
  }
}

// The halo round a ball, from wide and faint to close and bright.
const HALO = [[92, 0.05], [64, 0.07], [40, 0.1]];

/** The glow round the fireballs, added onto everything drawn. `strength` is 1 in the dark. */
export function drawFireballGlow(ctx, { glows }, strength) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = LAVA_GLOW;
  for (const { x, y, reach } of glows)
    for (const [radius, alpha] of HALO) {
      ctx.globalAlpha = alpha * reach * strength;
      for (let down = -radius; down < radius; down += ART_PIXEL) {
        const half = snap(Math.sqrt(radius * radius - down * down));
        ctx.fillRect(snap(x) - half, snap(y) + down, 2 * half, ART_PIXEL);
      }
    }
  ctx.restore();
}
