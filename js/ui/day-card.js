// @ts-check
// Home's card for the trail of the day: the rider's best time there and
// their place on its world board, or what unlocks the trail. It opens the
// board, so a locked trail can be looked at but not ridden, as everywhere.
import { myStanding } from '../online-leaderboard.js';
import { $, session, timeText, trailKey } from '../state.js';
import { readBest } from '../storage.js';
import { trailOfTheDay } from '../trail-of-the-day.js';
import { officialTrailEntries, trails } from '../trails.js';
import { canRide } from './leaderboard.js';

/** Shows today's trail for the active rider, or no card without either. */
export function syncDayCard() {
  const card = $('menu-day');
  const entry = session.saveGame ? trailOfTheDay()?.entry : null;
  card.hidden = !entry;
  if (!entry) return;
  const key = trailKey(entry);
  const open = canRide(entry);
  const standing = open ? myStanding(key) : null;
  const best = open ? readBest(session.activeSaveSlot, key, trails.length) ?? standing?.time ?? null : null;
  card.dataset.trailId = entry.id;
  card.classList.toggle('locked', !open);
  /** @type {HTMLImageElement} */ ($('menu-day-picture')).src = `trails/${entry.thumbnail}`;
  $('menu-day-name').textContent = entry.name;
  $('menu-day-detail').textContent = !open ? `Finish ${officialTrailEntries[officialTrailEntries.indexOf(entry) - 1].name} to unlock`
    : best === null ? 'Set your first time' : `Beat ${timeText(best)}`;
  $('menu-day-lock').hidden = open;
  $('menu-day-place').hidden = !standing;
  if (standing) {
    $('menu-day-rank').textContent = `#${standing.rank}`;
    $('menu-day-total').textContent = `of ${standing.total}`;
  }
}
