// @ts-check
// Ships like those moored in Nyhavn in Copenhagen: a galease, a schooner with a
// tent over her deck, the lightship that lay on Gedser Rev, and one of the
// harbour buses; and a narrowboat for the canals inland, with the masts, bowsprit, wheelhouse and lifeboat to rig a
// ship built from terrain.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right, bow
// to the right. A ship's y = 0 is its waterline. Behind the rider all of it
// shows; placed in front only its hull does, to cover ground of the same shape
// that the rider crosses. Each is a cached sprite, with a second one of what
// shines after dark, and the pennants fly on their own.

import { cellSheet, rect } from "./cell-sheet.js";
import { snap } from "./drawing-tools.js";

const PINE = { dark: "#5e3420", base: "#8f5530", light: "#b87840", tip: "#d9a160" };
const CREAM = { dark: "#8d8168", base: "#b5a786", light: "#d8caa6", tip: "#efe5c8" };
const RED = { dark: "#561a1d", base: "#742325", light: "#93302d", tip: "#b2453a" };
const YELLOW = { dark: "#a86a12", base: "#d08a1a", light: "#f0ac28", tip: "#ffc94d" };
const ROPE = { base: "#2c2628", light: "#4a4144" };
const CANVAS = { deep: "#8f7f66", dark: "#b3a182", base: "#d2c2a0", light: "#e9dcbd" };
const TANBARK = { deep: "#5e2c22", dark: "#7c3c2a", base: "#9c5236", light: "#b96c47" };
const TYRE = { dark: "#15161a", base: "#26272c", light: "#3d3f46" };
const IRON = "#30343a", STEEL = "#c9cbc4", GOLD = "#d8a941", BONE = "#ece6d2", GREEN = { base: "#3f8f49", tip: "#5fae5a" };
const DANNEBROG = { dark: "#a92c2f", base: "#c8383a", cross: "#efe6da" };
const GLASS = { dark: "#33434f", base: "#435663", light: "#6c8490" };
const LIT = { core: "#fffbe6", near: "#fff1bd", base: "#f7d98a" };
/** Where the water meets a hull, and the hull under it, seen through the water. */
const WATERLINE = "#8fb3cf";

/** @typedef {{ dark: string, base: string, light: string, tip: string }} Paint */
/** @typedef {{ deep: string, dark: string, base: string, light: string }} Cloth */
/** @typedef {[number, number]} Point */

/** The shade of a round spar, from its left edge if it is `steep` and its top if it lies. @param {Paint} paint */
const spar = ({ dark, base, light, tip }) => (across, width, steep) => {
  const u = (across + 1) / width;
  if (steep) return u < 0.3 ? dark : u < 0.6 ? base : u < 0.85 ? light : tip;
  return u < 0.3 ? light : u < 0.65 ? base : dark;
};

/** Glass, dark by day with the sky in its corner. */
const pane = (x, y) => (x + y < 8 ? GLASS.light : x + y < 14 ? GLASS.base : GLASS.dark);
const litPane = (x, y) => (x + y < 10 ? LIT.core : LIT.near);

/** The same tools, drawing `dx` and `dy` further on. */
const shifted = ({ pixelRect }, dx, dy) => ({
  pixelRect: (x, y, width, height, color, pixel) => pixelRect(x + dx, y + dy, width, height, color, pixel),
});

/** The height of a line of points at `x`. @param {Point[]} points */
function along(points, x) {
  const next = Math.max(1, points.findIndex((point) => point[0] >= x));
  const [a, b] = [points[next - 1], points[next]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

// ------------------------------------------------------------------ rigging

/** A sail bundled on its spar, tied every so often. @param {Cloth} cloth */
function furled(sheet, [ax, ay], [bx, by], thick, cloth) {
  const steps = Math.abs(bx - ax) / 2, side = Math.sign(bx - ax);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, x = ax + side * i * 2, foot = ay + (by - ay) * u;
    const tied = i % 9 === 8;
    const height = tied ? thick * 0.55 : thick * (0.95 - u * 0.4) + Math.sin(((i % 9) / 9) * Math.PI) * 3;
    for (let y = snap(foot - height); y < foot; y += 2) {
      const up = (foot - y) / height;
      const fold = !tied && (i * 3 + y) % 14 === 0;
      sheet.put(x, y, tied ? cloth.deep : fold ? cloth.dark : up > 0.8 ? cloth.light : up > 0.45 ? cloth.base : up > 0.2 ? cloth.dark : cloth.deep);
    }
  }
}

/**
 * How each mast is rigged: how high its lower mast and all of it reach, how long
 * its boom is and how high it hangs, how far out its shrouds come down, its sail,
 * and where its forestays come down, for one that has them.
 * @type {Record<string, { lower: number, top: number, boom: number, hangs: number, spread: number, cloth: Cloth, stay?: Point }>}
 */
const MASTS = {
  main: { lower: 176, top: 286, boom: 118, hangs: 52, spread: 40, cloth: CANVAS, stay: [150, -34] },
  mizzen: { lower: 122, top: 196, boom: 78, hangs: 46, spread: 28, cloth: CANVAS },
  schooner: { lower: 200, top: 316, boom: 118, hangs: 54, spread: 44, cloth: TANBARK, stay: [160, -36] },
};

/** A mast, its boom and bundled sail trailing aft, with shrouds down to both rails. */
function drawMast(tools, kind) {
  const { lower, top, boom, hangs, spread, cloth, stay } = MASTS[kind];
  const sheet = cellSheet();
  if (stay) {
    sheet.line([[0, 14 - top], stay], ROPE.base);
    sheet.line([[0, -lower], [stay[0] * 0.8, stay[1] + 8]], ROPE.base);
  }
  sheet.line([[0, 10 - top], [-boom * 0.98, -hangs - 14]], ROPE.light);
  for (const side of [-1, 1]) {
    // Rattled down like ladders, for climbing aloft.
    for (let y = 16 - lower; y < -14; y += 10) {
      const out = side * spread * (1 + y / lower);
      sheet.line([[out * 0.42, y], [out, y]], ROPE.light);
    }
    for (const share of [0.42, 0.71, 1]) {
      sheet.line([[side * 2, -lower], [side * spread * share, -4]], ROPE.base);
      rect(sheet, snap(side * spread * share) - 2, -10, 4, 4, ROPE.base);
    }
    sheet.line([[0, 12 - top], [side * 14, 2 - lower]], ROPE.base);
  }
  // The lower mast, and the topmast held to its head by two white bands.
  sheet.limb([[0, 0], [0, -lower - 16]], spar(PINE), 10, 8);
  sheet.limb([[2, 6 - lower], [2, -top]], spar(PINE), 6, 4);
  rect(sheet, -16, 2 - lower, 32, 4, (x, down) => (down ? PINE.dark : PINE.light));
  for (const y of [-lower - 14, 10 - lower]) rect(sheet, -6, y, 12, 4, (x) => (x < 4 ? "#8d8f8c" : x < 9 ? STEEL : BONE));
  rect(sheet, -2, -top - 2, 8, 4, BONE);
  // The hoops the sail is hauled up on, and ropes coiled at the foot.
  for (let y = -hangs - 34; y < -hangs - 8; y += 6) rect(sheet, -6, y, 12, 2, PINE.dark);
  rect(sheet, -8, -16, 16, 2, PINE.light);
  rect(sheet, -8, -14, 4, 8, CANVAS.dark);
  rect(sheet, 4, -14, 4, 8, CANVAS.base);
  // The boom, with the sail and its lowered gaff on it.
  furled(sheet, [-6, -hangs], [8 - boom, -hangs - 6], 17, cloth);
  sheet.limb([[-4, 3 - hangs], [-boom, -hangs - 5]], spar(PINE), 6, 4);
  sheet.limb([[-4, -hangs - 24], [-boom * 0.78, -hangs - 18]], spar(PINE), 4);
  sheet.line([[0, 12 - lower], [-boom * 0.4, -hangs - 22]], ROPE.light);
  sheet.flush(tools);
}

/** The bowsprit with its jib bundled on it; its y = 0 is where it passes over the stem. */
function drawBowsprit(tools) {
  const sheet = cellSheet();
  sheet.line([[74, -24], [-10, 30]], ROPE.base);
  furled(sheet, [2, -10], [58, -24], 11, CANVAS);
  sheet.limb([[-34, 2], [76, -26]], spar(PINE), 8, 4);
  rect(sheet, 74, -30, 4, 6, BONE);
  for (const x of [8, 32]) rect(sheet, x, snap(-8 - x * 0.25), 4, 8, STEEL);
  sheet.flush(tools);
}

/** How many frames a pennant's flutter has. */
export const PENNANT_FRAMES = 8;
/** One frame of the swallow-tailed Dannebrog at a masthead, flying to the left. */
function drawPennant(tools, frame = 0) {
  const sheet = cellSheet();
  for (let x = 0; x < 34; x += 2) {
    const wave = snap(Math.sin(x / 7 - (frame / PENNANT_FRAMES) * Math.PI * 2) * Math.min(3, x / 5)), half = 7 - x * 0.14;
    for (let y = -snap(half); y <= half; y += 2) {
      if (x > 26 && Math.abs(y) < (x - 24) * 0.4) continue;
      const cross = (x >= 8 && x < 12) || Math.abs(y) < 1.5;
      sheet.put(-2 - x, y + wave, cross ? DANNEBROG.cross : x % 12 > 8 ? DANNEBROG.dark : DANNEBROG.base);
    }
  }
  sheet.flush(tools);
}
export const SHIP_PENNANT = { bounds: /** @type {const} */ ([-36, -12, 0, 14]), draw: drawPennant };

// --------------------------------------------------------------- on the deck

/** A wheelhouse of varnished boards; `lit` draws only its windows, alight. */
function drawWheelhouse(tools, lit = 0) {
  const sheet = cellSheet();
  if (!lit) rect(sheet, -30, -54, 60, 62, (x, y) => (x < 4 || x > 55 || x % 10 === 0 ? PINE.dark : y < 30 && x > 40 ? PINE.light : PINE.base));
  for (const x of [-24, -6, 12]) {
    if (!lit) rect(sheet, x, -46, 14, 18, CREAM.tip);
    rect(sheet, x + 2, -44, 10, 14, lit ? litPane : pane);
  }
  if (!lit) {
    rect(sheet, -36, -60, 72, 6, (x, y) => (y < 4 ? CREAM.tip : CREAM.base));
    for (let step = 0; step < 40; step++) {
      const angle = (step / 40) * Math.PI * 2, band = step % 10 < 3;
      sheet.put(20 + Math.cos(angle) * 7, -14 + Math.sin(angle) * 7, band ? DANNEBROG.cross : DANNEBROG.base);
      sheet.put(20 + Math.cos(angle) * 5, -14 + Math.sin(angle) * 5, band ? CANVAS.base : DANNEBROG.dark);
    }
    // The stove's pipe.
    rect(sheet, -22, -82, 6, 22, (x) => (x < 2 ? TYRE.base : "#5b5f66"));
    rect(sheet, -26, -84, 14, 4, TYRE.light);
  }
  sheet.flush(tools);
}
const WHEELHOUSE_LIGHT = /** @type {Point} */ ([0, -37]);

/** A lifeboat under its cover, hanging from two davits. */
function drawLifeboat(tools) {
  const sheet = cellSheet();
  for (const x of [-28, 28]) {
    sheet.limb([[x, 4], [x, -44], [x + 4, -52], [x + 10, -52]], CREAM.tip, 4);
    sheet.line([[x + 10, -50], [x + 4, -34]], ROPE.base);
  }
  sheet.poly([[-44, -36], [44, -36], [36, -20], [24, -14], [-24, -14], [-36, -20]], (x, y) => (y < -32 ? CREAM.tip : y < -28 ? CREAM.light : x < -20 ? RED.base : x < 22 ? RED.light : RED.tip));
  sheet.poly([[-38, -36], [0, -44], [38, -36]], (x) => (x < 0 ? CANVAS.dark : CANVAS.light));
  sheet.flush(tools);
}

/** The middle of the lightship's lantern, from the foot of its mast. */
const LANTERN = { y: -228 };
/** The lightship's deckhouse and the mast through it, with a lantern a man can stand in. */
function drawLanternMast(tools, lit = 0) {
  const sheet = cellSheet();
  if (!lit) {
    for (const [x, y] of [[-150, -28], [-52, -4], [-36, -4], [36, -4], [52, -4], [150, -30]]) sheet.line([[0, -214], [x, y]], ROPE.base);
    rect(sheet, -52, -44, 104, 50, (x, y) => (y < 2 || x > 96 ? CREAM.tip : x < 4 ? CREAM.dark : y > 40 ? CREAM.base : CREAM.light));
    rect(sheet, -56, -48, 112, 4, (x, y) => (y ? CREAM.base : CREAM.tip));
    rect(sheet, 16, -74, 36, 26, (x) => (x < 4 ? CREAM.base : CREAM.tip));
    rect(sheet, 12, -78, 44, 4, RED.light);
    sheet.limb([[0, -44], [0, -190]], spar(CREAM), 14, 12);
    // The gallery flares out from the mast to its railing.
    sheet.poly([[-8, -174], [8, -174], [22, -204], [-22, -204]], (x) => (x < -8 ? RED.dark : x < 4 ? RED.base : x < 12 ? RED.light : RED.tip));
    rect(sheet, -26, -208, 52, 4, (x) => (x < 14 ? RED.base : x < 36 ? RED.light : RED.tip));
    for (let x = -26; x <= 24; x += 10) rect(sheet, x, -224, 2, 16, RED.base);
    rect(sheet, -26, -226, 52, 2, RED.light);
    rect(sheet, -16, -244, 32, 36, RED.dark);
    sheet.poly([[-22, -244], [22, -244], [14, -256], [4, -262], [-4, -262], [-14, -256]], (x) => (x < -8 ? RED.base : x < 8 ? RED.light : RED.tip));
    rect(sheet, -2, -286, 4, 24, STEEL);
  }
  for (const x of [-14, -4, 6]) rect(sheet, x, -244, 8, 36, lit ? LIT.core : (across, y) => (y < 14 ? "#e8dcae" : "#d3c48f"));
  for (const x of [20, 30, 40]) rect(sheet, x, -70, 8, 12, lit ? litPane : pane);
  for (const x of [-38, -16, 26])
    for (let y = -6; y < 6; y += 2) {
      const half = snap(Math.sqrt(36 - (y + 1) ** 2) + 1);
      rect(sheet, x - half, y - 26, half * 2, 2, (across) => {
        const rim = Math.abs(across - half + 1) > half - 2 || Math.abs(y + 1) > 4;
        return rim ? (lit ? LIT.base : CREAM.dark) : lit ? LIT.near : GLASS.base;
      });
    }
  sheet.flush(tools);
}

/** The harbour bus's saloon and the wheelhouse on its roof. */
function drawSaloon(tools, lit = 0) {
  const sheet = cellSheet();
  if (!lit) {
    sheet.poly([[-150, 4], [-142, -40], [-110, -40], [-110, 4]], YELLOW.light);
    rect(sheet, -110, -66, 286, 70, (x, y) => (y < 4 ? YELLOW.tip : y < 14 ? YELLOW.light : y > 60 ? YELLOW.base : TYRE.base));
    rect(sheet, -114, -70, 294, 4, (x, y) => (y ? YELLOW.base : YELLOW.tip));
    sheet.poly([[-100, -70], [-88, -104], [-20, -104], [-10, -70]], (x, y) => (y > -78 ? YELLOW.base : YELLOW.light));
    sheet.poly([[-90, -78], [-82, -98], [-28, -98], [-22, -78]], (x, y) => ((snap(x) + 400) % 20 < 2 ? YELLOW.base : y < -90 ? GLASS.light : GLASS.base));
    rect(sheet, -96, -108, 84, 4, YELLOW.tip);
    rect(sheet, -56, -134, 2, 26, STEEL);
    rect(sheet, -66, -122, 22, 2, STEEL);
  }
  for (let x = -104; x < 170; x += 40) rect(sheet, x, -50, 34, 40, lit ? (across, y) => (across + y < 26 ? LIT.core : across + y < 30 ? LIT.base : LIT.near) : (across, y) => (across + y < 26 ? GLASS.light : across + y < 32 ? GLASS.dark : GLASS.base));
  sheet.flush(tools);
}

/** The brass and the paint a narrowboat is kept bright with. */
const BRASS = { dark: "#8a6420", base: "#c4953a", light: "#f0cf74" };
const GREEN_PAINT = { dark: "#173f2c", base: "#22583c", light: "#2f7350", tip: "#4a9168" };
const BLUE = { dark: "#173a5c", base: "#1f5079", light: "#2b6795", tip: "#4583ae" };

/** A round window with its rim, `half` across, glass by day and alight after dark. */
function porthole(sheet, cx, cy, half, lit) {
  for (let y = -half; y < half; y += 2)
    for (let x = -half; x < half; x += 2) {
      const out = Math.hypot(x + 1, y + 1);
      if (out > half + 0.3) continue;
      const rim = out > half - 2.2;
      if (lit) {
        if (!rim) sheet.put(cx + x, cy + y, x + y < -5 ? LIT.core : x + y < 3 ? LIT.near : LIT.base);
      } else sheet.put(cx + x, cy + y, rim ? (x > 0 && y < 0 ? BRASS.light : x < 0 && y > 0 ? BRASS.dark : BRASS.base) : x + y < -3 ? GLASS.light : x + y < 1 ? GLASS.base : GLASS.dark);
    }
}

/** A panel of a cabin's side, lined out in cream. @param {Paint} paint */
function cabinPanel(sheet, x, y, width, height, paint) {
  rect(sheet, x, y, width, height, (across, down) => (across < 2 || down > height - 3 ? CREAM.base : across > width - 3 || down < 2 ? CREAM.tip : down < 6 ? paint.light : down > height - 7 ? paint.dark : paint.base));
}

/** A narrowboat's long cabin, its roof and what is kept on it, and the tiller she is steered by; y = 0 is its foot. */
function drawNarrowCabin(tools, lit = 0) {
  const sheet = cellSheet();
  if (!lit) {
    // The steerer's own cabin aft, in red, and the long one before it, in blue.
    rect(sheet, -100, -38, 190, 42, (x, y) => (x < 54 ? (y < 4 ? RED.light : x < 2 ? RED.dark : RED.base) : x > 187 ? BLUE.tip : y < 4 ? BLUE.light : BLUE.base));
    cabinPanel(sheet, -94, -32, 22, 28, GREEN_PAINT);
    cabinPanel(sheet, -68, -32, 20, 28, RED);
    cabinPanel(sheet, -40, -32, 122, 28, BLUE);
    // Roses on the door, as the boat people paint them.
    for (const [x, y] of [[-88, -24], [-82, -18], [-88, -12]]) {
      rect(sheet, x, y, 4, 4, (across, down) => (across > 1 && down < 2 ? "#f2b9a8" : DANNEBROG.base));
      rect(sheet, x + 4, y + 2, 2, 2, GREEN.tip);
      rect(sheet, x - 2, y, 2, 2, GREEN.tip);
    }
    // The roof, with the shade of its edge on the paint, and the rail along it.
    rect(sheet, -104, -44, 198, 6, (x, y) => (y < 2 ? CREAM.tip : y < 4 ? CREAM.light : CREAM.dark));
    rect(sheet, -100, -38, 190, 2, (x) => (x < 54 ? RED.dark : BLUE.dark));
    for (let x = -92; x < 86; x += 22) rect(sheet, x, -48, 2, 4, RED.dark);
    rect(sheet, -96, -50, 184, 2, RED.tip);
    // The steerer's hatch, slid open a little.
    rect(sheet, -98, -52, 30, 8, (x, y) => (y < 2 ? PINE.tip : x > 27 ? PINE.light : PINE.base));
    // The stove's chimney and its brass bands.
    rect(sheet, -60, -74, 10, 30, (x, y) => (y === 4 || y === 5 || y === 12 || y === 13 ? (x < 3 ? BRASS.dark : x < 7 ? BRASS.base : BRASS.light) : x < 3 ? TYRE.dark : x < 7 ? TYRE.base : TYRE.light));
    rect(sheet, -62, -76, 14, 2, TYRE.light);
    // A painted water can.
    rect(sheet, -38, -62, 14, 18, (x, y) => (y > 5 && y < 12 ? (x % 6 < 3 ? CREAM.tip : DANNEBROG.base) : x < 4 ? GREEN_PAINT.dark : x < 10 ? GREEN_PAINT.base : GREEN_PAINT.light));
    rect(sheet, -36, -66, 10, 4, RED.tip);
    // Its spout, and the handle over the lid.
    sheet.limb([[-26, -50], [-18, -62]], () => GREEN_PAINT.light, 2);
    sheet.limb([[-36, -64], [-36, -72], [-28, -72], [-28, -64]], () => RED.tip, 2);
    // Geraniums in a box.
    rect(sheet, 6, -52, 44, 8, (x, y) => (y < 2 ? PINE.tip : x % 14 < 2 ? PINE.dark : PINE.base));
    for (const [x, tall] of [[8, 8], [16, 12], [24, 8], [32, 14], [42, 10]]) {
      rect(sheet, x - 2, -56, 8, 4, (across, y) => (across < 2 || y > 1 ? GREEN_PAINT.light : GREEN.base));
      rect(sheet, x, -52 - tall, 2, tall - 2, GREEN.base);
      rect(sheet, x - 2, -54 - tall, 6, 4, (across, y) => (across > 2 && y < 2 ? "#ee7a68" : across < 2 && y > 1 ? DANNEBROG.dark : DANNEBROG.base));
    }
    // The cratch: a cloth over the well in the bow, laced to its board.
    sheet.poly([[90, 4], [90, -36], [96, -36], [124, -6], [124, 4]], (x, y) => (x < 94 ? TYRE.light : (x + y) % 22 < 2 ? TYRE.dark : y > -6 ? TYRE.dark : TYRE.base));
    // The tiller, striped, curving up from the rudder post to the steerer's hand.
    rect(sheet, -138, -20, 6, 28, (x, y) => (snap(y / 2) % 4 < 2 ? (x < 2 ? CREAM.base : CREAM.tip) : x < 2 ? RED.base : RED.tip));
    sheet.limb([[-136, -20], [-128, -28], [-116, -30]], (across, width) => (across < width / 2 ? BRASS.light : BRASS.base), 4);
    sheet.limb([[-116, -30], [-104, -30]], spar(PINE), 4);
  }
  for (const x of [-24, 6, 36, 66]) porthole(sheet, x, -18, 8, lit);
  porthole(sheet, -58, -18, 6, lit);
  sheet.flush(tools);
}

// -------------------------------------------------------------------- hulls

/** Capitals three cells wide and five tall, as the cells of each row in turn. */
const LETTERS = {
  A: "010101111101101", D: "110101101101110", E: "111100110100111", G: "011100101101011", H: "101101111101101", I: "111010010010111", M: "101111111101101",
  N: "110101101101101", R: "110101110101101", S: "011100010001110", V: "101101101010010", Y: "101101010010010", " ": "000000000000000",
};
/** A name on a hull, its top left at (x, y); `mirrored` so that it reads right on a ship drawn the other way round. */
function name(sheet, text, x, y, color, mirrored, size = 2) {
  const width = text.length * 4 - 1;
  [...text].forEach((letter, index) => {
    [...LETTERS[letter]].forEach((cell, at) => {
      if (cell === "0") return;
      const column = index * 4 + (at % 3);
      rect(sheet, x + (mirrored ? width - 1 - column : column) * size, y + Math.floor(at / 3) * size, size, size, color);
    });
  });
}

/** Rows of planks from the rail, at `p` = 0, to the water, at 1, with their butts staggered. @param {string[]} shades */
function planks(x, p, rows, shades) {
  const [seam, dark, base, light] = shades;
  const at = p * rows, part = at % 1;
  if (part < 0.16 || (Math.floor(at) * 58 + snap(x) + 4000) % 116 < 2) return seam;
  return part < 0.4 ? light : at > rows - 1.6 ? dark : base;
}

/** A tyre hung over the side as a fender. */
function fender(sheet, x, y) {
  sheet.line([[x, y - 26], [x, y - 8]], CANVAS.dark);
  for (let down = -10; down < 10; down += 2)
    for (let across = -10; across < 10; across += 2) {
      const out = Math.hypot(across + 1, down + 1);
      if (out < 10.5 && out > 4) sheet.put(x + across, y + down, out > 8.5 ? TYRE.dark : across > 1 && down < 0 ? TYRE.light : TYRE.base);
    }
}

function anchor(sheet, x, y) {
  rect(sheet, x - 2, y - 14, 2, 26, IRON);
  rect(sheet, x - 8, y - 10, 14, 2, IRON);
  sheet.line([[x - 12, y + 4], [x - 6, y + 12], [x + 4, y + 12], [x + 10, y + 4]], IRON);
}

const rudder = (sheet, x) =>
  sheet.poly([[x, -14], [x + 14, -14], [x + 16, 56], [x - 6, 56], [x - 2, 12]], (across, y) => {
    const near = across > x + 4;
    return y > 0 ? (near ? "#43385c" : "#2c2e52") : near ? PINE.dark : "#3b2620";
  });

const NAVY = ["#16305a", "#1d3f73", "#28528f", "#3a69a8"], TAR = ["#0f1218", "#191d26", "#242a35", "#363e4c"], CRIMSON = ["#5c1d1f", "#7d2728", "#9c3431", "#b64a3f"];
/** The varnished rail on top of a wooden ship's side. */
const rail = (down) => (down < 4 ? PINE.tip : PINE.dark);

/**
 * Each hull: its deck and its underside as lines of points, the paint under the
 * water from the keel up, the paint `side` puts above it, `down` from the deck and
 * `p` of the way to the water, and what is `on` it. `wet` is its waterline in a
 * muddy canal. A `sheer` is where the rail runs under a tent that stands on the deck.
 * @type {Record<string, {
 *   deck: Point[], keel: Point[], under: string[], wet?: string, sheer?: (x: number) => number,
 *   side: (x: number, y: number, down: number, p: number) => string, on: (sheet: any, mirrored: boolean) => void,
 * }>}
 */
const HULLS = {
  galease: {
    deck: [[-176, -101], [-170, -104], [-105, -70], [-91, -66], [-78, -64], [-52, -62], [10, -62], [68, -63], [94, -67], [106, -70], [171, -104], [176, -101]],
    keel: [[-176, -101], [-172, -73], [-164, -47], [-146, -19], [-130, 3], [-128, 55], [-116, 59], [72, 51], [106, 39], [132, 17], [150, -11], [162, -41], [170, -71], [176, -101]],
    under: ["#2b2f55", "#4a3a5e", "#6b4560"],
    side: (x, y, down, p) => {
      if (down < 6) return rail(down);
      if (down < 18) return down < 8 ? "#f3ecda" : down > 15 ? "#a9a99f" : "#dcd6c4";
      return down < 20 ? NAVY[0] : planks(x, p, 6, NAVY);
    },
    on: (sheet, mirrored) => {
      name(sheet, "SVANEN", 72, -32, GOLD, mirrored);
      anchor(sheet, 138, -48);
      for (const x of [-60, 28]) fender(sheet, x, -22);
      rudder(sheet, -144);
    },
  },
  schooner: {
    deck: [[-228, -106], [-223, -109], [-158, -75], [-129, -67], [-110, -67], [-103, -69], [-96, -74], [-69, -105], [-52, -118], [-18, -137], [-9, -138], [14, -138], [51, -118], [72, -101], [91, -78], [98, -72], [106, -67], [128, -67], [157, -75], [222, -109], [228, -106]],
    keel: [[-228, -106], [-224, -73], [-216, -47], [-198, -19], [-182, 3], [-180, 55], [-168, 59], [124, 51], [158, 39], [184, 17], [202, -11], [214, -41], [222, -71], [228, -106]],
    under: ["#1f2742", "#3c3050", "#5a3a52"],
    sheer: (x) => (Math.abs(x) < 112 ? -68 : -Infinity),
    side: (x, y, down, p) => (down < 6 ? rail(down) : down > 17 && down < 20 ? GOLD : planks(x, p, 7, TAR)),
    on: (sheet, mirrored) => {
      name(sheet, "ANNE MARIE", 92, -36, CREAM.tip, mirrored);
      anchor(sheet, 188, -52);
      for (const x of [-120, -20, 66]) fender(sheet, x, -24);
      // What the tent is lashed down to.
      for (let x = -108; x < 112; x += 24) rect(sheet, x, -66, 4, 4, CANVAS.dark);
      rudder(sheet, -196);
    },
  },
  lightship: {
    deck: [[-174, -101], [-169, -104], [-104, -70], [-90, -66], [-78, -64], [-53, -62], [9, -62], [67, -63], [92, -67], [104, -70], [169, -104], [174, -101]],
    keel: [[-174, -101], [-170, -73], [-162, -47], [-144, -19], [-128, 3], [-126, 55], [-114, 59], [70, 51], [104, 39], [130, 17], [148, -11], [160, -41], [168, -71], [174, -101]],
    under: ["#2b2440", "#4e2c44", "#74384a"],
    side: (x, y, down, p) => {
      if (down < 6) return down < 4 ? CREAM.tip : CRIMSON[0];
      const band = down > 17 && down < 39;
      // The mark amidships crosses the band.
      if (x > -11 && x < 11 && y < -4) return band && (x < -8 || x > 7) ? CRIMSON[1] : "#e9e0cb";
      if (band) return down < 21 ? "#f6f0df" : down > 35 ? "#b9b2a2" : "#e4dcc8";
      return planks(x, p, 6, CRIMSON);
    },
    on: (sheet, mirrored) => {
      // The two words change places on a ship that points the other way.
      name(sheet, mirrored ? "REV" : "GEDSER", mirrored ? -76 : -116, -41, "#2a2324", mirrored, 4);
      name(sheet, mirrored ? "GEDSER" : "REV", 24, -41, "#2a2324", mirrored, 4);
      anchor(sheet, 142, -58);
    },
  },
  narrowboat: {
    deck: [[-146, -28], [-122, -24], [84, -24], [112, -28], [132, -36], [142, -42]],
    keel: [[-146, -28], [-144, -14], [-128, -4], [-116, 12], [112, 12], [128, 4], [138, -14], [142, -42]],
    under: ["#14181c", "#1c2226", "#242c30"],
    wet: "#4d6a72",
    side: (x, y, down, p) => {
      if (down < 2) return TAR[3];
      // The bands at both ends, painted to be seen from the bank.
      if (y < -6 && (x > 100 || x < -118)) return down < 6 ? CREAM.tip : x > 100 ? RED.light : RED.base;
      // Iron strakes take the rubbing along the locks.
      const strake = (y >= -16 && y < -12) || (y >= -6 && y < -2);
      if (strake) return y % 4 === 0 ? TAR[3] : TAR[0];
      return p < 0.45 ? TAR[2] : TAR[1];
    },
    on: (sheet, mirrored) => {
      name(sheet, "INGRID", 50, -18, CREAM.tip, mirrored);
      // Rope fenders at the stem and over the rudder.
      for (const [x, y] of [[138, -16], [-144, -12]])
        for (let down = -8; down < 8; down += 2)
          for (let across = -6; across < 6; across += 2)
            if (Math.hypot((across + 1) * 1.3, down + 1) < 8) sheet.put(x + across, y + down, (across + down + 40) % 6 < 2 ? CANVAS.deep : across > 0 && down < 2 ? CANVAS.light : CANVAS.dark);
      rect(sheet, 120, -38, 4, 6, STEEL);
    },
  },
  "harbour-bus": {
    deck: [[-232, -110], [-223, -127], [-119, -106], [206, -106], [227, -101], [232, -95]],
    keel: [[-232, -110], [-224, -83], [-208, -43], [-180, 9], [-150, 21], [170, 21], [200, 9], [220, -23], [232, -95]],
    under: ["#161a26", "#232a3e", "#2f3a55"],
    side: (x, y, down) => {
      if (down < 4) return "#262a33";
      const post = (snap(x) + 4000) % 46 < 3;
      if (y > -47) return y < -43 || post ? "#262a33" : y > -17 && y < -13 ? YELLOW.light : "#191c23";
      // The green gate the passengers board by.
      if (x > -150 && x < -96 && y < -51) return y < -97 ? GREEN.tip : GREEN.base;
      if (y > -55 || (snap(x) + 4000) % 92 < 2) return YELLOW.base;
      return y < -95 ? YELLOW.tip : YELLOW.light;
    },
    on: (sheet, mirrored) => {
      name(sheet, "NYHAVN", 96, -84, "#1b1d24", mirrored, 4);
      for (const x of [-60, 20]) rect(sheet, x, -84, 34, 12, (across, y) => (y < 2 || across < 2 || across > 31 ? YELLOW.dark : across + y < 20 ? GLASS.base : GLASS.dark));
      for (const x of [-190, 40, 170]) fender(sheet, x, -34);
    },
  },
};

/** The canvas hung over a boom to keep the deck dry, in strips. */
function tent(x, down) {
  const strip = (snap(x) + 360) % 36;
  if (down < 4) return CANVAS.light;
  if (strip === 0) return CANVAS.deep;
  return strip > 26 ? CANVAS.dark : x > 10 ? CANVAS.light : CANVAS.base;
}

function drawHull(tools, type, mirrored) {
  const { deck, keel, under, wet = WATERLINE, sheer, side, on } = HULLS[type];
  const sheet = cellSheet();
  for (let x = deck[0][0]; x < deck[deck.length - 1][0]; x += 2) {
    const top = along(deck, x + 1), bottom = along(keel, x + 1), board = Math.max(top, sheer?.(x) ?? top);
    for (let y = snap(top); y < bottom; y += 2) {
      if (y < board - 1) sheet.put(x, y, tent(x, y - top));
      else if (y < 0) sheet.put(x, y, side(x, y, y - board, (y - board) / -board));
      else sheet.put(x, y, y < 4 ? wet : y > bottom - 4 ? under[0] : y < bottom * 0.35 ? under[2] : under[1]);
    }
  }
  on(sheet, mirrored);
  sheet.flush(tools);
}

// -------------------------------------------------------------------- ships

/** A part with no light of its own. */
const byDay = (draw, ...options) => (tools, lit) => {
  if (!lit) draw(tools, ...options);
};

/** The parts a ship is rigged with, from the back forwards, each where it stands on it, and the ship's bounds. */
const RIGS = {
  galease: {
    bounds: /** @type {const} */ ([-176, -352, 248, 62]),
    parts: [[byDay(drawMast, "mizzen"), -92, -66], [drawWheelhouse, -50, -64], [byDay(drawMast, "main"), 32, -62], [byDay(drawBowsprit), 170, -98]],
    pennants: [[-92, -252], [32, -338]],
    lights: [[-50, -101]],
  },
  schooner: {
    bounds: /** @type {const} */ ([-228, -388, 300, 62]),
    parts: [...[-108, 108].map((x) => [byDay(drawMast, "schooner"), x, -68]), [byDay(drawBowsprit), 222, -104]],
    pennants: [[-108, -374], [108, -374]],
    lights: [],
  },
  lightship: {
    bounds: /** @type {const} */ ([-174, -350, 174, 62]),
    parts: [[drawLanternMast, 12, -62], [byDay(drawLifeboat), -92, -74]],
    pennants: [],
    lights: [[12, LANTERN.y - 62]],
  },
  narrowboat: {
    bounds: /** @type {const} */ ([-150, -102, 148, 14]),
    parts: [[drawNarrowCabin, 0, -24]],
    pennants: [],
    // Low on her side, so that her light falls on the water and not on the sky over the roof.
    lights: [[20, -4]],
  },
  "harbour-bus": {
    bounds: /** @type {const} */ ([-232, -242, 232, 24]),
    parts: [[drawSaloon, -10, -106]],
    pennants: [],
    lights: [[-80, -136], [30, -136], [130, -136]],
  },
};

/** What of a ship its sprite shows: all of it by day, what shines after dark, or its hull alone. */
export const SHIP_VIEW = { whole: 0, lit: 1, hull: 2 };

/** A `view` of a ship, its name the right way round for one drawn `mirrored`. */
function drawShip(tools, type, view, mirrored) {
  if (view !== SHIP_VIEW.hull) for (const [draw, x, y] of RIGS[type].parts) draw(shifted(tools, x, y), view);
  if (view !== SHIP_VIEW.lit) drawHull(tools, type, mirrored);
}

/** The ships: their art, where their pennants fly and where their light comes from. */
export const SHIPS = Object.fromEntries(
  Object.entries(RIGS).map(([type, { bounds, pennants, lights }]) => [
    type,
    { bounds, pennants, lights, draw: (tools, view = SHIP_VIEW.whole, mirrored = 0) => drawShip(tools, type, view, Boolean(mirrored)) },
  ]),
);

/** What a ship built from terrain is rigged with, each standing on the deck at its y = 0; a mast flies a pennant and a wheelhouse is lit after dark. */
export const SHIP_PARTS = {
  "ship-mast": { bounds: /** @type {const} */ ([-122, -290, 154, 2]), pennants: [[0, -276]], lights: [], draw: (tools) => drawMast(tools, "main") },
  "ship-mast-small": { bounds: /** @type {const} */ ([-82, -200, 32, 2]), pennants: [[0, -186]], lights: [], draw: (tools) => drawMast(tools, "mizzen") },
  "ship-bowsprit": { bounds: /** @type {const} */ ([-38, -40, 80, 34]), pennants: [], lights: [], draw: drawBowsprit },
  "ship-wheelhouse": { bounds: /** @type {const} */ ([-36, -84, 36, 8]), pennants: [], lights: [WHEELHOUSE_LIGHT], draw: drawWheelhouse },
  lifeboat: { bounds: /** @type {const} */ ([-44, -54, 44, 6]), pennants: [], lights: [], draw: drawLifeboat },
};

/** Where the light comes from on each that has any after dark, the ships' from their waterline. @type {Record<string, Point[]>} */
export const SHIP_LIGHTS = Object.fromEntries(
  Object.entries({ ...SHIPS, ...SHIP_PARTS }).filter(([, { lights }]) => lights.length).map(([type, { lights }]) => [type, lights]),
);
