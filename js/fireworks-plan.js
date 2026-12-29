// @ts-check
// What the fireworks for a new world record are (see fireworks.js), and where
// each of them goes off for what the view has room for. DOM-free, so the
// tests can plan a show for any view.
import { TAU } from './config.js';

/**
 * The kinds of burst. `count` stars open to `reach` times the show's size,
 * round `core` stars of another colour. `drag` is how fast they lose speed
 * (per second), `fall` how hard they are pulled down (pixels per second
 * squared), `life` how long they burn (s), and `trail` how long a tail they
 * draw (s), in `steps` pixels.
 */
export const KINDS = {
  peony: { count: 57, core: 18, reach: 1, drag: 2.6, fall: 24, life: 1.7, trail: .16, steps: 4 },
  ring: { count: 38, core: 14, reach: 1.05, drag: 2.8, fall: 20, life: 1.6, trail: .1, steps: 3 },
  palm: { count: 15, core: 0, reach: 1.15, drag: 1.9, fall: 57, life: 1.9, trail: .42, steps: 14 },
  willow: { count: 38, core: 0, reach: 1.2, drag: 1.7, fall: 37, life: 3, trail: .6, steps: 14 },
};

/** @typedef {'gold' | 'red' | 'blue' | 'green' | 'violet' | 'pink'} Hue */

/**
 * The show: when each rocket leaves (s), its side of the card (-1 left, 1
 * right, 0 over it), what it bursts into, in which colour, and its core's.
 * @type {[number, number, keyof typeof KINDS, Hue, Hue][]}
 */
export const SHOW = [
  // A gold pair straight away, one either side of the card.
  [0, -1, 'peony', 'gold', 'red'], [.12, 1, 'peony', 'gold', 'blue'],
  [.95, 1, 'ring', 'pink', 'gold'], [1.35, -1, 'palm', 'green', 'gold'],
  [1.95, 1, 'peony', 'violet', 'pink'], [2.35, -1, 'ring', 'blue', 'gold'],
  [2.9, 1, 'palm', 'red', 'gold'], [3.2, -1, 'peony', 'green', 'gold'],
  // The finale: gold willows right across the view, that hang and trickle down.
  [4.1, -1, 'willow', 'gold', 'gold'], [4.22, 1, 'willow', 'gold', 'gold'],
  [4.5, -1, 'peony', 'red', 'gold'], [4.62, 1, 'peony', 'blue', 'gold'],
  [4.9, 0, 'willow', 'gold', 'gold'],
];

/** The part of the view, from the top down, that bursts open in: high enough to be in the sky. */
const SKY = [.06, .36];
/** How much smaller the show is inside a cave. */
const CAVE_SIZE = .55;
/** How far round the rider (pixels) the air belongs to their cave. */
const OVERHEAD = 24;
/** How many places are tried for each burst. */
const TRIES = 160;
/** How much of its bursts must be in sight for a show to go off behind the scene. */
const ENOUGH_ROOM = .5;
/** Beside the card there must be room for a burst (pixels); else they go off over it. */
const NARROW = 60;

/**
 * @typedef {{ left: number, right: number, top: number, bottom: number }} Box
 * @typedef {{ canvas: OffscreenCanvas, solid: Uint8Array }} Outline what stands
 *   in front of the sky, or of a cave's back walls: drawn, and 1 for each such pixel
 * @typedef {{ width: number, height: number, card: Box, notices: Box[], rider: { x: number, y: number },
 *   outline: (cave: boolean) => Outline }} View everything in the scene's pixels
 * @typedef {{ x: number, y: number, radius: number, open: number }} Place `open` is how much of the burst is in sight, 0 to 1
 */

/**
 * The open air of the cave the rider is in, down to where they are, but not
 * the passages beside it: 1 for each of its pixels, and the list of them.
 * @param {View} view @param {Uint8Array} solid
 */
function caveAir({ width, rider }, solid) {
  const inside = new Uint8Array(solid.length);
  /** @type {number[]} */ const pixels = [];
  const end = Math.min(solid.length, Math.ceil(rider.y) * width);
  const enter = (/** @type {number} */ x, /** @type {number} */ y) => {
    const at = y * width + x;
    if (x < 0 || x >= width || at < 0 || at >= end || solid[at] || inside[at]) return;
    inside[at] = 1;
    pixels.push(at);
  };
  // From all round the rider's head, as the dust over it leaves pockets of air.
  for (let y = -OVERHEAD; y <= 0; y++) for (let x = -OVERHEAD; x <= OVERHEAD; x++) enter(Math.round(rider.x) + x, Math.round(rider.y) + y);
  for (let i = 0; i < pixels.length; i++) {
    const x = pixels[i] % width, y = Math.floor(pixels[i] / width);
    enter(x - 1, y);
    enter(x + 1, y);
    enter(x, y - 1);
    enter(x, y + 1);
  }
  return { inside, pixels };
}

/**
 * Where each burst of the show opens, by what the view has room for: high in
 * the open sky, else small inside the cave the rider is in, else in front of
 * everything. `outline` is what hides the show, null in front of everything.
 * @param {View} view
 * @returns {{ setting: 'sky' | 'cave' | 'front', outline: Outline | null, places: Place[] }}
 */
export function planShow(view, random = Math.random) {
  const { width, height, card } = view;
  const narrow = card.left < NARROW;
  const size = narrow ? Math.min(30, Math.max(20, card.top * .3)) : Math.min(40, card.left * .3);
  const sizes = SHOW.map(([, , kind], index) => size * KINDS[kind].reach * (.85 + random() * .3) * (index < 2 ? 1.15 : 1));

  /** Whether `x` is on the `lane` side of the card. */
  const beside = (/** @type {number} */ lane, /** @type {number} */ x, /** @type {number} */ radius) => {
    if (lane === 0) return Math.max(0, 1 - Math.abs(x / width - .5) * 4);
    const edge = narrow ? width / 2 : lane < 0 ? card.left - radius * .6 : card.right + radius * .6;
    return (x - edge) * lane > 0 ? 1 : 0;
  };

  /** @param {Outline} outline @param {boolean} cave */
  function choose({ solid }, cave) {
    const air = cave ? caveAir(view, solid) : null;
    const isOpen = (/** @type {number} */ at) => (air ? air.inside[at] === 1 : !solid[at]);
    const covers = [card, ...view.notices];
    const inSight = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && x < width - 1 && y >= 0 && y < height - 1 && isOpen(Math.round(y) * width + Math.round(x)) &&
      !covers.some(box => x > box.left && x < box.right && y > box.top && y < box.bottom);
    /** @returns {number} how much of a burst is in sight */
    const openness = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ radius) => {
      let open = 0;
      for (let ring = 1; ring <= 3; ring++) {
        for (let i = 0; i < 12; i++) {
          const angle = TAU * i / 12, out = radius * ring / 3;
          if (inSight(x + Math.cos(angle) * out, y + Math.sin(angle) * out)) open++;
        }
      }
      return open / 36;
    };
    /** Somewhere it might open: in the cave, or high in the sky. */
    const anywhere = () => {
      if (!air) return { x: random() * width, y: height * (SKY[0] + random() * (SKY[1] - SKY[0])) };
      const at = air.pixels[Math.floor(random() * air.pixels.length)] ?? 0;
      return { x: at % width, y: Math.floor(at / width) };
    };

    /** @type {Place[]} */ const places = [];
    SHOW.forEach(([, lane], index) => {
      const radius = sizes[index] * (cave ? CAVE_SIZE : 1);
      /** @type {Place} */ let best = { x: width / 2, y: height * SKY[0], radius, open: 0 };
      let most = -Infinity;
      for (let i = 0; i < TRIES; i++) {
        const { x, y } = anywhere();
        const open = openness(x, y, radius);
        // Clear of the two before it, which are still burning.
        const crowd = places.slice(-2).reduce((worst, other) => Math.max(worst, 1 - Math.hypot(other.x - x, other.y - y) / (radius * 2.4)), 0);
        const score = Math.min(open, .92) + beside(lane, x, radius) * .3 - crowd * .45 + random() * .1;
        if (score > most) { most = score; best = { x, y, radius, open }; }
      }
      places.push(best);
    });
    return places;
  }

  for (const cave of [false, true]) {
    const outline = view.outline(cave), places = choose(outline, cave);
    if (places.reduce((sum, { open }) => sum + open, 0) / places.length > ENOUGH_ROOM) return { setting: cave ? 'cave' : 'sky', outline, places };
  }
  const places = SHOW.map(([, lane], index) => {
    const radius = sizes[index], margin = Math.min(radius, width / 4);
    const x = lane === 0 ? width / 2
      : narrow ? width * (.5 + lane * (.12 + random() * .26))
        : lane < 0 ? card.left * (.28 + random() * .42) : width - (width - card.right) * (.28 + random() * .42);
    const y = narrow || lane === 0 ? card.top * (.55 + random() * .2) : height * (.24 + random() * .2);
    return { x: Math.min(width - margin, Math.max(margin, x)), y, radius, open: 1 };
  });
  return { setting: 'front', outline: null, places };
}
