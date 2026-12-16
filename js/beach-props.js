// @ts-check
// More for the beach, next to coast-props.js: striped bathing huts, parasols
// with a towel laid out under them, channel buoys, and lobster pots with a
// heap of net.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. Each is drawn once
// into a sprite, one for each way a buoy leans and a parasol's hem flutters.
// Decoration only: they never touch the simulation, and they are still at
// time 0.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";
import { FRAMES } from "./street-props.js";

const snap = (value) => Math.round(value / 2) * 2;
const RED = { dark: "#a8322a", base: "#d63b2c", light: "#e8755b" };
const BLUE = { dark: "#2a4c88", base: "#3f6fc0", light: "#7ea6e6" };
const YELLOW = { dark: "#d9953a", base: "#f1b95d", light: "#ffe39a" };
const GREEN = { dark: "#2f5a52", base: "#3f7a66", light: "#5fa07c" };
const WHITE = { deep: "#8b978c", dark: "#b5bcae", base: "#f4e9d1", light: "#fffdf4" };
const TEAL = { dark: "#568f98", base: "#83d1ce", light: "#a9e0dc" };
const WOOD = { deep: "#3a3128", dark: "#4d3f2f", base: "#66543f", light: "#856d4f", tip: "#aa8a60" };
const INK = { deep: "#263b36", base: "#3a403d", light: "#4a524d" };

/** Fills a rectangle; `color` is a colour, or picks one from how far across and down it a cell is. */
function rect(sheet, x, y, width, height, color) {
  for (let row = 0; row < height; row += 2)
    for (let column = 0; column < width; column += 2)
      sheet.put(x + column, y + row, typeof color === "function" ? color(column, row) : color);
}

// ------------------------------------------------------------ bathing huts

/** The colour of each bathing hut's stripes. */
export const BATHING_HUTS = { "bathing-hut": RED, "bathing-hut-blue": BLUE, "bathing-hut-yellow": YELLOW };
/** How far below its anchor a hut's posts go on, to meet sand falling away under it. */
export const BATHING_HUT_DEPTH = 40;
export const BATHING_HUT_BOUNDS = [-44, -112, 44, BATHING_HUT_DEPTH];
const HUT = { left: -32, right: 32, eaves: -78, ridge: -106, floor: -8 };
// The heart cut in the gable, as [x, y, width].
const HEART = [[-6, -90, 4], [2, -90, 4], [-6, -88, 12], [-6, -86, 12], [-4, -84, 8], [-2, -82, 4]];

/** A bathing hut of `type`, its planks painted in stripes, on posts that drawing.js cuts to the sand. */
export function drawBathingHut(tools, type) {
  const sheet = cellSheet();
  const paint = BATHING_HUTS[type];
  const { left, right, eaves, ridge, floor } = HUT;
  for (const x of [-30, -2, 24])
    rect(sheet, x, floor, 6, BATHING_HUT_DEPTH - floor, (across) => (across === 0 ? WOOD.dark : across === 4 ? WOOD.light : WOOD.base));
  for (let y = ridge; y < floor; y += 2) {
    const half = y < eaves ? ((y - ridge) / (eaves - ridge)) * right : right;
    for (let x = snap(-half); x < half; x += 2) {
      const white = Math.floor((x - left) / 8) % 2 === 1;
      const c = white ? WHITE : paint;
      // Shaded along each plank's edge and under the eaves, lit at the right-hand corner.
      const shaded = (x - left) % 8 === 0 || (y >= eaves && y < eaves + 6);
      sheet.put(x, y, y >= eaves && x >= right - 6 ? c.light : shaded ? c.dark : c.base);
    }
  }
  // The bargeboards, down past the eaves.
  for (let i = 0; i <= 42; i += 2) {
    const y = ridge - 4 + i * 0.82;
    for (let k = 0; k < 6; k += 2) {
      sheet.put(-i, y + k, [WHITE.base, WHITE.dark, WHITE.deep][k / 2]);
      sheet.put(i - 2, y + k, k === 4 ? WHITE.dark : WHITE.light);
    }
  }
  for (const [x, y, width] of HEART) rect(sheet, x, y, width, 2, INK.deep);
  // The door, braced corner to corner.
  rect(sheet, -14, -64, 28, 56, (across, down) =>
    across < 2 || down < 2 ? WHITE.dark : across > 24 ? WHITE.light : across % 8 === 0 ? WHITE.dark : WHITE.base);
  sheet.line([[-10, -54], [8, -18]], WHITE.dark, 4);
  rect(sheet, 8, -36, 2, 4, (_, down) => (down ? YELLOW.base : YELLOW.dark));
  for (const y of [-56, -22]) rect(sheet, -12, y, 4, 4, INK.light);
  rect(sheet, -38, floor, 80, 4, (across, down) => (down ? WOOD.base : across > 70 ? "#d8c08e" : WOOD.tip));
  // A towel drying on a peg.
  rect(sheet, 20, -52, 8, 22, (_, down) => (Math.floor(down / 4) % 2 ? WHITE.light : TEAL.base));
  rect(sheet, 22, -54, 4, 2, INK.base);
  sheet.flush(tools);
}

// ---------------------------------------------------------------- parasols

/** The colour of each parasol's panels, which take turns with white ones. */
export const PARASOLS = { parasol: RED, "parasol-blue": BLUE, "parasol-yellow": YELLOW };
/** Where the pole stands in the sand. */
export const PARASOL_FOOT = -31;
export const PARASOL_BOUNDS = [-78, -118, 50, 6];
const CANOPY = { half: 54, top: 102, rise: 36, hem: 60, panels: 6, lean: 0.2 };

/** A parasol of `type` on its leaning pole, its hem in `frame` of its flutter, or still with null (see parasolFrame). */
export function drawParasol(tools, type, frame) {
  const sheet = cellSheet();
  const paint = PARASOLS[type];
  const { half, top, rise, hem, panels, lean } = CANOPY;
  // A point of the canopy, `u` across it and `v` up its pole.
  const at = (u, v) => [PARASOL_FOOT + 1 + u * 0.98 + v * lean, -v + u * lean];
  const [px, py] = at(0, top);
  sheet.line([[PARASOL_FOOT - 1, 4], [px, py]], WHITE.dark);
  sheet.line([[PARASOL_FOOT + 1, 4], [px + 2, py]], WHITE.light);
  for (let v = hem - 4; v < top; v++)
    for (let u = -half; u <= half; u++) {
      const panel = ((u + half) / (half * 2)) * panels;
      const flutter = frame === null ? 0 : Math.sin((frame / FRAMES + panel * 0.3) * Math.PI * 2) * 2;
      // Each panel's hem is cut in a scallop.
      if (v > top - rise * (Math.abs(u) / half) ** 2.2 || v < hem + Math.abs(Math.sin(panel * Math.PI)) * 5 + flutter) continue;
      // Which panel it is in, as they narrow towards the top.
      const across = u / half / Math.sqrt(Math.max(0.06, (top - v) / rise));
      const coloured = Math.floor(((Math.max(-0.999, Math.min(0.999, across)) + 1) / 2) * panels) % 2 === 0;
      const c = coloured ? paint : WHITE;
      const [x, y] = at(u, v);
      sheet.put(x - 1, y - 1, u < -32 ? c.dark : u > 24 || v > top - 4 ? c.light : c.base);
    }
  const [kx, ky] = at(0, top + 2);
  rect(sheet, snap(kx), snap(ky) - 4, 4, 6, (across) => (across ? WHITE.light : WHITE.dark));
  sheet.flush(tools);
}

const TOWEL = { left: -14, right: 62, stripe: 8 };
// A straw hat left on the towel, row by row: [x, y above the sand, width, colour].
/** @type {[number, number, number, string][]} */
const HAT = [[44, -18, 12, YELLOW.light], [42, -16, 16, YELLOW.light], [42, -14, 16, YELLOW.base], [42, -12, 18, YELLOW.base], [42, -10, 16, YELLOW.dark], [44, -8, 12, YELLOW.dark]];

/** The striped towel laid over the sand, with a bottle of sun lotion and a straw hat on it. */
export function drawTowel({ pixelRect }, groundOffset) {
  const groundAt = (x) => snap(groundOffset(x + 1));
  const { left, right, stripe } = TOWEL;
  for (let x = left; x < right; ) {
    const ground = groundAt(x);
    const index = Math.floor((x - left) / stripe);
    let end = x + 2;
    while (end < right && groundAt(end) === ground && Math.floor((end - left) / stripe) === index) end += 2;
    const c = index % 2 ? WHITE : TEAL;
    pixelRect(x, ground - 8, end - x, 2, c.light, 2);
    pixelRect(x, ground - 6, end - x, 2, c.base, 2);
    pixelRect(x, ground - 4, end - x, 4, c.dark, 2);
    x = end;
  }
  const bottle = groundAt(12);
  pixelRect(10, bottle - 20, 4, 12, YELLOW.dark, 2);
  pixelRect(14, bottle - 20, 2, 12, YELLOW.light, 2);
  pixelRect(12, bottle - 24, 2, 4, WHITE.light, 2);
  const hat = groundAt(50);
  for (const [x, y, width, color] of HAT) pixelRect(x, hat + y, width, 2, color, 2);
}

// ------------------------------------------------------------------- buoys

/** Each buoy's paint, what its lamp shines, and how it shines on the water. */
export const BUOYS = {
  buoy: { paint: RED, lamp: "#ff9a7a", core: "#ffe3d2" },
  "buoy-green": { paint: GREEN, lamp: "#8fc7a0", core: "#eefbe6" },
};
export const BUOY_BOUNDS = [-32, -82, 32, 16];
/** How far above the water the lamp is. */
export const BUOY_LAMP = -64;
// A buoy leans up to this many steps either way, each this many radians.
export const BUOY_TILTS = 3;
const TILT = 0.035;

/** How many steps a buoy leans at `time`, rocking in the swell: further and faster the harder it blows. */
export const buoyTilt = (time, wind, phase) =>
  time > 0 ? Math.round(Math.sin(time * (1 + wind * 0.8) + phase * Math.PI * 2) * (0.8 + wind * (BUOY_TILTS - 0.8))) || 0 : 0;
/** Whether a buoy's lamp is lit: a flash every three seconds, each buoy in its own time. */
export const buoyLit = (time, phase) => !time || (time + phase * 3) % 3 < 0.7;
/** Where the lamp is across, leaning `tilt` steps. */
const buoyLampX = (tilt) => snap(-BUOY_LAMP * Math.sin(tilt * TILT));

/** A channel buoy of `type` floating with its waterline at y = 0, leaning `tilt` steps. */
export function drawBuoy(tools, type, tilt) {
  const upright = cellSheet();
  const { paint, lamp } = BUOYS[type];
  // The hull, its rim, and the weed along the waterline.
  rect(upright, -20, -8, 40, 18, (across) => (across < 6 ? paint.dark : across > 30 ? paint.light : paint.base));
  rect(upright, -22, -10, 44, 4, (_, down) => (down ? paint.dark : paint.light));
  rect(upright, -20, 4, 40, 6, (across, down) => (desertNoise(across, down) > 0.4 ? "#3d6452" : paint.dark));
  // The lattice tower.
  for (let y = -54; y < -10; y += 2) {
    const half = 6 + ((y + 54) / 44) * 9;
    const brace = ((y + 54) % 22) / 22;
    upright.put(-half, y, paint.dark);
    upright.put(snap(-half) + 2, y, paint.base);
    upright.put(snap(half) - 2, y, paint.light);
    upright.put(snap(half) - 4, y, paint.base);
    upright.put(half - brace * 2 * half, y, paint.base);
    upright.put(-half + brace * 2 * half, y, paint.dark);
  }
  // Its number.
  rect(upright, -10, -34, 20, 12, (across) => (across < 4 ? WHITE.dark : across > 14 ? WHITE.light : WHITE.base));
  for (const x of [-2, 2]) rect(upright, x, -32, 2, 8, INK.base);
  upright.put(-4, -32, INK.base);
  rect(upright, -12, -58, 24, 4, (_, down) => (down ? paint.dark : paint.light));
  rect(upright, -4, -68, 8, 10, (across) => (across > 4 ? YELLOW.light : across ? lamp : paint.dark));
  rect(upright, -6, -70, 12, 2, INK.base);
  rect(upright, -2, -74, 4, 4, INK.light);
  // Leaned over by finding what is under each cell, so no gaps open up.
  const cells = new Map();
  upright.flush({ pixelRect: (x, y, _width, _height, color) => cells.set(`${x},${y}`, color) });
  const cos = Math.cos(tilt * TILT);
  const sin = Math.sin(tilt * TILT);
  const [left, top, right, bottom] = BUOY_BOUNDS;
  for (let y = top; y < bottom; y += 2)
    for (let x = left; x < right; x += 2) {
      const cx = x + 1;
      const cy = y + 1;
      const color = cells.get(`${Math.floor((cx * cos + cy * sin) / 2) * 2},${Math.floor((cy * cos - cx * sin) / 2) * 2}`);
      if (color) tools.pixelRect(x, y, 2, 2, color, 2);
    }
}

/** A buoy's lamp lit, `tilt` steps over. */
export function drawBuoyLamp({ pixelRect }, type, tilt) {
  const { lamp, core } = BUOYS[type];
  const x = buoyLampX(tilt);
  pixelRect(x - 4, BUOY_LAMP - 4, 8, 10, lamp, 2);
  pixelRect(x - 2, BUOY_LAMP - 2, 4, 6, core, 2);
}

// ------------------------------------------------------------- lobster pots

export const LOBSTER_POTS_BOUNDS = [-56, -66, 76, 4];
const MESH = { deep: "#263b36", dark: "#2f4a4a", light: "#568f98" };
const CANE = { dark: "#806244", base: "#aa8a60", light: "#c39664" };
const NET = { deep: "#5f3327", dark: "#8d4a33", shade: "#b8552f", base: "#ed774e", light: "#ffc295" };

function drawPot(sheet, x, bottom, width, height) {
  const half = width / 2;
  for (let down = 0; down < height; down += 2)
    for (let across = 0; across < width; across += 2) {
      const u = (across + 1 - half) / half;
      if (down < (1 - Math.sqrt(1 - u * u)) * 12) continue;
      const hoop = across < 4 || across > width - 6 || Math.abs(across - half + 1) < 2;
      const mesh = (across + down) % 6 === 0 || (across - down + 60) % 6 === 0;
      let color = desertNoise(across + x, down) > 0.5 ? MESH.dark : MESH.deep;
      if (mesh) color = MESH.light;
      if (down > height - 5) color = down > height - 3 ? WOOD.base : CANE.base;
      if (hoop) color = across > half ? CANE.light : CANE.dark;
      sheet.put(x + across, bottom - height + down, color);
    }
}

/** Three lobster pots, a marker float on top, beside a heap of orange net with its corks. */
export function drawLobsterPots(tools) {
  const sheet = cellSheet();
  drawPot(sheet, -54, 2, 36, 28);
  drawPot(sheet, -46, -26, 34, 24);
  drawPot(sheet, -16, 2, 34, 26);
  const heap = (x) => 26 * Math.sqrt(Math.max(0, 1 - ((x - 40) / 32) ** 2)) * (0.86 + 0.14 * Math.sin(x * 0.22));
  for (let x = 8; x < 74; x += 2)
    for (let up = -2; up < heap(x); up += 2) {
      const fold = Math.sin(x * 0.22 + up * 0.12) + (x - 40) / 50;
      const knotted = (x + up) % 8 === 0 || (x - up + 80) % 8 === 0;
      const twine = up > heap(x) - 4 || fold > 0.5 ? NET.light : fold > -0.3 ? NET.base : NET.shade;
      sheet.put(x, -up - 2, knotted ? twine : fold > 0.2 ? NET.dark : NET.deep);
    }
  for (let x = 12; x < 70; x += 2) {
    const y = snap(-2 - heap(x) * (0.62 + 0.12 * Math.sin(x * 0.16)));
    sheet.put(x, y, "#e6d2a3");
    const along = (x - 12) % 14;
    if (along < 4) rect(sheet, x, y - 2, 2, 6, along < 2 ? WHITE.dark : WHITE.light);
  }
  for (let y = -64; y < -48; y += 2)
    for (let x = -36; x < -20; x += 2) {
      const u = (x + 29) / 7;
      const v = (y + 57) / 7;
      if (u * u + v * v <= 1) sheet.put(x, y, u > 0.2 && v < 0.3 ? RED.light : v > 0.5 || u < -0.5 ? RED.dark : RED.base);
    }
  rect(sheet, -34, -56, 14, 2, WHITE.base);
  sheet.flush(tools);
}
