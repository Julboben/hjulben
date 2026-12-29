// @ts-check
// Windows to set into a building's wall: a town window under a transom, a
// window of two tall casements, a small attic window, a dormer, a window with
// its shutters folded open, a tall arched one, a round one and a shop window,
// which may have an awning. Each stands on its sill at y = 0, so a trail gives
// it the sill's height as its y. The glazed doors are here too rather than with
// the other doors in door-props.js, as their glass lights up like a window's.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right.
// Variant 0 is the glass by day, dark with the sky caught in it; variant 1 has
// lamplight behind it, and is drawn over the day sprite after dark in the
// windows windowLit picks.

import { cellSheet } from "./cell-sheet.js";
import { desertNoise } from "./desert-props.js";
import { DOORWAY_BOUNDS, DOUBLE_DOOR_PAINT, DOUBLE_DOORS_BOUNDS, drawDoorway, drawDoubleDoors } from "./door-props.js";
import { onRim, RIM } from "./drawing-tools.js";
import { FRAMES } from "./street-props.js";

const WHITE = { shade: "#a9aca4", base: "#d2d2c8", light: "#ecebe2" };
const GREEN = { deep: "#1f3a2e", shade: "#2b4c3b", base: "#386150", light: "#4e7d66" };
const WINE = { deep: "#3f1d1c", shade: "#5b2b28", base: "#7a3c36", light: "#a05c50" };
const NAVY = { deep: "#1d2b38", shade: "#2a3d4e", base: "#3a5468", light: "#5a7b90" };
const BLUE_GREY = { deep: "#2c3940", shade: "#3a4a52", base: "#4d6470", light: "#6b8793" };
const SLATE = { deep: "#2c3136", shade: "#3e454b", base: "#555e65", light: "#77828a" };
const COPPER = { deep: "#26594c", shade: "#377565", base: "#4f9682", light: "#7bbfa8" };
/** An awning's stripes: the colour takes turns with undyed cloth. */
const CLOTH = { shade: "#b9ae97", base: "#e0d6bf", light: "#f3ecda" };
const RED_CLOTH = { shade: "#7d2a26", base: "#ae3f37", light: "#c9584b" };
const GREEN_CLOTH = { shade: "#274a39", base: "#3c6c53", light: "#558a6c" };
const STONE = { shade: "#8d8a80", base: "#aeaa9e", light: "#cdc9bc" };
const BRASS = { base: "#d9953a", light: "#ffe39a" };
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

/**
 * A shop window: three big panes in a wooden front painted `paint`, over a
 * panelled riser and under a fascia. Its panes start at `top`.
 */
function drawShopfront(sheet, lit, paint, top = -58) {
  const half = 48;
  for (let y = -14; y < 0; y += 2)
    for (let x = -half; x < half; x += 2) {
      const inset = y > -12 && y < -2 && x > -half + 2 && x < half - 4 && (x + half) % 32 > 2;
      sheet.put(x, y, x >= half - 2 ? paint.light : inset ? paint.shade : paint.base);
    }
  frame(sheet, -half, top - 4, 2 * half, -8 - top, paint);
  for (const left of [-44, -14, 16]) pane(sheet, left, top, 28, -16 - top, lit);
  bar(sheet, -16, top, 2, -16 - top, paint);
  bar(sheet, 14, top, 2, -16 - top, paint);
}

/** The fascia over a shopfront, where its name would stand. */
function fascia(sheet, paint) {
  const half = 48;
  for (let y = -72; y < -62; y += 2)
    for (let x = -half - 2; x < half + 2; x += 2)
      sheet.put(x, y, y === -72 ? paint.light : y === -64 ? paint.deep : x >= half ? paint.light : paint.base);
}

function drawShopWindow(tools, lit = 0) {
  const sheet = cellSheet();
  drawShopfront(sheet, lit, GREEN);
  fascia(sheet, GREEN);
  sheet.flush(tools);
}

/** An awning: how far it reaches either side, from its top down to its hem, and how deep the valance and wide the stripes under it are. */
const AWNING = { half: 52, top: -62, hem: -44, valance: 6, stripe: 13 };

/**
 * A shopfront under a striped cloth awning. Variant 0 has it hanging still,
 * variant 1 is only the shop's lit front below it, and those from 2 have the
 * valance in each frame of its flutter (see parasolFrame).
 */
const shopAwning = (front, cloth) => (tools, variant = 0) => {
  const sheet = cellSheet();
  const { half, top, hem, valance, stripe } = AWNING;
  const flutter = variant < 2 ? null : (variant - 2) / FRAMES;
  if (variant === 1) {
    drawShopfront(sheet, 1, front, hem + valance + 2);
    sheet.flush(tools);
    return;
  }
  drawShopfront(sheet, 0, front);
  fascia(sheet, front);
  // The awning throws the top of the glass into shade.
  for (let y = hem; y < hem + valance + 6; y += 2) for (let x = -44; x < 44; x += 2) sheet.put(x, y, GLASS.deep);
  for (let y = top; y < hem + valance; y += 2) {
    // It spreads a little as it comes forward.
    const reach = y < hem ? half - 6 + snap(((y - top) / (hem - top)) * 6) : half;
    for (let x = -reach; x < reach; x += 2) {
      const across = ((x + 1) / reach) * half + half;
      const strip = Math.floor(across / stripe);
      const paint = strip % 2 ? CLOTH : cloth;
      if (y < hem) {
        sheet.put(x, y, y === top ? paint.light : y > hem - 4 ? paint.shade : (y - top) / (hem - top) < 0.4 ? paint.light : paint.base);
        continue;
      }
      const lift = flutter === null ? 0 : Math.sin((flutter + strip * 0.21) * Math.PI * 2) * 1.6;
      const scallop = Math.sin(((across % stripe) / stripe) * Math.PI) * valance;
      if (y - hem < Math.max(2, scallop + lift)) sheet.put(x, y, y === hem ? paint.shade : paint.base);
    }
  }
  sheet.flush(tools);
};

/** A house door with four panes over two panels, in a timber doorway up a step. Lit, only its glass is drawn. */
function drawGlazedDoor(tools, lit = 0) {
  const rect = onRim(tools);
  const glass = cellSheet();
  for (const x of [-10, 2])
    for (const y of [-52, -40]) pane(glass, x, y - RIM, 8, 10, lit);
  if (!lit) {
    drawDoorway(rect);
    const { shade, base, light } = BLUE_GREY;
    rect(-14, -56, 28, 52, base);
    rect(-14, -56, 28, 2, shade);
    rect(-14, -56, 2, 52, shade);
    rect(12, -56, 2, 52, light);
    // The bars between the panes.
    rect(-2, -52, 4, 22, light);
    rect(-10, -42, 20, 2, light);
    for (const x of [-10, 2]) {
      rect(x, -22, 8, 14, shade);
      rect(x + 2, -20, 4, 12, base);
      rect(x + 6, -20, 2, 12, light);
      rect(x + 2, -8, 6, 2, light);
    }
    rect(8, -26, 4, 2, BRASS.light);
    rect(10, -24, 2, 2, BRASS.base);
  }
  glass.flush(tools);
}

/** A pair of green boarded doors with six panes in the top of each. Lit, only their glass is drawn. */
function drawGlazedDoubleDoors(tools, lit = 0) {
  const sheet = cellSheet();
  if (!lit) drawDoubleDoors(onRim(tools), DOUBLE_DOOR_PAINT.green, -34);
  for (const left of [-46, 8]) {
    if (!lit) {
      bar(sheet, left, -70 - RIM, 38, 30, WHITE);
      bar(sheet, left, -40 - RIM, 38, 2, { base: WHITE.shade, light: WHITE.base });
    }
    for (const column of [2, 14, 26]) {
      pane(sheet, left + column, -68 - RIM, 10, 12, lit);
      pane(sheet, left + column, -54 - RIM, 10, 14, lit);
    }
  }
  sheet.flush(tools);
}

/**
 * A dormer to stand on a sloping roof: a small window in a white front under
 * its own little gable of slate or copper. Lit, only its window is drawn.
 */
const dormer = (roof) => (tools, lit = 0) => {
  const sheet = cellSheet();
  const half = 16, eaves = -34, peak = -48;
  if (!lit) {
    for (let y = eaves; y < 0; y += 2)
      for (let x = -half; x < half; x += 2) sheet.put(x, y, x >= half - 2 ? WHITE.light : x < -half + 2 ? WHITE.shade : WHITE.base);
    // The gable's face, then its roof in two slopes that meet at the peak.
    for (let x = -half - 4; x < half + 4; x += 2) {
      const line = snap(peak + ((Math.abs(x + 1) - 1) / (half + 3)) * (eaves + 4 - peak));
      for (let y = line; y < eaves; y += 2) if (Math.abs(x + 1) < half) sheet.put(x, y, WHITE.shade);
      sheet.put(x, line - 2, x > 0 ? roof.light : roof.base);
      sheet.put(x, line, x > 0 ? roof.base : roof.shade);
      sheet.put(x, line + 2, roof.deep);
    }
    for (let x = -half - 2; x < half + 2; x += 2) {
      sheet.put(x, 0, roof.base);
      sheet.put(x, 2, roof.shade);
    }
  }
  frame(sheet, -12, -32, 24, 30, WHITE);
  pane(sheet, -8, -28, 6, 22, lit);
  pane(sheet, 2, -28, 6, 22, lit);
  bar(sheet, -2, -28, 4, 22, WHITE);
  sheet.flush(tools);
};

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
  "shop-awning": { bounds: [-52, -72, 52, 0], draw: shopAwning(NAVY, RED_CLOTH), light: [0, -26] },
  "shop-awning-green": { bounds: [-52, -72, 52, 0], draw: shopAwning(WINE, GREEN_CLOTH), light: [0, -26] },
  "door-glazed": { bounds: DOORWAY_BOUNDS, draw: drawGlazedDoor, light: [0, -42 - RIM] },
  "double-doors-green": { bounds: DOUBLE_DOORS_BOUNDS, draw: drawGlazedDoubleDoors, light: [26, -54 - RIM] },
  dormer: { bounds: [-20, -50, 20, 4], draw: dormer(SLATE), light: [0, -17] },
  "dormer-copper": { bounds: [-20, -50, 20, 4], draw: dormer(COPPER), light: [0, -17] },
};

/** The windows under an awning, whose sprite has a variant for each frame of its flutter. */
export const SHOP_AWNINGS = new Set(["shop-awning", "shop-awning-green"]);
