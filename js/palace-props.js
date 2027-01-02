// @ts-check
// What belongs to a Babylonian palace: lions in glazed brick, like those along
// the way to the Ishtar Gate, a water screw that lifts a river up to a garden,
// and a peacock.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right. They face right; prop-art.js turns them. The lion is
// laid in a wall with its middle at the anchor, the peacock stands at it, and
// the water screw dips its foot in the water there. Decoration only: what they
// do is a pure function of time and where the rider is, and at time 0 they are
// still.

import { cellSheet, oval, rect } from "./cell-sheet.js";
import { snap } from "./drawing-tools.js";

// ------------------------------------------------------------- glazed lion

const LION = { deep: "#7a5230", dark: "#a07a46", base: "#c29e60", light: "#d6bc82", tip: "#e6d3a2" };
const MANE = { deep: "#5f2e20", dark: "#7d4028", base: "#9c5432", light: "#b56e42" };
const LION_EYE = "#2b2320";

/** Bounds of a glazed lion, from its middle. */
export const GLAZED_LION_BOUNDS = [-58, -34, 58, 32];

/** A striding lion in moulded brick, its middle at (0, 0), flat on the wall it is laid in. */
export function drawGlazedLion(tools) {
  const sheet = cellSheet();
  // Rounded like the moulded bricks: lit along the top, shaded underneath.
  const hide = (top, bottom) => (x, y) => {
    const down = (y - top) / (bottom - top);
    return down < 0.16 ? LION.tip : down < 0.42 ? LION.light : down < 0.74 ? LION.base : LION.dark;
  };
  const far = (x, y) => (y > 24 ? LION.deep : LION.dark);
  // Its tail hangs in a curve, with a tuft.
  sheet.limb([[-42, -10], [-50, -6], [-54, 4], [-52, 14]], LION.base, 4, 2);
  sheet.poly([[-56, 12], [-50, 12], [-48, 20], [-52, 24], [-57, 19]], MANE.dark);
  // The legs on its far side, a stride behind the near ones.
  sheet.poly([[-34, 2], [-22, 4], [-20, 14], [-24, 22], [-16, 26], [-16, 30], [-30, 30], [-32, 20], [-28, 12]], far);
  sheet.poly([[14, 4], [26, 2], [24, 16], [22, 26], [28, 28], [28, 30], [14, 30], [16, 16]], far);
  sheet.poly([[-46, -8], [-38, -16], [-20, -17], [0, -15], [20, -19], [30, -12], [30, 4], [20, 9], [-4, 8], [-22, 7], [-40, 10], [-47, 2]], hide(-19, 9));
  sheet.poly([[-46, 0], [-30, 0], [-32, 10], [-40, 17], [-42, 25], [-34, 27], [-34, 30], [-48, 30], [-50, 18]], hide(0, 32));
  sheet.poly([[24, 0], [38, -2], [40, 10], [42, 24], [50, 27], [50, 30], [36, 30], [32, 16], [26, 8]], hide(-2, 32));
  // The seams that model its haunch, its ribs and its shoulder.
  sheet.line([[-32, -12], [-26, -4], [-28, 6]], LION.dark);
  sheet.line([[-14, 2], [-10, 6]], LION.dark);
  sheet.line([[-6, 2], [-2, 6]], LION.dark);
  sheet.poly([[14, -22], [24, -32], [38, -33], [44, -24], [42, -8], [36, 6], [26, 11], [16, 4], [11, -10]], (x, y) =>
    (x + y > 24 || y < -28 ? MANE.light : x + y > 2 ? MANE.base : MANE.dark));
  for (const points of [[[18, -18], [24, -10], [22, 0]], [[26, -26], [32, -14], [30, 2]], [[20, -6], [24, 4]], [[34, -28], [38, -16], [36, -4]]]) sheet.line(points, MANE.deep);
  // Its head, mouth open to roar.
  sheet.poly([[34, -27], [44, -29], [50, -25], [57, -21], [57, -16], [48, -15], [50, -11], [55, -11], [53, -7], [44, -7], [37, -12]], (x, y) =>
    (y < -25 ? LION.tip : y < -17 ? LION.light : LION.base));
  sheet.poly([[34, -30], [39, -33], [42, -28], [38, -25]], LION.base);
  rect(sheet, 46, -14, 8, 2, MANE.deep);
  rect(sheet, 46, -24, 4, 2, LION_EYE);
  rect(sheet, 54, -22, 2, 2, LION.deep);
  // Toes.
  for (const x of [-40, 44]) rect(sheet, x, 28, 2, 2, LION.dark);
  sheet.flush(tools);
}

// ------------------------------------------------------------- water screw

/**
 * A water screw: how far it climbs from its foot, to the right and up, how
 * wide the screw is either side of its shaft, how far apart its turns are, and
 * how many frames a turn is drawn in.
 */
export const WATER_SCREW = { run: 214, rise: 214, radius: 18, pitch: 38, frames: 12 };
export const WATER_SCREW_BOUNDS = [-36, -250, 268, 30];
// Seconds a turn takes, and where along its shaft the posts that carry it stand.
const SCREW_TURN = 3.2;
const SCREW_POSTS = [0.44, 0.84];
/** How far below its foot the posts of a water screw can reach for the ground. */
export const SCREW_DEPTH = 80;
const TIMBER = { deep: "#3b2b22", dark: "#5a4030", base: "#7d5a3c", light: "#a27a4e", tip: "#c29b66" };
const BLADE = { dark: "#8a5a2c", base: "#c08640", light: "#e8b968" };
const LIFTED = { deep: "#2f6d85", base: "#5fa3b8", light: "#a8d6dd", foam: "#eef8f6" };
// The cistern at the top: how far past the end of the shaft it stands, and its box.
const CISTERN = { x: 8, y: -WATER_SCREW.rise + 14, width: 40, height: 26 };
const SHAFT_LENGTH = Math.hypot(WATER_SCREW.run, WATER_SCREW.rise);
const ALONG = [WATER_SCREW.run / SHAFT_LENGTH, -WATER_SCREW.rise / SHAFT_LENGTH];

/** Which frame of its turn a water screw is in at `time`; still at time 0, at its own angle (`phase` 0…1). */
export const waterScrewFrame = (time, phase = 0) =>
  Math.floor((((time > 0 ? time / SCREW_TURN : 0) + phase) % 1) * WATER_SCREW.frames);

/**
 * The screw in `frame` of its turn: a bronze blade winding up a shaft in an
 * open timber trough, the water it carries lying between its turns, and the
 * cistern at the top that it empties into.
 */
export function drawWaterScrew(tools, frame = 0) {
  const sheet = cellSheet();
  const { run, rise, radius, pitch, frames } = WATER_SCREW;
  const [ax, ay] = ALONG;
  // Every cell by how far along the shaft it is and how far to its lower side.
  for (let y = snap(-rise - radius - 8); y <= radius + 10; y += 2)
    for (let x = -radius - 6; x <= run + radius + 8; x += 2) {
      const along = (x + 1) * ax + (y + 1) * ay;
      const across = (y + 1) * ax - (x + 1) * ay;
      if (along < -6 || along > SHAFT_LENGTH || across < -radius || across > radius + 6) continue;
      if (across > radius * 0.3) {
        // The trough's near side, in two planks held by iron hoops.
        const hoop = (((along % 62) + 62) % 62) < 4;
        sheet.put(x, y, hoop ? TIMBER.deep : across < radius * 0.3 + 3 ? TIMBER.tip : Math.abs(across - radius * 0.75) < 1.2 ? TIMBER.dark : across > radius + 2 ? TIMBER.dark : along % 31 < 2 ? TIMBER.dark : TIMBER.base);
        continue;
      }
      // The blade's near half runs from one edge to the other in half a turn; the far half runs back.
      const bend = Math.asin(Math.max(-1, Math.min(1, across / radius))) / (Math.PI * 2);
      const turned = along / pitch - frame / frames;
      const near = (((turned - bend) % 1) + 1) % 1, behind = (((turned + bend + 0.5) % 1) + 1) % 1;
      if (near < 0.2) sheet.put(x, y, near < 0.06 ? BLADE.dark : near < 0.14 ? BLADE.base : BLADE.light);
      else if (Math.abs(across) < 3) sheet.put(x, y, across < 0 ? TIMBER.light : TIMBER.base);
      else if (across > 0) sheet.put(x, y, across < 3.5 ? LIFTED.light : LIFTED.base);
      else if (behind < 0.16) sheet.put(x, y, TIMBER.deep);
    }
  // A bearing at the foot, and the crank wheel that turns the shaft.
  oval(sheet, 0, 0, 7, 7, (u, v) => (u - v > 0.4 ? TIMBER.light : TIMBER.dark));
  // The stone cistern it empties into.
  rect(sheet, run + CISTERN.x, CISTERN.y, CISTERN.width, CISTERN.height, (x, y) =>
    (y < 4 ? "#ecd9a8" : x > CISTERN.width - 4 ? "#d8bd88" : x < 4 || y % 12 < 2 ? "#a98a5c" : "#c8a873"));
  rect(sheet, run + CISTERN.x + 4, CISTERN.y, CISTERN.width - 8, 2, LIFTED.light);
  sheet.flush(tools);
}

/** The water running over the top of the trough into its cistern, and the ripples at its foot. */
export function drawWaterScrewPour({ pixelRect }, time) {
  const { run, rise } = WATER_SCREW;
  const lip = -rise + 2;
  for (let column = 0; column < 5; column++)
    // Each thread of it leaves a little further out, so it starts to fall a little lower.
    for (let y = lip + column * 2; y < CISTERN.y; y += 2) {
      const foam = (y / 2 - Math.floor(time * 16) + column * 3) % 5 === 0;
      pixelRect(run + 6 + column * 2, y, 2, 2, foam ? LIFTED.foam : column % 2 ? LIFTED.base : LIFTED.light, 2);
    }
  const wobble = time > 0 ? snap(Math.sin(time * 4) * 2) : 0;
  pixelRect(run + CISTERN.x + 6 + wobble, CISTERN.y, 10, 2, LIFTED.foam, 2);
  pixelRect(-20 + wobble, 0, 12, 2, LIFTED.foam, 2);
  pixelRect(10 - wobble, 0, 10, 2, LIFTED.foam, 2);
}

/** The braced posts that carry the screw and its cistern, down to the ground under each (`groundOffset`), or to SCREW_DEPTH where it is deeper. */
export function drawWaterScrewPosts({ pixelRect }, groundOffset) {
  const { run, rise, radius } = WATER_SCREW;
  const post = (x, top) => {
    const foot = snap(Math.max(top, Math.min(SCREW_DEPTH, groundOffset(x))));
    pixelRect(x - 4, top, 8, foot - top, TIMBER.base, 2);
    pixelRect(x - 4, top, 2, foot - top, TIMBER.dark, 2);
    pixelRect(x + 2, top, 2, foot - top, TIMBER.light, 2);
  };
  for (const share of SCREW_POSTS) {
    const x = snap(run * share), top = snap(-rise * share + radius);
    post(x, top);
    // A brace down from the trough to the post, square to the shaft.
    for (let out = 0; out <= 16; out += 2) {
      pixelRect(x - 22 + out, top + 22 + out, 4, 2, TIMBER.light, 2);
      pixelRect(x - 22 + out, top + 24 + out, 4, 2, TIMBER.dark, 2);
    }
  }
  for (const x of [run + CISTERN.x + 6, run + CISTERN.x + CISTERN.width - 6]) post(x, CISTERN.y + CISTERN.height);
}

// ----------------------------------------------------------------- peacock

/** Bounds of a peacock in any pose: [left, top, right, bottom]. */
export const PEACOCK_BOUNDS = [-76, -76, 54, 0];
/** How many steps its tail opens in, from folded (0) to a full fan. */
export const PEACOCK_FAN = 4;
// It shows off to a rider this near, fully once they are half as far away.
const PEACOCK_REACH = { x: 260, y: 130 };
// Every so often it fans its tail for nobody in particular.
const PEACOCK_SPELL = 26, PEACOCK_SHOW = 6, PEACOCK_OPENING = 0.9;

/**
 * What a peacock is doing at `time`: "stand", "peck", or "fan-1" up to
 * "fan-4", with a "-shiver" now and then while its tail is fully open. The
 * closer the rider, whose offset from it is `riderDx`, `riderDy`, the wider it
 * opens.
 */
export function peacockPose(time, phase, riderDx = null, riderDy = null) {
  const into = (time + phase * PEACOCK_SPELL) % PEACOCK_SPELL;
  let open = 0;
  if (time > 0 && into < PEACOCK_SHOW) open = Math.min(1, into / PEACOCK_OPENING, (PEACOCK_SHOW - into) / PEACOCK_OPENING);
  if (Number.isFinite(riderDx) && Number.isFinite(riderDy) && Math.abs(Number(riderDy)) < PEACOCK_REACH.y)
    open = Math.max(open, Math.min(1, (PEACOCK_REACH.x - Math.abs(Number(riderDx))) / (PEACOCK_REACH.x / 2)));
  const step = Math.ceil(Math.max(0, open) * PEACOCK_FAN);
  if (step === PEACOCK_FAN) return Math.floor(time * 7) % 4 === 1 ? `fan-${step}-shiver` : `fan-${step}`;
  if (step) return `fan-${step}`;
  return time > 0 && into % 5 < 1.5 && into % 0.5 < 0.25 ? "peck" : "stand";
}

const PLUME = { deep: "#1f4a3c", dark: "#2f6a4c", base: "#4a8a55", light: "#7fae5e", gold: "#d9b04a", bronze: "#a8703a", blue: "#2f6fb5", ink: "#17284f" };
const BREAST = { deep: "#1d3f86", dark: "#2a57a8", base: "#3a74cc", light: "#62a3e6", glint: "#9fd0f0" };
const PEACOCK = { wing: "#b59a72", wingDark: "#8b7350", rust: "#a8562e", leg: "#a5896a", legDark: "#7a6248", bill: "#d9d0b4", white: "#fffdf4", ink: "#182321" };

/** One eye of the tail, its middle at x, y: blue and ink in a ring of gold. */
function plumeEye(sheet, x, y) {
  rect(sheet, x - 4, y - 2, 8, 6, PLUME.gold);
  rect(sheet, x - 2, y - 4, 4, 10, PLUME.gold);
  rect(sheet, x - 2, y - 2, 4, 6, PLUME.blue);
  rect(sheet, x - 2, y, 4, 2, PLUME.ink);
}

/** A peacock: "stand", "peck", or with its tail opening into a fan (see peacockPose). */
export function drawPeacock(tools, pose) {
  const sheet = cellSheet();
  const step = pose.startsWith("fan-") ? Number(pose[4]) : 0;
  if (step) {
    // The fan, feather by feather round its back, each ending in an eye.
    const half = (Math.PI * 0.56 * step) / PEACOCK_FAN, reach = 38 + step * 4, shiver = pose.endsWith("-shiver") ? 0.03 : 0;
    const from = [0, -20];
    const at = (turn, r) => [snap(from[0] + Math.sin(turn) * r), snap(from[1] - Math.cos(turn) * r)];
    for (let y = -76; y < -4; y += 2)
      for (let x = -56; x < 56; x += 2) {
        const dx = x + 1 - from[0], dy = y + 1 - from[1], r = Math.hypot(dx, dy), turn = Math.atan2(dx, -dy);
        if (r > reach || Math.abs(turn) > half) continue;
        const barb = Math.abs(((turn * 13 + r * 0.04) % 1 + 1) % 1);
        sheet.put(x, y, r > reach - 3 ? PLUME.light : r < 14 ? PLUME.bronze : barb < 0.3 ? PLUME.deep : barb < 0.62 ? PLUME.dark : dx > 0 ? PLUME.light : PLUME.base);
      }
    for (const [r, eyes, offset] of [[reach - 8, 1 + step * 2, 0], [reach - 22, step + 2, 0.5]])
      for (let i = 0; i < eyes; i++) {
        const turn = (((i + offset) / (eyes - 1 + offset * 2)) * 2 - 1) * (half - 0.1) + shiver * (i % 2 ? 1 : -1);
        const [x, y] = at(turn, r);
        plumeEye(sheet, x, y);
      }
  } else {
    // The train, trailing behind it just clear of the ground.
    sheet.poly([[-10, -30], [4, -26], [-2, -16], [-26, -8], [-58, -2], [-74, -2], [-72, -8], [-46, -18]], (x, y) =>
      ((x + y * 2) % 10 < 3 ? PLUME.dark : y < -22 - x * 0.1 ? PLUME.light : PLUME.base));
    for (const [x, y] of [[-66, -6], [-54, -8], [-46, -14], [-36, -12], [-30, -20], [-22, -14]]) plumeEye(sheet, x, y);
  }
  sheet.line([[-2, -14], [-4, -2]], PEACOCK.legDark);
  sheet.line([[6, -14], [6, -2]], PEACOCK.leg);
  rect(sheet, -4, -2, 6, 2, PEACOCK.legDark);
  rect(sheet, 6, -2, 6, 2, PEACOCK.leg);
  const plumage = (x, y) => (x > 9 && y < -20 ? BREAST.light : y > -15 ? BREAST.deep : x > 3 ? BREAST.base : BREAST.dark);
  sheet.poly([[-12, -26], [-4, -31], [8, -30], [15, -23], [12, -15], [4, -11], [-6, -13]], plumage);
  if (!step) {
    sheet.poly([[-16, -26], [-6, -30], [4, -26], [2, -19], [-8, -17]], (x, y) => ((x + y) % 6 < 2 ? PEACOCK.wingDark : PEACOCK.wing));
    sheet.poly([[-20, -23], [-8, -20], [-4, -17], [-16, -17]], PEACOCK.rust);
  }
  if (pose === "peck") {
    sheet.limb([[10, -24], [20, -24], [26, -16], [28, -8]], (across) => (across > 2 ? BREAST.light : BREAST.dark), 8, 4);
    rect(sheet, 26, -10, 6, 6, BREAST.base);
    sheet.put(30, -8, PEACOCK.ink);
    rect(sheet, 28, -4, 2, 4, PEACOCK.bill);
    sheet.line([[24, -12], [20, -16]], BREAST.deep);
  } else {
    sheet.limb([[8, -22], [12, -32], [10, -42], [12, -50]], (across, width) => (across === 0 ? BREAST.deep : across >= width - 2 ? BREAST.light : BREAST.base), 12, 6);
    rect(sheet, 8, -56, 10, 8, (x, y) => (y < 2 ? BREAST.light : BREAST.base));
    rect(sheet, 12, -54, 6, 4, PEACOCK.white);
    rect(sheet, 14, -54, 2, 2, PEACOCK.ink);
    rect(sheet, 18, -52, 6, 2, PEACOCK.bill);
    // The crest: a few bare shafts, each with a tip.
    for (const [x, y] of [[4, -64], [8, -66], [12, -66], [16, -64]]) {
      sheet.line([[x < 9 ? 10 : 12, -58], [x, y]], BREAST.dark);
      rect(sheet, x, y - 2, 2, 2, BREAST.glint);
    }
  }
  sheet.flush(tools);
}
