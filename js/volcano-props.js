// @ts-check
// Volcano props: a tree charred by the lava, with embers left in its bark, steam
// rising from a crack in the ground, and a burning wheel that is an eye. Like every prop they sit on the
// 2-unit art grid, have no outlines, and are lit from the right.

import { cellSheet } from "./cell-sheet.js";
import { ROOT_DEPTH } from "./dry-props.js";
import { snap } from "./drawing-tools.js";
import { LAVA_COLORS } from "./lava-art.js";

// ------------------------------------------------------------ charred tree

/** Bounds of its sprite: a bare tree about as tall as a man on another's shoulders. */
export const CHARRED_TREE_BOUNDS = [-44, -118, 48, ROOT_DEPTH];
const CHAR = { base: "#231d23", lit: "#4a3f46" };
// Its trunk, boughs and roots as [points, width at the bottom, width at the tip].
const LIMBS = [
  [[[0, 4], [10, -110]], 12, 2],
  [[[4, -40], [-28, -60]], 6, 2],
  [[[-14, -52], [-20, -72]], 2, 2],
  [[[6, -54], [38, -74]], 6, 2],
  [[[24, -66], [28, -84]], 2, 2],
  [[[6, -68], [-20, -84]], 4, 2],
  [[[-8, -78], [-12, -92]], 2, 2],
  [[[8, -82], [34, -98]], 4, 2],
  [[[10, -96], [-4, -106]], 2, 2],
  [[[0, -12], [-10, 4], [-18, ROOT_DEPTH]], 6, 2],
  [[[2, -12], [12, 4], [20, ROOT_DEPTH]], 6, 2],
];
// Embers in its bark, as [x, y, height, which colour of lava].
const EMBERS = [[2, -8, 4, 3], [-2, -16, 2, 2], [4, -24, 4, 2], [0, -30, 2, 4], [6, -38, 2, 3], [2, -46, 4, 2], [6, -56, 2, 4], [4, -62, 2, 3], [-12, -52, 2, 3], [20, -64, 2, 3]];

/** A tree the lava killed, bare and black. prop-art.js cuts its roots to the ground. */
export function drawCharredTree(tools) {
  const sheet = cellSheet();
  const bark = (across, width, steep) => (width > 2 && (steep ? across === width - 2 : across === 0) ? CHAR.lit : CHAR.base);
  for (const [points, thick, thin] of LIMBS) sheet.limb(points, bark, thick, thin);
  sheet.flush(tools);
  drawEmbers(tools);
}

/** The embers still alight in its bark, drawn again over the dark. */
export function drawEmbers({ pixelRect }) {
  for (const [x, y, height, tone] of EMBERS) pixelRect(x, y, 2, height, LAVA_COLORS[tone], 2);
}

// -------------------------------------------------------------- steam vent

const STEAM = { light: "#d8cfd2", shade: "#b9afb8", crack: "#211d26" };
/** How high its steam climbs, and how far it drifts at most, in world units. */
export const VENT = { rise: 130, drift: 120, puffs: 11 };

/**
 * The puffs of steam over a vent at `time`, as { x, y, radius, alpha, shaded }
 * from its anchor. They swell and thin out as they climb, blown `downwind` (-1
 * or 1) the harder the `wind` (0…1).
 */
export function steamPuffs(time, phase, wind, downwind) {
  const climb = VENT.rise * (1 - 0.4 * wind), lean = Math.min(VENT.drift, 20 + 100 * wind);
  return Array.from({ length: VENT.puffs }, (_, index) => {
    const life = (time * 0.16 + phase + index / VENT.puffs) % 1;
    return {
      x: snap(downwind * life * life * lean + Math.sin(index * 2.4) * 5 * (0.4 + life)),
      y: -snap(life * climb),
      radius: snap(5 + life * 19),
      alpha: 0.34 * Math.sin(Math.min(1, life * 1.4) * Math.PI * 0.72),
      shaded: index % 3 === 0,
    };
  });
}

/** One puff of steam. */
export const steamColor = ({ shaded }) => (shaded ? STEAM.shade : STEAM.light);

/** The crack it comes out of, following the ground. */
export function drawVentCrack({ pixelRect }, groundOffset) {
  for (let x = -8; x < 8; x += 2) pixelRect(x, snap(groundOffset(x + 1)) - 2, 2, 2, STEAM.crack, 2);
}

// --------------------------------------------------------------- wheel eye

/** The eye's hub, which is as far over its anchor as its tyre reaches, and how far its flames lick out from there. */
export const WHEEL_EYE = { hub: -38, tyre: 38, flames: 62 };
const TYRE = { rubber: "#16110f", side: "#2a2226", lit: "#4a3f46", pupil: "#120a0d" };
// The pupil's half width and height, and how far it can look to each side and up or down.
const PUPIL = { width: 5.4, height: 20, across: 9, down: 5 };
const KNOBS = 26, SPOKES = 14;

// Every cell it can cover, with how far out and which way round it lies: worked
// out once, as they number thousands and it burns in every frame.
const EYE_CELLS = [];
for (let y = -WHEEL_EYE.flames; y < WHEEL_EYE.tyre + 10; y += 2)
  for (let x = -WHEEL_EYE.tyre - 16; x < WHEEL_EYE.tyre + 16; x += 2) {
    const radius = Math.hypot(x + 1, y + 1);
    if (radius < WHEEL_EYE.flames) EYE_CELLS.push({ x, y, radius, angle: Math.atan2(y + 1, x + 1) });
  }

const flicker = (a, b) => {
  const wave = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return wave - Math.floor(wave);
};

/** Where the pupil has moved to, from the middle of the eye, to look at a rider `dx`, `dy` away from its hub. */
export function eyeGaze(dx, dy) {
  // Up close it looks less far aside, so it doesn't jump as the rider passes.
  const distance = Math.max(120, Math.hypot(dx, dy));
  return { x: (dx / distance) * PUPIL.across, y: (dy / distance) * PUPIL.down };
}

// Off the tyre, tallest where they rise from its top, in tongues that change a few times a second.
function flameColor({ radius, angle }, time) {
  const tongue = flicker(Math.floor((angle + Math.PI) * 9), Math.floor(time * 7));
  const length = 5 + 15 * tongue * (0.5 + Math.max(0, -Math.sin(angle)));
  const out = (radius - WHEEL_EYE.tyre) / length;
  return out >= 1 ? null : LAVA_COLORS[out < 0.3 ? 2 : out < 0.65 ? 3 : 4];
}

function irisColor({ x, y, radius, angle }, gaze, turn, time) {
  const px = x + 1 - gaze.x, py = y + 1 - gaze.y;
  const slit = PUPIL.width * (1 - (py / PUPIL.height) ** 2);
  if (Math.abs(py) < PUPIL.height && Math.abs(px) < slit) return TYRE.pupil;
  if (Math.abs(py) < PUPIL.height + 3 && Math.abs(px) < slit + 3) return LAVA_COLORS[0];
  if (radius > 12 && Math.abs(Math.sin(((angle + turn) * SPOKES) / 2)) < 0.16 + 1.4 / (radius + 4)) return LAVA_COLORS[6];
  const heat = Math.hypot(px * 1.25, py * 0.8) + (flicker(Math.floor(angle * 12), Math.floor(radius / 4 - time * 3)) - 0.5) * 6;
  return LAVA_COLORS[heat < 9 ? 1 : heat < 14 ? 2 : heat < 20 ? 3 : heat < 25 ? 4 : 5];
}

/**
 * A burning wheel with an eye for a hub: the spokes are its iris, turning
 * slowly, and the slit of its pupil looks where `gaze` says (see eyeGaze).
 * `glowing` draws only what shines: the flames, the rim and the iris.
 */
export function drawWheelEye({ pixelRect }, gaze, time, glowing = false) {
  const turn = time * 0.25;
  for (const cell of EYE_CELLS) {
    const { x, y, radius, angle } = cell;
    let color;
    if (radius >= WHEEL_EYE.tyre) color = flameColor(cell, time);
    else if (radius >= 29) {
      const gap = radius > 36 && Math.floor(((angle + turn) / (2 * Math.PI)) * KNOBS + KNOBS) % 2 === 0;
      if (gap) color = LAVA_COLORS[4];
      else if (glowing) continue;
      else color = radius > 34 || radius <= 31 ? TYRE.rubber : x > 6 && y < 12 ? TYRE.lit : TYRE.side;
    } else if (radius >= 26) color = LAVA_COLORS[radius > 27.5 ? 4 : 2];
    else color = irisColor(cell, gaze, turn, time);
    if (color && !(glowing && color === TYRE.pupil)) pixelRect(x, WHEEL_EYE.hub + y, 2, 2, color, 2);
  }
}
