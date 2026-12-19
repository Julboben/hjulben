// @ts-check
// What stands on a city's roofs and along its streets: chimneys with clay pots,
// a turning roof fan, an air conditioner, vent pipes, a TV aerial and a
// satellite dish, then a café table under a parasol, a traffic light and a bus
// stop. The older street props, the lamp and the crane among them, are in
// city-props.js, and the graffiti is in graffiti-props.js.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. What stays still is
// cached as a sprite by prop-sprites.js, and what turns or flutters as one sprite for
// each of its FRAMES.
//
// Decoration only: nothing here touches the simulation, and all of it is still
// at time 0.

import { cellSheet } from "./cell-sheet.js";
import { turbineAngle } from "./countryside-props.js";
import { desertNoise } from "./desert-props.js";

const STEEL = { deep: "#3a403d", dark: "#4a524d", base: "#697872", mid: "#8b978c", light: "#aeb5a7", tip: "#d9dccb" };
const BLACK = { deep: "#182321", dark: "#2b302e", base: "#3a403d", light: "#5b645e" };
const BRICK = { deep: "#5a2c24", dark: "#71392f", base: "#8d493d", light: "#a65a49", tip: "#c48f6c" };
const CLAY = { deep: "#7e4c35", dark: "#9a5c40", base: "#b8643a", light: "#d98b52", tip: "#f7d1b0", soot: "#45271b" };
const WOOD = { dark: "#66543f", base: "#856d4f", light: "#aa8a60", tip: "#c39664" };
const CREAM = { shade: "#c9c4b4", base: "#f4e9d1", light: "#fffdf4" };
const YELLOW = { dark: "#d9953a", base: "#f1b95d", light: "#ffe39a" };
const GREEN = { dark: "#2f5a52", base: "#3d6452", light: "#568061" };
const RED = { dark: "#a8322a", base: "#d63b2c", light: "#e8755b" };

const snap = (value) => Math.round(value / 2) * 2;
const fraction = (value) => value - Math.floor(value);

/** Fills a rectangle; `color` is a colour, or picks one from how far across and down it a cell is. */
function rect(sheet, x, y, width, height, color) {
  for (let row = 0; row < height; row += 2)
    for (let column = 0; column < width; column += 2)
      sheet.put(x + column, y + row, typeof color === "function" ? color(column, row) : color);
}

/** An upright box, shaded on the left and lit on the right. */
const post = (sheet, x, y, width, height, c) =>
  rect(sheet, x, y, width, height, (across) => (across === 0 ? c.dark : across >= width - 2 ? c.light : c.base));

/** How many sprites a turn of the roof fan or the air conditioner, or a flutter of the parasol, is drawn in. */
export const FRAMES = 8;
/** The frame a motion is in, `turns` times round. */
const frameOf = (turns) => Math.floor(fraction(turns) * FRAMES) % FRAMES;

// ------------------------------------------------------------------ chimneys

/**
 * The two chimneys: half the stack's width, how tall its bricks stand, and its
 * pots as [x, height].
 */
export const CHIMNEYS = {
  chimney: { half: 26, height: 54, pots: [[-16, 16], [0, 20], [16, 16]] },
  "chimney-small": { half: 14, height: 36, pots: [[0, 18]] },
};
/** How far below its anchor a chimney's bricks go on, to meet a roof falling away under it. */
export const CHIMNEY_DEPTH = 48;
/** A chimney's bounds, from where it stands to the lips of its pots. */
export function chimneyBounds(type) {
  const { half, height, pots } = CHIMNEYS[type];
  return [-half - 4, -height - 6 - Math.max(...pots.map(([, tall]) => tall)), half + 4, CHIMNEY_DEPTH];
}

function drawPot(sheet, cx, bottom, height) {
  for (let y = 0; y < height; y += 2) {
    const lip = y < 4 || y >= height - 2;
    const half = lip ? 6 : 4;
    for (let x = -half; x < half; x += 2) {
      const right = half - x;
      let color = x === -half ? CLAY.dark : right > 4 ? CLAY.base : right > 2 || !lip ? CLAY.light : CLAY.tip;
      if (y === 4) color = CLAY.deep;
      sheet.put(cx + x, bottom - height + y, color);
    }
  }
  rect(sheet, cx - 4, bottom - height, 8, 2, CLAY.soot);
}

/** A brick chimney under a stone cap, with its clay pots. drawing.js cuts its foot to the roof. */
export function drawChimney(tools, type) {
  const sheet = cellSheet();
  const { half, height, pots } = CHIMNEYS[type];
  for (let y = -height; y < CHIMNEY_DEPTH; y += 2)
    for (let x = -half; x < half; x += 2) {
      const course = Math.floor((y + height) / 8);
      const down = (y + height) % 8;
      const along = x + half + (course % 2) * 8;
      const worn = desertNoise(course * 7 + Math.floor(along / 16), 3);
      const mortar = down === 6 || along % 16 === 0;
      let color = down === 0 || worn > 0.82 ? BRICK.light : worn < 0.15 || x < -half + 4 ? BRICK.dark : BRICK.base;
      if (mortar) color = BRICK.deep;
      if (x >= half - 2) color = down === 6 ? BRICK.base : BRICK.tip;
      sheet.put(x, y, color);
    }
  // A course steps out to carry the cap.
  rect(sheet, -half - 2, -height, half * 2 + 4, 6, (x, y) => (y === 4 ? BRICK.deep : x < 4 ? BRICK.dark : x > half * 2 ? BRICK.tip : BRICK.light));
  rect(sheet, -half - 4, -height - 6, half * 2 + 8, 6, (x, y) => (y === 4 || x < 4 ? STEEL.base : y === 0 || x > half * 2 + 2 ? STEEL.tip : STEEL.mid));
  for (const [x, tall] of pots) drawPot(sheet, x, -height - 6, tall);
  sheet.flush(tools);
}

/** The lead that seals a chimney to the roof, following the ground under it. */
export function drawChimneyLead({ pixelRect }, type, groundAt) {
  const { half } = CHIMNEYS[type];
  for (let x = -half - 2; x < half + 2; x += 2) {
    const ground = snap(groundAt(x + 1));
    pixelRect(x, ground - 6, 2, 2, STEEL.mid, 2);
    pixelRect(x, ground - 4, 2, 4, STEEL.dark, 2);
  }
}

// --------------------------------------------------------------------- vents

export const ROOF_FAN_BOUNDS = [-18, -46, 18, 2];
/** The frame the roof fan is in: it turns slowly in a light wind and quickly in a gale. `phase` is a fixed 0…1. */
export const roofFanFrame = (time, wind, phase) => frameOf(turbineAngle(time, wind, phase) * 0.6);

/** A turbine vent, a ball of steel vanes on a pipe, in `frame` of its turn. */
export function drawRoofFan(tools, frame) {
  const sheet = cellSheet();
  post(sheet, -8, -16, 16, 18, STEEL);
  rect(sheet, -12, 0, 24, 2, STEEL.dark);
  rect(sheet, -10, -18, 20, 2, STEEL.light);
  for (let y = -44; y < -18; y += 2) {
    const half = snap(Math.sqrt(1 - ((y + 31) / 14) ** 2) * 16);
    for (let x = -half; x < half; x += 2) {
      const lit = (x + 1) / half;
      const gap = fraction(Math.asin(lit) * 1.5 + frame / FRAMES) < 0.3;
      sheet.put(x, y, gap ? STEEL.dark : lit > 0.45 ? STEEL.tip : lit > -0.3 ? STEEL.light : STEEL.base);
    }
  }
  rect(sheet, -4, -46, 8, 2, STEEL.mid);
  sheet.flush(tools);
}

export const AIR_CONDITIONER_BOUNDS = [-28, -42, 36, 4];
/** The frame an air conditioner's fan is in: it runs at one speed, whatever the wind. */
export const airConditionerFrame = (time, phase) => frameOf(time > 0 ? time * 0.6 + phase : 0);

/** An air conditioner's outdoor unit, its fan in `frame` of its turn behind the grille. */
export function drawAirConditioner(tools, frame) {
  const sheet = cellSheet();
  for (const x of [-20, 14]) rect(sheet, x, -4, 6, 6, BLACK.base);
  rect(sheet, -26, -40, 52, 36, (x, y) => (y === 0 || x > 48 ? CREAM.light : x < 4 || y > 32 ? STEEL.mid : STEEL.tip));
  for (let y = -15; y < 15; y += 2)
    for (let x = -15; x < 15; x += 2) {
      const out = Math.hypot(x + 1, y + 1);
      if (out > 15) continue;
      // Three blades, each swept back a little.
      const blade = fraction((Math.atan2(y + 1, x + 1) / (Math.PI * 2)) * 3 - out * 0.03 - frame / FRAMES) < 0.45;
      let color = blade ? STEEL.base : BLACK.base;
      if (out > 13) color = STEEL.mid;
      else if (out < 3) color = STEEL.tip;
      else if (Math.abs(y + 1) % 6 < 2) color = STEEL.light;
      sheet.put(-8 + x, -22 + y, color);
    }
  for (let y = -34; y < -12; y += 4) rect(sheet, 12, y, 10, 2, STEEL.mid);
  rect(sheet, 14, -10, 4, 2, RED.base);
  // Its pipe, down into the roof.
  sheet.line([[26, -12], [32, -12], [32, 0]], STEEL.dark);
  sheet.flush(tools);
}

export const VENT_PIPES_BOUNDS = [-22, -50, 38, 4];

/** Three vent pipes: a swan neck, one under a cap and a short one. */
export function drawVentPipes(tools) {
  const sheet = cellSheet();
  const pipe = (across, width) => (across === 0 ? STEEL.dark : across >= width - 2 ? STEEL.light : across >= width - 4 ? STEEL.mid : STEEL.base);
  post(sheet, 10, -26, 8, 28, STEEL);
  rect(sheet, 6, -32, 16, 4, (x, y) => (y === 0 ? STEEL.tip : x < 4 ? STEEL.dark : STEEL.base));
  rect(sheet, 10, -28, 8, 2, BLACK.base);
  sheet.limb([[-14, 2], [-14, -34]], pipe, 10);
  for (let step = 0; step <= 16; step++) {
    const angle = (step / 16) * Math.PI;
    for (let out = 5; out <= 13; out++)
      sheet.put(-5 - Math.cos(angle) * out, -35 - Math.sin(angle) * out, out > 11 ? STEEL.tip : out < 7 ? STEEL.dark : angle < 1 ? STEEL.base : STEEL.mid);
  }
  rect(sheet, -2, -34, 12, 6, pipe);
  rect(sheet, 0, -28, 8, 2, BLACK.deep);
  post(sheet, 26, -14, 6, 16, STEEL);
  rect(sheet, 24, -16, 10, 2, STEEL.tip);
  // A collar where each goes through the roof.
  for (const [x, width] of [[-20, 14], [8, 12], [24, 12]]) rect(sheet, x, 0, width, 2, STEEL.dark);
  sheet.flush(tools);
}

// ------------------------------------------------------------------- aerials

/** The bounds of the aerial's sprite, down to AERIAL_FOOT: below it the mast and its stays follow the ground. */
export const AERIAL_FOOT = -40;
export const AERIAL_BOUNDS = [-34, -112, 38, AERIAL_FOOT];
const AERIAL_STAYS = [-26, 24];
// Each array's boom as [from, to, y], and its rods as [x, half height].
/** @type {{ boom: [number, number, number], rods: [number, number][] }[]} */
const ARRAYS = [
  { boom: [-26, 36, -96], rods: [[-26, 14], [-18, 12], [-10, 10], [8, 10], [16, 8], [24, 8], [32, 6]] },
  { boom: [-32, 14, -74], rods: [[-32, 6], [-24, 8], [-16, 8], [10, 10]] },
];

/** A TV aerial's mast with its two arrays of rods, one pointing each way. */
export function drawAerial(tools) {
  const sheet = cellSheet();
  rect(sheet, -2, -104, 4, 104 + AERIAL_FOOT, (x) => (x ? STEEL.light : STEEL.dark));
  ARRAYS.forEach(({ boom: [from, to, y], rods }, index) => {
    rect(sheet, from, y, to - from, 2, index ? STEEL.mid : STEEL.light);
    for (const [x, half] of rods) rect(sheet, x, y - half, 2, half * 2 + 2, index ? STEEL.base : STEEL.mid);
  });
  // The cable, tied to the mast.
  sheet.line([[2, -90], [4, -60], [2, AERIAL_FOOT - 2]], BLACK.base);
  sheet.flush(tools);
}

/** The foot of the aerial's mast and the stays that hold it up, down to the ground. */
export function drawAerialFoot(tools, groundAt) {
  const sheet = cellSheet();
  for (const x of AERIAL_STAYS) sheet.line([[x < 0 ? -2 : 0, -52], [x, snap(groundAt(x + 1)) - 2]], STEEL.base);
  for (const [x, color] of /** @type {[number, string][]} */ ([[-2, STEEL.dark], [0, STEEL.light]]))
    rect(sheet, x, AERIAL_FOOT, 2, snap(groundAt(x + 1)) - AERIAL_FOOT, color);
  for (let x = -6; x < 6; x += 2) sheet.put(x, snap(groundAt(x + 1)) - 2, STEEL.base);
  sheet.flush(tools);
}

export const DISH_BOUNDS = [-24, -60, 30, 2];

/** A satellite dish on a short post, tipped up to the right. */
export function drawDish(tools) {
  const sheet = cellSheet();
  post(sheet, -2, -26, 4, 28, STEEL);
  rect(sheet, -8, 0, 16, 2, STEEL.dark);
  const [c, s] = [Math.cos(0.5), Math.sin(0.5)];
  for (let y = -24; y < 24; y += 2)
    for (let x = -24; x < 24; x += 2) {
      const across = (x + 1) * c - (y + 1) * s;
      const down = (x + 1) * s + (y + 1) * c;
      const out = (across / 10) ** 2 + (down / 21) ** 2;
      if (out > 1) continue;
      const hollow = across + down * 0.3 > 3 ? CREAM.shade : across > -4 ? STEEL.tip : CREAM.base;
      sheet.put(x, y - 36, out > 0.78 ? (across > 0 ? CREAM.light : STEEL.mid) : hollow);
    }
  // The arms that hold the receiver out in front.
  sheet.line([[2, -22], [24, -42]], STEEL.base);
  sheet.line([[-4, -54], [24, -46]], STEEL.mid);
  rect(sheet, 22, -48, 6, 6, (x) => (x ? BLACK.light : BLACK.base));
  sheet.flush(tools);
}

// ---------------------------------------------------------------- café table

export const CAFE_BOUNDS = [-52, -94, 52, 2];
const PARASOL_HALF = 50;

/** The frame the parasol's hem is in, fluttering downwind (1 right, -1 left), or null while it hangs still. */
export const parasolFrame = (time, wind, downwind, phase) => (time > 0 && wind > 0.08 ? frameOf(phase - downwind * time * (0.4 + wind)) : null);

/** A wicker chair facing `dir` (1 right, -1 left), with a blanket over its back for a cool evening. */
function drawChair(sheet, x, dir) {
  const at = (dx) => x + dx * dir;
  sheet.line([[at(-8), -14], [at(-10), 0]], WOOD.dark);
  sheet.line([[at(8), -14], [at(9), 0]], WOOD.base);
  sheet.line([[at(-9), -14], [at(-12), -40]], WOOD.light, 4);
  rect(sheet, Math.min(at(-10), at(10)), -16, 20, 4, (across, y) => (y ? WOOD.dark : across % 4 ? WOOD.tip : WOOD.light));
  sheet.line([[at(-5), -18], [at(4), -24], [at(8), -24]], WOOD.light);
  sheet.line([[at(8), -24], [at(8), -16]], WOOD.base);
  rect(sheet, Math.min(at(-14), at(-6)), -36, 8, 16, (across, y) => (y === 0 ? RED.light : y === 8 || y === 12 ? CREAM.base : across ? RED.base : RED.dark));
}

/** A café table for two under a striped parasol, its hem in `frame` of its flutter, or still. */
export function drawCafeTable(tools, frame) {
  const sheet = cellSheet();
  rect(sheet, -2, -78, 4, 78, (x) => (x ? WOOD.tip : WOOD.base));
  rect(sheet, -12, -4, 24, 4, (x, y) => (y ? STEEL.base : x > 20 ? STEEL.tip : STEEL.mid));
  for (let x = -PARASOL_HALF; x < PARASOL_HALF; x += 2) {
    const u = (x + 1) / PARASOL_HALF;
    const top = -88 + 22 * Math.abs(u) ** 1.35;
    const hem = -62 + snap(2 * Math.abs(u));
    const cream = Math.floor((Math.asin(u) / Math.PI + 0.5) * 8) % 2;
    for (let y = snap(top); y < hem; y += 2) {
      const lit = u > 0.35 || y < top + 3;
      const c = cream ? CREAM : GREEN;
      sheet.put(x, y, lit ? c.light : u < -0.5 ? (cream ? CREAM.shade : GREEN.dark) : c.base);
    }
    // The scalloped hem, lifting in waves.
    const lifted = frame !== null && Math.sin(x * 0.2 + (frame / FRAMES) * Math.PI * 2) > 0.6;
    const drop = 4 + snap(Math.abs(Math.sin((x + PARASOL_HALF) * 0.157)) * 3) - (lifted ? 2 : 0);
    rect(sheet, x, hem, 2, drop, cream ? CREAM.shade : GREEN.dark);
  }
  rect(sheet, -2, -92, 4, 4, WOOD.tip);
  drawChair(sheet, -32, 1);
  drawChair(sheet, 32, -1);
  // The table, with a coffee and a cinnamon roll.
  rect(sheet, -18, -24, 36, 4, (_, y) => (y ? STEEL.mid : CREAM.light));
  rect(sheet, -2, -20, 4, 16, (x) => (x ? STEEL.light : STEEL.dark));
  sheet.line([[0, -6], [-10, -2]], STEEL.base);
  sheet.line([[0, -6], [10, -2]], STEEL.light);
  rect(sheet, 6, -30, 6, 6, (x, y) => (y === 0 ? WOOD.dark : x > 2 ? CREAM.light : CREAM.base));
  sheet.put(12, -28, CREAM.base);
  rect(sheet, -14, -26, 10, 2, CREAM.base);
  rect(sheet, -12, -30, 6, 4, (x, y) => (y ? "#8f5638" : x === 2 ? "#d9b884" : "#b98b5c"));
  sheet.flush(tools);
}

// ------------------------------------------------------------- traffic light

/** The bounds of the traffic light's sprite, down to TRAFFIC_FOOT: below it the post follows the ground. */
export const TRAFFIC_FOOT = -8;
export const TRAFFIC_BOUNDS = [-10, -120, 22, TRAFFIC_FOOT];
/** Where each lamp's middle is. */
export const TRAFFIC_LAMPS = { red: [12, -108], yellow: [12, -96], green: [12, -84] };
const LAMP_COLORS = {
  red: { core: RED.light, lit: RED.base, off: "#5a2c24" },
  yellow: { core: YELLOW.light, lit: YELLOW.base, off: "#66543f" },
  green: { core: "#d9ffff", lit: "#5fc08a", off: "#2f5348" },
};
// Seconds from one red to the next, and when each part of it ends.
const TRAFFIC_CYCLE = 12;
const TRAFFIC_STEPS = /** @type {[number, string[]][]} */ ([[5, ["red"]], [6, ["red", "yellow"]], [10.6, ["green"]], [TRAFFIC_CYCLE, ["yellow"]]]);

/** Which lamps are lit at `time`: red, red and yellow, green, then yellow. Red at time 0. `phase` is a fixed 0…1. */
export function trafficLit(time, phase = 0) {
  const into = time > 0 ? (time + phase * TRAFFIC_CYCLE) % TRAFFIC_CYCLE : 0;
  return (TRAFFIC_STEPS.find(([until]) => into < until) ?? TRAFFIC_STEPS[0])[1];
}

/** The traffic light with its lamps out: drawTrafficLamps draws those that are lit. */
export function drawTrafficLight(tools) {
  const sheet = cellSheet();
  post(sheet, -4, -112, 6, 112 + TRAFFIC_FOOT, STEEL);
  rect(sheet, -4, -114, 6, 2, STEEL.tip);
  for (const y of [-106, -84]) rect(sheet, 2, y, 4, 2, STEEL.dark);
  rect(sheet, 4, -118, 16, 42, (x, y) => (y === 0 || x > 12 ? BLACK.light : x === 0 ? BLACK.deep : BLACK.dark));
  for (const [name, [cx, cy]] of Object.entries(TRAFFIC_LAMPS)) {
    for (let y = -4; y < 4; y += 2) for (let x = -4; x < 4; x += 2) if (Math.hypot(x + 1, y + 1) <= 4) sheet.put(cx + x, cy + y, LAMP_COLORS[name].off);
    // A hood over each.
    rect(sheet, cx - 4, cy - 6, 10, 2, BLACK.light);
    sheet.put(cx + 4, cy - 4, BLACK.light);
  }
  // The bicycles' own small signal, and the button to cross.
  rect(sheet, 4, -70, 10, 22, (x) => (x === 0 ? BLACK.deep : x > 6 ? BLACK.light : BLACK.dark));
  rect(sheet, 6, -66, 4, 4, LAMP_COLORS.red.off);
  rect(sheet, 6, -56, 4, 4, LAMP_COLORS.green.off);
  rect(sheet, -8, -38, 10, 12, (x, y) => (y === 0 || x > 6 ? YELLOW.light : x === 0 ? YELLOW.dark : YELLOW.base));
  rect(sheet, -4, -34, 4, 4, RED.base);
  sheet.flush(tools);
}

/** The lamps that are `lit` (see trafficLit), and the bicycles' signal with them: drawn in the glow pass too, over the dark. */
export function drawTrafficLamps({ pixelRect }, lit) {
  for (const name of lit) {
    const [cx, cy] = TRAFFIC_LAMPS[name];
    for (let y = -4; y < 4; y += 2)
      for (let x = -4; x < 4; x += 2)
        if (Math.hypot(x + 1, y + 1) <= 4 && !(x === 2 && y === -4)) pixelRect(cx + x, cy + y, 2, 2, x + y > -5 && x - y > -1 ? LAMP_COLORS[name].core : LAMP_COLORS[name].lit, 2);
  }
  const go = lit.includes("green");
  pixelRect(6, go ? -56 : -66, 4, 4, LAMP_COLORS[go ? "green" : "red"].lit, 2);
}

/** The foot of its post, down to the ground. */
export function drawTrafficFoot({ pixelRect }, groundAt) {
  for (let x = -8; x < 6; x += 2) {
    const ground = snap(groundAt(x + 1));
    const color = x < -4 ? STEEL.deep : x > 2 ? STEEL.mid : STEEL.dark;
    pixelRect(x, TRAFFIC_FOOT, 2, Math.max(2, ground - TRAFFIC_FOOT), color, 2);
    pixelRect(x, TRAFFIC_FOOT, 2, 2, STEEL.light, 2);
  }
}

// ------------------------------------------------------------------ bus stop

export const BUS_STOP_BOUNDS = [-102, -108, 76, 4];
/** The middle of the bus stop's poster, which is lit from behind after dark. */
export const POSTER_CENTRE = [54, -38];
const POSTER = { x: 44, y: -58, width: 20, height: 40 };
// A bus seen from the side.
const BUS = ["XXXXXXXXXX", "X..X..X..X", "X..X..X..X", "XXXXXXXXXX", "XXXXXXXXXX", ".XX....XX."];

/** The shelter's poster, a sunrise over the hills: drawn in the glow pass too, over the dark. */
export function drawPoster({ pixelRect }) {
  const { x, y, width } = POSTER;
  for (const [top, height, color] of /** @type {[number, number, string][]} */ ([
    [0, 10, "#83d1ce"], [10, 4, YELLOW.base], [14, 8, "#ed774e"], [22, 4, GREEN.base], [26, 14, CREAM.light],
  ])) pixelRect(x, y + top, width, height, color, 2);
  [[8, 4], [6, 8], [4, 12], [4, 12], [4, 12]].forEach(([left, wide], row) => pixelRect(x + left, y + 10 + row * 2, wide, 2, "#fff3be", 2));
  pixelRect(x + 8, y + 20, 12, 2, GREEN.base, 2);
  pixelRect(x + 2, y + 30, 14, 2, BLACK.base, 2);
  pixelRect(x + 2, y + 34, 8, 2, STEEL.mid, 2);
}

/** A glass bus shelter about 4.5 m long with a bench and a poster, and the stop's sign and timetable beside it. */
export function drawBusStop(tools) {
  const sheet = cellSheet();
  const [left, right] = [-56, 66];
  // The glass at the back, with the light streaking across it.
  rect(sheet, left + 4, -60, 96, 50, (x, y) => {
    const streak = (x + y) % 46;
    return streak < 8 ? "rgba(217,255,255,.42)" : streak > 11 && streak < 14 ? "rgba(217,255,255,.34)" : "rgba(131,209,206,.22)";
  });
  for (const x of [left + 34, left + 66]) rect(sheet, x, -62, 2, 54, STEEL.base);
  rect(sheet, left, -10, 100, 2, STEEL.base);
  // The bench.
  rect(sheet, -42, -18, 70, 4, (x, y) => (y ? WOOD.dark : x % 18 === 16 ? WOOD.base : WOOD.tip));
  for (const x of [-36, 20]) rect(sheet, x, -14, 4, 16, (across) => (across ? STEEL.mid : STEEL.dark));
  // The post at one end, the poster's case at the other, and the roof.
  post(sheet, left, -64, 4, 66, STEEL);
  rect(sheet, 40, -64, 28, 60, (x) => (x < 2 ? STEEL.deep : x > 24 ? STEEL.light : STEEL.dark));
  for (const x of [44, 60]) post(sheet, x, -4, 4, 6, STEEL);
  rect(sheet, left - 8, -72, right - left + 16, 8, (x, y) => (y === 0 ? STEEL.tip : y === 6 ? STEEL.deep : x < 4 ? STEEL.dark : x > right - left + 10 ? STEEL.light : STEEL.base));
  // The stop's own sign, a bus on yellow, and the timetable.
  post(sheet, -84, -90, 4, 92, STEEL);
  rect(sheet, -88, 0, 12, 2, STEEL.dark);
  rect(sheet, -100, -106, 34, 24, (x, y) => (y === 0 || x === 32 ? YELLOW.light : x === 0 || y === 22 ? YELLOW.dark : YELLOW.base));
  BUS.forEach((row, r) => [...row].forEach((cell, c) => {
    if (cell === "X") sheet.put(-94 + c * 2, -100 + r * 2, BLACK.base);
  }));
  rect(sheet, -90, -56, 16, 22, (x, y) => (x === 0 ? CREAM.shade : y < 4 ? "#3f6f78" : y % 4 && x > 2 && x < 12 ? STEEL.mid : CREAM.light));
  sheet.flush(tools);
  drawPoster(tools);
}
