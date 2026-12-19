// @ts-check
// What grows in a cave and what miners leave in one: stalagmites, long
// stalactites, a rock column, a fall of rubble, a vein of gold, electric mine
// lamps, barrels and a winch. The lantern, the support beams, the mine cart and
// what else hangs from the roof are in cave-props.js.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. The rock they are made
// of is whatever they stand on or hang from, so those take its `colors` (`dark`, `base` and
// `light`, see rockColors in prop-placement.js), where each is cached as a sprite. The
// winch's bucket, the lamp and the glints on the gold are drawn live.
//
// Decoration only: nothing here touches the simulation, and all of it is still
// at time 0.

import { cellSheet } from "./cell-sheet.js";
import { LANTERN_LIGHT, WATER, lanternSway } from "./cave-props.js";
import { desertNoise } from "./desert-props.js";

const IRON = { deep: "#2b302e", dark: "#3a403d", base: "#4a524d", light: "#5b645e", mid: "#7b857c", tip: "#8b978c" };
const WOOD = { deep: "#3f3327", dark: "#4d3f2f", base: "#66543f", plank: "#806244", light: "#856d4f", tip: "#aa8a60", cut: "#c39664" };
const ROPE = { dark: "#8a7350", base: "#b59a6c", light: "#d9c08c" };
const GOLD = { deep: "#7d5a2c", base: "#c98a35", light: "#f1b95d", tip: "#fff0b0" };
const STONE = { dark: "#4a524d", base: "#697872", light: "#aeb5a7" };
const CREAM = { shade: "#c9c4b4", base: "#f4e9d1", light: "#fffdf4" };

const snap = (value) => Math.round(value / 2) * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** The colour `t` of the way from `a` to `b`. */
function mix(a, b, t) {
  const channel = (color, at) => parseInt(color.slice(at, at + 2), 16);
  return `#${[1, 3, 5].map((at) => Math.round(channel(a, at) * (1 - t) + channel(b, at) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** A rock's colours with a deeper shade and a brighter highlight either end. */
const rockShades = (colors) => ({ ...colors, deep: mix(colors.dark, "#000000", 0.28), tip: mix(colors.light, CREAM.light, 0.35) });

// -------------------------------------- stalagmites, stalactites and columns

/**
 * A cone of flowstone `height` tall on `base`, `half` wide at its foot, where it
 * flares out. Water has laid it down in layers, each with a lit lip and shade
 * tucked under it. `seed` makes each one lump and lean its own way.
 */
function drawCone(sheet, cx, base, height, half, rock, seed) {
  const lean = (desertNoise(seed, 7) - 0.5) * 3;
  for (let y = 0; y < height; y += 2) {
    const t = (y + 2) / height;
    const flare = t > 0.86 ? (t - 0.86) * 22 : 0;
    const lump = t > 0.15 ? desertNoise(Math.floor(y / 10) + seed, 2) * 1.6 : 0;
    const cells = Math.max(1, Math.round((half * (0.16 + 0.84 * t ** 1.15) + flare + lump) / 2));
    const left = cx + Math.round((1 - t) * lean) * 2 - cells * 2;
    for (let k = 0; k < cells * 2; k++) {
      const across = (k + 0.5) / cells - 1;
      const shade = across + Math.sin(y * 0.22 + seed) * 0.12;
      let color = shade < -0.6 ? rock.deep : shade < -0.05 ? rock.dark : shade < 0.6 ? rock.base : rock.light;
      const layer = (y + Math.round(across * across * 6) + seed * 4) % 18;
      if (t > 0.2 && layer < 2) color = across < -0.3 ? rock.dark : across > 0.3 ? rock.tip : rock.light;
      else if (t > 0.2 && layer < 4) color = across < 0.1 ? rock.deep : rock.dark;
      sheet.put(left + k * 2, base - height + y, color);
    }
  }
  return cx + Math.round(lean) * 2;
}

// Back to front: where each stalagmite stands, how tall it is and how wide at the foot.
const STALAGMITES = [[6, 34, 11], [-10, 60, 14], [24, 22, 10], [-28, 20, 9], [12, 12, 7]];
const TALLEST = 1;
/** Where each stalagmite stands, so each can be seated on the ground under it. */
export const STALAGMITE_XS = STALAGMITES.map(([x]) => x);
/** How many different clusters of stalagmites or long stalactites there are, picked by where the prop is. */
const DRIPSTONE_KINDS = 3;
export const dripstoneKind = (x) => Math.floor(desertNoise(x, 80) * DRIPSTONE_KINDS);
/** The bounds of each stalagmite's sprite, from the ground under it. */
export const STALAGMITE_BOUNDS = [-22, -72, 24, 4];

/** Stalagmite `index` of a cluster of `kind`, standing on y = 0. The tallest has a drop of water on its tip. */
export function drawStalagmite(tools, index, kind, colors) {
  const sheet = cellSheet();
  const [, tall, half] = STALAGMITES[index];
  const height = snap(tall * (0.85 + desertNoise(kind * 10 + index, 81) * 0.3));
  const tip = drawCone(sheet, 0, 2, height, half, rockShades(colors), index + 1 + kind * 5);
  if (index === TALLEST) sheet.put(tip, -height, WATER.light);
  sheet.flush(tools);
}

// Back to front: where each long stalactite hangs, how long it is and how wide at the roof.
const LONG_STALACTITES = [[26, 30, 9], [-30, 26, 9], [10, 46, 10], [-10, 66, 13], [-20, 18, 8], [18, 14, 8]];
const LONGEST = 3;
/** The furthest a long stalactite reaches below its roof, with the drop on its tip. */
export const LONG_STALACTITE_REACH = 80;
/** The bounds of each long stalactite's sprite, from the roof over it. */
export const LONG_STALACTITE_BOUNDS = [-18, -4, 18, LONG_STALACTITE_REACH];

/** Where each stalactite of a cluster of `kind` hangs: every other kind is the other way round. */
export const longStalactiteXs = (kind) => LONG_STALACTITES.map(([x]) => (kind % 2 ? -x : x));

/** How long stalactite `index` of a cluster of `kind` is, with `room` below the roof for it. */
export const longStalactiteLength = (index, kind, room) =>
  snap(clamp(LONG_STALACTITES[index][1] * (0.8 + desertNoise(kind * 10 + index, 81) * 0.35), 8, Math.max(8, room)));

/**
 * Stalactite `index` of a cluster of `kind`, `length` long, hanging from y = 0.
 * Like a stalagmite it is laid down in layers, but it is slimmer and runs out to
 * a thin tip. The longest has a drop of water on it.
 */
export function drawLongStalactite(tools, index, kind, length, colors) {
  const sheet = cellSheet();
  const rock = rockShades(colors);
  const half = LONG_STALACTITES[index][2];
  const seed = index + 1 + kind * 5;
  // It starts a little way up in the roof, so no gap shows under a slope.
  for (let y = LONG_STALACTITE_BOUNDS[1]; y < length; y += 2) {
    const t = Math.max(0, y / length);
    const flare = t < 0.16 ? (0.16 - t) * 26 : 0;
    const lump = desertNoise(Math.floor((y + 4) / 12) + seed, 2) * 1.4;
    const cells = Math.max(1, Math.round((half * 0.86 * (1 - t) ** 1.25 + 1 + flare + lump * (1 - t)) / 2));
    const layered = t > 0.1 && t < 0.86 && cells > 1;
    for (let k = 0; k < cells * 2; k++) {
      const across = (k + 0.5) / cells - 1;
      const shade = across + Math.sin(y * 0.16 + seed) * 0.14;
      let color = shade < -0.55 ? rock.deep : shade < 0 ? rock.dark : shade < 0.6 ? rock.base : rock.light;
      const layer = (y + 4 + Math.round((1 - across * across) * 6) + seed * 5) % 20;
      if (layered && layer < 2) color = across < -0.3 ? rock.dark : across > 0.3 ? rock.tip : rock.light;
      else if (layered && layer < 4) color = across < 0.1 ? rock.deep : rock.dark;
      sheet.put((k - cells) * 2, y, color);
    }
  }
  if (index === LONGEST) sheet.put(0, length, WATER.light);
  sheet.flush(tools);
}

/** Half the width of a rock column's art. */
export const COLUMN_HALF = 36;
/** How high a roof a rock column can reach, and how tall it stands with none. */
export const COLUMN_REACH = 300;
export const COLUMN_HEIGHT = 150;
// How far down it is narrowest: 0 at the roof, 1 at the floor.
const COLUMN_WAIST = 0.44;
// Younger growth beside it, from the roof as [x, length, width].
const CURTAINS = [[-26, 26, 4], [-18, 44, 5], [20, 52, 5], [28, 24, 4]];

/**
 * A stalactite and a stalagmite long since grown together, from the roof to the
 * floor. `roof(x)` and `floor(x)` are their heights at a local x, and `phase` a
 * fixed 0…1 that makes each column its own.
 */
export function drawRockColumn(tools, colors, roof, floor, phase) {
  const sheet = cellSheet();
  const rock = rockShades(colors);
  const top = roof(0);
  const height = floor(0) - top;
  // Curtains hang from the roof, and mounds have built up under them. Under a
  // low roof they are shorter.
  const scale = Math.min(1, height / COLUMN_HEIGHT);
  for (const [cx, long, width] of CURTAINS) {
    const from = snap(roof(cx)) - 4;
    const length = snap(long * scale) + 4;
    for (let y = 0; y < length; y += 2) {
      const cells = Math.max(1, Math.round(width * (1 - y / length) ** 0.7));
      for (let k = -cells; k < cells; k++) sheet.put(cx + k * 2, from + y, k < -cells * 0.3 ? rock.deep : k < cells * 0.5 ? rock.dark : rock.base);
    }
  }
  drawCone(sheet, -22, snap(floor(-22)) + 2, snap(26 * scale), 10, rock, 3);
  drawCone(sheet, 22, snap(floor(22)) + 2, snap(36 * scale), 10, rock, 5);
  for (let x = -COLUMN_HALF + 2; x < COLUMN_HALF - 2; x += 2) {
    const bottom = snap(floor(x + 1)) + 4;
    for (let y = snap(roof(x + 1)) - 4; y < bottom; y += 2) {
      const t = clamp((y - top) / height, 0, 1);
      // Wide where it meets the rock, and a little lumpy all the way down.
      const away = t < COLUMN_WAIST ? (COLUMN_WAIST - t) / COLUMN_WAIST : (t - COLUMN_WAIST) / (1 - COLUMN_WAIST);
      const half = 10 + (t < COLUMN_WAIST ? 17 : 21) * away ** 2.6 + Math.sin(y * 0.11 + phase * 6) * 1.2 + Math.sin(y * 0.047) * 1.6;
      const across = (x + 1 - Math.sin(y * 0.03 + phase * 6) * 3) / half;
      if (Math.abs(across) > 1) continue;
      sheet.put(x, y, ribColor(rock, across, y - top, phase));
    }
  }
  sheet.flush(tools);
}

/** The colour of a column `across` it (-1…1) and `down` from the roof: fluted into ribs, each lit on its right. */
function ribColor(rock, across, down, phase) {
  const place = (across + 1) * 3.5;
  const rib = Math.floor(place);
  const part = place - rib;
  // Here and there a rib ends in a lip, each at its own height.
  const lip = (down + 8 + desertNoise(rib, 4 + phase) * 60) % (46 + desertNoise(rib, 6 + phase) * 24);
  if (lip < 2) return across < -0.2 ? rock.base : rock.tip;
  if (lip < 5) return across < 0.2 ? rock.deep : rock.dark;
  if (part < 0.24) return across < 0.15 ? rock.deep : rock.dark;
  if (part > 0.7 && across > -0.5) return across < 0 ? rock.base : across < 0.6 ? rock.light : rock.tip;
  return across < -0.62 ? rock.deep : across < -0.1 ? rock.dark : across < 0.62 ? rock.base : rock.light;
}

// -------------------------------------------------------------------- rubble

export const RUBBLE_BOUNDS = [-74, -70, 84, 4];
/** @typedef {[number, number, number, number]} Block */
// Blocks of fallen rock, back to front, as [middle, foot, width, height]: those
// up the heap, then those along its foot.
/** @type {Block[]} */
const HEAP = [[-4, -30, 22, 16], [12, -26, 18, 14], [-24, -18, 22, 16], [0, -16, 26, 16], [24, -14, 22, 16], [-42, -4, 20, 14], [-16, -4, 26, 16], [38, -4, 20, 14]];
/** @type {Block[]} */
const FOOT = [[-50, 4, 14, 10], [-30, 4, 18, 12], [-4, 4, 24, 14], [22, 4, 20, 14], [46, 4, 22, 12], [64, 4, 12, 8], [-68, 4, 8, 6], [78, 4, 6, 6]];

/** Timber across a beam: lit on the right of a steep one and on top of a level one. */
function timber(across, width, steep) {
  const lit = steep ? across >= width - 2 : across === 0;
  const shaded = steep ? across === 0 : across >= width - 2;
  return lit ? WOOD.tip : shaded ? WOOD.dark : WOOD.plank;
}

/** A block of rock with a lit top, a face and a shaded side. */
function drawBlock(sheet, [middle, foot, width, height], rock, seed) {
  const n = (k) => desertNoise(seed, k);
  const left = middle - width / 2;
  const right = middle + width / 2;
  const top = foot - height;
  const tilt = (n(1) - 0.5) * height * 0.5;
  const cut = width * (0.2 + n(2) * 0.15);
  const rise = height * (0.22 + n(3) * 0.16);
  const edge = left + width * (0.34 + n(4) * 0.2);
  // A dark gap all round keeps it apart from its neighbours.
  sheet.poly([[left - 2, foot + 2], [left - 2, top + rise + tilt], [left + cut, top - 2], [right - cut, top - 2 + tilt / 2], [right + 2, top + rise - tilt], [right + 2, foot + 2]], rock.deep);
  sheet.poly([[left, foot], [left, top + rise + tilt], [edge, top + rise * 1.5], [edge - 2, foot]], rock.dark);
  sheet.poly([[edge - 2, foot], [edge, top + rise * 1.5], [right, top + rise - tilt], [right - 1, foot]], rock.base);
  sheet.poly([[left, top + rise + tilt], [left + cut, top], [right - cut, top + tilt / 2], [right, top + rise - tilt], [edge, top + rise * 1.5]], rock.light);
  sheet.limb([[left + cut + 2, top + 1], [right - cut, top + 1 + tilt / 2]], rock.tip, 2);
}

/** A fall of rock about 5 m across, with the snapped pit props that held it up sticking out. */
export function drawRubble(tools, colors) {
  const sheet = cellSheet();
  const rock = rockShades(colors);
  sheet.poly([[-60, 4], [-40, -10], [-18, -32], [8, -38], [26, -22], [50, -8], [64, 4]], rock.deep);
  sheet.limb([[16, -18], [44, -62]], timber, 8);
  // Splintered at the end.
  for (const [x, y, color] of /** @type {[number, number, string][]} */ ([[44, -64, WOOD.cut], [46, -66, WOOD.cut], [42, -66, WOOD.tip], [46, -64, WOOD.tip]])) sheet.put(x, y, color);
  HEAP.forEach((block, i) => drawBlock(sheet, block, rock, i + 3));
  sheet.limb([[-66, -2], [-20, -20]], timber, 6);
  sheet.limb([[-66, -3], [-66, 0]], WOOD.cut, 2);
  FOOT.forEach((block, i) => drawBlock(sheet, block, rock, i + 20));
  // The lowest blocks are bedded in the ground.
  sheet.flush({ pixelRect: (x, y, ...rest) => { if (y < RUBBLE_BOUNDS[3]) tools.pixelRect(x, y, ...rest); } });
}

// ----------------------------------------------------------------- gold vein

export const VEIN_BOUNDS = [-72, -42, 72, 42];
/** Each vein runs one of these ways, picked by where the prop stands. */
const VEIN_KINDS = 4;
export const veinKind = (x) => Math.floor(desertNoise(x, 82) * VEIN_KINDS);
const QUARTZ = { dark: "#5f5b53", base: "#8d8a80", light: "#b8b3a5" };
// Cracks filled with quartz: the seam itself, and two that split off it.
const CRACKS = [
  [[-66, 26], [-48, 18], [-38, 20], [-20, 6], [-4, 4], [10, -8], [30, -10], [44, -20], [66, -26]],
  [[-20, 8], [-10, 20], [4, 24], [14, 34]],
  [[10, -8], [16, -22], [30, -30], [34, -38]],
];
// Lumps of gold along them, biggest in the middle: [x, y, half width, half height].
const LUMPS = [
  [-46, 19, 8, 6], [-30, 14, 6, 4], [-18, 6, 10, 8], [-2, 4, 6, 6], [10, -6, 12, 8], [27, -10, 8, 6], [42, -18, 8, 6],
  [57, -23, 4, 4], [-8, 20, 6, 4], [6, 26, 6, 4], [17, -23, 6, 6], [30, -31, 6, 4], [-60, 24, 4, 4],
];
const FLECKS = [[-36, 2], [-26, 26], [24, 8], [48, -4], [-6, -12], [38, 2]];

/** Where the lumps of a vein of `kind` are: every other kind falls to the right instead of climbing. */
const placeLumps = (kind) =>
  LUMPS.map(([x, y, width, height], i) => ({
    x: snap((x + (desertNoise(i, 83 + kind) - 0.5) * 6) * (kind % 2 ? -1 : 1)),
    y: snap(y + (desertNoise(i, 93 + kind) - 0.5) * 4),
    width,
    height,
  }));

/** The spots on a vein that can catch the light, for drawGlint. */
export const veinGlints = (x) => placeLumps(veinKind(x)).filter(({ width }) => width >= 6).map((lump) => [lump.x, lump.y - 2]);

/** A vein of gold about 5 m long in the rock round the anchor at world `x`. */
export function drawGoldVein(tools, x) {
  const sheet = cellSheet();
  const kind = veinKind(x);
  const way = kind % 2 ? -1 : 1;
  for (const crack of CRACKS)
    for (let i = 1; i < crack.length; i++) {
      const [ax, ay] = crack[i - 1];
      const [bx, by] = crack[i];
      const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 2);
      for (let k = 0; k < steps; k++) {
        const px = ax + ((bx - ax) * k) / steps;
        const py = ay + ((by - ay) * k) / steps;
        const thread = desertNoise(Math.floor(px / 6), 103 + kind);
        sheet.put(px * way, py + 2, QUARTZ.dark);
        // The quartz breaks off here and there.
        if (thread > 0.25) sheet.put(px * way, py, thread > 0.7 ? QUARTZ.light : QUARTZ.base);
      }
    }
  placeLumps(kind).forEach((lump, i) => {
    for (let y = -lump.height; y < lump.height; y += 2)
      for (let px = -lump.width; px < lump.width; px += 2) {
        const across = (px + 1) / lump.width;
        const down = (y + 1) / lump.height;
        const rough = (desertNoise(Math.floor(px / 4) + i + kind, Math.floor(y / 4)) - 0.5) * 0.5;
        if (Math.hypot(across, down) + rough > 1) continue;
        const lit = across * 0.6 - down;
        const tip = lit > 0.75 && desertNoise(px, y + i) > 0.6;
        sheet.put(lump.x + px, lump.y + y, tip ? GOLD.tip : lit > 0.3 ? GOLD.light : lit > -0.45 ? GOLD.base : GOLD.deep);
      }
  });
  for (const [px, py] of FLECKS) {
    sheet.put(px * way, py, GOLD.light);
    sheet.put(px * way, py + 2, GOLD.deep);
    sheet.put(px * way + 2, py, GOLD.base);
  }
  sheet.flush({
    pixelRect: (px, py, ...rest) => {
      if (px >= VEIN_BOUNDS[0] && px < VEIN_BOUNDS[2] && py >= VEIN_BOUNDS[1] && py < VEIN_BOUNDS[3]) tools.pixelRect(px, py, ...rest);
    },
  });
}

// Seconds from one glint to the next, and how long one lasts.
const GLINT_EVERY = 2.8;
const GLINT_TIME = 0.4;

/** One of the `glints` on a vein catching the light, now and then. None at time 0. `phase` is a fixed 0…1. */
export function drawGlint({ pixelRect }, glints, time, phase) {
  if (!time || !glints.length) return;
  const clock = time / GLINT_EVERY + phase * 7;
  const into = (clock % 1) * GLINT_EVERY;
  if (into > GLINT_TIME) return;
  const [x, y] = glints[Math.floor(desertNoise(Math.floor(clock), phase) * glints.length)];
  pixelRect(x, y, 2, 2, CREAM.light, 2);
  // A star as it peaks.
  if (Math.abs(into / GLINT_TIME - 0.5) > 0.25) return;
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) pixelRect(x + dx, y + dy, 2, 2, GOLD.tip, 2);
}

// ----------------------------------------------------------------- mine lamp

/** How far either side of a mine lamp its cable is pinned: lamps twice this apart share one long run. */
export const CABLE_HALF_SPAN = 48;
/** How far above the ground a mine lamp with no y of its own hangs. */
export const MINE_LAMP_HEIGHT = 80;
/** The bounds of the lamp and its cable, from the middle of the bulb. */
export const MINE_LAMP_BOUNDS = [-52, -28, 52, 10];
const ENAMEL = { dark: "#2f5348", base: "#3f6f5c", light: "#5d9278", tip: "#8fc0a0" };

/** The lamp's lit bulb and the cage over it: drawn in the glow pass too, over the dark. */
export function drawMineLampBulb({ pixelRect }) {
  pixelRect(-6, -4, 12, 10, LANTERN_LIGHT.flame, 2);
  pixelRect(-4, -4, 8, 12, LANTERN_LIGHT.glass, 2);
  pixelRect(-2, -2, 4, 6, CREAM.light, 2);
  pixelRect(-8, -4, 2, 10, IRON.dark, 2);
  pixelRect(6, -4, 2, 10, IRON.light, 2);
  pixelRect(-8, 0, 16, 2, IRON.base, 2);
  pixelRect(0, -4, 2, 12, IRON.base, 2);
  pixelRect(-6, 6, 2, 2, IRON.dark, 2);
  pixelRect(4, 6, 2, 2, IRON.light, 2);
  pixelRect(-4, 8, 8, 2, IRON.base, 2);
}

/** An electric lamp under a green enamel hood, its cable pinned along the wall either side. */
export function drawMineLamp(tools) {
  const { pixelRect } = tools;
  for (let x = -CABLE_HALF_SPAN; x < CABLE_HALF_SPAN; x += 2) {
    const along = ((x + CABLE_HALF_SPAN + 1) % CABLE_HALF_SPAN) / CABLE_HALF_SPAN;
    const y = -24 + snap(10 * (1 - (2 * along - 1) ** 2));
    pixelRect(x, y, 2, 2, IRON.deep, 2);
    if (Math.abs(2 * along - 1) < 0.3) pixelRect(x, y - 2, 2, 2, IRON.base, 2);
  }
  for (const x of [-CABLE_HALF_SPAN, 0, CABLE_HALF_SPAN]) {
    pixelRect(x - 2, -28, 4, 4, CREAM.shade, 2);
    pixelRect(x, -28, 2, 2, CREAM.base, 2);
    pixelRect(x - 2, -24, 4, 2, IRON.dark, 2);
  }
  // The stem and the hood.
  pixelRect(-2, -22, 2, 8, IRON.dark, 2);
  pixelRect(0, -22, 2, 8, IRON.light, 2);
  pixelRect(-6, -14, 12, 2, ENAMEL.base, 2);
  pixelRect(2, -14, 4, 2, ENAMEL.light, 2);
  pixelRect(-10, -12, 20, 2, ENAMEL.base, 2);
  pixelRect(-10, -12, 4, 2, ENAMEL.dark, 2);
  pixelRect(2, -12, 6, 2, ENAMEL.light, 2);
  pixelRect(-14, -10, 28, 4, ENAMEL.base, 2);
  pixelRect(-14, -10, 6, 4, ENAMEL.dark, 2);
  pixelRect(4, -10, 8, 2, ENAMEL.light, 2);
  pixelRect(10, -10, 2, 2, ENAMEL.tip, 2);
  pixelRect(-14, -6, 28, 2, CREAM.base, 2);
  pixelRect(-14, -6, 4, 2, CREAM.shade, 2);
  drawMineLampBulb(tools);
}

// ------------------------------------------------------------------- barrels

export const BARREL_BOUNDS = [-14, -36, 16, 2];
export const BARRELS_BOUNDS = [-48, -52, 56, 2];
const BARREL_HEIGHT = 34;
const HOOP_ROWS = [6, 8, BARREL_HEIGHT - 10, BARREL_HEIGHT - 8];

/** A barrel stood on end, its left edge at `left`. */
function drawUprightBarrel(sheet, left) {
  const width = 24;
  for (let y = 0; y < BARREL_HEIGHT; y += 2) {
    // It bulges in the middle.
    const bulge = snap(Math.sin((y / (BARREL_HEIGHT - 2)) * Math.PI) * 2);
    const from = left - bulge / 2 - (bulge % 4) / 2;
    const span = width + bulge;
    for (let x = 0; x < span; x += 2) {
      const across = (x + 1) / span;
      const seam = x > 0 && Math.floor(across * 6) !== Math.floor(((x - 1) / span) * 6);
      let color = across < 0.16 ? WOOD.dark : across < 0.45 ? WOOD.base : across < 0.84 ? WOOD.plank : WOOD.tip;
      if (seam) color = across < 0.5 ? WOOD.deep : WOOD.base;
      if (HOOP_ROWS.includes(y)) color = across < 0.25 ? IRON.dark : across < 0.7 ? IRON.base : IRON.mid;
      sheet.put(from + x, y - BARREL_HEIGHT, color);
    }
  }
  for (let x = 2; x < width - 2; x += 2) sheet.put(left + x, -BARREL_HEIGHT, x > width / 2 ? WOOD.cut : WOOD.tip);
}

/** A barrel on its side, its end towards us, centred on `cx`, `cy`. */
function drawBarrelEnd(sheet, cx, cy) {
  const radius = 13;
  for (let y = -14; y < 14; y += 2)
    for (let x = -14; x < 14; x += 2) {
      const out = Math.hypot(x + 1, y + 1);
      if (out > radius) continue;
      const lit = (x - y) / radius;
      const stave = x + 31;
      let color = stave % 5 < 1.2 ? WOOD.dark : Math.floor(stave / 5) % 2 ? WOOD.plank : WOOD.light;
      if (lit > 0.75) color = WOOD.tip;
      // The hoop round the rim, and the shade just inside it.
      if (out > radius - 2.6) color = lit < -0.3 ? IRON.dark : lit > 0.6 ? IRON.mid : IRON.base;
      else if (out > radius - 4.6) color = lit < 0 ? WOOD.deep : WOOD.dark;
      sheet.put(cx + x, cy + y, color);
    }
  // The bung.
  sheet.put(cx - 2, cy + 4, WOOD.deep);
  sheet.put(cx, cy + 4, WOOD.deep);
  sheet.put(cx, cy + 2, WOOD.cut);
}

/** One barrel stood on end, about 1.25 m tall. */
export function drawBarrel(tools) {
  const sheet = cellSheet();
  drawUprightBarrel(sheet, -12);
  sheet.flush(tools);
}

/** Three barrels stacked on their sides, chocked so they don't roll, and one stood beside them. */
export function drawBarrels(tools) {
  const sheet = cellSheet();
  drawUprightBarrel(sheet, -46);
  for (const [x, y] of [[20, -36], [6, -12], [34, -12]]) drawBarrelEnd(sheet, x, y);
  sheet.poly([[46, 0], [52, -6], [54, 0]], WOOD.light);
  sheet.poly([[-12, 0], [-10, -6], [-5, 0]], WOOD.base);
  sheet.flush(tools);
}

// --------------------------------------------------------------------- winch

export const WINCH_BOUNDS = [-60, -116, 56, 4];
/** How far to its right a winch's bucket can swing. */
export const WINCH_REACH = 88;
/** Where the rope comes off the winch's outer wheel, and how long it hangs. */
export const WINCH_ROPE = { x: 48, y: -104, length: 54 };
const WHEELS = [-2, 44];
const DRUM = [-30, -36];
// The ore heaped in the bucket, from the middle of its rim.
/** @type {[number, number, string][]} */
const ORE = [
  [-6, -2, STONE.dark], [-4, -2, STONE.base], [-2, -2, STONE.base], [0, -2, GOLD.light], [2, -2, STONE.base], [4, -2, STONE.base], [6, -2, STONE.light], [-8, -2, STONE.dark],
  [-6, -4, STONE.base], [-4, -4, GOLD.light], [-2, -4, STONE.dark], [0, -4, STONE.base], [2, -4, STONE.base], [4, -4, GOLD.light],
  [-2, -6, STONE.base], [0, -6, STONE.light],
];

/** Rope from one point to another, with its twist showing. */
function drawRope(sheet, [ax, ay], [bx, by]) {
  const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 2);
  for (let i = 0; i <= steps; i++) sheet.put(ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps, i % 3 ? ROPE.base : ROPE.dark);
}

/**
 * A timber winch about 4 m tall: a hand-cranked drum, whose rope runs up over
 * two wheels on a jib. The bucket and its rope are drawn by drawWinchRope
 * and drawKibble.
 */
export function drawWinch(tools) {
  const sheet = cellSheet();
  const beam = (across, width, steep) => (steep && across === width - 4 && width > 6 ? WOOD.light : timber(across, width, steep));
  // The drum's far leg, the mast with its jib and braces, and the sill.
  sheet.limb([[-26, -34], [-12, 0]], WOOD.dark, 6);
  sheet.limb([[4, 2], [4, -106]], beam, 10);
  sheet.limb([[8, -70], [34, -94]], beam, 6);
  sheet.limb([[-8, -98], [50, -98]], beam, 8);
  sheet.limb([[-50, -2], [16, -2]], beam, 8);
  sheet.limb([[2, -60], [-22, -4]], WOOD.base, 6);
  for (const [x, y] of [[2, -98], [6, -98], [2, -70], [6, -4], [-40, -2], [32, -98]]) sheet.put(x, y, IRON.tip);
  drawRope(sheet, [-28, -50], [-2, -108]);
  drawRope(sheet, [-2, -110], [42, -110]);
  for (const cx of WHEELS)
    for (let y = -6; y < 6; y += 2)
      for (let x = -6; x < 6; x += 2) {
        const out = Math.hypot(x + 1, y + 1);
        if (out < 6.2) sheet.put(cx + x, WINCH_ROPE.y + y, out > 4 ? (x - y > 2 ? IRON.tip : IRON.light) : out < 2 ? IRON.tip : IRON.dark);
      }
  // The drum end on, wound with rope.
  for (let y = -16; y < 16; y += 2)
    for (let x = -16; x < 16; x += 2) {
      const out = Math.hypot(x + 1, y + 1);
      const lit = x - y;
      if (out > 15.6) continue;
      let color = IRON.tip;
      if (out > 13) color = lit < -6 ? WOOD.dark : lit > 12 ? WOOD.tip : WOOD.light;
      else if (out > 6) color = Math.floor(out / 2) % 2 ? (lit > 4 ? ROPE.light : ROPE.base) : ROPE.dark;
      else if (out > 3) color = WOOD.plank;
      sheet.put(DRUM[0] + x, DRUM[1] + y, color);
    }
  // Its near leg, and the crank.
  sheet.limb([[-32, -32], [-46, 0]], beam, 6);
  sheet.limb([DRUM, [-44, -52]], (across) => (across ? IRON.light : IRON.dark), 4);
  sheet.limb([[-46, -54], [-54, -54]], (across) => (across ? WOOD.dark : WOOD.cut), 4);
  sheet.put(DRUM[0], DRUM[1], IRON.deep);
  sheet.put(DRUM[0] - 2, DRUM[1] - 2, IRON.tip);
  sheet.flush(tools);
}

/** The bounds of the bucket's sprite, from the rope's end. */
export const KIBBLE_BOUNDS = [-14, -2, 14, 34];

/** A miner's iron-bound bucket heaped with ore, hanging by its bail from (0, 0). */
export function drawKibble(tools) {
  const sheet = cellSheet();
  const rim = 12;
  sheet.limb([[0, 0], [-10, rim]], IRON.base, 2);
  sheet.limb([[0, 0], [10, rim]], IRON.light, 2);
  sheet.put(0, 0, IRON.tip);
  for (const [x, y, color] of ORE) sheet.put(x, rim + y, color);
  for (let y = 0; y < 20; y += 2) {
    // Narrowing to the bottom.
    const half = 12 - Math.floor(y / 8) * 2;
    const band = y === 0 || y === 8 || y === 18;
    for (let x = -half; x < half; x += 2) {
      const across = (x + half) / (2 * half);
      const iron = across < 0.2 ? IRON.dark : across > 0.75 ? IRON.tip : IRON.light;
      const wood = across < 0.18 ? WOOD.dark : across < 0.5 ? WOOD.base : across < 0.85 ? WOOD.plank : WOOD.tip;
      sheet.put(x, rim + y, band ? iron : wood);
    }
  }
  sheet.flush(tools);
}

/** The rope down to the winch's bucket, swung `swing` radians from straight down. Returns where its end is. */
export function drawWinchRope({ pixelRect }, swing) {
  for (let down = 0; down < WINCH_ROPE.length; down += 2)
    pixelRect(WINCH_ROPE.x + lanternSway(down, swing), WINCH_ROPE.y + down, 2, 2, (down / 2) % 3 ? ROPE.base : ROPE.dark, 2);
  return [WINCH_ROPE.x + lanternSway(WINCH_ROPE.length, swing), WINCH_ROPE.y + WINCH_ROPE.length];
}
