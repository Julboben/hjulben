// @ts-check
// Gamepad buttons by the names on the pad in hand. Prompts name a button by
// its place on the standard layout, as an Xbox pad labels it ({ pad: "A" });
// a PlayStation pad shows its own names, and symbols on its face buttons.

/**
 * Whose labels the pad's buttons carry: a DualShock 4 differs from the
 * DualSense only in naming Select "Share".
 * @typedef {'xbox' | 'dualsense' | 'dualshock'} PadLayout
 */

/** @type {PadLayout} */
let layout = 'xbox';

/** Follows the pad being read (see input.padLayout); prompts drawn after this name its buttons. */
export function setPadLayout(/** @type {PadLayout} */ next) { layout = next; }

export const padLayout = () => layout;

/** Which pads' look the buttons take: their colours, and symbols on the face buttons. */
export const padFamily = () => layout === 'xbox' ? 'xbox' : 'playstation';

const DUALSENSE = {
  A: 'CROSS', B: 'CIRCLE', X: 'SQUARE', Y: 'TRIANGLE',
  LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', SELECT: 'CREATE', START: 'OPTIONS',
};
/** @type {Record<PadLayout, Record<string, string>>} */
const NAMES = { xbox: {}, dualsense: DUALSENSE, dualshock: { ...DUALSENSE, SELECT: 'SHARE' } };

/** The button's name on the pad, as text: for a PlayStation face button, the symbol's name. */
export const padName = (/** @type {string} */ name) => NAMES[layout][name] ?? name;

// PlayStation's face symbols, as 7 × 7 pixels: the pixel font has no glyphs for them.
/** @type {Record<string, string[]>} */
const SYMBOLS = {
  A: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  B: ['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '.#...#.', '..###..'],
  X: ['#######', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'],
  Y: ['...#...', '...#...', '..#.#..', '..#.#..', '.#...#.', '.#...#.', '#######'],
};

/**
 * A face button's symbol on the pad in hand, as pixel runs [x, y, width] on a
 * 7 × 7 grid, or null where its label is text.
 * @param {string} name
 * @returns {number[][] | null}
 */
export function padSymbol(name) {
  const rows = padFamily() === 'playstation' ? SYMBOLS[name] : undefined;
  if (!rows) return null;
  return rows.flatMap((row, y) => [...row.matchAll(/#+/g)].map(run => [run.index, y, run[0].length]));
}
