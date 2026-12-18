// @ts-check
// The larger birds: a herring gull, a feral pigeon, a hooded crow and a grey
// heron. Each stands where it was placed, calling, pecking, strutting or
// fishing now and then, and flies off when the rider comes close, as the
// sparrow does (see STARTLE and FLIGHT_PATHS in scenery.js).
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right: shaded on the left and underneath. They face right;
// drawing.js turns them. Each pose is drawn once into a sprite. Decoration
// only: they never touch the simulation, what they do is a pure function of
// time and a fixed per-prop phase, and at time 0 they stand still.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";

/** A bird's fixed 0…1 phase, from where it is placed, so each keeps its own time. */
export const birdPhase = (x) => desertNoise(x, 91);

/** How far into its current spell of `length` seconds a bird is. */
const spell = (time, phase, length) => (time + phase * length) % length;

/** A gull stands, and now and then throws its head back and calls. */
export function gullPose(time, phase) {
  if (!time) return "stand";
  const into = spell(time, phase, 9);
  // Three cries, with its head down for a moment between them.
  return into < 2.1 && into % 0.7 < 0.5 ? "call" : "stand";
}

/** A crow stands, and now and then leans forward and caws twice. */
export function crowPose(time, phase) {
  if (!time) return "stand";
  const into = spell(time, phase, 8);
  return into < 1.4 && into % 0.7 < 0.4 ? "caw" : "stand";
}

/** How far either side of its anchor a pigeon struts. */
export const PIGEON_STRUT = 14;
const PIGEON_SPELL = 7;

/**
 * What a pigeon does at `time`: its `pose`, its offset `dx` from its anchor and
 * the way it faces, `dir` (1 the way it was placed). It pecks about, struts a
 * few steps out, pecks there, and struts back.
 */
export function pigeonIdle(time, phase) {
  if (!time) return { pose: "stand", dx: 0, dir: 1 };
  const into = spell(time, phase, PIGEON_SPELL * 2);
  const out = into < PIGEON_SPELL;
  const at = into % PIGEON_SPELL;
  const walk = 1.4;
  if (at < walk) {
    const gone = Math.round(((at / walk) * PIGEON_STRUT) / 2) * 2;
    // Its head bobs with each step.
    return { pose: Math.floor(at * 5) % 2 ? "strut" : "stand", dx: out ? gone : PIGEON_STRUT - gone, dir: out ? 1 : -1 };
  }
  return { pose: at % 1.6 < 0.9 && at % 0.45 < 0.22 ? "peck" : "stand", dx: out ? PIGEON_STRUT : 0, dir: out ? 1 : -1 };
}

const HERON_SPELL = 22;
/**
 * A heron watches the water with its neck stretched, strikes, and then rests
 * hunched up on one leg for a long while.
 */
export function heronPose(time, phase) {
  if (!time) return "watch";
  const into = spell(time, phase, HERON_SPELL);
  if (into < 9) return "watch";
  if (into < 9.5) return "strike";
  return into < 12 ? "watch" : "rest";
}

/**
 * A heron's path as it flies off in `dir`, `age` seconds after it was
 * startled: it is heavier than the smaller birds, and slower to get away.
 */
export const heronFlight = (age, dir) => ({ x: dir * (36 * age + 55 * age * age), y: -(46 * age + 24 * age * age) });

// Wingbeats a second.
const FLAPS = { gull: 4, pigeon: 8, crow: 5, heron: 2.5 };
/** The pose a bird of `type` is in, `age` seconds into its flight: wings up or down. */
export const wingbeat = (type, age) => (Math.floor(age * FLAPS[type] * 2) % 2 === 0 ? "up" : "down");

// ----------------------------------------------------------------------- art

const WHITE = "#fffdf4";
const INK = "#182321";
const GULL = { back: "#8b978c", light: "#aeb5a7", tip: "#263b36", body: WHITE, shade: "#d9dccb", low: "#b5bcae", bill: "#f1b95d", under: "#d9953a", spot: "#d63b2c", leg: "#ef9aa8" };
const PIGEON = { deep: "#4a524d", dark: "#697872", base: "#8b978c", light: "#aeb5a7", green: "#3f7a66", purple: "#6f5a8c", eye: "#ed774e", leg: "#d86f82", bill: "#3a403d", cere: "#f4e9d1" };
const CROW = { deep: INK, dark: "#263b36", base: "#3a403d", light: "#4a524d", greyDark: "#697872", grey: "#8b978c", greyLight: "#aeb5a7", mouth: "#a8322a" };
const HERON = { deep: "#4a524d", dark: "#697872", base: "#8b978c", light: "#b5bcae", white: WHITE, shade: "#d9dccb", ink: "#263b36", bill: "#f1b95d", under: "#d9953a", leg: "#aa8a60", legDark: "#806244" };

/** Bounds of each bird's sprites in any pose: [left, top, right, bottom]. */
export const BIRD_BOUNDS = {
  gull: [-34, -52, 32, 28],
  pigeon: [-26, -36, 22, 20],
  crow: [-34, -40, 32, 24],
  heron: [-52, -92, 46, 34],
};

/** Fills a rectangle of the sheet. */
function rect(sheet, x, y, width, height, color) {
  for (let row = 0; row < height; row += 2)
    for (let column = 0; column < width; column += 2) sheet.put(x + column, y + row, color);
}

/** Moves art up by `lift`, so a small bird's feet show above the grass or the sand's edge. */
const raised = (sheet, tools, lift) =>
  sheet.flush({ pixelRect: (x, y, ...rest) => tools.pixelRect(x, y - lift, ...rest) });

/** A herring gull: "stand", "call", or flying with its wings "up" or "down". */
export function drawGull(tools, pose) {
  const sheet = cellSheet();
  const c = GULL;
  if (pose === "up" || pose === "down") {
    const up = pose === "up";
    sheet.poly(up ? [[0, -4], [-4, -14], [-12, -22], [-22, -26], [-16, -16], [-8, -4]] : [[0, 0], [-4, 10], [-12, 16], [-10, 6], [-6, 0]], c.back);
    sheet.poly([[-20, -1], [-12, -5], [2, -7], [12, -6], [14, 0], [6, 4], [-8, 4]], (x, y) => (y > 1 ? c.low : y > -2 ? c.shade : c.body));
    sheet.poly([[-28, -2], [-16, -4], [-14, 3], [-26, 2]], (x, y) => (y > 0 ? c.low : c.body));
    sheet.poly([[8, -8], [12, -12], [18, -11], [20, -6], [16, -2], [8, 0]], (x, y) => (y > -4 ? c.shade : c.body));
    rect(sheet, 20, -8, 6, 2, c.bill);
    rect(sheet, 20, -6, 4, 2, c.bill);
    sheet.put(22, -6, c.spot);
    sheet.put(16, -10, INK);
    sheet.poly(
      up ? [[8, -4], [4, -16], [8, -26], [18, -36], [6, -32], [-4, -20], [-8, -4]] : [[8, -4], [8, 6], [2, 16], [-8, 24], [-6, 12], [-8, -4]],
      (x, y) => ((up ? y < -30 : y > 17) ? c.tip : x > (up ? 2 - (y + 4) * 0.15 : 2) ? c.light : c.back),
    );
    raised(sheet, tools, 2);
    return;
  }
  for (const x of [-2, 4]) {
    rect(sheet, x, -8, 2, 8, c.leg);
    rect(sheet, x, -2, 6, 2, c.leg);
  }
  sheet.poly([[-20, -14], [-12, -22], [2, -26], [12, -24], [13, -16], [8, -9], [-4, -7], [-12, -9]], (x, y) => (y > -11 ? c.low : y > -15 ? c.shade : c.body));
  // The folded wing, its black tips spotted with white.
  sheet.poly([[-26, -12], [-14, -18], [-2, -24], [6, -22], [4, -14], [-10, -10]], (x, y) => (y < -20 || (x > 0 && y < -16) ? c.light : c.back));
  sheet.poly([[-32, -10], [-18, -15], [-14, -10], [-28, -8]], c.tip);
  sheet.put(-26, -12, WHITE);
  sheet.put(-20, -12, WHITE);
  if (pose === "call") {
    sheet.poly([[4, -22], [8, -36], [14, -40], [18, -34], [14, -20]], (x) => (x < 9 ? c.shade : c.body));
    sheet.poly([[8, -36], [12, -44], [20, -44], [20, -37], [14, -33]], c.body);
    sheet.line([[20, -44], [26, -50]], c.bill);
    sheet.line([[20, -42], [24, -44]], c.bill);
    sheet.line([[20, -40], [28, -40]], c.bill);
    sheet.put(26, -38, c.spot);
    sheet.put(15, -42, INK);
  } else {
    sheet.poly([[4, -22], [5, -30], [8, -35], [15, -35], [17, -29], [14, -18]], (x, y) => (x < 8 || y > -24 ? c.shade : c.body));
    rect(sheet, 16, -32, 8, 2, c.bill);
    rect(sheet, 16, -30, 8, 2, c.under);
    sheet.put(20, -30, c.spot);
    sheet.put(22, -28, c.bill);
    sheet.put(12, -32, INK);
  }
  raised(sheet, tools, 2);
}

/** A feral pigeon: "stand", "peck", "strut", or flying with its wings "up" or "down". */
export function drawPigeon(tools, pose) {
  const sheet = cellSheet();
  const c = PIGEON;
  if (pose === "up" || pose === "down") {
    const up = pose === "up";
    if (up) sheet.poly([[-2, -8], [-8, -18], [-16, -22], [-12, -10], [-8, -4]], c.dark);
    sheet.poly([[-18, -4], [-8, -8], [8, -8], [12, -4], [4, 2], [-8, 2]], (x, y) => (y > -1 ? c.dark : c.base));
    sheet.poly([[-24, -5], [-14, -6], [-14, 1], [-22, 0]], (x) => (x < -20 ? c.deep : c.base));
    rect(sheet, 8, -10, 4, 6, c.green);
    rect(sheet, 10, -14, 6, 6, c.dark);
    sheet.put(14, -12, c.eye);
    rect(sheet, 16, -10, 4, 2, c.bill);
    const wing = up ? [[7, -5], [7, -16], [2, -28], [-4, -32], [-6, -24], [-10, -22], [-10, -6]] : [[7, -5], [6, 4], [0, 12], [-8, 18], [-10, 8], [-10, -5]];
    sheet.poly(wing, (x, y) => ((up ? y < -24 : y > 10) || x < -7 ? c.deep : x > -4 && x < -2 ? c.deep : x > 3 ? c.light : c.base));
    raised(sheet, tools, 2);
    return;
  }
  const strut = pose === "strut";
  for (const [x, step] of strut ? [[-4, -2], [2, 4]] : [[-4, 0], [2, 0]]) {
    sheet.line([[x, -6], [x + step, -2]], c.leg);
    rect(sheet, x + step, -2, 4, 2, c.leg);
  }
  sheet.poly([[-18, -6], [-10, -14], [0, -18], [8, -18], [11, -12], [6, -6], [-4, -4]], (x, y) => (y > -8 ? c.dark : x > 4 ? c.light : c.base));
  sheet.poly([[-24, -4], [-14, -10], [-10, -6], [-22, -2]], c.deep);
  // The wing, with its two dark bars.
  sheet.poly([[-16, -7], [-8, -14], [4, -16], [4, -9], [-6, -7]], c.light);
  sheet.line([[-8, -8], [-6, -12]], c.deep);
  sheet.line([[-2, -8], [0, -12]], c.deep);
  if (pose === "peck") {
    sheet.poly([[4, -17], [12, -16], [16, -8], [10, -6], [4, -10]], (x) => (x < 9 ? c.purple : c.green));
    rect(sheet, 12, -8, 6, 4, c.dark);
    sheet.put(14, -8, c.eye);
    rect(sheet, 16, -4, 2, 4, c.bill);
  } else {
    const reach = strut ? 4 : 0;
    sheet.poly([[2, -16], [4 + reach, -24], [10 + reach, -24], [12, -14], [8, -12]], (x, y) => (y > -18 ? c.purple : c.green));
    rect(sheet, 4 + reach, -28, 6, 6, c.dark);
    rect(sheet, 6 + reach, -28, 4, 2, c.base);
    sheet.put(8 + reach, -26, c.eye);
    rect(sheet, 10 + reach, -24, 4, 2, c.bill);
    sheet.put(10 + reach, -26, c.cere);
  }
  raised(sheet, tools, 2);
}

/** A hooded crow, Denmark's crow, grey with a black head, wings and tail: "stand", "caw", or flying with its wings "up" or "down". */
export function drawCrow(tools, pose) {
  const sheet = cellSheet();
  const c = CROW;
  if (pose === "up" || pose === "down") {
    const up = pose === "up";
    if (up) sheet.poly([[0, -6], [-6, -16], [-18, -24], [-16, -10], [-10, -4]], c.deep);
    sheet.poly([[-18, -4], [-6, -8], [10, -8], [14, -4], [4, 3], [-8, 3]], (x, y) => (y > -1 ? c.greyDark : c.grey));
    sheet.poly([[-32, -6], [-16, -5], [-14, 1], [-30, 1]], c.dark);
    sheet.poly([[8, -10], [12, -13], [18, -12], [20, -6], [14, 0], [8, -2]], c.dark);
    rect(sheet, 18, -8, 8, 2, c.base);
    rect(sheet, 18, -6, 4, 2, c.deep);
    sheet.put(16, -10, c.greyLight);
    // Its wingtips are spread like fingers.
    sheet.poly(
      up
        ? [[8, -4], [8, -16], [4, -28], [-2, -36], [-4, -30], [-10, -30], [-10, -22], [-14, -20], [-8, -4]]
        : [[8, -4], [8, 6], [2, 14], [-4, 22], [-6, 16], [-12, 18], [-11, 10], [-16, 8], [-8, -4]],
      (x) => (x > 2 ? c.light : c.base),
    );
    raised(sheet, tools, 2);
    return;
  }
  for (const x of [-4, 2]) {
    rect(sheet, x, -8, 2, 8, c.deep);
    rect(sheet, x - 2, -2, 6, 2, c.deep);
  }
  sheet.poly([[-16, -14], [-8, -22], [4, -24], [11, -20], [10, -12], [4, -7], [-8, -7]], (x, y) => (y > -10 ? c.greyDark : x > 5 ? c.greyLight : c.grey));
  sheet.poly([[-32, -4], [-16, -13], [-10, -10], [-28, -2]], c.deep);
  sheet.poly([[-24, -8], [-12, -18], [0, -23], [4, -19], [2, -13], [-10, -9]], (x, y) => (y < -18 || x > 0 ? c.light : c.base));
  sheet.line([[-18, -10], [-4, -14]], c.deep);
  const caw = pose === "caw";
  const [hx, hy] = caw ? [4, 2] : [0, 0];
  sheet.poly([[4, -20], [4 + hx, -30 + hy], [8 + hx, -34 + hy], [15 + hx, -33 + hy], [16 + hx, -27 + hy], [11, -17], [8, -12]], (x, y) => (y < -31 + hy ? c.light : c.dark));
  if (caw) {
    sheet.line([[18, -30], [28, -32]], c.base);
    sheet.line([[18, -28], [24, -26]], c.deep);
    sheet.put(20, -28, c.mouth);
  } else {
    rect(sheet, 16, -30, 8, 2, c.base);
    rect(sheet, 14, -28, 8, 2, c.deep);
  }
  sheet.put(12 + hx, -30 + hy, c.greyLight);
  raised(sheet, tools, 2);
}

/** A grey heron: "watch" with its neck stretched, "rest" on one leg, "strike", or flying with its wings "up" or "down". */
export function drawHeron(tools, pose) {
  const sheet = cellSheet();
  const c = HERON;
  if (pose === "up" || pose === "down") {
    const up = pose === "up";
    // Its legs trail behind, and its neck is folded back.
    sheet.line([[-22, 0], [-46, 2]], c.leg);
    sheet.line([[-22, 2], [-48, 4]], c.leg);
    if (up) sheet.poly([[0, -4], [-10, -16], [-28, -24], [-22, -10], [-10, 0]], c.deep);
    sheet.poly([[-26, -2], [-10, -8], [10, -6], [16, 0], [4, 6], [-12, 5]], (x, y) => (y > 1 ? c.dark : c.base));
    sheet.poly([[10, -6], [18, -10], [24, -6], [22, 2], [14, 4]], (x, y) => (y > -2 ? c.shade : c.white));
    rect(sheet, 22, -12, 8, 6, c.white);
    rect(sheet, 16, -12, 10, 2, c.ink);
    sheet.put(26, -10, c.ink);
    rect(sheet, 30, -10, 12, 2, c.bill);
    rect(sheet, 30, -8, 8, 2, c.under);
    sheet.poly(
      up
        ? [[10, -4], [10, -20], [2, -34], [-10, -46], [-14, -36], [-20, -32], [-18, -20], [-14, -4]]
        : [[10, -4], [10, 8], [2, 20], [-8, 32], [-12, 24], [-18, 22], [-17, 12], [-14, -4]],
      (x, y) => ((up ? y < -26 : y > 16) || x < -10 ? c.ink : x > 2 ? c.light : c.base),
    );
    sheet.flush(tools);
    return;
  }
  const rest = pose === "rest";
  if (rest) {
    sheet.line([[0, -28], [2, -14], [0, -2]], c.leg);
    sheet.line([[-4, -28], [4, -20], [0, -18]], c.legDark);
  } else {
    sheet.line([[4, -28], [8, -16], [6, -2]], c.legDark);
    rect(sheet, 6, -2, 6, 2, c.legDark);
    sheet.line([[-4, -28], [-2, -16], [-6, -2]], c.leg);
  }
  rect(sheet, rest ? -2 : -8, -2, 8, 2, c.leg);
  sheet.poly([[-28, -26], [-18, -38], [-2, -47], [10, -48], [14, -40], [8, -30], [-4, -26], [-18, -24]], (x, y) => (y > -29 ? c.dark : y < -43 || x > 8 ? c.light : c.base));
  sheet.poly([[-34, -22], [-20, -34], [-8, -34], [-14, -26], [-28, -20]], (x, y) => (y > -27 ? c.ink : c.dark));
  sheet.line([[-14, -38], [2, -42]], c.light);
  // The plumes down its breast.
  sheet.line([[8, -42], [10, -34], [6, -28]], c.white);
  sheet.line([[6, -40], [6, -32]], c.shade);
  const neck = (across) => (across === 0 ? c.shade : c.white);
  if (pose === "strike") {
    sheet.limb([[8, -44], [22, -46], [32, -38], [34, -26], [34, -16]], neck, 8, 4);
    sheet.poly([[29, -20], [38, -20], [38, -8], [32, -8]], c.white);
    sheet.line([[30, -20], [28, -26]], c.ink);
    sheet.line([[32, -18], [32, -10]], c.ink);
    sheet.put(36, -12, c.ink);
    sheet.line([[34, -8], [36, 4]], c.bill);
    sheet.line([[36, -8], [38, 4]], c.under);
  } else if (rest) {
    sheet.poly([[4, -46], [6, -54], [14, -54], [18, -46], [14, -36], [8, -36]], (x) => (x < 9 ? c.shade : c.white));
    rect(sheet, 8, -58, 10, 6, c.white);
    rect(sheet, 4, -58, 12, 2, c.ink);
    rect(sheet, -2, -56, 6, 2, c.ink);
    sheet.put(14, -56, c.ink);
    rect(sheet, 18, -56, 14, 2, c.bill);
    rect(sheet, 18, -54, 8, 2, c.under);
  } else {
    sheet.limb([[8, -42], [16, -50], [14, -60], [8, -68], [10, -78]], neck, 10, 6);
    sheet.line([[14, -50], [12, -58], [8, -64]], c.dark);
    sheet.poly([[6, -84], [10, -88], [18, -87], [20, -82], [16, -78], [7, -78]], c.white);
    rect(sheet, 6, -88, 12, 2, c.ink);
    sheet.line([[6, -86], [-2, -84], [-6, -80]], c.ink);
    sheet.put(14, -84, c.ink);
    rect(sheet, 20, -84, 16, 2, c.bill);
    rect(sheet, 18, -82, 12, 2, c.under);
  }
  sheet.flush(tools);
}
