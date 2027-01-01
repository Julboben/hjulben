// @ts-check
// Scaffolds, trestles and posts: timber and iron built around and under things.
//
// A scaffold fits itself to where it stands (see the fit in prop-placement.js). Copies
// placed side by side, a frame apart, measure as one scaffold, so their lifts
// line up. Its lifts sit on any level terrain planks laid across that row, so
// the rider can ride them; the highest plank sets its height, with a guard rail
// above it. With no planks it rises to the top of the back wall behind it, and
// out in the open it stands a lift or two tall. Lifts it adds of its own carry its
// own boards. A trestle and a post reach from the ground up to whatever is
// built over them.

import { STEEL } from "./city-props.js";
import { IRON } from "./square-props.js";
import { snap } from "./drawing-tools.js";

export const WOOD = { dark: "#4d3f2f", base: "#66543f", plank: "#806244", light: "#856d4f", tip: "#aa8a60", cut: "#c39664" };
const BRICK = { dark: "#71392f", base: "#8d493d", light: "#a65a49" };
const WHITE = { shade: "#f4e9d1", base: "#fffdf4" };
const PAINT = { base: "#568f98" };
const ROPE = { dark: "#aa8a60", base: "#c39664", light: "#d9b884" };
// Debris netting, a mesh the wall behind shows through, with darker folds
// where it hangs from its ties.
const NET = { fold: "#3f6b4f", mesh: "#5f8f62" };
// The flat stones timber poles stand on.
export const PAD = { shade: "#8d7a56", base: "#c2a674", light: "#d9b884" };

/**
 * Each scaffold's frame: where its uprights stand, how far apart its lifts are,
 * how high its guard rail stands over the top one, and how many lifts it has
 * out in the open.
 */
export const SCAFFOLDS = {
  scaffolding: { posts: [-104, 0, 104], lift: 88, rail: 54, alone: 1 },
  "scaffolding-timber": { posts: [-64, 0, 64], lift: 96, rail: 26, alone: 2 },
};
// The tallest a scaffold grows, and how far above it a plank or wall is looked for.
export const SCAFFOLD_REACH = 600;

/**
 * A scaffold's lifts, given the heights above its feet of the level terrain
 * planks across its row and the height to reach when there are none: each
 * `{ y, own }`, with `y` up from its feet (negative) and `own` where it lays
 * its own boards rather than resting on a plank.
 */
export function scaffoldLifts(type, planks, height) {
  const { lift, rail, alone } = SCAFFOLDS[type];
  const target = planks.length ? Math.max(...planks) : Math.max(height ?? alone * lift, lift);
  const lifts = [];
  let level = 0;
  for (;;) {
    const next = level + lift;
    const near = planks
      .filter((plank) => plank >= level + lift * 0.55 && plank <= level + lift * 1.5)
      .sort((a, b) => Math.abs(a - next) - Math.abs(b - next));
    if (near.length) {
      level = near[0];
      lifts.push({ y: -snap(level), own: false });
      continue;
    }
    if (next > target + lift / 2 || next > SCAFFOLD_REACH - rail) break;
    level = next;
    lifts.push({ y: -snap(level), own: true });
  }
  return lifts;
}

/** How high a scaffold with these lifts stands: its guard rail over the top lift. */
export const scaffoldTop = (type, lifts) => lifts.at(-1).y - SCAFFOLDS[type].rail;

// A horizontal tube: lit top, shaded underside.
function tube({ pixelRect }, x, y, width) {
  pixelRect(x, y, width, 2, STEEL.light, 2);
  pixelRect(x, y + 2, width, 2, STEEL.base, 2);
}

function bricks({ pixelRect }, x, y) {
  for (const [dx, dy] of [[0, -8], [10, -8], [20, -8], [4, -16], [14, -16]]) {
    pixelRect(x + dx, y + dy, 10, 8, BRICK.base, 2);
    pixelRect(x + dx, y + dy, 10, 2, BRICK.light, 2);
    pixelRect(x + dx, y + dy, 2, 8, BRICK.dark, 2);
  }
}

/**
 * Tube scaffolding, two bays wide, from its `top` down to the ground: braces
 * zigzagging up its face, its own boards, guard rails and loads on the lifts
 * that have no planks, and debris netting over the top lift of a tall one.
 * `seed` (0…1) picks where its loads stand.
 */
export function drawScaffolding(tools, lifts, groundOffset, seed) {
  const { pixelRect, pixelPath } = tools;
  const { posts } = SCAFFOLDS.scaffolding;
  const [left, , right] = posts;
  const top = scaffoldTop("scaffolding", lifts);
  const floors = [0, ...lifts.map((lift) => lift.y)];
  // One brace a lift, in alternate bays, so they zigzag up the face.
  for (let i = 0; i < lifts.length; i++) {
    const x0 = posts[i % 2] + 4, x1 = posts[i % 2 + 1] - 2;
    const y0 = floors[i] - 6, y1 = floors[i + 1] + 10;
    pixelPath(i % 2 ? [[x0, y0], [x1, y1]] : [[x1, y0], [x0, y1]], STEEL.base, 1, 2);
  }
  let loads = 0;
  for (const { y, own } of lifts) {
    if (!own) continue;
    // Ledger tube under the deck, guard rail above it.
    tube(tools, left, y + 6, right - left + 4);
    tube(tools, left, y - 20, right - left + 4);
    // Boards: lit top, shaded underside, with butt joints.
    pixelRect(left - 6, y, right - left + 16, 6, WOOD.light, 2);
    pixelRect(left - 6, y, right - left + 16, 2, WOOD.tip, 2);
    pixelRect(left - 6, y + 4, right - left + 16, 2, WOOD.base, 2);
    for (const joint of [-60, -14, 36, 80]) pixelRect(joint + snap((seed - 0.5) * 20), y, 2, 6, WOOD.dark, 2);
    // Toe board along the outer edge.
    pixelRect(left - 6, y - 4, right - left + 16, 4, WOOD.base, 2);
    // Bricks on one lift, a paint bucket on the next, on alternate sides.
    const side = (seed < 0.5) === (loads % 2 === 0) ? -1 : 1;
    if (loads % 2 === 0) bricks(tools, side < 0 ? -84 : 28, y - 4);
    else {
      const x = side < 0 ? -76 : 52;
      pixelRect(x, y - 16, 12, 12, WHITE.base, 2);
      pixelRect(x, y - 16, 4, 12, WHITE.shade, 2);
      pixelRect(x, y - 18, 12, 2, STEEL.mid, 2);
      pixelRect(x + 6, y - 12, 2, 6, PAINT.base, 2);
      pixelRect(x + 4, y - 22, 8, 2, STEEL.base, 2);
    }
    loads++;
  }
  if (lifts.length >= 3) {
    for (let y = top + 4; y < lifts.at(-1).y - 26; y += 2)
      for (let x = left; x < right + 4; x += 2) {
        const fold = (x - left) % 26 === 0;
        if (fold || ((x + y) / 2 % 2 === 0 && (y / 2) % 2 === 0)) pixelRect(x, y, 2, 2, fold ? NET.fold : NET.mesh, 2);
      }
  }
  tube(tools, left, top, right - left + 4);
  // Standards down to base plates on the ground, and couplers where the tubes clamp to them.
  for (const x of posts) {
    const foot = snap(groundOffset(x + 2));
    pixelRect(x, top, 2, foot - top, STEEL.base, 2);
    pixelRect(x + 2, top, 2, foot - top, STEEL.light, 2);
    pixelRect(x - 2, foot - 2, 8, 2, STEEL.dark, 2);
    // Under the boards of its own lifts, or under a terrain plank.
    for (const { y, own } of lifts) {
      pixelRect(x, y + (own ? 4 : 12), 4, 4, STEEL.dark, 2);
      if (own) pixelRect(x, y - 20, 4, 4, STEEL.dark, 2);
    }
  }
}

function lash({ pixelRect }, x, y) {
  pixelRect(x - 2, y - 2, 10, 2, ROPE.light, 2);
  pixelRect(x - 2, y + 2, 10, 2, ROPE.base, 2);
  pixelRect(x - 2, y + 6, 10, 2, ROPE.dark, 2);
  pixelRect(x, y - 2, 2, 10, ROPE.base, 2);
}

function ledger({ pixelRect }, x0, x1, y) {
  pixelRect(x0, y, x1 - x0, 2, WOOD.light, 2);
  pixelRect(x0, y + 2, x1 - x0, 2, WOOD.dark, 2);
  pixelRect(x0, y, 2, 4, WOOD.cut, 2);
  pixelRect(x1 - 2, y, 2, 4, WOOD.cut, 2);
}

// A round pole from `top` to `bottom`, lit from the right, `x` its left edge.
function pole({ pixelRect }, x, top, bottom) {
  pixelRect(x, top, 2, bottom - top, WOOD.dark, 2);
  pixelRect(x + 2, top, 2, bottom - top, WOOD.base, 2);
  pixelRect(x + 4, top, 2, bottom - top, WOOD.light, 2);
}

/**
 * Old timber scaffolding, as builders have put up from the pyramids to the
 * cathedrals: round poles lashed together with rope, rough boards laid loose
 * on the lifts, a ladder to the first, bricks and a coil of rope waiting, and
 * a hoist on the middle pole, whose bucket hangs live (drawScaffoldBucket).
 */
export function drawScaffoldingTimber(tools, lifts, groundOffset, seed) {
  const { pixelRect, pixelPath } = tools;
  const { posts } = SCAFFOLDS["scaffolding-timber"];
  const top = scaffoldTop("scaffolding-timber", lifts);
  const floors = [0, ...lifts.map((lift) => lift.y)];
  // A brace across each lift, in alternate bays, behind the boards.
  for (let i = 0; i < lifts.length; i++) {
    const x0 = posts[i % 2] + 4, x1 = posts[i % 2 + 1] + 2;
    const y0 = floors[i] - 6, y1 = floors[i + 1] + 8;
    const line = i % 2 ? [[x1, y0], [x0, y1]] : [[x0, y0], [x1, y1]];
    pixelPath(line, WOOD.base, 2, 2);
    pixelPath(line.map(([x, y]) => [x + 2, y]), WOOD.light, 1, 2);
  }
  // The poles, cut to different heights, each on a flat stone.
  posts.forEach((x, i) => {
    const head = top + [6, -6, 10][i];
    const foot = snap(groundOffset(x + 1));
    pole(tools, x - 2, head, foot);
    pixelRect(x - 2, head, 6, 2, WOOD.cut, 2);
    pixelRect(x - 6, foot - 4, 14, 4, PAD.base, 2);
    pixelRect(x - 6, foot - 4, 14, 2, PAD.light, 2);
  });
  const jog = snap((seed - 0.5) * 12);
  lifts.forEach(({ y, own }, i) => {
    ledger(tools, -80, 80, y);
    if (own) {
      // Rough boards laid loose, overhanging and overlapping.
      const boards = i % 2 ? [[-84, 58], [-30, 52], [18, 66]] : [[-78, 70], [-12, 44], [30, 46]];
      boards.forEach(([x, width], j) => {
        const by = y - 4 - (j === 1 ? 2 : 0);
        pixelRect(x + jog, by, width, 4, j === 1 ? WOOD.light : WOOD.plank, 2);
        pixelRect(x + jog, by, width, 2, WOOD.tip, 2);
        pixelRect(x + jog, by, 2, 4, WOOD.cut, 2);
        pixelRect(x + jog + width - 2, by, 2, 4, WOOD.dark, 2);
      });
    }
    for (const x of posts) lash(tools, x - 2, y);
  });
  // Hand rail over the top lift.
  ledger(tools, -76, 78, top);
  for (const x of posts) lash(tools, x - 2, top);
  // Bricks on the lift below the top, a bucket and a coil of rope on the top.
  const owned = lifts.filter((lift) => lift.own);
  if (owned.length) {
    const below = owned.at(owned.length > 1 ? -2 : -1).y - 4;
    bricks(tools, seed < 0.5 ? -74 : -42, below);
    const high = lifts.at(-1).y - 4;
    pixelRect(-56, high - 8, 16, 8, ROPE.base, 2);
    pixelRect(-54, high - 8, 12, 2, ROPE.light, 2);
    pixelRect(-52, high - 4, 8, 2, ROPE.dark, 2);
  }
  // The hoist: an arm lashed to the top of the middle pole, and its sheave.
  ledger(tools, -2, 40, top - 2);
  lash(tools, -4, top - 2);
  pixelRect(30, top, 8, 8, WOOD.dark, 2);
  pixelRect(32, top + 2, 4, 4, WOOD.tip, 2);
  // A ladder up to the first lift.
  const reach = -lifts[0].y;
  pixelPath([[-56, 0], [-36, -reach - 4]], WOOD.base, 1, 2);
  pixelPath([[-44, 0], [-24, -reach - 4]], WOOD.light, 1, 2);
  for (let y = -8; y > -reach; y -= 10) pixelRect(snap(-54 + (-y / reach) * 20), y, 10, 2, WOOD.tip, 2);
}

/**
 * The rope down from a timber scaffold's hoist and the bucket of mortar at
 * its end, swung `sway` units sideways (see loadSway). It hangs halfway down,
 * however tall the scaffold.
 */
export function drawScaffoldBucket(tools, lifts, sway = 0) {
  const top = scaffoldTop("scaffolding-timber", lifts);
  const end = snap(top + 8 + Math.min(160, Math.max(40, -top / 2)));
  const dx = snap(sway);
  tools.pixelPath([[36, top + 8], [36 + dx, end]], ROPE.dark, 1, 2);
  const pixelRect = (x, ...rest) => tools.pixelRect(x + dx, ...rest);
  // A stave bucket on a rope bail, with an iron band, full of mortar.
  pixelRect(30, end, 2, 6, ROPE.dark, 2);
  pixelRect(40, end, 2, 6, ROPE.dark, 2);
  pixelRect(32, end - 2, 8, 2, ROPE.dark, 2);
  pixelRect(28, end + 6, 16, 16, WOOD.base, 2);
  pixelRect(28, end + 6, 16, 2, WOOD.tip, 2);
  pixelRect(28, end + 6, 2, 16, WOOD.dark, 2);
  pixelRect(36, end + 8, 2, 14, WOOD.light, 2);
  pixelRect(28, end + 14, 16, 2, STEEL.dark, 2);
  pixelRect(30, end + 4, 12, 2, WHITE.shade, 2);
}

/** The trestles: round poles lashed with rope, and squared timbers bolted together. */
export const TRESTLES = new Set(["trestle", "trestle-heavy"]);
// A trestle bay: two posts this far apart.
export const TRESTLE_BAY = 80;
// How far up a trestle and a post reach for something to hold up.
export const POST_REACH = 560;

/**
 * A timber trestle bay holding up a ramp or a walkway: a post at each end
 * from its `floor` up to the `roof` over it (offsets from the anchor, the
 * roof null where nothing is built over it), with ties lashed across and
 * braces zigzagging between them.
 */
export function drawTrestle(tools, posts) {
  const { pixelRect, pixelPath } = tools;
  const xs = [0, TRESTLE_BAY];
  const [a, b] = posts;
  if (a?.roof != null && b?.roof != null) {
    const top = Math.max(a.roof, b.roof) + 18, bottom = Math.min(a.floor, b.floor) - 14;
    const ties = [96, 192, 288, 384, 480].map((h) => -h).filter((y) => y > top && y < bottom);
    const levels = [[a.floor - 6, b.floor - 6], ...ties.map((y) => [y, y]), [a.roof + 10, b.roof + 10]];
    for (let i = 0; i + 1 < levels.length; i++) {
      const [low, high] = [levels[i], levels[i + 1]];
      const line = i % 2 ? [[xs[1], low[1]], [xs[0], high[0]]] : [[xs[0], low[0]], [xs[1], high[1]]];
      pixelPath(line, WOOD.base, 2, 2);
      pixelPath(line.map(([x, y]) => [x, y - 2]), WOOD.light, 1, 2);
    }
    for (const y of ties) ledger(tools, 0, TRESTLE_BAY, y);
    for (const y of ties) for (const x of xs) lash(tools, x - 2, y);
  }
  posts.forEach((post, i) => {
    if (post?.roof == null) return;
    // Into the timber over it, which is drawn in front, so no gap shows.
    pole(tools, xs[i] - 2, post.roof - 2, post.floor);
    pixelRect(xs[i] - 6, post.floor - 4, 14, 4, PAD.base, 2);
    pixelRect(xs[i] - 6, post.floor - 4, 14, 2, PAD.light, 2);
    lash(tools, xs[i] - 2, post.roof + 8);
  });
}

// The squared timbers of a heavy trestle, from the shaded edge to the lit one,
// the stones under its posts, and how far apart its levels are.
const TIMBER = ["#2e1c14", "#4a2f1d", "#6d4628", "#94643a"];
const FOOTING = { base: "#4a4652", light: "#787383" };
const HEAVY_LEVEL = 72;

/**
 * A heavy trestle bay, for a railway, a pier or a wooden coaster: squared posts
 * from the `floor` up to the `roof` like drawTrestle's, beams bolted across
 * every level up from the ground, so they line up from bay to bay, and crossed
 * braces between. Where what it carries slopes down through a level, the beam
 * stops under it and one brace runs up to the taller post.
 */
export function drawHeavyTrestle(tools, posts) {
  const { pixelRect } = tools;
  const [a, b] = posts;
  const levels = [];
  if (a?.roof != null && b?.roof != null) {
    const ground = snap(Math.max(a.floor, b.floor));
    const roof = (x) => a.roof + ((b.roof - a.roof) * x) / TRESTLE_BAY;
    const highest = Math.min(a.roof, b.roof), lowest = Math.max(a.roof, b.roof);
    for (let low = ground; low - 30 > highest; low -= HEAVY_LEVEL) {
      const high = low - HEAVY_LEVEL;
      if (lowest < high - 8) {
        brace(tools, 0, low - 2, TRESTLE_BAY, high + 6);
        brace(tools, TRESTLE_BAY, low - 2, 0, high + 6);
      } else {
        const [short, tall] = a.roof < b.roof ? [TRESTLE_BAY, 0] : [0, TRESTLE_BAY];
        brace(tools, short, Math.max(low - 2, lowest + 12), tall, Math.max(high + 6, highest + 14));
      }
      let from = 0, to = TRESTLE_BAY;
      while (from < to && roof(from) > high - 8) from += 2;
      while (to > from && roof(to) > high - 8) to -= 2;
      if (to - from > 6) {
        pixelRect(from, high - 4, to - from, 2, TIMBER[3], 2);
        pixelRect(from, high - 2, to - from, 4, TIMBER[2], 2);
        pixelRect(from, high + 2, to - from, 2, TIMBER[0], 2);
      }
      levels.push(high);
    }
  }
  posts.forEach((post, i) => {
    if (post?.roof == null) return;
    const x = i * TRESTLE_BAY - 4, top = snap(post.roof) - 2, foot = snap(post.floor);
    TIMBER.forEach((shade, j) => pixelRect(x + j * 2, top, 2, foot - top, shade, 2));
    pixelRect(x - 4, foot - 8, 16, 8, FOOTING.base, 2);
    pixelRect(x - 4, foot - 8, 16, 2, FOOTING.light, 2);
    // An iron plate bolted over each joint.
    for (const y of levels) {
      if (y < post.roof + 8) continue;
      pixelRect(x, y - 4, 8, 8, IRON.shade, 2);
      pixelRect(x + 2, y - 2, 2, 2, IRON.light, 2);
      pixelRect(x + 4, y, 2, 2, IRON.light, 2);
    }
  });
}

/** A squared brace from one point to another, lit along its upper side. */
function brace({ pixelRect }, x0, y0, x1, y1) {
  const steps = Math.abs(x1 - x0) / 2;
  for (let i = 0; i <= steps; i++) {
    const x = x0 + Math.sign(x1 - x0) * i * 2, y = snap(y0 + ((y1 - y0) * i) / steps);
    pixelRect(x, y - 4, 2, 2, TIMBER[3], 2);
    pixelRect(x, y - 2, 2, 4, TIMBER[1], 2);
    pixelRect(x, y + 2, 2, 2, TIMBER[0], 2);
  }
}

/** Half the width of each post's head, the widest part of it. */
export const POSTS = { "post-timber": 28, "post-iron": 20 };
/** How tall a post stands with nothing built over it. */
export const POST_ALONE = 120;

/**
 * A post holding up a roof, an awning or a deck, from its `floor` up to the
 * `roof` over it, both offsets from the anchor. The timber one stands on a
 * stone and braces the beam at its head; the cast-iron one has a stepped foot,
 * a collar and a curled bracket either side.
 */
export function drawPost(tools, type, { floor, roof }) {
  // On the art grid, and never so low that its head meets its foot.
  const foot = snap(floor), top = Math.min(foot - 48, snap(roof));
  (type === "post-iron" ? ironPost : timberPost)(tools, top, foot);
}

function timberPost({ pixelRect }, top, foot) {
  for (let i = 0; i <= 18; i += 2)
    for (const x of [-8 - i, 4 + i]) {
      pixelRect(x, top + 24 - i, 4, 4, WOOD.base, 2);
      pixelRect(x, top + 24 - i, 4, 2, WOOD.light, 2);
    }
  pixelRect(-4, top, 8, foot - top, WOOD.base, 2);
  pixelRect(-4, top, 2, foot - top, WOOD.dark, 2);
  pixelRect(2, top, 2, foot - top, WOOD.light, 2);
  // Cracks along the grain.
  for (let y = top + 36; y < foot - 14; y += 26) pixelRect(-2, y, 2, 10, WOOD.dark, 2);
  // The beam across its head, sawn at both ends.
  pixelRect(-28, top, 56, 8, WOOD.base, 2);
  pixelRect(-28, top, 56, 2, WOOD.tip, 2);
  pixelRect(-28, top + 6, 56, 2, WOOD.dark, 2);
  for (const x of [-28, 26]) pixelRect(x, top, 2, 8, WOOD.cut, 2);
  pixelRect(-8, foot - 6, 16, 6, PAD.base, 2);
  pixelRect(-8, foot - 6, 16, 2, PAD.light, 2);
  pixelRect(-8, foot - 2, 16, 2, PAD.shade, 2);
}

// The cells of an iron bracket, out from the post and down from the roof: the
// curve that carries the plate, and the curl in the corner over it.
const BRACKET = [[2, 20], [4, 18], [4, 16], [6, 14], [8, 12], [10, 10], [12, 8], [14, 8], [16, 6], [18, 4]];
const CURL = [[8, 4], [10, 6], [6, 6], [6, 8], [8, 8]];

function ironPost({ pixelRect }, top, foot) {
  // A round section `half` wide either side of the middle, lit from the right.
  const section = (half, y, height) => {
    pixelRect(-half, y, half * 2, height, IRON.base, 2);
    pixelRect(half - 2, y, 2, height, IRON.light, 2);
  };
  section(2, top, foot - top);
  pixelRect(-8, foot - 4, 16, 4, IRON.shade, 2);
  pixelRect(-8, foot - 4, 16, 2, IRON.light, 2);
  section(6, foot - 10, 6);
  section(4, foot - 18, 8);
  pixelRect(-6, foot - 20, 12, 2, IRON.light, 2);
  pixelRect(-4, top + 24, 8, 2, IRON.light, 2);
  pixelRect(-4, top + 26, 8, 2, IRON.shade, 2);
  section(4, top + 4, 6);
  pixelRect(-20, top, 40, 2, IRON.base, 2);
  pixelRect(-20, top + 2, 40, 2, IRON.shade, 2);
  for (const [out, down] of BRACKET) {
    pixelRect(-out - 2, top + down, 2, 2, IRON.base, 2);
    pixelRect(out, top + down, 2, 2, IRON.light, 2);
  }
  for (const [out, down] of CURL) for (const x of [-out - 2, out]) pixelRect(x, top + down, 2, 2, IRON.base, 2);
}
