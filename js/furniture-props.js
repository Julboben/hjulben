// @ts-check
// Furniture for a house, a hut or what is left of one: a kitchen chair, a
// table, a made-up bed, a wing chair, a dresser with plates on its shelves, a
// Bornholm clock and a painting for the wall.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right. Each
// is a cached sprite that stands on y = 0, except for the painting, which hangs
// with the bottom of its frame there. None of them moves.

import { cellSheet, oval, rect } from "./cell-sheet.js";
import { onRim, RIM } from "./drawing-tools.js";

const WOOD = { deep: "#4c3323", dark: "#664730", base: "#86603f", plank: "#a17850", light: "#b98f63", tip: "#d0aa7c" };
const STRAW = { dark: "#a8874e", base: "#c9a765", light: "#e2c788" };
const LINEN = { dark: "#c2bda9", base: "#e3dcc6", light: "#f7f1df" };
const QUILT = { deep: "#7d2620", dark: "#9c362c", base: "#b94a3c", light: "#d46a55" };
const MOSS = { deep: "#2f4a3c", dark: "#3d5f4c", base: "#507a61", light: "#6b9577", tip: "#8bb08f" };
const PAINT = { deep: "#2f4f5a", dark: "#3f6672", base: "#527f89", light: "#74a0a5", tip: "#9bc0bf" };
const CHINA = { shade: "#b9c3c4", base: "#e6ebe4", light: "#ffffff", blue: "#4f76a3" };
const BRASS = { dark: "#9a7434", base: "#c99a48", light: "#ecc878" };
const INK = "#3a3430";

/** A colour across a board `width` wide: shaded on its left, lit on its right. */
const board = (shades, width) => (across) => (across === 0 ? shades.dark : across >= width - 2 ? shades.light : shades.base);

/** Draws shapes onto a sheet of cells that stands on top of the ground's rim. */
const standing = (shapes) => (tools) => {
  const sheet = cellSheet();
  shapes(sheet);
  sheet.flush({ pixelRect: onRim(tools) });
};

/** A kitchen chair seen from its side, 34 tall, facing right: a ladder back and a woven seat. */
function paintChair(sheet) {
  // The legs on the far side, in the shade under the seat.
  rect(sheet, -4, -14, 2, 14 + RIM, WOOD.deep);
  rect(sheet, 4, -14, 2, 14 + RIM, WOOD.deep);
  // The back leans a little, and runs on down as the rear leg.
  for (const [x, y, height] of [[-10, -34, 12], [-8, -24, 24 + RIM]]) rect(sheet, x, y, 4, height, (across) => (across === 0 ? WOOD.base : WOOD.light));
  rect(sheet, -10, -36, 4, 2, WOOD.tip);
  rect(sheet, -6, -32, 2, 4, WOOD.dark);
  rect(sheet, -4, -24, 2, 4, WOOD.dark);
  rect(sheet, 8, -14, 4, 14 + RIM, (across) => (across === 0 ? WOOD.base : WOOD.light));
  rect(sheet, -4, -6, 12, 2, WOOD.plank);
  rect(sheet, -8, -18, 20, 2, (across) => (across % 4 ? STRAW.light : STRAW.base));
  rect(sheet, -8, -16, 20, 2, (across) => (across % 4 ? STRAW.base : STRAW.dark));
  rect(sheet, -4, -14, 12, 2, WOOD.dark);
}

/** A kitchen table, 64 wide and 26 tall, with a drawer. */
function paintTable(sheet) {
  for (const x of [-22, 18]) rect(sheet, x, -16, 4, 14 + RIM, WOOD.deep);
  rect(sheet, -26, -20, 52, 6, (across, down) => (down === 4 ? WOOD.dark : WOOD.base));
  rect(sheet, -8, -20, 16, 6, (across, down) => (across === 0 || down === 4 ? WOOD.dark : WOOD.plank));
  rect(sheet, -2, -18, 4, 2, BRASS.base);
  for (const x of [-28, 22]) rect(sheet, x, -20, 6, 20 + RIM, board(WOOD, 6));
  rect(sheet, -32, -26, 64, 2, (across) => (across % 22 === 8 ? WOOD.light : WOOD.tip));
  rect(sheet, -32, -24, 64, 2, (across) => (across === 62 ? WOOD.light : WOOD.plank));
  rect(sheet, -32, -22, 64, 2, WOOD.dark);
}

/** A bed 76 long, its head on the left and 38 tall, made up with a checked quilt. */
function paintBed(sheet) {
  rect(sheet, -32, -12, 64, 6, (across, down) => (down === 0 ? WOOD.light : down === 4 ? WOOD.dark : WOOD.base));
  rect(sheet, -32, -20, 64, 8, (across, down) => (down === 0 ? LINEN.light : down === 6 ? LINEN.dark : LINEN.base));
  // The pillow, plumped up against the head.
  rect(sheet, -28, -28, 12, 2, LINEN.light);
  rect(sheet, -30, -26, 16, 6, (across, down) => (down === 4 || across === 0 ? LINEN.dark : down === 0 ? LINEN.light : LINEN.base));
  // The quilt: folded back at the top, checked, and hanging over the side.
  const quilt = (across, down) => {
    const check = (Math.floor(across / 6) + Math.floor(down / 6)) % 2;
    if (down === 0) return check ? QUILT.light : LINEN.base;
    if (across === 0) return QUILT.deep;
    return check ? QUILT.base : QUILT.dark;
  };
  rect(sheet, -10, -24, 42, 16, quilt);
  rect(sheet, -14, -24, 6, 14, (across, down) => (down === 0 ? LINEN.light : across === 0 ? LINEN.dark : LINEN.base));
  for (let x = -10; x < 32; x += 2) if (x % 12 === 2) sheet.put(x, -8, QUILT.deep);
  for (const [x, top] of [[-38, -36], [32, -28]]) {
    rect(sheet, x, top, 6, -top + RIM, board(WOOD, 6));
    rect(sheet, x, top - 2, 6, 2, WOOD.tip);
  }
}

/** A wing chair seen from the front, 38 wide and 42 tall, in green wool on turned feet. */
function paintWingChair(sheet) {
  for (const x of [-14, 10]) rect(sheet, x, -6, 4, 6 + RIM, (across) => (across === 0 ? WOOD.deep : WOOD.base));
  // The back, rounded at its shoulders and buttoned.
  sheet.poly([[-14, -12], [-16, -34], [-12, -40], [-6, -42], [6, -42], [12, -40], [16, -34], [14, -12]], (x, y) => (y < -40 ? MOSS.light : x < -10 ? MOSS.dark : x > 10 ? MOSS.light : MOSS.base));
  for (const [x, y] of [[-6, -34], [4, -34], [0, -28], [-6, -22], [4, -22]]) {
    sheet.put(x, y, MOSS.deep);
    sheet.put(x + 2, y, MOSS.light);
  }
  // The seat cushion over the front rail, and the arms either side.
  rect(sheet, -12, -12, 24, 8, (across, down) => (down === 6 ? MOSS.deep : MOSS.dark));
  rect(sheet, -12, -18, 24, 8, (across, down) => (down === 0 ? MOSS.tip : down === 6 ? MOSS.dark : across >= 20 ? MOSS.light : MOSS.base));
  for (const x of [-20, 12]) {
    rect(sheet, x, -24, 8, 20, (across, down) => (down === 18 ? MOSS.deep : across === 0 ? MOSS.dark : across === 6 ? MOSS.light : MOSS.base));
    rect(sheet, x, -26, 8, 2, (across) => (across === 0 ? MOSS.base : MOSS.tip));
  }
}

/** A painted dresser, 48 wide and 72 tall: plates on two shelves over drawers and a cupboard. */
function paintDresser(sheet) {
  // The cupboard below.
  rect(sheet, -22, -30, 44, 30 + RIM, board(PAINT, 44));
  rect(sheet, -24, -32, 48, 2, WOOD.tip);
  rect(sheet, -24, -30, 48, 2, WOOD.dark);
  for (const x of [-18, 2]) {
    rect(sheet, x, -26, 16, 6, (across, down) => (across === 0 || down === 0 ? PAINT.deep : down === 4 ? PAINT.light : PAINT.base));
    rect(sheet, x + 6, -24, 4, 2, BRASS.light);
    rect(sheet, x, -18, 16, 14, (across, down) => (across === 0 || down === 0 ? PAINT.deep : across === 14 || down === 12 ? PAINT.light : PAINT.base));
  }
  for (const x of [-6, 4]) rect(sheet, x, -12, 2, 2, BRASS.light);
  rect(sheet, -22, -2, 44, 2 + RIM, PAINT.deep);
  // The shelves above, against a darker back.
  rect(sheet, -20, -68, 40, 36, (across, down) => (across < 4 || down < 4 ? PAINT.deep : PAINT.dark));
  for (const x of [-22, 18]) rect(sheet, x, -68, 4, 36, (across) => (across === 0 ? PAINT.base : PAINT.light));
  rect(sheet, -24, -72, 48, 2, PAINT.tip);
  rect(sheet, -24, -70, 48, 2, PAINT.base);
  for (const y of [-52, -34]) rect(sheet, -18, y, 36, 2, PAINT.light);
  // Blue-edged plates stood on edge, then a jug and cups.
  for (const x of [-18, -6, 6]) {
    for (const [y, inset] of [[-64, 4], [-62, 2], [-60, 0], [-58, 0], [-56, 2], [-54, 4]]) rect(sheet, x + inset, y, 12 - inset * 2, 2, CHINA.blue);
    rect(sheet, x + 4, -62, 4, 8, CHINA.base);
    rect(sheet, x + 2, -60, 8, 4, (across) => (across < 4 ? CHINA.base : CHINA.light));
  }
  rect(sheet, -14, -44, 8, 10, (across, down) => (down === 2 ? CHINA.blue : across === 0 ? CHINA.shade : across === 6 ? CHINA.light : CHINA.base));
  rect(sheet, -6, -42, 2, 4, CHINA.base);
  for (const x of [0, 8]) {
    rect(sheet, x, -40, 6, 6, (across, down) => (down === 4 && across === 0 ? CHINA.shade : across === 4 ? CHINA.light : across === 0 ? CHINA.shade : CHINA.base));
    sheet.put(x + 6, -38, CHINA.base);
  }
}

/** A Bornholm clock, 24 wide and 76 tall, in red paint with a brass-rimmed dial. */
function paintBornholmClock(sheet) {
  const panel = (x, y, width, height) => {
    rect(sheet, x, y, width, height, (across) => (across === 0 ? QUILT.deep : across === width - 2 ? QUILT.light : QUILT.dark));
  };
  // The foot, the waist with its door, and the hood the dial sits in.
  panel(-10, -18, 20, 18 + RIM);
  rect(sheet, -12, -2, 24, 2 + RIM, QUILT.deep);
  rect(sheet, -12, -20, 24, 2, BRASS.base);
  panel(-8, -48, 16, 28);
  rect(sheet, -4, -44, 8, 20, (across, down) => (across === 0 || down === 0 ? QUILT.deep : across === 6 || down === 18 ? QUILT.light : QUILT.base));
  // The bull's-eye in the door, with the pendulum's bob behind the glass.
  rect(sheet, -2, -36, 4, 4, BRASS.light);
  sheet.put(-2, -34, BRASS.dark);
  panel(-12, -72, 24, 22);
  rect(sheet, -12, -50, 24, 2, BRASS.base);
  rect(sheet, -12, -74, 24, 2, QUILT.light);
  rect(sheet, -8, -76, 16, 2, QUILT.base);
  oval(sheet, 0, -61, 10, 10, (u, v) => (u * u + v * v > 0.68 ? (u > 0 ? BRASS.light : BRASS.dark) : LINEN.light));
  for (const [x, y] of [[0, -68], [0, -56], [-6, -62], [6, -62]]) sheet.put(x, y, LINEN.dark);
  sheet.line([[0, -62], [0, -66]], INK);
  sheet.line([[0, -62], [4, -60]], INK);
}

/** A landscape in a gilt frame, 34 wide and 26 tall, a white house under a green hill. */
function drawPainting(tools) {
  const sheet = cellSheet();
  rect(sheet, -16, -26, 34, 26, (across, down) => (down === 0 || across === 32 ? BRASS.light : down === 24 || across === 0 ? BRASS.dark : BRASS.base));
  rect(sheet, -12, -22, 26, 18, (across, down) => (down < 4 ? "#a9cbd0" : down < 10 ? "#cfe0d6" : "#6b9577"));
  sheet.poly([[-12, -10], [-4, -16], [4, -14], [14, -10], [14, -4], [-12, -4]], "#507a61");
  rect(sheet, 2, -12, 8, 4, LINEN.light);
  rect(sheet, 2, -14, 8, 2, QUILT.base);
  sheet.put(4, -10, INK);
  rect(sheet, 8, -20, 4, 2, LINEN.light);
  sheet.flush(tools);
}

/**
 * Every piece: `bounds` is its sprite as [left, top, right, bottom], and `feet`
 * where it touches the ground, left and right.
 */
export const FURNITURE = {
  chair: { bounds: [-10, -36 - RIM, 12, 0], feet: [-8, 12], draw: standing(paintChair) },
  table: { bounds: [-32, -26 - RIM, 32, 0], feet: [-28, 28], draw: standing(paintTable) },
  bed: { bounds: [-38, -38 - RIM, 38, 0], feet: [-38, 38], draw: standing(paintBed) },
  "wing-chair": { bounds: [-20, -42 - RIM, 20, 0], feet: [-14, 14], draw: standing(paintWingChair) },
  dresser: { bounds: [-24, -72 - RIM, 24, 0], feet: [-22, 22], draw: standing(paintDresser) },
  "bornholm-clock": { bounds: [-12, -76 - RIM, 12, 0], feet: [-12, 12], draw: standing(paintBornholmClock) },
  painting: { bounds: [-16, -26, 18, 0], feet: [-16, 18], draw: drawPainting },
};
