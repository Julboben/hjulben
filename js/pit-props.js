// @ts-check
// What takes miners into a mine: the winding tower over the shaft, the lift cage
// on its rope, track to push a cart along, and a lantern on a hook. What they
// find and leave down there is in mine-props.js and cave-props.js.
//
// Like every prop they sit on the 2-unit art grid, have no outlines, and are
// lit from the right. The tower and the cage are cached as sprites; the ropes,
// the shaft's timbers, the torn ends of the track and the lanterns are drawn live.
//
// Decoration only: nothing here touches the simulation, and all of it is still
// at time 0.

import { LANTERN_CENTRE, LANTERN_TOP, RAIL_TOP, drawLantern } from "./cave-props.js";
import { cellSheet, rect } from "./cell-sheet.js";
import { STEEL } from "./city-props.js";
import { snap } from "./drawing-tools.js";

const IRON = { deep: "#2b302e", dark: "#3a403d", base: "#4a524d", light: "#5b645e", mid: "#7b857c", tip: "#8b978c" };
const WOOD = { deep: "#3f3327", dark: "#4d3f2f", base: "#66543f", plank: "#806244", light: "#856d4f", tip: "#aa8a60", cut: "#c39664" };
const CABLE = { dark: "#3a403d", light: "#6d7771" };

/** Squared timber across a beam: lit on the right of a steep one and on top of a level one. */
function timber(across, width, steep) {
  const lit = steep ? across >= width - 2 : across === 0;
  const shaded = steep ? across === 0 : across >= width - 2;
  return lit ? WOOD.tip : shaded ? WOOD.dark : WOOD.plank;
}

/** A wire cable straight down from `from` to `to` at `x`, its strands showing. */
function drawCable({ pixelRect }, x, from, to) {
  for (let y = snap(from); y < to; y += 2) pixelRect(x, y, 2, 2, (y / 2) & 1 ? CABLE.dark : CABLE.light, 2);
}

/** The timbers of a shaft: how far out the guide rails stand, how thick they are, and how far apart the ties between them. */
export const GUIDES = { inner: 46, width: 6, apart: 96 };
/** The timber collar round the mouth of a shaft, under a winding tower. */
export const COLLAR = { half: 74, top: 4, height: 10 };

/** The two rails a cage is guided by, from `from` down to `to`, and the ties between them, but for any behind a cage whose floor is at 0. Kept in shade, as they line the back of the shaft. */
export function drawShaftGuides({ pixelRect }, from, to) {
  const top = snap(from), height = snap(to) - top;
  const { inner, width, apart } = GUIDES;
  if (height <= 0) return;
  for (let y = top + 44; y < top + height - 6; y += apart) {
    if (y > -112 && y < CAGE_BOUNDS[3]) continue;
    pixelRect(-inner, y, inner * 2, 2, WOOD.base, 2);
    pixelRect(-inner, y + 2, inner * 2, 4, WOOD.dark, 2);
    pixelRect(-inner, y + 6, inner * 2, 2, WOOD.deep, 2);
  }
  for (const left of [-inner - width, inner]) {
    pixelRect(left, top, 2, height, WOOD.deep, 2);
    pixelRect(left + 2, top, 2, height, WOOD.dark, 2);
    pixelRect(left + 4, top, 2, height, WOOD.base, 2);
  }
}

/** The collar round the shaft's mouth that the tower stands on; its ends are bedded in the ground either side. */
export function drawShaftCollar({ pixelRect }) {
  const { half, top, height } = COLLAR;
  pixelRect(-half, top, half * 2, 2, WOOD.light, 2);
  pixelRect(-half, top + 2, half * 2, height - 4, WOOD.base, 2);
  pixelRect(-half, top + height - 2, half * 2, 2, WOOD.deep, 2);
  for (let x = -half + 24; x < half; x += 50) pixelRect(x, top + 2, 2, height - 4, WOOD.dark, 2);
}

// --------------------------------------------------------------- lift cage

/** The cage: half its width, the rope's ring over its floor, and how far up it looks for the roof its rope comes through. */
export const CAGE = { half: 42, ring: -138, reach: 560, rope: 60 };
export const CAGE_BOUNDS = [-46, -140, 46, 10];
/** The ring of the lamp under the cage's roof. */
const CAGE_LAMP = { x: 24, y: -66 };
/** The middle of its light. */
export const CAGE_LIGHT = { x: CAGE_LAMP.x, y: CAGE_LAMP.y + LANTERN_CENTRE };

/** A miners' cage about 5 m wide in all its iron: barred at the back, with a gate at the foot of its open front. */
export function drawLiftCage(tools) {
  const sheet = cellSheet();
  const { half, ring } = CAGE;
  // The bridle: chains from the corners of the roof to the ring on the rope.
  for (const side of [-1, 1])
    for (let i = 0; i <= 16; i++) {
      const x = side * (34 - i * 2), y = -104 - i * 2;
      sheet.put(x - (side > 0 ? 2 : 0), y, i % 2 ? IRON.mid : IRON.base);
    }
  for (const [x, y, color] of /** @type {[number, number, string][]} */ ([[-4, ring + 2, IRON.base], [-2, ring, IRON.light], [0, ring, IRON.mid], [2, ring + 2, IRON.tip], [-2, ring + 4, IRON.dark], [0, ring + 4, IRON.base]])) sheet.put(x, y, color);
  // The bars at the back, and a rail across them, in shade.
  for (const out of [4, 14, 24]) for (const x of [-out - 2, out]) rect(sheet, x, -92, 2, 92, IRON.deep);
  rect(sheet, -36, -52, 72, 2, IRON.deep);
  // The bonnet keeps falling stones off: sheet iron, peaked in the middle.
  for (let y = -106; y < -94; y += 2) {
    const reach = snap(half - 2 - ((-94 - y) / 12) ** 2 * 26);
    for (let x = -reach; x < reach; x += 2) {
      const across = x / reach;
      sheet.put(x, y, y === -106 || across > 0.82 ? IRON.tip : across < -0.6 ? IRON.dark : across < 0.1 ? IRON.base : IRON.light);
    }
  }
  rect(sheet, -half - 2, -94, half * 2 + 4, 2, IRON.mid);
  rect(sheet, -half - 2, -92, half * 2 + 4, 4, IRON.base);
  rect(sheet, -half - 2, -92, 10, 4, IRON.dark);
  rect(sheet, -half - 2, -88, half * 2 + 4, 2, IRON.deep);
  for (let x = -36; x <= 36; x += 12) sheet.put(x - (x > 0 ? 2 : 0), -92, IRON.tip);
  // Corner posts of angle iron, and the shoes that run on the guides.
  for (const left of [-half, half - 6]) {
    rect(sheet, left, -86, 6, 86, IRON.base);
    rect(sheet, left, -86, 2, 86, IRON.dark);
    rect(sheet, left + 4, -86, 2, 86, IRON.mid);
    for (let y = -80; y < -4; y += 16) sheet.put(left + 2, y, IRON.tip);
  }
  for (const y of [-82, -12]) {
    rect(sheet, -half - 4, y, 4, 8, IRON.dark);
    rect(sheet, half, y, 4, 8, IRON.mid);
  }
  // The gate: crossed slats between two rails.
  rect(sheet, -half + 6, -32, half * 2 - 12, 2, IRON.tip);
  rect(sheet, -half + 6, -30, half * 2 - 12, 2, IRON.base);
  for (let out = 2; out < 34; out += 2) {
    const down = snap(((out - 2) % 16) * 1.6);
    for (const x of [-out - 2, out]) {
      sheet.put(x, -28 + down, IRON.base);
      sheet.put(x, -4 - down, IRON.light);
    }
  }
  rect(sheet, -2, -32, 4, 32, IRON.base);
  rect(sheet, 0, -32, 2, 32, IRON.mid);
  // The floor: worn planks on an iron channel.
  for (let x = -half; x < half; x += 2) {
    const seam = (x + half) % 14 === 0;
    sheet.put(x, 0, seam ? WOOD.base : WOOD.cut);
    sheet.put(x, 2, seam ? WOOD.deep : WOOD.plank);
  }
  rect(sheet, -half - 2, 4, half * 2 + 4, 2, IRON.mid);
  rect(sheet, -half - 2, 6, half * 2 + 4, 2, IRON.base);
  rect(sheet, -half, 8, half * 2, 2, IRON.deep);
  // The hook the lamp hangs on.
  rect(sheet, CAGE_LAMP.x - 2, -86, 2, CAGE_LAMP.y + LANTERN_TOP + 86, IRON.dark);
  sheet.flush(tools);
}

/** The cable the cage hangs on, from `roof` (a height relative to its floor) to its ring, in line with the one a winding tower at the same x sends down. */
export const drawCageRope = (tools, roof) => drawCable(tools, HEADGEAR.x - HEADGEAR.radius, roof, CAGE.ring);

/** The lamp under the cage's roof. */
export function drawCageLamp({ pixelRect }) {
  drawLantern({ pixelRect: (x, y, ...rest) => pixelRect(x + CAGE_LAMP.x, y + CAGE_LAMP.y, ...rest) });
}

// ------------------------------------------------------------ winding tower

/** The wheel at the top: its hub, its radius, how many steps it turns a sixth of the way round in, and seconds a turn. */
export const HEADGEAR = { x: 24, y: -186, radius: 26, frames: 10, turn: 9 };
/** How far down a shaft the tower's rope is followed. */
export const TOWER_REACH = 560;
/** Where its cable ends, on the roof of an engine house. */
const CABLE_END = { x: 190, y: -72 };
export const WINDING_TOWER_BOUNDS = [-46, -216, 194, 6];
export const HEADGEAR_BOUNDS = [-30, -30, 30, 30];

/** A timber winding tower about 13 m tall, without its wheel: two legs braced over the shaft, and two long stays against the pull of the engine. */
export function drawWindingTower(tools) {
  const sheet = cellSheet();
  const { x: hubX, y: hubY, radius } = HEADGEAR;
  // The cable to the engine, off the top of the wheel.
  const from = [hubX + 14, hubY - radius + 4];
  const steps = (CABLE_END.x - from[0]) / 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // It sags a little under its own weight.
    sheet.put(from[0] + i * 2, from[1] + (CABLE_END.y - from[1]) * t + Math.sin(t * Math.PI) * 5, i % 2 ? CABLE.light : CABLE.dark);
  }
  // The far stay and leg, in shade, then the near stay.
  sheet.limb([[50, -152], [114, 4]], WOOD.dark, 6);
  const beam = (across, width, steep) => (steep && width > 8 && across === width - 4 ? WOOD.light : timber(across, width, steep));
  sheet.limb([[56, -156], [130, 4]], beam, 10);
  sheet.limb([[92, -78], [32, -52]], WOOD.base, 6);
  // Crossed braces, storey by storey.
  const legs = (y) => 26 + (y + 160) * 0.07;
  for (const [top, foot] of [[-156, -108], [-108, -56], [-56, 0]]) {
    sheet.limb([[-legs(top), top + 4], [legs(foot), foot - 4]], WOOD.base, 6);
    sheet.limb([[legs(top), top + 4], [-legs(foot), foot - 4]], WOOD.light, 6);
  }
  for (const side of [-1, 1]) sheet.limb([[side * legs(-160), -160], [side * legs(4), 4]], beam, 10);
  for (const y of [-108, -56]) sheet.limb([[-legs(y) - 8, y], [legs(y) + 8, y]], beam, 8);
  // The deck under the wheel, with a rail for whoever greases it.
  sheet.limb([[-40, -160], [66, -160]], beam, 10);
  rect(sheet, -40, -166, 106, 2, WOOD.cut);
  for (const x of [-38, -22]) rect(sheet, x, -184, 2, 18, WOOD.light);
  rect(sheet, -40, -186, 22, 2, WOOD.tip);
  rect(sheet, -40, -176, 22, 2, WOOD.base);
  // The trestles that carry the axle.
  sheet.limb([[6, -166], [hubX, hubY + 2]], beam, 6);
  sheet.limb([[46, -166], [hubX, hubY + 2]], beam, 6);
  // Iron straps and bolts where the timbers meet.
  for (const y of [-160, -108, -56])
    for (const side of [-1, 1]) {
      const x = snap(side * legs(y)) - 2;
      rect(sheet, x - 2, y - 2, 8, 4, IRON.base);
      sheet.put(x + 2, y - 2, IRON.tip);
    }
  rect(sheet, 54, -160, 8, 6, IRON.base);
  sheet.put(58, -160, IRON.tip);
  // Stone footings.
  for (const x of [-46, 30]) {
    rect(sheet, x, -4, 16, 10, IRON.light);
    rect(sheet, x, -4, 16, 2, STEEL.light);
  }
  sheet.flush(tools);
}

/** Which step of its turn the wheel is in, clockwise; still at time 0, at its own angle (`phase` 0…1). */
export function headgearFrame(time, phase = 0) {
  const turned = phase + (time > 0 ? (time * 6) / HEADGEAR.turn : 0);
  return Math.floor((turned % 1) * HEADGEAR.frames) % HEADGEAR.frames;
}

/** The wheel in `frame` of its turn, round its hub at (0, 0): six spokes in a grooved iron rim. */
export function drawHeadgear(tools, frame = 0) {
  const sheet = cellSheet();
  const { radius, frames } = HEADGEAR;
  const turn = (frame / frames) * (Math.PI / 3);
  for (let spoke = 0; spoke < 6; spoke++) {
    const t = turn + (spoke * Math.PI) / 3;
    const end = [Math.cos(t) * (radius - 4), Math.sin(t) * (radius - 4)];
    sheet.limb([[0, 0], end], Math.cos(t) - Math.sin(t) > 0 ? IRON.light : IRON.base, 4);
  }
  for (let y = -radius - 2; y < radius + 2; y += 2)
    for (let x = -radius - 2; x < radius + 2; x += 2) {
      const out = Math.hypot(x + 1, y + 1);
      const lit = (x - y) / radius;
      if (out < 6) sheet.put(x, y, out < 2 ? IRON.deep : lit > 0 ? IRON.tip : IRON.mid);
      else if (out > radius - 5 && out < radius + 1)
        // The groove the cable runs in, dark between the two flanges.
        sheet.put(x, y, out > radius - 1.5 ? (lit > 0.5 ? IRON.tip : lit > -0.5 ? IRON.mid : IRON.base) : out > radius - 3.4 ? IRON.deep : lit > 0 ? IRON.light : IRON.dark);
    }
  sheet.flush(tools);
}

/** The cable off the back of the wheel, down the middle of the shaft to `floor`, a height relative to the tower's foot. */
export const drawShaftRope = (tools, floor) => drawCable(tools, HEADGEAR.x - HEADGEAR.radius, HEADGEAR.y, floor);

// -------------------------------------------------------------- mine track

/** How far a torn end of track reaches out over the drop. */
export const TORN_TRACK = { reach: 26, drop: 14 };

/**
 * The torn end of a track at a drop: rails bent down over the edge at `x`, out
 * to the side `dir`, with a sleeper still hanging from them. `ground` is the
 * height of the floor there.
 */
export function drawTornTrack({ pixelRect }, x, dir, ground) {
  const base = snap(ground) + RAIL_TOP;
  for (let out = 0; out < TORN_TRACK.reach; out += 2) {
    const fall = snap((out / TORN_TRACK.reach) ** 2 * TORN_TRACK.drop);
    const at = dir > 0 ? x + out : x - out - 2;
    pixelRect(at, base + fall, 2, 2, STEEL.light, 2);
    // The far rail snapped off sooner.
    if (out < TORN_TRACK.reach - 10) pixelRect(at, base + fall + 2, 2, 2, IRON.base, 2);
  }
  const hangs = dir > 0 ? x + 12 : x - 16;
  pixelRect(hangs, base + 6, 4, 10, WOOD.base, 2);
  pixelRect(hangs, base + 6, 2, 10, WOOD.dark, 2);
  pixelRect(hangs + 2, base + 14, 2, 2, WOOD.cut, 2);
}

// ------------------------------------------------------------ lantern on a hook

/** The hook: how far out from the post the lantern hangs, its ring under the arm, and the height of a hook with no y of its own. */
export const HOOK = { x: 16, chain: 6, foot: 34, height: 84 };
export const LANTERN_HOOK_BOUNDS = [-6, -8, 32, HOOK.foot + 2];
/** The middle of its light when it hangs still. */
export const HOOK_LIGHT = { x: HOOK.x, y: HOOK.foot + LANTERN_CENTRE };

/** A wrought-iron hook on a plate, for a post or a wall, and the lantern on it, swung `swing` radians. */
export function drawLanternHook({ pixelRect }, swing = 0) {
  // The plate and its bolts.
  pixelRect(-4, -6, 6, 22, IRON.base, 2);
  pixelRect(-4, -6, 2, 22, IRON.dark, 2);
  pixelRect(0, -6, 2, 22, IRON.light, 2);
  pixelRect(-2, -4, 2, 2, IRON.tip, 2);
  pixelRect(-2, 12, 2, 2, IRON.tip, 2);
  // The arm, curled up at its end, and the brace under it.
  pixelRect(2, 0, 16, 2, IRON.mid, 2);
  pixelRect(2, 2, 14, 2, IRON.dark, 2);
  pixelRect(18, -2, 2, 4, IRON.mid, 2);
  pixelRect(16, -4, 2, 2, IRON.tip, 2);
  for (let i = 0; i < 5; i++) pixelRect(2 + i * 2, 12 - i * 2, 2, 2, IRON.base, 2);
  drawLantern({ pixelRect: (x, y, ...rest) => pixelRect(x + HOOK.x, y + HOOK.foot, ...rest) }, HOOK.chain, swing);
}
