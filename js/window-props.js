// @ts-check
// Windows to set into a building's wall: a town window under a transom, a
// window of two tall casements, a small attic or dormer window, a window with
// its shutters folded open, a tall arched one, a round one and a shop window.
// Each stands on its sill at y = 0, so a trail gives it the sill's height as
// its y.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right.
// Variant 0 is the glass by day, dark with the sky caught in it; variant 1 has
// lamplight behind it, and is drawn over the day sprite after dark in the
// windows windowLit picks.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";

const WHITE = { shade: "#a9aca4", base: "#d2d2c8", light: "#ecebe2" };
const GREEN = { deep: "#1f3a2e", shade: "#2b4c3b", base: "#386150", light: "#4e7d66" };
const STONE = { shade: "#8d8a80", base: "#aeaa9e", light: "#cdc9bc" };
const REVEAL = "#2a2a2a";
const GLASS = { deep: "#2f4750", dark: "#3f5d68", base: "#557a85", sky: "#86aeb6", glint: "#d9eeec" };
const LAMP = { deep: "#d99a4a", base: "#f2c66e", light: "#ffe39a", core: "#fff3be" };
const CURTAIN = { shade: "#b98a5a", base: "#d8b27a" };

const snap = (value) => Math.round(value / 2) * 2;

/**
 * Glass in a pane from (left, top), `width` by `height`, wherever `inside`
 * allows: by day the sky caught at its top over a darker room, with a short
 * glint, or lit from within, brightest a little below the middle where the
 * lamp stands.
 */
function pane(sheet, left, top, width, height, lit, inside = (x, y) => true) {
  for (let y = top; y < top + height; y += 2)
    for (let x = left; x < left + width; x += 2) {
      if (!inside(x + 1, y + 1)) continue;
      const down = (y - top) / height;
      const rim = x - left < 2 || y - top < 2;
      let color;
      if (lit) {
        color = rim ? LAMP.deep : down > 0.7 ? LAMP.base : LAMP.light;
        if (!rim && down > 0.45 && down < 0.75 && left + width - x > 4) color = LAMP.core;
      } else {
        color = rim ? GLASS.deep : down < 0.22 ? GLASS.sky : down < 0.4 ? GLASS.base : down < 0.75 ? GLASS.dark : GLASS.deep;
        const slant = x - left + (y - top);
        if (!rim && down < 0.5 && slant >= width - 2 && slant < width) color = GLASS.glint;
      }
      sheet.put(x, y, color);
    }
}

/** A painted frame `thick` wide round (left, top, width, height), lit on its right. */
function frame(sheet, left, top, width, height, paint, thick = 4) {
  for (let y = top; y < top + height; y += 2)
    for (let x = left; x < left + width; x += 2) {
      if (x >= left + thick && x < left + width - thick && y >= top + thick && y < top + height - thick) continue;
      sheet.put(x, y, x >= left + width - 2 ? paint.light : x < left + 2 || y >= top + height - 2 ? paint.shade : paint.base);
    }
}

/** A glazing bar from (x, y), `width` by `height`, lit on its right if it is wide enough. */
function bar(sheet, x, y, width, height, paint) {
  for (let v = y; v < y + height; v += 2)
    for (let u = x; u < x + width; u += 2) sheet.put(u, v, u >= x + width - 2 && width > 2 ? paint.light : paint.base);
}

/** A stone sill under a window `half` wide, its top at y = 0. */
function sill(sheet, half) {
  for (let x = -half - 2; x < half + 2; x += 2) {
    sheet.put(x, 0, x >= half ? STONE.light : STONE.base);
    sheet.put(x, 2, x >= half ? STONE.base : STONE.shade);
  }
}

/** Curtains drawn back to either side of a lit casement, gathered lower down. */
function curtains(sheet, left, top, width, height) {
  for (let y = top; y < top + height; y += 2) {
    const reach = 2 + Math.floor(((y - top) / height) * 2) * 2;
    for (let x = 0; x < reach; x += 2) {
      sheet.put(left + x, y, x === 0 ? CURTAIN.shade : CURTAIN.base);
      sheet.put(left + width - 2 - x, y, x === 0 ? CURTAIN.base : CURTAIN.shade);
    }
  }
}

/**
 * Two casements side by side, 28 wide and 44 tall in their frame, crossed by
 * bars at each of `rows`. Where they meet, their two stiles make a bar 4 wide
 * down the middle, so the panes either side are the same width.
 */
function drawTownGlazing(sheet, lit, rows) {
  frame(sheet, -14, -44, 28, 44, WHITE);
  pane(sheet, -10, -40, 8, 36, lit);
  pane(sheet, 2, -40, 8, 36, lit);
  if (lit) curtains(sheet, -10, -26, 20, 22);
  bar(sheet, -2, -40, 4, 36, WHITE);
  for (const row of rows) bar(sheet, -10, row, 20, 2, WHITE);
}

/** A town window: two casements under a transom, on a stone sill. */
function drawWindow(tools, lit = 0) {
  const sheet = cellSheet();
  sill(sheet, 16);
  drawTownGlazing(sheet, lit, [-28]);
  sheet.flush(tools);
}

/** Two tall casements, each three panes high, on a stone sill. */
function drawCasementWindow(tools, lit = 0) {
  const sheet = cellSheet();
  sill(sheet, 16);
  drawTownGlazing(sheet, lit, [-28, -16]);
  sheet.flush(tools);
}

/** A town window with its green shutters folded open against the wall. */
function drawShutteredWindow(tools, lit = 0) {
  const sheet = cellSheet();
  for (const left of [-28, 14])
    for (let y = -44; y < 0; y += 2)
      for (let x = left; x < left + 14; x += 2) {
        const edge = x === left || x === left + 12 || y === -44 || y === -2;
        const color = edge ? (left > 0 && x === left + 12 ? GREEN.light : GREEN.base) : (y + 44) % 4 === 2 ? GREEN.deep : GREEN.shade;
        sheet.put(x, y, color);
      }
  sill(sheet, 16);
  drawTownGlazing(sheet, lit, [-28, -16]);
  sheet.flush(tools);
}

/** A small attic or dormer window, two panes side by side. */
function drawSmallWindow(tools, lit = 0) {
  const sheet = cellSheet();
  sill(sheet, 14);
  frame(sheet, -12, -30, 24, 30, WHITE);
  pane(sheet, -8, -26, 6, 22, lit);
  pane(sheet, 2, -26, 6, 22, lit);
  bar(sheet, -2, -26, 4, 22, WHITE);
  sheet.flush(tools);
}

/** A tall window with a round top, in a stone surround under a keystone: a fanlight over two casements. */
function drawArchedWindow(tools, lit = 0) {
  const sheet = cellSheet();
  const half = 16, spring = -48, top = -64;
  const inArch = (radius) => (x, y) => y >= spring || Math.hypot(x, y - spring) <= radius;
  for (let y = top - 4; y < 0; y += 2)
    for (let x = -half - 4; x < half + 4; x += 2) {
      if (!inArch(half + 4)(x + 1, y + 1)) continue;
      if (!inArch(half)(x + 1, y + 1) || x < -half || x >= half) sheet.put(x, y, x >= half ? STONE.light : x < -half ? STONE.shade : STONE.base);
      else sheet.put(x, y, x >= half - 2 ? WHITE.light : x < -half + 2 ? WHITE.shade : WHITE.base);
    }
  const glass = inArch(half - 4);
  pane(sheet, -half + 4, top + 4, 2 * half - 8, -top - 8, lit, (x, y) => glass(x, y) && x > -half + 4 && x < half - 4);
  for (let y = top - 6; y < top + 2; y += 2) for (let x = -4; x < 4; x += 2) sheet.put(x, y, x >= 2 ? STONE.light : STONE.base);
  // The fanlight's bars, spreading from the middle of the springing line,
  // the same on either side.
  for (let r = 0; r < half - 4; r += 2) {
    const x = snap(Math.sin(0.8) * r), y = snap(spring - Math.cos(0.8) * r);
    sheet.put(x, y, WHITE.base);
    sheet.put(-x - 2, y, WHITE.base);
  }
  bar(sheet, -half + 4, spring, 2 * half - 8, 2, WHITE);
  bar(sheet, -2, top + 4, 4, -top - 8, WHITE);
  bar(sheet, -half + 4, -26, 2 * half - 8, 2, WHITE);
  sill(sheet, half + 2);
  sheet.flush(tools);
}

/** A round window in a ring of stone, crossed by its bars. */
function drawRoundWindow(tools, lit = 0) {
  const sheet = cellSheet();
  // Round the middle of the cell at (0, cy), so its bars cross in the middle.
  const radius = 14, cy = -16;
  for (let y = cy - radius - 2; y < cy + radius + 2; y += 2)
    for (let x = -radius - 2; x < radius + 2; x += 2) {
      const distance = Math.hypot(x, y - cy);
      const lean = x - (y - cy);
      if (distance > radius + 1) continue;
      if (distance > radius - 2) sheet.put(x, y, lean > radius * 0.6 ? STONE.light : lean < -radius * 0.6 ? STONE.shade : STONE.base);
      else if (distance > radius - 4) sheet.put(x, y, x > 4 ? WHITE.light : WHITE.base);
    }
  pane(sheet, -radius + 4, cy - radius + 4, 2 * radius - 6, 2 * radius - 6, lit, (x, y) => Math.hypot(x - 1, y - 1 - cy) < radius - 4);
  bar(sheet, 0, cy - radius + 4, 2, 2 * radius - 6, WHITE);
  bar(sheet, -radius + 4, cy, 2 * radius - 6, 2, WHITE);
  sheet.flush(tools);
}

/** A shop window: three big panes in a painted wooden front, over a panelled riser and under a fascia. */
function drawShopWindow(tools, lit = 0) {
  const sheet = cellSheet();
  const half = 48;
  for (let y = -14; y < 0; y += 2)
    for (let x = -half; x < half; x += 2) {
      const inset = y > -12 && y < -2 && x > -half + 2 && x < half - 4 && (x + half) % 32 > 2;
      sheet.put(x, y, x >= half - 2 ? GREEN.light : inset ? GREEN.shade : GREEN.base);
    }
  frame(sheet, -half, -62, 2 * half, 50, GREEN);
  for (const left of [-44, -14, 16]) pane(sheet, left, -58, 28, 42, lit);
  bar(sheet, -16, -58, 2, 42, GREEN);
  bar(sheet, 14, -58, 2, 42, GREEN);
  for (let y = -72; y < -62; y += 2)
    for (let x = -half - 2; x < half + 2; x += 2)
      sheet.put(x, y, y === -72 ? GREEN.light : y === -64 ? GREEN.deep : x >= half ? GREEN.light : GREEN.base);
  sheet.flush(tools);
}

/** Whether the window at (x, y) has a lamp lit behind it after dark: about half do, a different few on every floor. */
export const windowLit = (x, y) => desertNoise(snap(x), snap(y) + 83) < 0.55;

/**
 * Each window's art, as for the other sprites in prop-sprites.js, its variant
 * being whether it is lit, and `light`, the middle of its glass, where its
 * lamplight glows from.
 * @type {Record<string, { bounds: number[], draw: (tools: any, lit?: number) => void, light: [number, number] }>}
 */
export const WINDOWS = {
  window: { bounds: [-18, -44, 18, 4], draw: drawWindow, light: [0, -22] },
  "window-casement": { bounds: [-18, -44, 18, 4], draw: drawCasementWindow, light: [0, -22] },
  "window-shutters": { bounds: [-28, -44, 28, 4], draw: drawShutteredWindow, light: [0, -22] },
  "window-small": { bounds: [-16, -30, 16, 4], draw: drawSmallWindow, light: [0, -15] },
  "window-arched": { bounds: [-20, -70, 20, 4], draw: drawArchedWindow, light: [0, -34] },
  "window-round": { bounds: [-16, -32, 18, 2], draw: drawRoundWindow, light: [0, -16] },
  "shop-window": { bounds: [-50, -72, 50, 0], draw: drawShopWindow, light: [0, -38] },
};
