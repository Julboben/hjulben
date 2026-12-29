// @ts-check
// A lighthouse for a harbour, a breakwater or a headland: a tower banded in red
// and white on a stone foot, with a glazed lantern under a copper dome on top.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right. It is
// a cached sprite, with a second one of what shines after dark; the beams that
// turn round it then are drawn live.

import { cellSheet, rect } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";
import { snap } from "./drawing-tools.js";

// Paint and stone run from the shaded left of the tower round to its right.
const WHITE = ["#8f938c", "#b3b6ae", "#d6d6cc", "#ecebe2", "#dcdcd2"];
const RED = ["#6b2420", "#8a2f29", "#a8413a", "#c05448", "#ae473e"];
const STONE = { deep: "#6f6d65", dark: "#8d8a80", base: "#aeaa9e", light: "#cdc9bc" };
const COPPER = { deep: "#1f3a2e", dark: "#2b4c3b", base: "#386150", light: "#4e7d66", tip: "#79a68d" };
const IRON = { base: "#2a3633", light: "#51625c" };
const DOOR = { dark: "#2b4c3b", base: "#44705b", light: "#5a8a72", hinge: "#333b3e" };
const PANE = { dark: "#3f5d68", shade: "#557a85", base: "#6f949c", light: "#86aeb6", glint: "#d9eeec" };
const LENS = { dark: "#5b7f80", base: "#a9c4c0", light: "#e4f3ee", ring: "#8f6426", ringLight: "#d9953a" };
const LIT = { core: "#ffffff", near: "#fff3be", base: "#ffe39a", edge: "#f2c66e" };

/** Where the tower ends and its gallery begins, and where it meets its stone foot. */
const TOWER = { top: -200, bottom: -10 };
/** How deep each band of paint is. */
const BAND = 38;
/** How far the stone foot reaches into the ground, so it stands on a slope. */
const FOOT_DEPTH = 16;
/** The sills of the windows, one on each floor above the door. */
const SILLS = [-104, -160];

export const LIGHTHOUSE_BOUNDS = [-48, -304, 48, FOOT_DEPTH];
/** The middle of the lens, where the light comes from. */
export const LIGHTHOUSE_LAMP = { x: 0, y: -242 };

/** The shade of paint `across` the round tower, 0 at its left edge and 1 at its right. */
const towerShade = (across) => (across < 0.1 ? 0 : across < 0.32 ? 1 : across < 0.68 ? 2 : across < 0.92 ? 3 : 4);

/** The tower: bands of paint, worn enough for a few courses of stone to show, on its stone foot. */
function paintTower(sheet) {
  for (let y = TOWER.top; y < TOWER.bottom; y += 2) {
    const down = y - TOWER.top;
    const half = snap(28 + (14 * down) / (TOWER.bottom - TOWER.top));
    const paint = Math.floor(down / BAND) % 2 ? RED : WHITE;
    const course = Math.floor(down / 10);
    for (let x = -half; x < half; x += 2) {
      const stone = Math.floor((x + course * 6) / 12) * 12;
      const worn = down % 10 === 8 && desertNoise(stone, course * 10 + 7) < 0.3;
      sheet.put(x, y, paint[Math.max(0, towerShade((x + 1 + half) / (2 * half)) - (worn ? 1 : 0))]);
    }
  }
  rect(sheet, -48, TOWER.bottom, 96, 2, STONE.light);
  rect(sheet, -48, TOWER.bottom + 2, 96, FOOT_DEPTH - TOWER.bottom - 2, (x) => (x < 12 ? STONE.deep : x < 78 ? STONE.dark : STONE.base));
}

/** The green door under its stone arch, with a step in front. */
function paintDoor(sheet) {
  for (const [y, height, half] of [[-66, 4, 10], [-62, 4, 14], [-58, 50, 18]])
    rect(sheet, -half, y, half * 2, height, (x) => (x - half > 12 ? STONE.light : STONE.base));
  for (const [y, height, half] of [[-60, 4, 8], [-56, 48, 12]])
    rect(sheet, -half, y, half * 2, height, (x) => {
      const board = (x - half + 12) % 8;
      return board === 0 ? DOOR.dark : board === 6 ? DOOR.light : DOOR.base;
    });
  for (const y of [-50, -22]) rect(sheet, -12, y, 18, 2, DOOR.hinge);
  rect(sheet, 6, -36, 2, 4, LIT.base);
  rect(sheet, -22, -12, 44, 2, STONE.light);
  rect(sheet, -22, -10, 44, 2, STONE.dark);
}

/** A window's four panes over its sill at `y`, with lamplight behind them when `lit`. */
function paintPanes(sheet, y, lit) {
  rect(sheet, -6, y - 20, 12, 18, (x, down) => {
    if (x === 6 || down === 8) return WHITE[2];
    return lit ? LIT.base : down < 6 ? PANE.light : PANE.dark;
  });
}

/** The glass round the top of the tower and the lens inside it, ringed with brass, alight when `lit`. */
function paintGlass(sheet, lit) {
  const { x: middle, y: centre } = LIGHTHOUSE_LAMP;
  rect(sheet, middle - 20, centre - 20, 40, 36, (x, down) => {
    const out = Math.abs(x - 19);
    if (lit) return out < 8 ? LIT.near : out < 14 ? LIT.base : LIT.edge;
    if (down < 4) return PANE.shade;
    return x + down === 40 || x + down === 42 ? PANE.glint : x < 20 ? PANE.base : PANE.light;
  });
  [4, 6, 8, 8, 10, 10, 10, 10, 10, 10, 8, 8, 6, 6, 4].forEach((half, row) => {
    const ring = row % 3 === 2;
    rect(sheet, middle - half, centre - 14 + row * 2, half * 2, 2, (x) => {
      const across = x / (2 * half);
      if (lit) return ring ? LIT.base : LIT.core;
      if (ring) return across > 0.7 ? LENS.ringLight : LENS.ring;
      return across < 0.25 ? LENS.dark : across >= 0.6 && across < 0.8 ? LENS.light : LENS.base;
    });
  });
  // The bars between the panes.
  rect(sheet, -22, -262, 2, 36, COPPER.deep);
  rect(sheet, 20, -262, 2, 36, COPPER.light);
  for (const x of [-8, 6]) rect(sheet, x, -262, 2, 36, COPPER.dark);
  rect(sheet, -20, -246, 40, 2, COPPER.dark);
}

/** The white wall under the glass, the gallery's floor on its corbel, and the dome with its vent and rod. */
function paintLantern(sheet) {
  rect(sheet, -22, -228, 44, 20, (x, down) => (down === 0 ? WHITE[3] : x < 4 ? WHITE[0] : x < 12 ? WHITE[1] : x < 34 ? WHITE[2] : WHITE[3]));
  rect(sheet, -46, -208, 92, 2, STONE.light);
  rect(sheet, -46, -206, 92, 2, STONE.base);
  rect(sheet, -40, -204, 80, 2, STONE.dark);
  rect(sheet, -34, -202, 68, 2, STONE.deep);
  for (let y = -286; y < -266; y += 2) {
    const half = snap(Math.sqrt(1 - ((y + 266) / 22) ** 2) * 24);
    rect(sheet, -half, y, half * 2, 2, (x) => {
      const across = x / (2 * half);
      // The seams between the sheets of copper draw together towards the top.
      if (Math.abs(Math.abs(x - half + 1) - half * 0.42) < 1.2 || across < 0.2) return COPPER.deep;
      return across < 0.45 ? COPPER.dark : across < 0.75 ? COPPER.base : across < 0.9 ? COPPER.light : COPPER.tip;
    });
  }
  rect(sheet, -28, -266, 56, 2, (x) => (x > 28 ? COPPER.tip : COPPER.light));
  rect(sheet, -28, -264, 56, 2, COPPER.dark);
  rect(sheet, -24, -262, 48, 2, COPPER.deep);
  rect(sheet, -6, -292, 12, 6, (x) => (x < 4 ? COPPER.dark : x < 8 ? COPPER.base : COPPER.tip));
  rect(sheet, -4, -294, 8, 2, COPPER.light);
  rect(sheet, -2, -304, 4, 10, (x) => (x === 0 ? IRON.base : IRON.light));
}

/** The iron railing round the front of the gallery. */
function paintGalleryRailing(sheet) {
  rect(sheet, -44, -236, 88, 2, IRON.light);
  rect(sheet, -44, -234, 88, 2, IRON.base);
  rect(sheet, -44, -214, 88, 2, IRON.base);
  for (const x of [-36, -28, -20, -12, -4, 4, 12, 20, 28]) rect(sheet, x, -232, 2, 18, IRON.base);
  for (const x of [-16, 14]) rect(sheet, x, -236, 2, 28, IRON.base);
  for (const x of [-46, 42]) {
    rect(sheet, x, -240, 4, 2, IRON.light);
    rect(sheet, x, -238, 4, 30, (across) => (across === 0 ? IRON.base : IRON.light));
  }
}

/** The lighthouse, about 300 tall; `lit` draws only what shines after dark, and what stands in front of it. */
export function drawLighthouse(tools, lit = 0) {
  const sheet = cellSheet();
  if (!lit) {
    paintTower(sheet);
    paintDoor(sheet);
    for (const y of SILLS) {
      rect(sheet, -10, y - 24, 20, 24, (x) => (x > 16 ? WHITE[3] : STONE.base));
      rect(sheet, -12, y, 24, 2, STONE.light);
      rect(sheet, -12, y + 2, 24, 2, STONE.deep);
    }
  }
  for (const y of SILLS) paintPanes(sheet, y, lit);
  paintGlass(sheet, lit);
  if (!lit) paintLantern(sheet);
  paintGalleryRailing(sheet);
  sheet.flush(tools);
}

/** The light: how far its two beams reach, how fast they widen, how far apart their steps are, and how long a turn takes. */
export const LIGHTHOUSE_BEAM = { length: 420, spread: 0.075, step: 4, turn: 12 };
/** The colours of the beams, and of the lamp as one sweeps over the viewer. */
export const LIGHTHOUSE_LIGHT = { beam: "#fff3be", flash: "#fff8dc" };
/** The rings of the lamp's flash, each [radius, alpha], brighter towards the middle. */
export const LIGHTHOUSE_FLASH = [[96, 0.05], [80, 0.06], [66, 0.07], [52, 0.09], [40, 0.12], [30, 0.18], [20, 0.3], [12, 0.5]];

/**
 * The lighthouse's two beams at `time`, back to back and turning round the
 * tower, as strips of light { x, y, width, height, alpha } from the lamp. Seen
 * from the side, a beam shortens as it turns towards the viewer or away, and
 * the one coming nearer is wider and brighter. `flash`, 0 to 1, is how
 * squarely one points at the viewer. At time 0 both reach out to the sides.
 */
export function lighthouseBeams(time) {
  const { length, spread, step, turn } = LIGHTHOUSE_BEAM;
  const angle = (time / turn) * 2 * Math.PI;
  const strips = [];
  for (const facing of [1, -1]) {
    const sideways = Math.cos(angle) * facing;
    const nearer = Math.sin(angle) * facing;
    const side = Math.sign(sideways);
    const reach = Math.abs(sideways) * length;
    const strength = 0.62 * (1 + 0.5 * nearer);
    // The far beam comes out from behind the lantern, the near one from its lens.
    for (let out = nearer < 0 ? 24 : 8; out < reach; out += step) {
      const along = out / reach;
      const half = 6 + along * length * spread * (1 + 0.5 * nearer);
      const fade = (1 - along) ** 1.3;
      for (const [share, light] of [[1, 0.35], [0.7, 0.3], [0.4, 0.35]]) {
        const tall = Math.max(2, snap(half * share));
        strips.push({
          x: LIGHTHOUSE_LAMP.x + (side > 0 ? out : -out - step),
          y: LIGHTHOUSE_LAMP.y - tall,
          width: step,
          height: tall * 2,
          alpha: strength * light * fade,
        });
      }
    }
  }
  return { strips, flash: Math.abs(Math.sin(angle)) ** 12 };
}
