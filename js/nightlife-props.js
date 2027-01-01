// @ts-check
// What lights a city up at night: a cast-iron lamp with a glass globe, a lamp
// for a wall and a strip light for a ceiling, the steel frame a neon sign
// stands on, a metro train and a Ferris wheel. The globe lamp is the one on
// Dronning Louises Bro in Copenhagen, and the train the driverless one that
// runs under the same city.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right. Each
// is a cached sprite, with a second one of what shines after dark. The Ferris
// wheel's spokes, bulbs and cabins turn and a strip light follows the roof it
// hangs from, so those are drawn live.

import { cellSheet, rect } from "./cell-sheet.js";
import { snap } from "./drawing-tools.js";

const IRON = { deep: "#4a1d18", dark: "#6b2a22", base: "#8a3b2e", light: "#a9513e", tip: "#c56f58" };
const COPPER = { dark: "#2b4c3b", base: "#386150", light: "#4e7d66", tip: "#79a68d" };
const GLOBE = { dark: "#8a9a94", base: "#b6c4bb", light: "#d9e4da", glint: "#fffdf4" };
const STEEL = { deep: "#28333a", dark: "#38464e", base: "#4c5c65", light: "#677982", tip: "#8b9ca3" };
const LIT = { core: "#fffdf4", near: "#fff3be", base: "#ffe39a", edge: "#f2c66e" };

/** How far the feet of these props reach into the ground, so they stand on a slope. */
const FOOT_DEPTH = 12;

/** The shade of a round post `across` it, 0 at its left edge and 1 at its right. */
const roundShade = (across, { deep, dark, base, light, tip }) =>
  across < 0.14 ? deep : across < 0.36 ? dark : across < 0.62 ? base : across < 0.86 ? light : tip;

// ---------------------------------------------------------------- globe lamp

/** The middle of the lamp's globe, and how wide it is. */
export const GLOBE_LAMP = { x: 0, y: -112, radius: 12 };
const GLOBE_LAMP_BOUNDS = /** @type {const} */ ([-18, -134, 18, FOOT_DEPTH]);

/** The column from the ground up: how far down each part starts, how deep it is, and half its width at its top and its foot. */
const COLUMN = [
  [-94, 4, 6, 8], [-90, 2, 8, 8], [-88, 4, 6, 4], [-84, 38, 4, 4], [-46, 2, 8, 8], [-44, 6, 8, 10],
  [-38, 4, 6, 6], [-34, 2, 10, 10], [-32, 24, 8, 14], [-8, 2, 16, 16], [-6, 6 + FOOT_DEPTH, 16, 16],
];

/** The lamp, about 130 tall; `lit` draws only its globe alight, in the cage that holds it. */
function drawGlobeLamp(tools, lit = 0) {
  const sheet = cellSheet();
  if (!lit)
    for (const [top, height, from, to] of COLUMN)
      for (let down = 0; down < height; down += 2) {
        const half = snap(from + ((to - from) * down) / height);
        rect(sheet, -half, top + down, half * 2, 2, (x) => {
          const shade = roundShade((x + 1) / (half * 2), IRON);
          // A cast panel on each face of the foot, and flutes up the column.
          if (height === 24 && down > 3 && down < 20 && Math.abs(x + 1 - half) < half - 5) return (x + down) % 8 < 2 ? IRON.light : IRON.dark;
          return shade;
        });
      }
  const { y: middle, radius } = GLOBE_LAMP;
  for (let y = -radius; y < radius; y += 2) {
    const half = snap(Math.sqrt(radius ** 2 - (y + 1) ** 2) + 0.6);
    rect(sheet, -half, middle + y, half * 2, 2, (x) => {
      const out = Math.hypot(x - half + 1, y + 1);
      if (lit) return out < 6 ? LIT.core : out < 9.5 ? LIT.near : LIT.base;
      if (x - half > 2 && x - half < 7 && y < -3 && y > -9) return GLOBE.glint;
      return x - half < -5 ? GLOBE.dark : x - half < 2 ? GLOBE.base : GLOBE.light;
    });
  }
  // The copper cage: a ring round the middle, a bowl under the globe, a crown on it and a finial.
  rect(sheet, -14, middle, 28, 2, (x) => (x < 8 ? COPPER.dark : x < 20 ? COPPER.base : COPPER.tip));
  if (!lit) {
    rect(sheet, -8, middle + 10, 16, 4, (x) => (x < 4 ? COPPER.dark : x < 12 ? COPPER.base : COPPER.light));
    rect(sheet, -4, middle + 14, 8, 4, (x) => (x < 4 ? COPPER.dark : COPPER.light));
    rect(sheet, -8, middle - 14, 16, 4, (x) => (x < 4 ? COPPER.dark : x < 12 ? COPPER.base : COPPER.tip));
    rect(sheet, -4, middle - 18, 8, 4, (x) => (x < 4 ? COPPER.base : COPPER.tip));
    rect(sheet, -2, middle - 22, 4, 4, (x) => (x < 2 ? COPPER.base : COPPER.tip));
  }
  sheet.flush(tools);
}

// ----------------------------------------------------------------- wall lamp

/** The middle of the wall lamp's glass, and how high up a wall one with no y of its own hangs. */
export const WALL_LAMP = { glass: -2, height: 84 };
const WALL_LAMP_BOUNDS = /** @type {const} */ ([-10, -24, 10, 18]);

/** The lamp, 42 tall: a wrought-iron lantern under a copper cap, on a scrolled bracket; `lit` draws only its glass alight. */
function drawWallLamp(tools, lit = 0) {
  const sheet = cellSheet();
  const iron = { deep: "#14191c", base: "#232b30", light: "#3c484f" };
  if (!lit) {
    // The plate on the wall and the bracket curling out from under the lamp.
    rect(sheet, -2, 8, 4, 10, (x) => (x < 2 ? iron.base : iron.light));
    rect(sheet, -6, 10, 12, 2, (x) => (x < 4 ? iron.deep : x < 8 ? iron.base : iron.light));
    for (const [x, y] of [[-8, 8], [-8, 6], [6, 8], [6, 6]]) sheet.put(x, y, x < 0 ? iron.base : iron.light);
    rect(sheet, -4, 14, 8, 2, (x) => (x < 4 ? iron.deep : iron.light));
    // The cap, its eaves wider than the glass, and the finial on it.
    for (const [y, half] of [[-12, 10], [-14, 8], [-16, 6], [-18, 4]])
      rect(sheet, -half, y, half * 2, 2, (x) => (y === -12 ? (x < half ? COPPER.dark : COPPER.base) : x < half * 0.7 ? COPPER.dark : x < half * 1.4 ? COPPER.base : COPPER.tip));
    rect(sheet, -2, -24, 4, 6, (x) => (x < 2 ? COPPER.base : COPPER.tip));
  }
  // The glass narrows towards the foot, in an iron frame.
  for (let y = -10; y < 6; y += 2) {
    const half = y < -2 ? 8 : 6;
    if (!lit) rect(sheet, -half, y, half * 2, 2, (x) => (x < half ? iron.deep : iron.light));
    for (let x = 2 - half; x < half - 2; x += 2)
      sheet.put(x, y, !lit ? (x > 1 ? GLOBE.light : x > -5 ? GLOBE.base : GLOBE.dark) : Math.abs(x + 1) < 4 && y > -8 && y < 2 ? LIT.core : y < 2 ? LIT.near : LIT.base);
  }
  if (!lit) rect(sheet, -4, 6, 8, 2, (x) => (x < 4 ? iron.deep : iron.light));
  sheet.flush(tools);
}

// --------------------------------------------------------------- strip light

/** How far below the roof the strip light's tube is, how deep the whole fitting is, and how far below the roof one can be placed and still sit right under it. */
export const STRIP_LIGHT = { tube: 9, depth: 12, flush: 24 };
const TUBE_LIGHT = { base: "#dfeaf0", core: "#ffffff" };

/**
 * A strip light under the roof of a metro station or a market hall, along the slope of it (see
 * roofLine): a steel tray with a tube in it, 80 wide, or hung on `rods` that long. `lit` draws only the tube.
 */
export function drawStripLight({ along }, lit = false, rods = 0) {
  if (!lit) {
    if (rods) for (const x of [-28, 26]) along(x, -rods, 2, rods, STEEL.dark);
    for (const x of [-30, 26]) along(x, 0, 4, 4, STEEL.deep);
    along(-40, 4, 80, 2, STEEL.tip);
    along(-40, 6, 80, 2, STEEL.base);
    along(-40, 8, 80, 2, STEEL.dark);
  }
  along(-38, 8, 76, 2, lit ? TUBE_LIGHT.core : GLOBE.light);
  along(-36, 10, 72, 2, lit ? TUBE_LIGHT.base : GLOBE.base);
}

// ---------------------------------------------------------------- sign frame

const SIGN_FRAME_BOUNDS = /** @type {const} */ ([-62, -92, 62, 84]);
/** The posts of the frame, their left edges. */
const FRAME_POSTS = [-62, -2, 58];

/** The steel lattice a neon sign stands on, 124 wide, its posts long enough to stand on a steep roof. */
function drawSignFrame(tools) {
  const sheet = cellSheet();
  const [, top, , bottom] = SIGN_FRAME_BOUNDS;
  for (const [from, to] of [[-60, 0], [60, 0]]) {
    sheet.line([[from, -80], [to, -44]], STEEL.dark);
    sheet.line([[from, -8], [to, -44]], STEEL.dark);
  }
  for (const y of [-86, -44, -6]) {
    rect(sheet, -60, y, 120, 2, STEEL.light);
    rect(sheet, -60, y + 2, 120, 2, STEEL.dark);
  }
  for (const x of FRAME_POSTS) {
    rect(sheet, x, top + 2, 4, bottom - top - 2, (across) => (across < 2 ? STEEL.base : STEEL.tip));
    rect(sheet, x, top, 4, 2, STEEL.tip);
    // Plates where the rails are bolted on.
    for (const y of [-88, -46, -8]) rect(sheet, x - (x < 0 ? 0 : 2), y, 6, 8, (across) => (across < 4 ? STEEL.base : STEEL.light));
  }
  sheet.flush(tools);
}

// --------------------------------------------------------------- metro train

const PAINT = { deep: "#8b9599", dark: "#aeb8ba", base: "#cdd5d4", light: "#e4e9e5", tip: "#f7f8f2" };
const RED = { dark: "#8a2f29", base: "#b5443c", light: "#cf5f52" };
const DOOR = { dark: "#2d4a63", base: "#3d6484", light: "#5580a0" };
const PANE = { deep: "#1d2a33", dark: "#283a45", base: "#354c59", glint: "#5f7c89" };

/** The carriage's roof, its windows' top and bottom, its floor and its underside. */
const TRAIN = { roof: -116, window: -92, sill: -54, floor: -18, rail: 0 };
const METRO = {
  "metro-train": { bounds: /** @type {const} */ ([-140, TRAIN.roof - 4, 140, FOOT_DEPTH]), end: 98, windows: [[-128, 28], [-56, 44], [30, 34]], doors: [-94, -8, 70] },
  "metro-car": { bounds: /** @type {const} */ ([-140, TRAIN.roof - 4, 140, FOOT_DEPTH]), end: 134, windows: [[-126, 40], [-46, 92], [86, 40]], doors: [-82, 50] },
};

/** How far the train's side reaches at `y`: straight, or to the raked front of a leading carriage. */
const sideEnd = (type, y) => {
  if (type === "metro-car") return 134;
  const down = (y - TRAIN.roof) / (TRAIN.floor + 8 - TRAIN.roof);
  return snap(98 + 42 * Math.sin((Math.max(0, Math.min(1, down)) * Math.PI) / 2) ** 0.8);
};

/** A carriage, 280 long; `lit` draws only its windows and its headlight. */
function drawMetro(tools, type, lit = 0) {
  const sheet = cellSheet();
  const { windows, doors } = METRO[type];
  const leading = type === "metro-train";
  if (!lit) {
    // The bogies and the track they stand on, in the shade under the floor.
    rect(sheet, -132, -10, leading ? 250 : 264, 8, STEEL.deep);
    for (const x of leading ? [-104, -72, 56, 88] : [-108, -76, 64, 96])
      for (let y = -8; y < 8; y += 2) {
        const half = snap(Math.sqrt(64 - (y + 1) ** 2) + 0.5);
        rect(sheet, x + 4 - half, y - 8, half * 2, 2, (across) => (Math.abs(across - half + 1) < 3 && Math.abs(y + 1) < 3 ? STEEL.tip : across > half ? STEEL.base : STEEL.dark));
      }
    rect(sheet, -140, 0, 280, 2, STEEL.light);
    rect(sheet, -140, 2, 280, FOOT_DEPTH - 2, STEEL.deep);
    // The bellows that join it to the next carriage.
    for (const x of leading ? [-140] : [-140, 134]) rect(sheet, x, TRAIN.roof + 8, 6, 92, (across) => (across === 2 ? STEEL.dark : STEEL.deep));
    // The side, rounded in at the roof and the floor.
    for (let y = TRAIN.roof; y < TRAIN.floor + 8; y += 2) {
      const down = y - TRAIN.roof;
      const inset = down < 2 ? 4 : down < 4 ? 2 : 0;
      const end = sideEnd(type, y) - (leading ? 0 : inset);
      rect(sheet, -134 + inset, y, end + 134 - inset, 2, () =>
        down < 4 ? PAINT.tip : down < 10 ? PAINT.light : y >= TRAIN.floor + 2 ? STEEL.base : y > TRAIN.floor - 6 ? PAINT.dark : y > TRAIN.sill + 2 && y < TRAIN.sill + 12 ? (y < TRAIN.sill + 6 ? RED.light : RED.base) : PAINT.base,
      );
    }
    rect(sheet, -110, TRAIN.roof - 4, 60, 4, (x, down) => (down ? PAINT.deep : PAINT.dark));
    rect(sheet, 10, TRAIN.roof - 4, 60, 4, (x, down) => (down ? PAINT.deep : PAINT.dark));
    // A dark band runs behind all the windows.
    rect(sheet, -134, TRAIN.window - 4, (leading ? 94 : 134) + 134, TRAIN.sill - TRAIN.window + 6, PANE.deep);
  }
  /** One pane, lit from the lamps along the ceiling after dark. */
  const pane = (left, top, width, height) =>
    rect(sheet, left, top, width, height, (x, down) => {
      if (lit) return down < 4 ? LIT.core : down < 12 ? LIT.near : LIT.base;
      return (x + down) % 40 === 0 || (x + down) % 40 === 6 ? PANE.glint : down < height / 2 ? PANE.base : PANE.dark;
    });
  for (const [left, width] of windows) pane(left, TRAIN.window, width, TRAIN.sill - TRAIN.window);
  for (const left of doors) {
    if (!lit) {
      rect(sheet, left - 2, TRAIN.window - 8, 36, TRAIN.floor + 4 - TRAIN.window + 8, PAINT.deep);
      rect(sheet, left, TRAIN.window - 6, 32, TRAIN.floor + 2 - TRAIN.window + 6, (x) => (x === 14 || x === 16 ? DOOR.dark : x === 30 || x === 12 ? DOOR.light : DOOR.base));
    }
    for (const leaf of [4, 20]) pane(left + leaf, TRAIN.window, 8, TRAIN.sill + 4 - TRAIN.window);
  }
  if (leading) {
    // The big front window the children sit behind, as nobody drives.
    for (let y = TRAIN.roof + 12; y < TRAIN.sill + 4; y += 2) {
      const end = sideEnd(type, y) - 4;
      rect(sheet, 106, y, Math.max(0, end - 106), 2, () => (lit ? (y < TRAIN.window ? LIT.core : LIT.near) : end - 106 < 4 ? PANE.deep : y < TRAIN.window + 14 ? PANE.base : PANE.dark));
    }
    rect(sheet, 128, -40, 8, 6, (x) => (lit ? LIT.core : x < 6 ? GLOBE.base : GLOBE.glint));
    if (!lit) rect(sheet, 120, -30, 18, 2, RED.dark);
  }
  sheet.flush(tools);
}

/** Where a carriage's light comes from: the middles of its windows, and of the front one of a leading carriage. */
export const metroLights = (type) => {
  const middle = (TRAIN.window + TRAIN.sill) / 2;
  const lights = METRO[type].windows.map(([left, width]) => [left + width / 2, middle]);
  return type === "metro-train" ? [...lights, [118, middle]] : lights;
};

// -------------------------------------------------------------- Ferris wheel

/** The wheel's hub, how far out its cabins hang, how many there are, and the seconds a turn takes. */
export const FERRIS = { x: 0, y: -186, radius: 144, cabins: 12, turn: 60 };
/** The far end of the wheel's reach, with a cabin hanging there. */
const FERRIS_WHEEL_BOUNDS = /** @type {const} */ ([-162, FERRIS.y - FERRIS.radius - 14, 162, FOOT_DEPTH * 2]);
const FERRIS_CABIN_BOUNDS = /** @type {const} */ ([-14, -6, 14, 30]);
const CABINS = [["#7f2c2a", "#b5443c", "#d9705f"], ["#a9793a", "#e0a94e", "#ffd98a"], ["#2c5966", "#3f8392", "#6fb5bd"], ["#8f8a7c", "#cfc9b8", "#f6f1e1"]];
const WHEEL = { dark: "#5d6b72", base: "#8d9ba1", light: "#c2ccce" };
const BULBS = [["#95835a", "#ffc95a", "#fff3be"], ["#8f5a54", "#ff6a5c", "#ffd0c2"], ["#a9a68f", "#fff3be", "#fffdf4"]];
const TUBE = { off: "#5f8a90", core: "#9ff0f4" };
/** The glow the lit wheel throws round itself. */
export const FERRIS_GLOW = "#ffc95a";

const circle = (radius) => {
  const steps = Math.ceil(radius * 4);
  return Array.from({ length: steps + 1 }, (_, i) => [FERRIS.x + Math.cos((i / steps) * Math.PI * 2) * radius - 1, FERRIS.y + Math.sin((i / steps) * Math.PI * 2) * radius - 1]);
};

/** What stands still: the legs, the boarding stage, and the rims, which look the same however far they have turned. */
function drawFerrisStand(tools, lit = 0) {
  const sheet = cellSheet();
  const { x: hx, y: hy, radius } = FERRIS;
  if (lit) {
    sheet.line(circle(radius - 20), TUBE.core);
    sheet.line(circle(14), LIT.near);
    sheet.flush(tools);
    return;
  }
  const foot = FOOT_DEPTH * 2;
  for (const side of [-1, 1]) {
    sheet.limb([[hx, hy], [side * 84, foot - 2]], (across, width) => (across === 0 ? STEEL.dark : across >= width - 2 ? STEEL.tip : STEEL.base), 6, 8);
    sheet.limb([[side * 34, -110], [0, -70]], STEEL.dark, 2);
  }
  rect(sheet, -36, -112, 72, 4, (x, down) => (down ? STEEL.dark : STEEL.light));
  // The boarding stage, its boards on short posts.
  for (const x of [-46, -16, 14, 44]) rect(sheet, x, -8, 4, foot + 8, STEEL.dark);
  rect(sheet, -52, -10, 104, 2, "#c39664");
  rect(sheet, -52, -8, 104, 4, (x) => (x % 16 === 0 ? "#66543f" : "#8d7050"));
  sheet.line(circle(radius), WHEEL.base);
  sheet.line(circle(radius - 6), WHEEL.dark);
  sheet.line(circle(radius - 20), TUBE.off);
  sheet.line(circle(14), WHEEL.light);
  for (let y = -10; y < 10; y += 2) {
    const half = snap(Math.sqrt(100 - (y + 1) ** 2) + 0.5);
    rect(sheet, hx - half, hy + y, half * 2, 2, (across) => (across < half ? WHEEL.dark : across < half * 1.6 ? WHEEL.base : WHEEL.light));
  }
  rect(sheet, hx - 2, hy - 2, 4, 4, RED.base);
  sheet.flush(tools);
}

/** One cabin in the colours of `kind`, hanging from its pin at (0, 0). */
function drawFerrisCabin(tools, kind = 0) {
  const sheet = cellSheet();
  const [dark, base, light] = CABINS[kind];
  rect(sheet, -2, -4, 4, 6, WHEEL.light);
  for (const [y, half] of [[0, 4], [2, 8], [4, 12]]) rect(sheet, -half, y, half * 2, 2, (x) => (x < half ? base : light));
  rect(sheet, -14, 6, 28, 2, dark);
  // Open between the roof and the side, with a post at each end.
  for (const x of [-10, 8]) rect(sheet, x, 8, 2, 8, WHEEL.base);
  rect(sheet, -12, 16, 24, 10, (x, down) => (down === 0 ? light : x < 4 ? dark : x > 19 ? light : base));
  rect(sheet, -10, 26, 20, 2, dark);
  sheet.flush(tools);
}

/** How far the wheel has turned at `time`; `phase` sets where it starts. */
export const ferrisAngle = (time, phase = 0) => (phase + time / FERRIS.turn) * Math.PI * 2;

const onWheel = (angle, radius) => [FERRIS.x + Math.cos(angle) * radius, FERRIS.y + Math.sin(angle) * radius];

/** The pins the cabins hang from, as [x, y], with the wheel turned to `angle`. */
export const ferrisCabins = (angle) =>
  Array.from({ length: FERRIS.cabins }, (_, i) => onWheel(angle + (i / FERRIS.cabins) * Math.PI * 2, FERRIS.radius));

/** The spokes and the bulbs round the rim, which turn; `lit` for their light alone. */
export function drawFerrisSpokes({ pixelPath, pixelRect }, angle, lit = false) {
  const { cabins, radius } = FERRIS;
  for (let i = 0; i < cabins; i++) {
    const at = angle + (i / cabins) * Math.PI * 2;
    pixelPath([onWheel(at, 18), onWheel(at, radius - (lit ? 22 : 4))], lit ? TUBE.core : TUBE.off, 1, 2);
  }
  for (let i = 0; i < cabins * 4; i++) {
    if (i % 4 === 0) continue;
    const [x, y] = onWheel(angle + (i / (cabins * 4)) * Math.PI * 2, radius - 3);
    const [off, glow, core] = BULBS[(i % 4) - 1];
    if (lit) pixelRect(snap(x) - 4, snap(y) - 2, 8, 4, glow, 2);
    if (lit) pixelRect(snap(x) - 2, snap(y) - 4, 4, 8, glow, 2);
    pixelRect(snap(x) - 2, snap(y) - 2, 4, 4, lit ? core : off, 2);
  }
}

// ------------------------------------------------------------------- the lot

/** Each prop's art and how it is drawn: by day, and `lit` for only what shines after dark. */
export const NIGHTLIFE = {
  "globe-lamp": { bounds: GLOBE_LAMP_BOUNDS, draw: drawGlobeLamp },
  "wall-lamp": { bounds: WALL_LAMP_BOUNDS, draw: drawWallLamp },
  "sign-frame": { bounds: SIGN_FRAME_BOUNDS, draw: drawSignFrame },
  "metro-train": { bounds: METRO["metro-train"].bounds, draw: (tools, lit = 0) => drawMetro(tools, "metro-train", lit) },
  "metro-car": { bounds: METRO["metro-car"].bounds, draw: (tools, lit = 0) => drawMetro(tools, "metro-car", lit) },
  "ferris-wheel": { bounds: FERRIS_WHEEL_BOUNDS, draw: drawFerrisStand },
};
/** The cabin's sprite, one variant for each colour. */
export const FERRIS_CABIN = { bounds: FERRIS_CABIN_BOUNDS, draw: drawFerrisCabin, colors: CABINS.length };
