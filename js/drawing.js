import {
  ART_PIXEL,
  createCanvas,
  createDrawingTools,
  quantizeToPalette,
  mixHex,
  parseColor,
} from "./drawing-tools.js";
import { resolveWeather, windSign } from "./weather.js";
import { APPLE_SPRITE } from "./apple.js";
import { TAU } from "./config.js";
import { FINISH_FLOWER_LIFT } from "./finish.js";
import { spikePoints, SPIKE_CORE, SPIKE_TIP } from "./spike.js";
import { WATER_COLORS, isLava, surfaceGlint } from "./water.js";
import {
  timeOfDayPalette,
  sunLight,
  fogAmount,
  fogColor,
  SUN_CLIMB_LIMIT,
  SUN_LIGHTEN,
  glareStrength,
  CLOUD_DRIFT,
  LOW_SUN_DROP,
  BACKDROPS,
  backdropColors,
  BACKDROP_SINK_LIMIT,
} from "./scene-palette.js";
import { cloudSky, CLOUD_CELL, drawCloudGlow } from "./clouds.js";
import { backdropLayers } from "./backdrop-layers.js";
import { drawLava } from "./lava-art.js";
import { drawShootingStar } from "./shooting-star.js";
import { createBikeArt } from "./bike-art.js";
import { createPropArt } from "./prop-art.js";

const APPLE_COLORS = {
  R: "#ed774e",
  D: "#c9573a",
  H: "#ffc295",
  S: "#617144",
  L: "#567a4e",
};

// The paint on an apple at Easter (see applePaint).
const APPLE_PAINT_COLORS = { b: "#2f6fd6", c: "#fff8e7", r: "#a81f3a", y: "#ffe04a" };

// The fruit's colours under the shine's bright leading edge and its softer
// trail; the stem and leaf don't shine.
const APPLE_SHINE = {
  lead: { R: "#ffd9b8", D: "#f7a07a", H: "#fff1df" },
  trail: { R: "#f9a27a", D: "#e2734f", H: "#ffdcbd" },
};

const BACKGROUND_STRIP_WIDTH = 512;
const BACKGROUND_STRIP_TOP = 120;
const BACKGROUND_STRIP_BOTTOM = 520;
const BACKGROUND_STRIP_LIMIT = 64;

export function createGameArt(ctx) {
  const tools = createDrawingTools(ctx);
  const { pixelRect, drawPixelDisc, drawPixelText } = tools;
  const spikeSprites = new Map();
  const flowerSprites = new Map();
  const backgroundStrips = new Map();

  /**
   * The apple at (x, y); `shine` is the diagonal its shine is on (see
   * appleShine), or null, and `paint` its Easter paint (see applePaint), or null.
   */
  function drawApple(x, y, shine = null, paint = null) {
    const left = Math.round(x / ART_PIXEL) * ART_PIXEL - 11;
    const top = Math.round(y / ART_PIXEL) * ART_PIXEL - 12;
    for (let row = 0; row < APPLE_SPRITE.length; row++) {
      const line = APPLE_SPRITE[row];
      for (let column = 0; column < line.length; column++) {
        const key = line[column];
        const diagonal = column + row;
        const glint = shine === null ? null
          : diagonal === shine ? APPLE_SHINE.lead
          : diagonal === shine - 1 ? APPLE_SHINE.trail
          : null;
        const color = glint?.[key] ?? APPLE_PAINT_COLORS[paint?.[row][column]] ?? APPLE_COLORS[key];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(
          left + column * ART_PIXEL - 1,
          top + row * ART_PIXEL,
          ART_PIXEL,
          ART_PIXEL,
        );
      }
    }
  }

  const FLOWER_COLORS = {
    open: {
      edge: "#b9c4af",
      rim: "#d4dbc6",
      shade: "#e8ecd9",
      petal: "#fffdf4",
      halo: "#fbf0ce",
      ring: "#d9953a",
      core: "#f4c64e",
      glint: "#fff0a8",
    },
    locked: {
      edge: "#758477",
      rim: "#97a596",
      shade: "#b9c4af",
      petal: "#d9dccb",
      halo: "#e8dcb0",
      ring: "#9c8452",
      core: "#c9b27a",
      glint: "#e8dcb0",
    },
  };

  // The petals turn, but rotating a pixel sprite breaks up its edges. So each
  // step of the turn is drawn straight onto the pixel grid instead: every art
  // pixel is tested against the turned petals, and the outline is added
  // afterwards as a ring one pixel wide round whatever they cover, so the
  // flower's edge stays whole at every angle. The light stays put, from the
  // upper right, while the petals turn under it. The petals repeat every
  // eighth of a turn, so that is all that needs drawing.
  const FLOWER_REACH = 22;
  const FLOWER_STEPS = 24;
  // Petal layers: distance out from the centre, half-length, half-width.
  const FLOWER_SHADE = [9.5, 6.5, 2.6];
  const FLOWER_FACE = [10, 5, 2];
  // The last apple opens the flower: it draws its petals in, throws them out
  // in colour, a little too far, and settles. Each step is how far out the
  // petals are, 1 as they rest, and whether they have their colour yet.
  const FLOWER_OPENING_STEP = 0.06;
  const FLOWER_OPENING = [
    [0.85, false],
    [0.7, false],
    [0.85, true],
    [1.1, true],
    [1.2, true],
    [1.1, true],
    [0.95, true],
  ];
  // The pollen thrown off as they open, from this step on: how far out it is.
  const FLOWER_POLLEN_FROM = 3;
  const FLOWER_POLLEN = [20, 26, 30, 34, 36, 38, 38];
  function flowerFrame(locked, step, spread) {
    const key = `${locked ? "locked" : "open"}:${step}:${spread}`;
    if (flowerSprites.has(key)) return flowerSprites.get(key);
    const cells = (FLOWER_REACH * 2) / ART_PIXEL;
    const turn = (step / FLOWER_STEPS) * (TAU / 8);
    const axes = Array.from({ length: 8 }, (_, i) => {
      const angle = turn + (i * TAU) / 8;
      return [Math.cos(angle), Math.sin(angle)];
    });
    const wide = Math.min(1, 0.6 + 0.4 * spread);
    const spreadOut = ([distance, along, across]) => [distance * spread, along * spread, across * wide];
    const faces = spreadOut(FLOWER_FACE), shades = spreadOut(FLOWER_SHADE);
    const covers = ([distance, along, across], px, py) =>
      axes.some(([ux, uy]) => {
        const dx = px - ux * distance, dy = py - uy * distance;
        const u = (dx * ux + dy * uy) / along, v = (dy * ux - dx * uy) / across;
        return u * u + v * v <= 1;
      });
    // Each pixel takes the layer covering at least half of it (four samples).
    const layer = (column, row) => {
      let face = 0, shade = 0;
      for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const px = (column + sx) * ART_PIXEL - FLOWER_REACH;
        const py = (row + sy) * ART_PIXEL - FLOWER_REACH;
        if (covers(faces, px, py)) face++;
        else if (covers(shades, px, py)) shade++;
      }
      return face >= 2 ? 2 : face + shade >= 2 ? 1 : 0;
    };
    const grid = [];
    for (let row = 0; row < cells; row++)
      for (let column = 0; column < cells; column++) grid.push(layer(column, row));
    const filled = (column, row) =>
      column >= 0 && row >= 0 && column < cells && row < cells && grid[row * cells + column] > 0;
    const c = FLOWER_COLORS[locked ? "locked" : "open"];
    const canvas = createCanvas(cells, cells);
    const context = canvas.getContext("2d");
    for (let row = 0; row < cells; row++)
      for (let column = 0; column < cells; column++) {
        const value = grid[row * cells + column];
        let color = value === 2 ? c.petal : value === 1 ? c.shade : null;
        if (!color) {
          // Side neighbours only, so the outline doesn't bridge the gaps
          // between petals.
          const touching =
            filled(column - 1, row) || filled(column + 1, row) ||
            filled(column, row - 1) || filled(column, row + 1);
          if (!touching) continue;
          // Edges facing the light are softer than those in shadow.
          color = filled(column - 1, row + 1) && !filled(column + 1, row - 1) ? c.rim : c.edge;
        }
        context.fillStyle = color;
        context.fillRect(column, row, 1, 1);
      }
    const frame = { canvas, reach: FLOWER_REACH };
    flowerSprites.set(key, frame);
    return frame;
  }

  // Sparkles twinkling round an open flower: where on the ring, and when.
  const FLOWER_SPARKLES = [
    [-0.7, 0],
    [1.4, 0.35],
    [2.9, 0.7],
  ];

  // `seconds` is the scene's clock, so the flower stops when paused; 0 holds
  // it still, as with reduced motion. `opened` is how many seconds ago the
  // flower began to open, Infinity for one that has long been open and null
  // for one still locked.
  function drawFlag(x, y, opened, seconds) {
    const cx = Math.round(x / ART_PIXEL) * ART_PIXEL;
    const cy = Math.round((y - FINISH_FLOWER_LIFT) / ART_PIXEL) * ART_PIXEL;
    const openingStep = opened === null ? -1 : Math.floor(opened / FLOWER_OPENING_STEP);
    const [spread, colored] = FLOWER_OPENING[openingStep] ?? [1, opened !== null];
    const c = FLOWER_COLORS[colored ? "open" : "locked"];

    if (colored) {
      // A halo that breathes slowly, brighter towards the middle.
      const alpha = ctx.globalAlpha;
      const grown = Math.min(1, spread);
      const breath = seconds ? 0.5 + 0.5 * Math.sin(seconds * 2.2) : 0.5;
      ctx.globalAlpha = alpha * 0.28;
      drawPixelDisc(cx, cy, 26 * grown, c.halo, ART_PIXEL);
      ctx.globalAlpha = alpha * (0.2 + 0.15 * breath);
      drawPixelDisc(cx, cy, 20 * grown, c.halo, ART_PIXEL);
      ctx.globalAlpha = alpha;
    }

    const turn = (seconds * (colored ? 1.6 : 0.35)) % (TAU / 8);
    const step = Math.floor((turn / (TAU / 8)) * FLOWER_STEPS) % FLOWER_STEPS;
    const frame = flowerFrame(!colored, step, spread);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      frame.canvas,
      cx - frame.reach,
      cy - frame.reach,
      frame.reach * 2,
      frame.reach * 2,
    );
    ctx.restore();

    // Centre stays unrotated, so its highlight always faces the sun.
    drawPixelDisc(cx, cy, 7, c.ring, ART_PIXEL);
    drawPixelDisc(cx, cy, 5, c.core, ART_PIXEL);
    pixelRect(cx - 4, cy + 2, 2, 2, c.ring, 2);
    pixelRect(cx, cy - 4, 4, 2, c.glint, 2);
    pixelRect(cx + 2, cy - 2, 2, 2, c.glint, 2);

    const puff = openingStep - FLOWER_POLLEN_FROM;
    if (puff in FLOWER_POLLEN) {
      for (let i = 0; i < 8; i++) {
        // Every other grain flies less far, and is gone sooner.
        const short = i % 2 === 1;
        if (short && puff > 4) continue;
        const angle = ((i + 0.5) * TAU) / 8, far = FLOWER_POLLEN[puff] - (short ? 4 : 0);
        const ux = Math.cos(angle), uy = Math.sin(angle);
        pixelRect(cx + ux * far, cy + uy * far, 2, 2, puff < 4 ? c.glint : c.halo, 2);
        if (puff < 2) pixelRect(cx + ux * (far - 2), cy + uy * (far - 2), 2, 2, c.core, 2);
      }
    }

    // Once open, sparkles twinkle in and out round it; none with reduced motion.
    if (openingStep >= FLOWER_OPENING.length && seconds) {
      for (const [angle, offset] of FLOWER_SPARKLES) {
        const phase = (seconds * 0.8 + offset) % 1;
        if (phase > 0.4) continue;
        const size = phase < 0.1 || phase > 0.3 ? 1 : 2;
        const sx = Math.round((cx + Math.cos(angle) * 23) / 2) * 2;
        const sy = Math.round((cy + Math.sin(angle) * 23) / 2) * 2;
        pixelRect(sx, sy, 2, 2, c.glint, 2);
        if (size > 1)
          for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]])
            pixelRect(sx + dx, sy + dy, 2, 2, c.halo, 2);
      }
    }
  }

  function starPath(context, points, outer, inner) {
    context.beginPath();
    for (let index = 0; index < points * 2; index++) {
      const angle = (index * Math.PI) / points;
      const radius = index % 2 ? inner : outer;
      if (index)
        context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      else context.moveTo(radius, 0);
    }
    context.closePath();
  }

  // The rotating star is rendered once per radius, snapped to its palette, and
  // then rotated with nearest-neighbour sampling so it stays pixel-sharp.
  function spikeSprite(radius) {
    const key = radius.toFixed(2);
    if (spikeSprites.has(key)) return spikeSprites.get(key);
    const reach = Math.ceil((radius + 4) / ART_PIXEL) * ART_PIXEL;
    const size = (reach / ART_PIXEL) * 2;
    const canvas = createCanvas(size, size);
    const context = canvas.getContext("2d");
    context.setTransform(
      1 / ART_PIXEL,
      0,
      0,
      1 / ART_PIXEL,
      size / 2,
      size / 2,
    );
    const points = spikePoints(radius);
    const core = radius * SPIKE_CORE;
    starPath(context, points, radius + SPIKE_TIP, core);
    context.fillStyle = "#263b36";
    context.fill();
    starPath(context, points, radius - 0.5, core * 0.9);
    context.fillStyle = "#b9c4af";
    context.fill();
    const tools = createDrawingTools(context);
    for (let index = 0; index < points; index++) {
      const spoke = (index * TAU) / points;
      tools.pixelPath(
        [
          [Math.cos(spoke) * core * 0.7, Math.sin(spoke) * core * 0.7],
          [Math.cos(spoke) * (radius - 4), Math.sin(spoke) * (radius - 4)],
        ],
        "#e8ecd9",
        1,
        ART_PIXEL,
      );
    }
    quantizeToPalette(context, size, size, ["#263b36", "#b9c4af", "#e8ecd9"]);
    const sprite = { canvas, reach };
    spikeSprites.set(key, sprite);
    return sprite;
  }

  function drawSpike(x, y, radius = 18, angle = 0) {
    const core = radius * SPIKE_CORE;
    const cx = Math.round(x / ART_PIXEL) * ART_PIXEL,
      cy = Math.round(y / ART_PIXEL) * ART_PIXEL;
    const sprite = spikeSprite(radius);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.drawImage(
      sprite.canvas,
      -sprite.reach,
      -sprite.reach,
      sprite.reach * 2,
      sprite.reach * 2,
    );
    ctx.restore();
    drawPixelDisc(cx, cy, core + 1.5, "#263b36", ART_PIXEL);
    drawPixelDisc(cx, cy, core - 0.5, "#c7442f", ART_PIXEL);
    drawPixelDisc(
      cx - core * 0.15,
      cy - core * 0.15,
      core * 0.65,
      "#ed7050",
      ART_PIXEL,
    );
    pixelRect(
      cx - core * 0.55,
      cy - core * 0.6,
      Math.max(2, core * 0.35),
      Math.max(2, core * 0.25),
      "#ffc295",
      2,
    );
    pixelRect(cx - 2, cy - 2, 4, 4, "#263b36", 2);
    pixelRect(
      cx + Math.cos(angle) * core * 0.45 - 1,
      cy + Math.sin(angle) * core * 0.45 - 1,
      2,
      2,
      "#7c2b24",
      2,
    );
  }

  /**
   * A body of water from its open columns (see `waterColumns`): see-through
   * blue, darker deeper down, under a thin light line where it meets the air
   * with glints drifting along it, and foam against the banks. `surface` is
   * the ride's water surface (see `createWaterSurface`), which moves the line
   * and adds foam where it is windblown or churned up; without it the water
   * lies flat. `time` moves the glints. A body of lava is drawn as that, and
   * only between the heights `view.top` and `view.bottom`.
   */
  function drawWater(body, columns, surface = null, time = 0, view = undefined) {
    if (isLava(body)) return drawLava(ctx, body, columns, time, view);
    ctx.save();
    const top = Math.round(body.y / ART_PIXEL) * ART_PIXEL;
    const open = columns.map(({ segments }) => Math.abs(segments[0][0] - body.y) < 0.5);
    // Whether the column `away` from `index` is open surface right next to it.
    const surfaceAt = (index, away) => open[index + away] && columns[index + away].x === columns[index].x + away * ART_PIXEL;
    columns.forEach(({ x, segments }, index) => {
      for (const [segmentTop, bottom] of segments) {
        const atSurface = segmentTop === segments[0][0] && open[index];
        const sample = atSurface && surface ? surface.sample(x, body.y) : null;
        const y0 = atSurface ? top + (sample?.offset ?? 0) : Math.round(segmentTop / ART_PIXEL) * ART_PIXEL;
        const y1 = Math.round(bottom / ART_PIXEL) * ART_PIXEL;
        if (y1 <= y0) continue;
        ctx.fillStyle = WATER_COLORS.body;
        ctx.fillRect(x, y0, ART_PIXEL, y1 - y0);
        // The deeper water rises and falls with the waves over it.
        const deep = Math.max(y0, top + (sample?.offset ?? 0) + 18);
        if (y1 > deep) {
          ctx.fillStyle = WATER_COLORS.deep;
          ctx.fillRect(x, deep, ART_PIXEL, y1 - deep);
        }
        if (!atSurface) continue;
        const bank = !surfaceAt(index, -1) || !surfaceAt(index, 1)
          || (surfaceAt(index, -1) && !surfaceAt(index - 1, -1))
          || (surfaceAt(index, 1) && !surfaceAt(index + 1, 1));
        const foam = bank || sample?.foam || surfaceGlint(x, time);
        ctx.fillStyle = foam ? WATER_COLORS.foam : WATER_COLORS.shine;
        ctx.fillRect(x, y0, ART_PIXEL, ART_PIXEL);
      }
    });
    ctx.restore();
  }

  // Parallax layers are static in their own scroll space, so each is cached as
  // 512-unit strips that are blitted at the layer's scroll offset.
  // Most fit the same height; one with something taller says where it starts.
  const stripTop = (layer) => layer.top ?? BACKGROUND_STRIP_TOP;

  function backgroundStrip(layer, index) {
    const key = `${layer.key}|${index}`;
    if (backgroundStrips.has(key)) {
      const strip = backgroundStrips.get(key);
      backgroundStrips.delete(key);
      backgroundStrips.set(key, strip);
      return strip;
    }
    const top = stripTop(layer);
    const canvas = createCanvas(
      BACKGROUND_STRIP_WIDTH / ART_PIXEL,
      (BACKGROUND_STRIP_BOTTOM - top) / ART_PIXEL,
    );
    const context = canvas.getContext("2d");
    const left = index * BACKGROUND_STRIP_WIDTH;
    context.setTransform(
      1 / ART_PIXEL,
      0,
      0,
      1 / ART_PIXEL,
      -left / ART_PIXEL,
      -top / ART_PIXEL,
    );
    const tools = createDrawingTools(context);
    const step = layer.step || 8;
    for (
      let worldX = left - step;
      worldX < left + BACKGROUND_STRIP_WIDTH;
      worldX += step
    ) {
      const y = Math.round(layer.shape(worldX) / 4) * 4;
      // Reset every column: `column` hooks paint windows in other colours.
      context.fillStyle = layer.color;
      context.fillRect(worldX, y, step, BACKGROUND_STRIP_BOTTOM - y);
      layer.column?.(context, worldX, y, step);
    }
    layer.decorate?.(tools, left, left + BACKGROUND_STRIP_WIDTH);
    backgroundStrips.set(key, canvas);
    if (backgroundStrips.size > BACKGROUND_STRIP_LIMIT)
      backgroundStrips.delete(backgroundStrips.keys().next().value);
    return canvas;
  }

  /**
   * `smooth` is for contexts that map world units to many device pixels: shapes
   * keep their pixel grid but are placed at their exact scroll position.
   * Returns how much of the sun the clouds hide, 0…1.
   */
  function drawBackground({
    width,
    height,
    palette,
    cameraX = 0,
    cameraY = 0,
    full = true,
    smooth = false,
    // Seconds on the scene's clock, for the clouds drifting in the wind.
    sceneTime = 0,
    // The ride's shooting star and the seconds since it lit up (see shooting-star.js), or null.
    shootingStar = null,
  }) {
    // Offsets land on whole device pixels so pixel rows never blend at their seams.
    const deviceScale = smooth ? ctx.getTransform().a : 1 / ART_PIXEL;
    const snap = (value) => Math.round(value * deviceScale) / deviceScale;
    // Draws pixel-snapped art around (x, y), then shifts it by the snapping error.
    const placed = (x, y, grid, draw) => {
      if (!smooth) {
        draw(x, y);
        return;
      }
      const gx = Math.round(x / grid) * grid,
        gy = Math.round(y / grid) * grid;
      ctx.save();
      ctx.translate(snap(x - gx), snap(y - gy));
      draw(gx, gy);
      ctx.restore();
    };
    const weather = palette.weather || {};
    const rain = Math.max(0, Math.min(1, Number(weather.rain) || 0));
    const lightning = Math.max(0, Math.min(1, Number(weather.lightning) || 0));
    const cloudiness = Math.max(0, Math.min(1, weather.clouds ?? 0.35));
    const time = timeOfDayPalette(palette);
    const light = sunLight({
      width,
      cameraX,
      cameraY,
      weather,
      timeOfDay: palette.timeOfDay,
    });
    const storminess = Math.max(rain, lightning);
    const fog = fogAmount(weather);
    let sunCover = 0;
    // Fog washes over everything drawn so far, so each layer further back
    // ends up behind more of it.
    const fogWash = (amount) => {
      if (!fog) return;
      ctx.save();
      ctx.globalAlpha = fog * amount;
      ctx.fillStyle = fogColor(palette);
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    };

    // Sky: one colour, or a banded gradient on the 4-unit grid.
    if (time.skyTop === time.sky) {
      ctx.fillStyle = time.sky;
      ctx.fillRect(0, 0, width, height);
    } else {
      const bands = 10;
      const horizon = height * 0.75;
      for (let i = 0; i < bands; i++) {
        const top = Math.round(((i * horizon) / bands) / 4) * 4;
        const bottom =
          i === bands - 1
            ? height
            : Math.round((((i + 1) * horizon) / bands) / 4) * 4;
        ctx.fillStyle = mixHex(time.skyTop, time.sky, i / (bands - 1));
        ctx.fillRect(0, top, width, bottom - top);
      }
    }

    // Fixed stars, fading in after sunset; the hills drawn later cover the
    // low ones.
    if (time.stars > 0) {
      ctx.save();
      ctx.globalAlpha = (1 - cloudiness * 0.7) * time.stars;
      const span = width + 200;
      const rise = Math.max(cameraY, -SUN_CLIMB_LIMIT) * 0.04;
      for (let i = 0; i < 70; i++) {
        const a = Math.sin(i * 91.7) * 43758.5453,
          b = Math.sin(i * 47.3 + 3) * 24634.6345;
        const wrapped =
          (((a - Math.floor(a)) * span - cameraX * 0.01) % span + span) % span;
        const sx = wrapped - 100;
        const sy = (b - Math.floor(b)) * height * 0.6 - rise;
        pixelRect(sx, sy, 2, 2, i % 4 ? "#c9d2e8" : "#fffbe8", 2);
      }
      ctx.restore();
    }
    if (shootingStar) drawShootingStar(ctx, pixelRect, shootingStar.star, shootingStar.age, width, height);

    if (light.sunshine > 0) {
      ctx.save();
      // Round midnight the moon is up; in the hours either side it fades in
      // as the sun goes down, or out as it comes up.
      if (time.moon >= 0.5) {
        ctx.globalAlpha = 0.95 * (1 - cloudiness * 0.4) * time.moon;
        placed(light.x, light.y, 4, (x, y) => {
          drawPixelDisc(x, y, 22, time.sun, 4);
          drawPixelDisc(x - 8, y - 4, 6, time.crater, 4);
          drawPixelDisc(x + 6, y + 8, 4, time.crater, 4);
        });
      } else {
        ctx.globalAlpha = light.strength * (1 - time.moon);
        // A sun strong enough to glare is a step lighter.
        const color = mixHex(time.sun, "#ffffff", SUN_LIGHTEN * glareStrength(palette));
        placed(light.x, light.y, 4, (x, y) => drawPixelDisc(x, y, light.radius, color, 4));
      }
      ctx.restore();
    }
    if (cloudiness > 0) {
      // The clouds drift downwind, so the view moves through them upwind.
      const drift = resolveWeather(weather);
      const stormy = storminess > 0.15;
      const overcast = Math.max(0, (cloudiness - 0.8) / 0.2);
      // A closing overcast shuts out the sunset's colours, greying the cloud.
      const tinted = stormy ? time.stormCloud : mixHex(time.cloud, time.stormCloud, overcast * 0.5);
      const [r, g, b] = parseColor(tinted);
      const grey = Math.round(r * 0.3 + g * 0.59 + b * 0.11)
        .toString(16)
        .padStart(2, "0");
      const cloudColor = mixHex(tinted, `#${grey}${grey}${grey}`, overcast * 0.6);
      const sky = cloudSky({
        width,
        height,
        cameraX,
        cameraY,
        drift: windSign(drift) * drift.wind * CLOUD_DRIFT * sceneTime,
        cover: cloudiness,
        colors: {
          cloud: cloudColor,
          storm: time.stormCloud,
          sky: time.sky,
          skyTop: time.skyTop,
          sun: time.sun,
          stormy,
          // A low sun tints the clouds and lights them from below.
          warmth: Math.max(0, Math.min(1, time.sunDrop / LOW_SUN_DROP)) * (1 - time.moon),
          night: time.moon > 0.5,
        },
        sun: light,
      });
      sunCover = sky.sunCover;
      // The sun or moon shows through the clouds in front of it. The glow
      // fades with the sun setting; the moon's is smaller and fainter.
      const glow =
        light.sunshine > 0
          ? mixHex(mixHex(cloudColor, "#ffffff", 0.4), time.sun, (0.45 - time.moon * 0.25) * light.sunshine)
          : null;
      const glowAt = { x: snap(light.x), y: snap(light.y), radius: light.radius * (1 - time.moon * 0.3) };
      for (const layer of sky.layers) {
        const x = snap(-layer.offsetX),
          y = snap(-layer.offsetY);
        ctx.drawImage(layer.canvas, x, y, layer.canvas.width * CLOUD_CELL, layer.canvas.height * CLOUD_CELL);
        // Through a thick overcast or rain the light is only a faint smudge.
        if (glow) drawCloudGlow(ctx, layer.canvas, x, y, glowAt, glow, Math.max(0.2, 1 - overcast * 0.55 - storminess * 0.35));
      }
    }

    if (full) {
      const theme = BACKDROPS.includes(palette.backdrop)
        ? palette.backdrop
        : "hills";
      const layers = backdropLayers(theme, backdropColors(palette, time));
      for (const layer of layers) {
        fogWash(0.45);
        const offsetX = snap(cameraX * layer.parallax);
        const offsetY = snap(Math.min(cameraY, BACKDROP_SINK_LIMIT) * layer.parallax);
        const first = Math.floor(offsetX / BACKGROUND_STRIP_WIDTH);
        const last = Math.floor((offsetX + width) / BACKGROUND_STRIP_WIDTH);
        const top = stripTop(layer) - offsetY;
        const below = BACKGROUND_STRIP_BOTTOM - offsetY;
        if (top < height && below > 0)
          for (let index = first; index <= last; index++) {
            ctx.drawImage(
              backgroundStrip(layer, index),
              index * BACKGROUND_STRIP_WIDTH - offsetX,
              top,
              BACKGROUND_STRIP_WIDTH,
              below - top,
            );
          }
        if (below < height) {
          ctx.fillStyle = layer.color;
          ctx.fillRect(0, below, width, height - below);
        }
      }
      fogWash(0.45);
    } else fogWash(0.5);
    if (storminess > 0) {
      ctx.fillStyle = `rgba(38, 55, 62, ${storminess * 0.2})`;
      ctx.fillRect(0, 0, width, height);
    }
    return sunCover;
  }

  /**
   * Colour-grades everything already drawn in the box, for the time of day.
   * Rain softens it so the two never stack too dark. Returns true when bright
   * gameplay objects (apples, the finish) should be drawn again on top.
   */
  function drawTimeTint(palette, x, y, width, height) {
    const time = timeOfDayPalette(palette);
    if (!time.tint) return false;
    const rain = Math.max(
      0,
      Math.min(1, Number(palette.weather?.rain) || 0),
    );
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 1 - rain * 0.35;
    ctx.fillStyle = time.tint;
    ctx.fillRect(x, y, width, height);
    ctx.restore();
    return time.glow;
  }

  return {
    drawApple,
    drawFlag,
    ...createBikeArt(ctx, tools),
    ...createPropArt(ctx, tools),
    drawSpike,
    drawWater,
    drawBackground,
    drawTimeTint,
    drawPixelText,
  };
}
