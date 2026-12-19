// @ts-check
// A ginger city cat with a white chest. It strolls about near its anchor, and
// between strolls sits, washes a paw or curls up for a nap. When the rider
// comes close it springs up and arches its back at them, then turns tail and
// runs off.
//
// Like every prop it sits on the 2-unit art grid, has no outlines, and is lit
// from the right: shaded on the left and underneath. It faces right; drawing.js
// turns it to face left. It walks the ground the same way Coda the corgi does:
// prop-placement.js traces `fit` = { left, right } for it, the ground's y every
// CAT_STEP units each way from its anchor, and corgiGround and corgiReach read
// it.
//
// It moves in world directions, whichever way it was placed facing. What it
// does is a pure function of time and a fixed per-prop phase, and scenery.js
// startles it like the other animals (see STARTLE there), so running off is a
// pure function of the flight's age. Decoration only: it never touches the
// simulation. At time 0 (the editor, thumbnails, reduced motion) it sits still
// at its anchor.

import { CORGI_STEP, corgiGround, corgiReach } from "./corgi-props.js";
import { desertNoise } from "./desert-props.js";

const snap = (value) => Math.round(value / 2) * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** A cat's fixed 0…1 phase, from where it is placed, so each one differs. */
export const catPhase = (x) => desertNoise(x, 87);

/** Its path is traced every CAT_STEP units, the corgi's step, so corgiGround reads it. */
export const CAT_STEP = CORGI_STEP;
/** The largest step up or down it will take, in world units: it is a cat. */
export const CAT_STEP_UP = 24;
/** How far either side of its anchor it can ever go, running off, in world units. */
export const CAT_RANGE = 440;
/** How far either side of its anchor it strolls when nobody is near. */
export const CAT_WANDER = 56;

/** Seconds per spell: a stroll to a new spot, then a rest there. */
export const CAT_SPELL = 9;
const WALK_SPEED = 30;
// How far it goes on one frame of its walk, and of its run.
const WALK_STRIDE = 7;
const RUN_STRIDE = 24;
// Startled, it arches its back for a moment before it runs.
export const CAT_ARCH = 0.45;
const RUN_SPEED = 290;
/** Seconds after it is startled until it is gone; it fades out at the end. */
export const CAT_FLEE = 1.9;
const FADE = 0.5;

/** Where the cat rests in spell `spell`, as an offset from its anchor. Now and then it stays where it was. */
function catSpot(spell, phase, reach) {
  const low = Math.max(reach.min, -CAT_WANDER);
  const high = Math.min(reach.max, CAT_WANDER);
  const k = desertNoise(phase, spell * 7 + 1) < 0.4 ? spell - 1 : spell;
  return snap(low + (high - low) * desertNoise(phase, k * 7 + 2));
}

const WALK = ["walkA", "walkB", "walkC", "walkB"];
const RUN = ["runA", "runB"];
/** The frame of `frames` it is on after going `distance`. */
const stride = (frames, distance, length) => frames[Math.floor(distance / length) % frames.length];

/**
 * What a cat nobody has startled is doing at `time`: its offset `dx` from the
 * anchor, the way it faces in the world (`dir`) and its `pose` (see POSES).
 * `phase` is its fixed 0…1, `fit` its traced ground and `facing` the way it was
 * placed facing (1 right, -1 left), which it keeps at time 0.
 */
export function catIdle(time, phase, fit, facing = 1) {
  if (!(time > 0)) return { dx: 0, dir: facing < 0 ? -1 : 1, pose: "sit" };
  const reach = corgiReach(fit);
  const clock = time / CAT_SPELL + phase * 13;
  const spell = Math.floor(clock);
  const into = (clock - spell) * CAT_SPELL;
  const n = (k) => desertNoise(phase, spell * 7 + k);
  const from = catSpot(spell - 1, phase, reach);
  const to = catSpot(spell, phase, reach);
  const walk = Math.abs(to - from) / WALK_SPEED;
  if (into < walk) {
    const gone = into * WALK_SPEED;
    const dir = to < from ? -1 : 1;
    return { dx: from + dir * gone, dir, pose: stride(WALK, gone, WALK_STRIDE) };
  }
  const dir = to !== from ? Math.sign(to - from) : n(4) < 0.5 ? -1 : 1;
  // It sits down first, and is back up before it sets off again.
  const rest = into - walk;
  const settled = rest > 0.8 && into < CAT_SPELL - 0.8;
  const pick = n(3);
  let pose = "sit";
  if (settled && pick < 0.35) pose = (rest * 1.6) % 1 < 0.6 ? "lick" : "washed";
  else if (settled && pick > 0.65) pose = "sleep";
  return { dx: to, dir, pose };
}

/**
 * Where a cat startled `age` seconds ago is, having been at offset `from` when
 * it was: it arches its back, facing the rider, then runs off in `dir` (away
 * from them) along its traced ground, and fades out. At a wall or a drop it
 * stops and arches its back again. Returns its offset `dx`, the way it faces,
 * its `pose`, how opaque it is (`alpha`) and whether it has gone (`hidden`).
 */
export function catFlee(fit, from, dir, age) {
  const reach = corgiReach(fit);
  const start = clamp(from, reach.min, reach.max);
  const room = dir < 0 ? start - reach.min : reach.max - start;
  const wanted = Math.max(0, age - CAT_ARCH) * RUN_SPEED;
  const gone = Math.min(room, wanted);
  const standing = age < CAT_ARCH || wanted > room;
  return {
    dx: start + dir * gone,
    dir: standing ? -dir : dir,
    pose: standing ? "arch" : stride(RUN, gone, RUN_STRIDE),
    alpha: clamp((CAT_FLEE - age) / FADE, 0, 1),
    hidden: age >= CAT_FLEE,
  };
}

// ----------------------------------------------------------------------- art

const FUR = { light: "#f1b95d", base: "#d9953a", dark: "#aa6a30", stripe: "#b8643a" };
// Its white chest and paws, nose and tongue, eyes, and the legs on its far side.
const KEYS = { W: "#fffdf4", P: "#e8755b", E: "#3d4a36", K: "#8f5638" };

// Each pose, one cell of the art grid per character: B is its coat, striped
// where `striped` says, and T its tail.
const WALKING = [
  "T.............B..B",
  "T.............BBBB",
  "TT............BEBE",
  ".TBBBBBBBBBBBBBBWP",
  "..BBBBBBBBBBBBBWW.",
  "..BBBBBBBBBBBBBB..",
  "..BBBBBBBBBBBBW...",
];
const SITTING = ["...BBBBBBW", "..BBBBBBBB", "..BBBBBBBB", "..BBBBBKBB"];
const sitting = (rows, foot) => ({ rows: [...rows, ...SITTING, foot, ".TTTTT...."], upright: true });
const POSES = {
  sit: sitting(["......B..B", "......BBBB", "......BEBE", "......BBWP", ".......BWW", "......BBBW", ".....BBBWW", "....BBBBWW"], "TTBBBBBKWW"),
  // Licking a raised paw, and looking up from it.
  lick: sitting(["..........", "..........", ".......B.B", "......BBBB", "......BBKB", "......BBWP", ".....BBBPW", "....BBBBWW"], "TTBBBBBKBW"),
  washed: sitting(["..........", "......B..B", "......BBBB", "......BEBE", "......BBWP", "......BBWW", ".....BBBWW", "....BBBBWW"], "TTBBBBBKBW"),
  sleep: { rows: ["...BBBBB..B..B.", "..BBBBBBB.BBBB.", ".BBBBBBBBBBKBKB", ".BBBBBBBBBBBBWP", ".BBBBBBBTTTTTW.", "..TTTTTTT.WW..."] },
  walkA: { rows: [...WALKING, "..BBB.KK..BBKB....", "..BB...K..BB.K....", ".BB...KK..B..K....", ".WW...K...W..K...."] },
  walkB: { rows: [...WALKING, "..BBBK....BBBK....", "...BBK.....BBK....", "...BBK.....BBK....", "...WWK.....WWK...."] },
  walkC: { rows: [...WALKING, "..KBBB...KBBB.....", ".KK..B..KK..BB....", ".K...BB.K....B....", ".K...WW.K....WW..."] },
  runA: {
    rows: [
      "..............B..B.", "TTT...........BBBB.", "..TTBBBBB....BBBEBE", "...BBBBBBBBBBBBBBWP", "...BBBBBBBBBBBBBWW.",
      "..BBBBBBBBBBBBBB...", ".BBBB...WWWW.BBBB..", "WBB.KK........KBBB.", "W....K.........K.WW",
    ],
  },
  runB: {
    rows: [
      "..............B..B.", "TT............BBBB.", ".TTT..BBBBBB.BBBEBE", "...BBBBBBBBBBBBBBWP", "...BBBBBBBBBBBBBWW.",
      "...BBBBBBBBBBBBB...", "....BBBB.WWBBBBK...", ".....KBBB..BBKK....", ".....WKK..WWK......",
    ],
  },
  arch: {
    rows: [
      "T..............", "TT.............", "TT....BBBB.....", ".TT.BBBBBBBB...", "..TBBBBBBBBBB.B", "...BBBBBBBBBBBB", "...BBBBBBBBBBEB",
      "...BBBWWWWBBBWP", "...BB.....BBW..", "...BK.....BK...", "...BK.....BK...", "...BK.....BK...", "...WW.....WW...",
    ],
  },
};
/** Every pose it can be drawn in. */
export const CAT_POSES = Object.keys(POSES);
const widest = Math.max(...Object.values(POSES).map(({ rows }) => rows[0].length));
/** How tall it stands at its tallest. */
export const CAT_HEIGHT = Math.max(...Object.values(POSES).map(({ rows }) => rows.length)) * 2;
/** Bounds of its art in any pose on level ground: [left, top, right, bottom]. */
export const CAT_BOUNDS = [-widest - 1, -CAT_HEIGHT, widest + 1, 0];

/** A cell's colour in its coat: lit along its back and right, dark underneath, with stripes down its sides. */
function coat(rows, row, column, upright) {
  const filled = (r, c) => (rows[r]?.[c] ?? ".") !== ".";
  if (!filled(row - 1, column) || !filled(row, column + 1)) return FUR.light;
  if (!filled(row, column - 1) || !filled(row + 1, column)) return FUR.dark;
  let striped;
  if (rows[row][column] === "T") striped = (row + column) % 3 === 0;
  // Sat up, its stripes go round its back; on all fours they run down it.
  else if (upright) striped = row > 4 && column < 7 && (row + (column > 5 ? 1 : 0)) % 3 === 0;
  else striped = column <= rows[0].length - 6 && row < rows.length - 4 && (column + (row > 4 ? 1 : 0)) % 3 === 0;
  return striped ? FUR.stripe : FUR.base;
}

/**
 * The cat in `pose`, facing right, standing on the ground `groundAt(x)` gives
 * at each local x. On all fours its body follows a slope; sat up, it stays
 * upright.
 */
export function drawCat({ pixelRect }, pose, groundAt) {
  const { rows, upright = false } = POSES[pose];
  const left = -Math.round(rows[0].length / 2) * 2;
  for (let column = 0; column < rows[0].length; column++) {
    const x = left + column * 2;
    const foot = snap(groundAt(upright ? 0 : x + 1));
    rows.forEach((cells, row) => {
      const cell = cells[column];
      if (cell !== ".") pixelRect(x, foot + (row - rows.length) * 2, 2, 2, KEYS[cell] ?? coat(rows, row, column, upright), 2);
    });
  }
}

