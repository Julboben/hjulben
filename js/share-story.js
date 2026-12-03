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
 * faster than their best, `behind` the nearest at or behind it; `improved`
 * whether the run bettered their best there, which may come from another
 * device and be faster than this one's.
 * @typedef {{ name: string | null, time: number, rank: number }} BoardRider
 * @typedef {{ rank: number, best: number, improved: boolean, ahead?: BoardRider | null, behind?: BoardRider | null }} WorldStanding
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
 *   kind: 'took' | 'record' | 'beat' | 'medal' | 'best' | 'first' | 'finish',
 *   headline: string, notable: boolean, rows: CardRider[]
 * }} Story  `notable` for a run worth bragging about, which lights up the
 *   Share button; `rows` the riders the card compares, none when there is no one.
 */

const gap = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b).toFixed(3) + 's';

/**
 * The rider a new best passed on the world board: the one now just behind,
 * when they were ahead of the old best, or a first finish put the player
 * ahead of them. Null when it passed no one, or didn't better the rider's
 * best on the board, which may be faster than this device's.
 * @param {WorldStanding | null} world
 * @param {number} time
 * @param {number | null} previousBest
 */
export function passedRider(world, time, previousBest) {
  const behind = world?.behind;
  const before = previousBest ?? Infinity;
  // A rider tied with the new best was caught, not passed.
  return behind && world.improved && time < before && behind.time < before && behind.time > world.best ? behind : null;
}

/**
 * The best story a run tells, best first: the world record taken from
 * someone or bettered, a rider beaten (passed on the world board, or whose
 * ghost the run raced and beat), a new medal, a new best, a first finish, or
 * just the finish. Only the world board is compared with: a friend never
 * sees this device's.
 * @param {SharedRun} run
 * @returns {Story}
 */
export function runStory({ time, previousBest, rider, medals, world, raced }) {
  const newBest = previousBest === null || time < previousBest;
  // The run's world rank, when it is the rider's best there.
  const own = { name: rider, time, rank: world?.improved ? world.rank : undefined, own: true };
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

  const passed = passedRider(world, time, previousBest);
  // A tie keeps the older run first, so it takes no record; nor does a run
  // that only bettered this device's best while the board has a faster one.
  if (world?.rank === 1 && world.improved && world.behind?.time !== world.best) {
    return passed ? story('took', `Took the world record from ${passed.name || 'a rider'}`, true) : story('record', 'New world record!', true);
  }
  if (passed) return story('beat', `Beat ${passed.name || 'a rider'} by ${gap(time, passed.time)}`, true, [own, passed]);
  // The player's own name on a world ghost means they raced their own best.
  if (raced && time < raced.time && raced.name !== rider) {
    return story('beat', `Beat ${raced.name || 'a rider'} by ${gap(time, raced.time)}`, true, [own, raced]);
  }
  const medal = medalFor(medals, time);
  const before = previousBest === null ? null : medalFor(medals, previousBest);
  if (medal && (before === null || MEDALS.indexOf(medal) < MEDALS.indexOf(before))) {
    return story('medal', medal[0].toUpperCase() + medal.slice(1) + ' medal!', true);
  }
  if (previousBest === null) return story('first', 'First finish');
  if (newBest) return story('best', 'New best!');
  return story('finish', 'Trail completed');
}
