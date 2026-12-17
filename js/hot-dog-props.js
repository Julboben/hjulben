// @ts-check
// A pølsevogn, the red hot dog cart on every Danish square, with a hot dog on
// its roof. By day its hatch is in shade; after dark it is lit, and so is the
// row of bulbs under the edge of the roof.
//
// Drawn on a 2-unit art grid in local coordinates, standing on the ground at
// y = 0, and lit from the right. The lit parts are a picture of their own,
// drawn over the cart in the glow pass.

import { cellSheet } from "./cell-sheet.js";

const STEEL = { dark: "#4a524d", base: "#697872", mid: "#8b978c", light: "#aeb5a7", tip: "#d9dccb" };
const CREAM = { shade: "#c9c4b4", base: "#f4e9d1", light: "#fffdf4" };
const RED = { deep: "#7e2721", dark: "#a8322a", base: "#d63b2c", light: "#e8755b" };
const YELLOW = { dark: "#d9953a", base: "#f1b95d", light: "#ffe39a" };
const REMOULADE = { dark: "#b5a052", base: "#e0cf86", light: "#f3e9b4" };
const BUN = { dark: "#a8703c", base: "#d79a55", light: "#edbd78", tip: "#f9dba6" };
const SAUSAGE = { dark: "#9c4030", base: "#c4573f", light: "#e08a63" };
const TYRE = "#2b302e";
const BOARD = { frame: "#aa8a60", slate: "#2f3c38" };

const snap = (value) => Math.round(value / 2) * 2;

/** The cart's bounds, from its drawbar to its far end and up to its hot dog. */
export const HOT_DOG_CART_BOUNDS = [-76, -110, 58, 2];
/** Where its wheels stand, for tilting it with the ground. */
export const HOT_DOG_CART_WHEELS = [-30, 26];
/** The middle of its hatch, where its light comes from after dark. */
export const HATCH_CENTRE = [-8, -54];

const HATCH = { x: -36, y: -66, width: 58, height: 24 };
const AXLE = -10;
const TYRE_RADIUS = 10.4;
const NAME = [
  ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  ["....#", ".###.", "#..##", "#.#.#", "##..#", ".###.", "#...."],
  ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
];

/** Fills a rectangle; `color` is a colour, or picks one from how far across and down it a cell is. */
function rect(sheet, x, y, width, height, color) {
  for (let row = 0; row < height; row += 2)
    for (let column = 0; column < width; column += 2)
      sheet.put(x + column, y + row, typeof color === "function" ? color(column, row) : color);
}

/** A bar with round ends; `color` picks a cell's colour from -1…1 along and down it. */
function roundBar(sheet, cy, half, radius, color) {
  for (let y = -radius; y < radius; y += 2)
    for (let x = -half; x < half; x += 2)
      if (Math.hypot(Math.max(0, Math.abs(x + 1) - (half - radius)), y + 1) <= radius) sheet.put(x, cy + y, color(x / half, y / radius));
}

function roofHotDog(sheet) {
  for (const x of [-18, 16]) rect(sheet, x, -92, 2, 8, STEEL.base);
  roundBar(sheet, -100, 34, 8, (_, down) => (down < -0.5 ? BUN.light : BUN.base));
  roundBar(sheet, -100, 42, 6, (along, down) => (down < -0.6 || along > 0.8 ? SAUSAGE.light : down > 0.2 ? SAUSAGE.dark : SAUSAGE.base));
  roundBar(sheet, -92, 34, 6, (along, down) => (down > 0.3 || along < -0.85 ? BUN.dark : down < -0.5 || along > 0.8 ? BUN.tip : BUN.light));
  // A squiggle of mustard along the sausage.
  for (let x = -32; x < 32; x += 2) {
    const y = -102 + snap(Math.sin(x * 0.42) * 2.2);
    sheet.put(x, y, YELLOW.light);
    sheet.put(x, y + 2, YELLOW.base);
  }
}

/** What is in the hatch, in shade or `lit`: sausages on a rail, a steam pan, and drinks on the shelf. */
function hatchInside(sheet, lit) {
  const { x, y, width, height } = HATCH;
  const c = lit
    ? { back: [YELLOW.light, "#f9cf7e", YELLOW.base], shelf: "#c98a46", sausage: [SAUSAGE.base, RED.light], pan: CREAM.light, drinks: ["#7bb08a", YELLOW.base, RED.light] }
    : { back: ["#4b3a2c", "#6f5a40", "#8a7350"], shelf: "#5d4a36", sausage: ["#7d3a30", "#a04e3e"], pan: STEEL.light, drinks: ["#4d6d5c", "#8a7048", "#8a4238"] };
  rect(sheet, x, y, width, height, (_, down) => c.back[down < 6 ? 0 : down < 14 ? 1 : 2]);
  rect(sheet, x, y + 10, width, 2, c.shelf);
  for (let i = 0; i < 5; i++) rect(sheet, x + 6 + i * 6, y + 2, 4, 8 - (i % 2) * 2, (across) => c.sausage[across ? 1 : 0]);
  rect(sheet, x + 4, y + 18, 24, 6, (_, down) => (down ? STEEL.mid : c.pan));
  for (let i = 0; i < 4; i++) rect(sheet, x + 6 + i * 6, y + 16, 4, 2, c.sausage[1]);
  c.drinks.forEach((color, i) => rect(sheet, x + 40 + i * 6, y + 4, 4, 6, color));
  // Ketchup, mustard and remoulade on the counter in front of it all.
  [RED, YELLOW, REMOULADE].forEach((sauce, i) => {
    const left = 4 + i * 6;
    rect(sheet, left, -50, 4, 8, (across) => (across ? sauce.light : sauce.base));
    sheet.put(left, -52, sauce.dark);
  });
}

/** Where the bulbs under the edge of the roof are. */
const BULBS = Array.from({ length: 11 }, (_, i) => -52 + i * 10);

/** The cart, with its lights off. */
export function drawHotDogCart(tools) {
  const sheet = cellSheet();
  for (const wheel of HOT_DOG_CART_WHEELS)
    for (let y = -20; y < 0; y += 2)
      for (let x = -10; x < 10; x += 2) {
        const out = Math.hypot(x + 1, y + 1 - AXLE);
        if (out > TYRE_RADIUS) continue;
        sheet.put(wheel + x, y, out > 7.4 ? TYRE : out > 5.6 ? (x > 0 ? CREAM.light : CREAM.shade) : out < 2.4 ? STEEL.mid : RED.base);
      }
  // The drawbar, resting on its leg.
  sheet.line([[-52, -16], [-72, -10]], STEEL.base);
  sheet.line([[-52, -14], [-72, -8]], STEEL.dark);
  rect(sheet, -74, -12, 6, 4, STEEL.mid);
  rect(sheet, -66, -10, 2, 10, STEEL.dark);

  rect(sheet, -52, -78, 104, 64, (across, down) => {
    if (across < 4) return RED.deep;
    if (across > 98) return RED.light;
    return across < 8 || down > 58 ? RED.dark : RED.base;
  });
  // A cream arch over each wheel, and the shade inside it.
  for (const wheel of HOT_DOG_CART_WHEELS)
    for (let x = -14; x < 14; x += 2) {
      const top = snap(AXLE - Math.sqrt(Math.max(0, 196 - (x + 1) ** 2)));
      for (let y = top + 2; y < -12; y += 2) if (Math.hypot(x + 1, y + 1 - AXLE) > TYRE_RADIUS) sheet.put(wheel + x, y, RED.deep);
      sheet.put(wheel + x, top, CREAM.base);
    }
  NAME.forEach((letter, i) =>
    letter.forEach((row, down) => [...row].forEach((cell, across) => cell === "#" && sheet.put(-35 + i * 12 + across * 2, -38 + down * 2, CREAM.light))));

  hatchInside(sheet, false);
  rect(sheet, HATCH.x - 6, -42, HATCH.width + 12, 4, (across, down) => (down ? STEEL.base : across > 50 ? CREAM.light : STEEL.tip));
  // The menu, chalked up beside it.
  rect(sheet, 28, -68, 18, 24, (x, y) => (x === 0 || y === 0 || x > 14 || y > 20 ? BOARD.frame : BOARD.slate));
  for (let line = 0; line < 4; line++) {
    rect(sheet, 32, -64 + line * 4, 4 + ((line * 4) % 6), 2, CREAM.shade);
    sheet.put(42, -64 + line * 4, YELLOW.base);
  }
  // The striped awning, its hem scalloped.
  for (let across = 0; across < 74; across += 2) {
    const red = Math.floor(across / 8) % 2 === 1;
    const c = red ? RED : CREAM;
    rect(sheet, -44 + across, -76, 2, 8, (_, down) => (down ? c.base : c.light));
    rect(sheet, -44 + across, -68, 2, across % 8 === 0 || across % 8 === 6 ? 2 : 4, red ? RED.dark : CREAM.shade);
  }
  rect(sheet, -56, -84, 112, 6, (across, down) => (down === 4 ? CREAM.shade : across > 104 || down === 0 ? CREAM.light : CREAM.base));
  rect(sheet, -50, -86, 100, 2, CREAM.light);
  for (const x of BULBS) sheet.put(x, -80, STEEL.light);
  roofHotDog(sheet);
  sheet.flush(tools);
}

/** The hatch with its lights on, and the bulbs under the roof. */
export function drawHotDogCartLights(tools) {
  const sheet = cellSheet();
  hatchInside(sheet, true);
  // The awning's hem still hangs in front of the hatch.
  for (let across = 8; across < 66; across += 2) {
    const red = Math.floor(across / 8) % 2 === 1;
    if (across % 8 !== 0 && across % 8 !== 6) sheet.put(-44 + across, -66, red ? RED.base : CREAM.base);
  }
  for (const x of BULBS) sheet.put(x, -80, "#fff3be");
  sheet.flush(tools);
}
