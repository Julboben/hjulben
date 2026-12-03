// @ts-check
// What a shared run brags about: the best story a finished run tells, picked
// from what the results already know. No drawing here, so it can be checked
// without a browser; js/ui/share-run.js draws it onto the card.
import { MEDALS, medalFor } from './trail-schema.js';

/**
 * A rider on the card: the one the player beat or passed, their neighbour on
 * the world board, or the player (`own`). `rank` is their world rank, when known.
 * @typedef {{ name: string | null, time: number, rank?: number, own?: boolean }} CardRider
 */

/**
 * Where a run left the rider on the world board, as the results' ladder
 * shows it (see Standing in js/ui/overlay.js): `ahead` the nearest rider
 * faster than their best, `behind` the nearest at or behind it.
 * @typedef {{ name: string | null, time: number, rank: number }} BoardRider
 * @typedef {{ rank: number, best: number, ahead?: BoardRider | null, behind?: BoardRider | null }} WorldStanding
 */

/**
 * A finished run, as the results show it.
 * @typedef {{
 *   time: number, previousBest: number | null, rider: string | null,
 *   medals: import('./ui/medals.js').MedalTimes | null,
 *   world: WorldStanding | null,
 *   raced: { name: string | null, time: number } | null
 * }} SharedRun  `world` is where the run left the rider on the world board,
 *   once the server has timed it; `raced` the rider whose ghost the run raced,
 *   when it wasn't the player's own.
 */

/**
 * @typedef {{
 *   kind: 'record' | 'ghost' | 'passed' | 'medal' | 'best' | 'first' | 'finish',
 *   headline: string, notable: boolean, rows: CardRider[]
 * }} Story  `notable` for a run worth bragging about, which lights up the
 *   Share button; `rows` the riders the card compares, none when there is no one.
 */

const gap = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b).toFixed(3) + 's';

/**
 * The rider a new best passed on the world board: the one now just behind,
 * when they were ahead of the old best. Null when it passed no one.
 * @param {WorldStanding | null} world
 * @param {number} time
 * @param {number | null} previousBest
 */
export function passedRider(world, time, previousBest) {
  const behind = world?.behind;
  // A rider tied with the new best was caught, not passed.
  return behind && previousBest !== null && time < previousBest && behind.time < previousBest && behind.time > world.best ? behind : null;
}

/**
 * The best story a run tells, best first: a world record, a raced ghost
 * beaten, a rider passed on the world board, a new medal, a new best, a first
 * finish, or just the finish. Only the world board is compared with: a
 * friend never sees this device's.
 * @param {SharedRun} run
 * @returns {Story}
 */
export function runStory({ time, previousBest, rider, medals, world, raced }) {
  const newBest = previousBest === null || time < previousBest;
  const own = { name: rider, time, rank: world && newBest ? world.rank : undefined, own: true };
  // As the results' ladder shows them: the rider just ahead, or the one the
  // player leads, beside the player's best.
  /** @returns {CardRider[]} */
  const ladder = () => {
    if (!world || !(world.ahead || world.behind)) return [];
    const best = { name: rider, time: world.best, rank: world.rank, own: true };
    return world.ahead ? [world.ahead, best] : [best, world.behind];
  };
  /**
   * @param {Story['kind']} kind
   * @param {string} headline
   * @param {CardRider[]} [rows]
   * @returns {Story}
   */
  const story = (kind, headline, notable = false, rows = ladder()) => ({ kind, headline, notable, rows });

  // A tie keeps the older run first, so it takes no record.
  if (world?.rank === 1 && newBest && world.behind?.time !== world.best) return story('record', 'World record!', true);
  // The player's own name on a world ghost means they raced their own best.
  if (raced && time < raced.time && raced.name !== rider) {
    // The rider is beaten, not only their ghost.
    return story('ghost', `Beat ${raced.name || 'a rider'} by ${gap(time, raced.time)}`, true, [own, raced]);
  }
  const passed = passedRider(world, time, previousBest);
  if (passed) return story('passed', `Passed ${passed.name || 'a rider'}`, true, [own, passed]);
  const medal = medalFor(medals, time);
  const before = previousBest === null ? null : medalFor(medals, previousBest);
  if (medal && (before === null || MEDALS.indexOf(medal) < MEDALS.indexOf(before))) {
    return story('medal', medal[0].toUpperCase() + medal.slice(1) + ' medal!', true);
  }
  if (previousBest === null) return story('first', 'First finish');
  if (newBest) return story('best', 'New best!');
  return story('finish', 'Trail completed');
}
