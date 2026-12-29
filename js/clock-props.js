// @ts-check
// Clocks that show the trail's own time: a big face to set into a tower or a
// gable, with a pale or a dark blue dial, and an iron street clock on its
// post. A tower clock stands on y = 0 like the windows, so a trail gives it the
// height of its lower edge.
//
// Drawn on a 2-unit art grid in local coordinates and lit from the right.
// Variant 0 is the clock by day; variant 1 is only its dial, lit from behind,
// to draw over the day sprite after dark. The hands move, so they are drawn
// live over either.

import { cellSheet } from "./cell-sheet.js";

const GILT = { deep: "#6f4a22", shade: "#a87632", base: "#d6a349", light: "#f6d583" };
const IRON = { shade: "#20342f", base: "#2f4a42", light: "#4c6f62" };
const STONE = { shade: "#8d8a80", base: "#aeaa9e", light: "#cdc9bc" };

/** A dial's colours by day, and lit from behind. */
const PALE = {
  day: { rim: "#a9a48f", face: "#d9d4bf", core: "#e9e5d3", mark: "#2b3338", hand: "#1d2529" },
  lit: { rim: "#e9b765", face: "#ffe3a0", core: "#fff4cd", mark: "#4a3320", hand: "#2a1d14" },
};
const BLUE = {
  day: { rim: "#15243a", face: "#1d3352", core: "#25406a", mark: "#d6a349", hand: "#f0c768" },
  lit: { rim: "#1b3354", face: "#28497a", core: "#34609c", mark: "#ffd774", hand: "#fff0b8" },
};

/** Where a dial's middle is and its radius, and how long and how thick its hands are. */
const TOWER_DIAL = { cy: -44, radius: 36, hour: { length: 17, half: 2.9 }, minute: { length: 27, half: 1.45 } };
const STREET_DIAL = { cy: -126, radius: 16, hour: { length: 9, half: 2 }, minute: { length: 13, half: 1.45 } };

/** How far the street clock's foot reaches into the ground, so it stands on a slope. */
const FOOT_DEPTH = 8;

/** The dial with its hour marks: a bar at each quarter, and on a tower clock a dot at the hours between. */
function drawDial(sheet, { cy, radius }, paint) {
  for (let y = -radius; y < radius; y += 2)
    for (let x = -radius; x < radius; x += 2) {
      const r = Math.hypot(x + 1, y + 1);
      if (r <= radius) sheet.put(x, cy + y, r > radius - 2.4 ? paint.rim : r < radius * 0.6 ? paint.core : paint.face);
    }
  // Each mark is placed once and mirrored, so the four quarters match.
  const mark = (x, y, width, height) => {
    for (let v = y; v < y + height; v += 2)
      for (let u = x; u < x + width; u += 2)
        for (const [mx, my] of [[u, v], [-u - 2, v], [u, -v - 2], [-u - 2, -v - 2]]) sheet.put(mx, cy + my, paint.mark);
  };
  const big = radius === TOWER_DIAL.radius;
  const long = big ? 8 : 4;
  const from = radius - (big ? 4 : 2) - long;
  mark(0, from, 2, long);
  mark(from, 0, long, 2);
  if (big) {
    mark(12, 22, 4, 4);
    mark(22, 12, 4, 4);
  }
}

/** A ring from `inner` to `outer` round a dial, lit from the upper right. */
function drawRing(sheet, cy, inner, outer, paint) {
  for (let y = -outer - 2; y < outer + 2; y += 2)
    for (let x = -outer - 2; x < outer + 2; x += 2) {
      const r = Math.hypot(x + 1, y + 1);
      if (r <= inner || r > outer) continue;
      const lean = (x - y) / r;
      sheet.put(x, cy + y, lean > 0.7 ? paint.light : lean < -0.8 ? paint.shade : paint.base);
    }
}

/** A tower clock, its dial in a gilded ring set in stone. */
const towerClock = (colors) => (tools, lit = 0) => {
  const sheet = cellSheet();
  const { cy } = TOWER_DIAL;
  if (!lit) {
    drawRing(sheet, cy, 39, 44, STONE);
    drawRing(sheet, cy, 38, 40.4, { light: GILT.deep, base: GILT.deep, shade: GILT.deep });
    drawRing(sheet, cy, 35, 39.4, GILT);
  }
  drawDial(sheet, TOWER_DIAL, lit ? colors.lit : colors.day);
  sheet.flush(tools);
};

/** A green iron post with the clock in a round case, under a gilded finial. */
function drawStreetClock(tools, lit = 0) {
  const sheet = cellSheet();
  if (!lit) {
    const post = (half, top, bottom) => {
      for (let y = top; y < bottom; y += 2)
        for (let x = -half; x < half; x += 2) sheet.put(x, y, x >= half - 2 ? IRON.light : x < -half + 2 ? IRON.shade : IRON.base);
    };
    post(4, -98, -28);
    post(6, -64, -60);
    post(8, -102, -98);
    post(10, -106, -102);
    post(10, -28, -24);
    post(8, -24, -6);
    post(12, -6, FOOT_DEPTH);
    drawRing(sheet, STREET_DIAL.cy, 15, 20.5, IRON);
    post(8, -150, -146);
    post(4, -154, -150);
    post(2, -160, -154);
    for (const [y, left, right] of [[-164, GILT.base, GILT.light], [-162, GILT.shade, GILT.base]]) {
      sheet.put(-2, y, left);
      sheet.put(0, y, right);
    }
  }
  drawDial(sheet, STREET_DIAL, lit ? PALE.lit : PALE.day);
  sheet.flush(tools);
}

/**
 * The hands of a clock at `clock`, in hours since midnight, over its dial.
 * They keep to the 2-unit grid, and point straight up at twelve.
 */
export function drawClockHands({ pixelRect }, type, clock, lit) {
  const { dial, colors } = CLOCKS[type];
  const { hand } = lit ? colors.lit : colors.day;
  const pointers = [
    { ...dial.hour, angle: (clock / 12) * 2 * Math.PI },
    { ...dial.minute, angle: (clock % 1) * 2 * Math.PI },
  ].map(({ angle, ...pointer }) => ({ ...pointer, sin: Math.sin(angle), cos: Math.cos(angle) }));
  const hub = dial === TOWER_DIAL ? 4 : 0;
  const reach = Math.ceil(dial.minute.length / 2) * 2;
  for (let y = -reach; y < reach; y += 2)
    for (let x = -reach; x < reach; x += 2) {
      // From the dial's middle to the cell's.
      const dx = x + 1, dy = y + 1;
      const covered = pointers.some(({ length, half, sin, cos }) => {
        const along = dx * sin - dy * cos;
        return along > -length / 4 && along < length && Math.abs(dx * cos + dy * sin) < half;
      });
      if (covered || Math.hypot(dx, dy) < hub) pixelRect(x, dial.cy + y, 2, 2, hand, 2);
    }
}

/**
 * Each clock's art, as for the other sprites in prop-sprites.js, its variant
 * being whether to draw the lit dial, and its dial, whose middle `light` is
 * where it glows from, `glow` units out.
 * @type {Record<string, { bounds: number[], draw: (tools: any, lit?: number) => void, dial: typeof TOWER_DIAL, colors: typeof PALE, light: [number, number], glow: number }>}
 */
export const CLOCKS = {
  "tower-clock": { bounds: [-44, -88, 44, 0], draw: towerClock(PALE), dial: TOWER_DIAL, colors: PALE, light: [0, TOWER_DIAL.cy], glow: 46 },
  "tower-clock-blue": { bounds: [-44, -88, 44, 0], draw: towerClock(BLUE), dial: TOWER_DIAL, colors: BLUE, light: [0, TOWER_DIAL.cy], glow: 46 },
  "street-clock": { bounds: [-20, -164, 20, FOOT_DEPTH], draw: drawStreetClock, dial: STREET_DIAL, colors: PALE, light: [0, STREET_DIAL.cy], glow: 28 },
};
