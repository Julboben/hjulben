// @ts-check
// How a shared run's picture frames the finish: which view shows both riders,
// and where their name tags go. No drawing here, so it can be checked without
// a browser; js/ui/share-run.js draws it onto the card.

/** The card's size: what chat apps and Discord show whole. */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
/** The trail's scene across the top of the card, in card pixels. */
export const SCENE_HEIGHT = 300;
/**
 * The usual view of the trail in world units, at two device pixels per art
 * pixel, as its thumbnail is drawn.
 */
export const SCENE = { width: CARD_WIDTH / 2, height: SCENE_HEIGHT / 2, scale: 2 };
/** Zoomed out to show a rider beaten by a long way: twice the trail at half the detail. */
export const WIDE_SCENE = { width: CARD_WIDTH, height: SCENE_HEIGHT, scale: 1 };
/** Where the framed point lands, as fractions of the view. */
export const SCENE_ANCHOR = /** @type {[number, number]} */ ([0.5, 0.6]);
export const TAG_HEIGHT = 34;
// The gap between a tag and the point it marks, which its pointer fills.
const TAG_GAP = 10;
// How far above a bike's axles its name tag points, in world units; how
// close two riders' tags may come, in card pixels, before one goes above the
// other, and by how much.
const TAG_LIFT = 38;
const TAG_ROOM = 280;
const TAG_STACK = 46;
// The least room between a tag and the scene's sides, and its top.
const TAG_INSET = 16;
const TAG_TOP = 8;
// Where the tag of a rider out of view above goes: clear of the player's own.
const ABOVE_TOP = 12;
// Room around the midpoint of a bike's axles for its wheels, below and to
// either side, in world units.
const WHEEL_ROOM = 16;
const BIKE_REACH = 36;
// The top of the trail's name, bottom left in the scene, which would hide a
// rider behind it.
const NAME_TOP = 224;
// The game's name in the top right corner, which a tag level with it stays clear of.
const LOGO_ROOM = 170;
const LOGO_BOTTOM = 58;

/**
 * @typedef {{ x: number, y: number }} Point
 * @typedef {'left' | 'right' | 'above' | 'below'} Side
 * @typedef {{ view: typeof SCENE, focus: Point, beyond: Side | null }} Frame
 *   `focus` the point of the trail at SCENE_ANCHOR; `beyond` the side of the
 *   view the rival is out on, null when they are in it or there is none.
 * @typedef {{ x: number, y: number, side?: Side | null }} Spot  Where a tag
 *   points, in card pixels, or the side its rider is out of view on.
 */

/** Card pixels per world unit. */
const zoom = (/** @type {typeof SCENE} */ view) => CARD_WIDTH / view.width;

/**
 * Whether two riders' tags would hide each other, or the lower one's the
 * upper bike, so the rival's goes above both. The distances are in card pixels.
 */
const stacked = (/** @type {number} */ gap, /** @type {number} */ rise, /** @type {number} */ scale) =>
  gap < TAG_ROOM && rise < (TAG_LIFT + WHEEL_ROOM) * scale + TAG_HEIGHT + TAG_GAP;

/**
 * Frames the finish: both riders with their tags, zoomed out if need be, or
 * else the player alone, when the rival is too far off in either direction.
 * @param {Point} own the midpoint of the player's axles
 * @param {number} facing
 * @param {Point | null} rival
 * @param {number} nameEnd where the trail's name ends, in card pixels
 * @returns {Frame}
 */
export function frameFinish(own, facing, rival, nameEnd) {
  if (!rival) return { view: SCENE, focus: own, beyond: null };
  const gap = Math.abs(own.x - rival.x), rise = Math.abs(own.y - rival.y);
  const lower = own.y > rival.y ? own : rival, middle = (own.x + rival.x) / 2;
  for (const { view, reach } of [{ view: SCENE, reach: 0.7 }, { view: WIDE_SCENE, reach: 0.8 }]) {
    const scale = zoom(view), anchor = SCENE_HEIGHT * SCENE_ANCHOR[1];
    // The upper rider's height on the card: the two evenly about the anchor,
    // or lower if the tags over them need the room.
    const tags = TAG_TOP + TAG_HEIGHT + TAG_GAP + TAG_LIFT * scale + (stacked(gap * scale, rise * scale, scale) ? TAG_STACK : 0);
    const upper = Math.max(anchor - rise * scale / 2, tags);
    const overName = CARD_WIDTH * SCENE_ANCHOR[0] + (lower.x - middle - BIKE_REACH) * scale < nameEnd;
    const floor = overName ? NAME_TOP : SCENE_HEIGHT;
    if (gap >= view.width * reach || upper + (rise + WHEEL_ROOM) * scale > floor) continue;
    return { view, focus: { x: middle, y: Math.min(own.y, rival.y) + (anchor - upper) / scale }, beyond: null };
  }
  const beyond = rise > gap ? (rival.y < own.y ? 'above' : 'below') : rival.x < own.x ? 'left' : 'right';
  // Off centre, with the open side towards a rival out to the side, whose
  // tag goes there, or else behind the player.
  const open = beyond === 'left' ? -1 : beyond === 'right' ? 1 : -facing;
  return { view: SCENE, focus: { x: own.x + open * SCENE.width * 0.15, y: own.y }, beyond };
}

/**
 * Where the riders' tags point in a frame.
 * @param {Frame} frame
 * @param {Point} own
 * @param {Point | null} rival
 * @returns {{ own: Spot, rival: Spot | null }}
 */
export function tagSpots({ view, focus, beyond }, own, rival) {
  const scale = zoom(view);
  const spot = (/** @type {Point} */ { x, y }) => ({
    x: CARD_WIDTH * SCENE_ANCHOR[0] + (x - focus.x) * scale,
    y: SCENE_HEIGHT * SCENE_ANCHOR[1] + (y - TAG_LIFT - focus.y) * scale,
  });
  const mine = spot(own);
  if (!rival) return { own: mine, rival: null };
  if (beyond) return { own: mine, rival: { ...mine, side: beyond } };
  const theirs = spot(rival);
  if (stacked(Math.abs(theirs.x - mine.x), Math.abs(theirs.y - mine.y), scale)) theirs.y = Math.min(theirs.y, mine.y) - TAG_STACK;
  return { own: mine, rival: theirs };
}

/**
 * The top left corner of a tag `width` wide.
 * @param {Spot} spot
 * @param {number} width
 * @param {number} nameEnd where the trail's name, bottom left in the scene, ends
 * @returns {{ left: number, top: number }}
 */
export function tagCorner({ x, y, side }, width, nameEnd) {
  const right = CARD_WIDTH - TAG_INSET - width;
  // Beside the trail's name, or at the top when a long one leaves no room.
  if (side === 'below' && right >= nameEnd + TAG_INSET) return { left: right, top: SCENE_HEIGHT - TAG_INSET - TAG_HEIGHT };
  const top = side === 'above' || side === 'below' ? ABOVE_TOP : Math.round(y - TAG_HEIGHT - TAG_GAP);
  if (side === 'left') return { left: TAG_INSET, top };
  if (side === 'right') return { left: right, top };
  const furthest = top < LOGO_BOTTOM ? CARD_WIDTH - LOGO_ROOM - width : right;
  return { left: Math.max(TAG_INSET, Math.min(furthest, Math.round(x - width / 2))), top };
}
