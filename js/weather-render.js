// @ts-check
import { clamp } from "./config.js";
import { ART_PIXEL } from "./drawing-tools.js";
import { WEATHER_COLUMN, weatherGroundAt } from "./weather-fall.js";
import { LAVA_COLORS } from "./lava-art.js";
import { ashDrift, rainSlant, snowDrift, windSign } from "./weather.js";

// Rain and snow: how many particles the view's size scales up to, and the
// lower ceiling on touch screens and in performance mode, where fill rate is
// the tighter budget.
const PARTICLE_SCALE_MAX = 2.2,
  PARTICLE_SCALE_LIGHT = 1.1;

// How far a drop falls past the ground while its splash shows.
const RAIN_SPLASH = ART_PIXEL * 10;

// A stable pseudo-random value in [0, 1) for each drop and attribute.
function rainHash(index, salt) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// Only the horizontal landing position changes between falls. The view's
// particle cap bounds both tables, shared across trails and renderers.
const drops = [];
const flakes = [];
const cinders = [];

// How much of the camera's vertical movement rain and snow follow. Sideways
// they move with the world at their depth, for parallax; up and down they
// keep nearly to the screen, or a rider falling as fast as the flakes would
// see the snow stand still (or rise), and one riding upward would see it
// rush past.
const WEATHER_VERTICAL_PARALLAX = 0.05;

// How many drops or flakes the view's size calls for, relative to a phone's.
function particleScale({ W, H, light }) {
  return clamp((W * H) / (760 * 430), 0.6, light ? PARTICLE_SCALE_LIGHT : PARTICLE_SCALE_MAX);
}

/**
 * Nearer drops are longer, brighter, faster, and shift more as the camera
 * moves. `drift` is how far they blow sideways per unit fallen.
 */
function drawRain(frame, intensity, time, drift) {
  const { ctx, W, H, cameraX, cameraY, trail, reducedMotion, water, bodies } = frame;
  const scale = particleScale(frame);
  // Above about 0.6 the rain builds to a downpour: more, longer, faster
  // drops under a darker sky.
  const storm = Math.max(0, (intensity - 0.6) / 0.4) ** 1.5;
  const count = Math.max(1, Math.round(scale * (160 * intensity ** 1.15 + 240 * storm)));
  const motion = reducedMotion ? 0 : time * 720;
  const spanX = W + 80,
    spanY = H + 70;
  ctx.fillStyle = `rgba(33, 52, 61, ${intensity * 0.12 + storm * 0.1})`;
  ctx.fillRect(0, 0, W, H);
  // One colour for every drop, each with its own alpha: a number is far
  // cheaper to set than a colour string is to build and parse.
  ctx.fillStyle = "rgb(205, 225, 224)";
  const slant = Math.hypot(1, drift);
  const side = Math.sign(drift);
  for (let index = 0; index < count; index++) {
    const { depth, start, speed, offset, extra } = drops[index] ??= {
      depth: 0.45 + rainHash(index, 1) * 0.75,
      start: rainHash(index, 2),
      speed: 0.6 + rainHash(index, 3) * 0.25,
      offset: rainHash(index, 4),
      extra: rainHash(index, 6) * 4,
    };
    const fall =
      start * spanY +
      motion * (speed + storm * 0.45) * depth -
      cameraY * depth * WEATHER_VERTICAL_PARALLAX;
    const cycle = Math.floor(fall / spanY);
    const y = fall - cycle * spanY - 35;
    // Blown sideways over this fall only, so moving the wind slider swings
    // the drops rather than throwing them across the screen.
    const rawX =
      (offset + rainHash(index + cycle * 7919, 5)) * spanX +
      (y + 35) * drift -
      cameraX * depth;
    const x = (((rawX % spanX) + spanX) % spanX) - 40;
    ctx.globalAlpha = 0.25 + depth * 0.3 + storm * 0.1;
    // The streak runs along the drop's slant, so the further the wind lays
    // it over, the less it reaches down and the more it reaches across.
    const length = (8 + intensity * 6 + storm * 14) * depth + extra;
    const down = Math.max(1, Math.round(length / slant / ART_PIXEL)) * ART_PIXEL;
    const across = Math.abs(drift) * down;
    const left = Math.round(x / ART_PIXEL) * ART_PIXEL,
      top = Math.round(y / ART_PIXEL) * ART_PIXEL;
    // Rain stops at the first terrain or water it reaches, with a splash.
    const worldX = left - ART_PIXEL / 2 + cameraX,
      worldY = top + cameraY;
    const hit = weatherGroundAt(trail, bodies, worldX, worldY, drift);
    // Where along its slant this drop meets the ground.
    const landX = worldX + drift * (hit.y - worldY);
    const surface = hit.water && water ? hit.y + water.offset(landX, hit.y) : hit.y;
    const ground = Math.round((surface - cameraY) / ART_PIXEL) * ART_PIXEL;
    const age = top + down - ground;
    if (age >= 0 && age < RAIN_SPLASH) {
      const left = Math.round((landX + ART_PIXEL / 2 - cameraX) / ART_PIXEL) * ART_PIXEL;
      const phase = Math.floor((age / RAIN_SPLASH) * 2);
      const spread = ART_PIXEL * (1 + phase);
      if (hit.water) {
        // A plop that leaves a ripple spreading along the surface.
        if (!phase) ctx.fillRect(left - ART_PIXEL, ground - ART_PIXEL * 2, ART_PIXEL, ART_PIXEL);
        ctx.fillRect(left - spread - ART_PIXEL, ground - ART_PIXEL, ART_PIXEL * 2, ART_PIXEL);
        ctx.fillRect(left + spread - ART_PIXEL * 2, ground - ART_PIXEL, ART_PIXEL * 2, ART_PIXEL);
      } else {
        const lift = phase ? ART_PIXEL : ART_PIXEL * 2;
        ctx.fillRect(left - spread - ART_PIXEL, ground - lift, ART_PIXEL, ART_PIXEL);
        ctx.fillRect(left + spread - ART_PIXEL, ground - lift, ART_PIXEL, ART_PIXEL);
      }
    }
    if (top >= ground) continue;
    if (across <= down) {
      // Falling steeply: one-pixel columns, each lower one a step downwind.
      const columns = Math.round(across / ART_PIXEL) + 1;
      for (let column = 0; column < columns; column++) {
        const from = top + Math.round((column * down) / columns / ART_PIXEL) * ART_PIXEL;
        const to = top + Math.round(((column + 1) * down) / columns / ART_PIXEL) * ART_PIXEL;
        const size = Math.min(to, ground) - from;
        if (size <= 0) break;
        ctx.fillRect(left + side * column * ART_PIXEL, from, ART_PIXEL, size);
      }
    } else {
      // Driven nearly flat: one-pixel rows, each lower one further downwind.
      const rows = down / ART_PIXEL;
      for (let row = 0; row < rows; row++) {
        const y = top + row * ART_PIXEL;
        if (y >= ground) break;
        const near = Math.round((row * across) / rows / ART_PIXEL) * ART_PIXEL;
        const far = Math.round(((row + 1) * across) / rows / ART_PIXEL) * ART_PIXEL;
        const width = Math.max(ART_PIXEL, far - near);
        ctx.fillRect(side < 0 ? left - near - width + ART_PIXEL : left + near, y, width, ART_PIXEL);
      }
    }
  }
  ctx.globalAlpha = 1;
}

// Wind swirls live in the world, in stretches this wide, each with its own
// gusts, so a gust stays put in the world as the camera moves.
const GUST_STRETCH = 600;

/**
 * Gusts made visible: thin, pale streaks of air blowing through the world
 * downwind (`dir`, -1 left or 1 right), each with a gentle wave and some
 * curling into a loop on the way. None in light air; a few in a stiff
 * breeze; several, faster, in a gale. Most fly low and follow the ground
 * below them, up a hill and down the other side; the rest fly high and
 * nearly level. They only show in open air: nothing is drawn inside the
 * terrain or under it, so none blow through a hill, a cave or the space
 * under an overhang (the same first surface from above that stops the rain;
 * see weatherGroundAt). Rain already shows the wind, so with rain they are
 * fewer, fainter and shorter; with snow they are broken into dots, like
 * snow being whirled along. Worked out from the time alone, like the rain
 * and snow, and left out with reduced motion.
 */
function drawWindSwirls({ ctx, W, cameraX, cameraY, trail, bodies, reducedMotion }, wind, time, dir, rain, snow) {
  const strength = clamp((wind - 0.25) / 0.75, 0, 1);
  if (!strength || reducedMotion) return;
  const wet = Math.max(rain, snow);
  // Gust slots per stretch, rising slowly through a stiff breeze and
  // quickly towards a gale: about one gust in view at a time at 0.4 wind,
  // four in a gale. The last slot only fires some of its gusts, so the
  // count grows smoothly with the wind.
  const want = (0.6 + 9.4 * strength ** 1.4) * (1 - wet * 0.55);
  const slots = Math.ceil(want);
  const share = want - Math.floor(want) || 1;
  const speed = 150 + strength * 230;
  // The open air's floor at a world x: the first surface from the sky,
  // smoothed over the columns either side so a low gust flows over
  // the ground rather than stepping with it. The paths are cast a column
  // (WEATHER_COLUMN) at a time, so the floor is worked out once per column
  // a gust crosses and kept for the rest of that gust.
  const groundAt = (x) => weatherGroundAt(trail, bodies, x, cameraY, 0).y;
  const floors = new Map();
  const floorAt = (x) => {
    const column = Math.round(x / WEATHER_COLUMN);
    let floor = floors.get(column);
    if (floor !== undefined) return floor;
    const at = column * WEATHER_COLUMN;
    const a = groundAt(at - 12),
      b = groundAt(at),
      c = groundAt(at + 12);
    let sum = 0,
      hits = 0;
    if (a !== Infinity) {
      sum += a;
      hits++;
    }
    if (b !== Infinity) {
      sum += b;
      hits++;
    }
    if (c !== Infinity) {
      sum += c;
      hits++;
    }
    floor = hits ? sum / hits : Infinity;
    floors.set(column, floor);
    return floor;
  };
  const open = (x, y) => y < groundAt(x);
  const first = Math.floor((cameraX - GUST_STRETCH) / GUST_STRETCH);
  const last = Math.floor((cameraX + W + GUST_STRETCH) / GUST_STRETCH);
  for (let stretch = first; stretch <= last; stretch++)
    for (let slot = 0; slot < slots; slot++) {
      const index = stretch * 61 + slot;
      // Each slot sends a gust every so often, from its own place each time.
      const period = 3.2 + rainHash(index, 31) * 3;
      const clock = time + rainHash(index, 32) * period;
      const cycle = Math.floor(clock / period);
      const age = clock - cycle * period;
      const seed = index + cycle * 7919;
      const life = 1.6 + rainHash(seed, 33) * 0.9;
      if (age > life) continue;
      if (slot === slots - 1 && rainHash(seed, 43) > share) continue;
      const travel = speed * (0.75 + rainHash(seed, 34) * 0.5);
      const startX = stretch * GUST_STRETCH + rainHash(seed, 39) * GUST_STRETCH;
      // Low gusts skim the ground and follow it; high ones fly nearly level.
      const low = rainHash(seed, 40) < 0.7;
      const height = low ? 14 + rainHash(seed, 42) * 50 : 90 + rainHash(seed, 42) * 130;
      const follow = low ? 1 : 0.2;
      const startFloor = floorAt(startX);
      if (!Number.isFinite(startFloor) || !open(startX, startFloor - height)) continue;
      const length = (70 + rainHash(seed, 35) * 70) * (1 - rain * 0.4);
      const curl = rainHash(seed, 36) < 0.55 ? 7 + rainHash(seed, 37) * 6 : 0;
      const wave = (low ? 3 : 5) + rainHash(seed, 38) * 5;
      const headAlong = age * travel;
      // Skip gusts nowhere near the view.
      const headX = startX + dir * headAlong;
      if (headX < cameraX - 200 || headX > cameraX + W + 200) continue;
      floors.clear();
      const phase = rainHash(seed, 41) * 6.3;
      // A point of the gust, `back` world units behind its head.
      const at = (back) => {
        const along = Math.max(0, headAlong - back);
        let x = startX + dir * along;
        let y = Math.sin(along / 40 + phase) * wave;
        if (curl) {
          // A loop part-way along: the air turns over once and carries on.
          const loopAt = travel * life * 0.45;
          const into = (along - loopAt) / (curl * 6.3);
          if (into > 0 && into < 1) {
            const turn = into * Math.PI * 2;
            x += dir * (Math.sin(turn) * curl - into * curl * 6.3);
            y -= (1 - Math.cos(turn)) * curl;
          } else if (into >= 1) x -= dir * curl * 6.3;
        }
        const floor = floorAt(x);
        const ground = Number.isFinite(floor) ? startFloor + (floor - startFloor) * follow : startFloor;
        return [x, ground - height + y];
      };
      // Fading in at the start of its life and out at the end, and along its tail.
      const life01 = age / life;
      const fade = Math.min(1, life01 * 5, (1 - life01) * 4) * (0.55 - rain * 0.22);
      let previousLeft = NaN,
        previousTop = NaN;
      for (let back = 0; back < length; back += ART_PIXEL) {
        const [x, y] = at(back);
        // Only in open air: not in the ground, a cave or under an overhang.
        if (!open(x, y + ART_PIXEL)) continue;
        const left = Math.round((x - cameraX) / ART_PIXEL) * ART_PIXEL;
        const top = Math.round((y - cameraY) / ART_PIXEL) * ART_PIXEL;
        if (left === previousLeft && top === previousTop) continue;
        previousLeft = left;
        previousTop = top;
        // Snow breaks the streak into flakes being whirled along.
        if (snow && (back / ART_PIXEL) % 3 !== 0) continue;
        // A pale streak with a faint shaded underside, so it reads against a
        // light sky as well as dark leaves.
        const tail = 1 - back / length;
        ctx.globalAlpha = fade * tail * 0.4;
        ctx.fillStyle = "rgb(70, 96, 100)";
        ctx.fillRect(left, top + ART_PIXEL, ART_PIXEL, ART_PIXEL);
        ctx.globalAlpha = fade * tail;
        ctx.fillStyle = "rgb(244, 249, 247)";
        ctx.fillRect(left, top, ART_PIXEL, ART_PIXEL);
      }
    }
  ctx.globalAlpha = 1;
}

// How far a flake would have fallen past the ground while it rests there.
const SNOW_SETTLE = ART_PIXEL * 14;

// Nearer flakes are bigger, brighter and faster. Each rests briefly where
// it lands on terrain and melts straight into water.
function drawSnow(frame, intensity, time, drift) {
  const { ctx, W, H, cameraX, cameraY, trail, bodies, reducedMotion } = frame;
  const scale = particleScale(frame);
  const storm = Math.max(0, (intensity - 0.6) / 0.4) ** 1.5;
  const count = Math.max(1, Math.round(scale * (150 * intensity ** 1.15 + 520 * storm)));
  const seconds = reducedMotion ? 0 : time;
  const spanX = W + 120,
    spanY = H + 40;
  if (storm) {
    ctx.fillStyle = `rgba(232, 238, 242, ${storm * 0.24})`;
    ctx.fillRect(0, 0, W, H);
  }
  // One colour, each flake with its own alpha, as for rain.
  ctx.fillStyle = "rgb(246, 249, 250)";
  for (let index = 0; index < count; index++) {
    const { depth, start, speed, frequency, phase, offset } = flakes[index] ??= {
      depth: 0.4 + rainHash(index, 11) * 0.8,
      start: rainHash(index, 12),
      speed: 0.7 + rainHash(index, 13) * 0.6,
      frequency: 0.9 + rainHash(index, 14),
      phase: rainHash(index, 15) * 6.3,
      offset: rainHash(index, 16),
    };
    const fall =
      start * spanY +
      seconds * 55 * speed * depth * (1 + storm * 1.8) -
      cameraY * depth * WEATHER_VERTICAL_PARALLAX;
    const cycle = Math.floor(fall / spanY);
    const y = fall - cycle * spanY - 20;
    const sway = Math.sin(seconds * frequency + phase) * 10 * depth;
    const rawX =
      (offset + rainHash(index + cycle * 7919, 17)) * spanX +
      (y + 20) * drift +
      sway -
      cameraX * depth;
    const x = (((rawX % spanX) + spanX) % spanX) - 60;
    const size = (depth > 0.9 - storm * 0.35 ? 2 : 1) * ART_PIXEL;
    const left = Math.round(x / ART_PIXEL) * ART_PIXEL,
      top = Math.round(y / ART_PIXEL) * ART_PIXEL;
    const worldX = left + size / 2 + cameraX,
      worldY = top + size + cameraY;
    const hit = weatherGroundAt(trail, bodies, worldX, worldY, drift);
    const ground = Math.round((hit.y - cameraY) / ART_PIXEL) * ART_PIXEL;
    const alpha = 0.45 + depth * 0.4;
    if (top + size > ground) {
      if (hit.water || top + size - ground > SNOW_SETTLE) continue;
      // Resting where it landed until it melts away.
      const rest = Math.round((left - drift * (top + size - ground)) / ART_PIXEL) * ART_PIXEL;
      ctx.globalAlpha = alpha * (1 - (top + size - ground) / SNOW_SETTLE);
      ctx.fillRect(rest, ground - ART_PIXEL, size, ART_PIXEL);
      continue;
    }
    ctx.globalAlpha = alpha;
    ctx.fillRect(left, top, size, size);
  }
  ctx.globalAlpha = 1;
}

// Ash sinks slower than snow and sways more. Near flakes are paler, and one in
// GLOWING is an ember still, in the colours of cooling lava.
const ASH_NEAR = "#8d858f", ASH_FAR = "#6b6470", GLOWING = 9;
function drawAsh(frame, intensity, time, drift) {
  const { ctx, W, H, cameraX, cameraY, trail, bodies, reducedMotion } = frame;
  const count = Math.max(1, Math.round(particleScale(frame) * 200 * intensity));
  const seconds = reducedMotion ? 0 : time;
  const spanX = W + 80, spanY = H + 40;
  for (let index = 0; index < count; index++) {
    const { depth, start, speed, frequency, offset } = cinders[index] ??= {
      depth: 0.4 + rainHash(index, 21) * 0.8,
      start: rainHash(index, 22),
      speed: 0.7 + rainHash(index, 23) * 0.6,
      frequency: 0.5 + rainHash(index, 24),
      offset: rainHash(index, 25),
    };
    const fall = start * spanY + seconds * 26 * depth * speed - cameraY * depth * WEATHER_VERTICAL_PARALLAX;
    const cycle = Math.floor(fall / spanY);
    const y = fall - cycle * spanY - 20;
    const rawX =
      (offset + rainHash(index + cycle * 7919, 26)) * spanX +
      (y + 20) * drift +
      Math.sin(seconds * frequency + index) * 12 -
      cameraX * depth;
    const left = Math.round(((((rawX % spanX) + spanX) % spanX) - 40) / ART_PIXEL) * ART_PIXEL,
      top = Math.round(y / ART_PIXEL) * ART_PIXEL;
    if (top + cameraY >= weatherGroundAt(trail, bodies, left + cameraX, top + cameraY, drift).y) continue;
    const ember = index % GLOWING === 0;
    ctx.globalAlpha = ember ? 0.95 : 0.35 + depth * 0.35;
    ctx.fillStyle = ember ? LAVA_COLORS[2 + (index % 2)] : depth > 0.8 ? ASH_NEAR : ASH_FAR;
    ctx.fillRect(left, top, depth > 0.95 && !ember ? 2 * ART_PIXEL : ART_PIXEL, ART_PIXEL);
  }
  ctx.globalAlpha = 1;
}

export function drawWeather(frame) {
  const { ctx, W, H, pixelPath, reducedMotion, air, fog, fogColor, weather } = frame;
  const { rain, snow, ash, wind } = air;
  if (!rain && !snow && !ash && !fog && weather.flash <= 0 && wind <= 0.25) return;
  ctx.save();
  if (fog) {
    ctx.globalAlpha = 0.3 * fog;
    ctx.fillStyle = fogColor;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  // Gusts behind the rain and snow; all three are blown by the same wind.
  const dir = windSign(air);
  drawWindSwirls(frame, wind, weather.time, dir, rain, snow);
  if (rain) drawRain(frame, rain, weather.time, dir * rainSlant(wind));
  if (snow) drawSnow(frame, snow, weather.time, dir * snowDrift(wind));
  if (ash) drawAsh(frame, ash, weather.time, dir * ashDrift(wind));
  if (weather.flash > 0) {
    // The lighting pass lights the scene up; this adds the glare on top.
    ctx.fillStyle = `rgba(225, 239, 237, ${weather.flash * 0.14})`;
    ctx.fillRect(0, 0, W, H);
    if (weather.flash > 0.3 && !reducedMotion) {
      const proximity = 1 - weather.distance;
      const startX = weather.x * W;
      const bolt = [[startX, 0]];
      for (let step = 1; step <= 6; step++)
        bolt.push([
          startX + Math.sin(weather.x * 91 + step * 7.3) * 16,
          step * H * 0.085,
        ]);
      pixelPath(
        bolt,
        `rgba(246, 244, 204, ${weather.flash})`,
        proximity > 0.5 ? 2 : 1,
      );
    }
  }
  ctx.restore();
}
