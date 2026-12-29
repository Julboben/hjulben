// @ts-check
// The trail of the day, which the server chooses for everyone (see
// netlify/lib/trail-of-the-day.mjs). The device keeps the answer until the day
// is over, so it is asked for once a day and shows at once, offline too.
import { store } from './local-store.js';
import { officialTrailEntries } from './trails.js';

const API = '/api/trail-of-the-day';
const DAY_KEY = 'hjulben-trail-of-the-day-v1';
/** Fired on window when a new trail of the day has arrived. */
export const TRAIL_OF_THE_DAY_EVENT = 'hjulben:trail-of-the-day';

/** @typedef {{ trail: string, since: number, until: number }} Day the trail's catalog id, and when its day starts and ends */

/** @type {Day | null | undefined} undefined until it is read from storage */
let known;
let pending = false;

/** @returns {Day | null} `data`, if it is a day */
const toDay = data => (typeof data?.trail === 'string' && Number.isFinite(data.since) && Number.isFinite(data.until)
  ? { trail: data.trail, since: data.since, until: data.until } : null);

function readDay() {
  if (known !== undefined) return known;
  try {
    known = toDay(JSON.parse(store().getItem(DAY_KEY) || 'null'));
  } catch (_) {
    known = null;
  }
  return known;
}

/**
 * Today's trail and when its day starts and ends, or null while it isn't
 * known, or when this version of the game doesn't have it.
 * @returns {{ entry: any, since: number, until: number } | null}
 */
export function trailOfTheDay() {
  const day = readDay();
  if (!day || Date.now() >= day.until) return null;
  const entry = officialTrailEntries.find(({ id }) => id === day.trail);
  return entry ? { entry, since: day.since, until: day.until } : null;
}

/** Asks the server for today's trail, unless it is known. Fires TRAIL_OF_THE_DAY_EVENT when it arrives. */
export function refreshTrailOfTheDay() {
  if (pending || trailOfTheDay()) return;
  pending = true;
  fetch(API, { signal: AbortSignal.timeout(5000) })
    .then(res => (res.ok ? res.json() : Promise.reject(res.status)))
    .then(data => {
      known = toDay(data);
      try {
        store().setItem(DAY_KEY, JSON.stringify(known));
      } catch (_) {
        // Kept for this visit, then.
      }
      window.dispatchEvent(new CustomEvent(TRAIL_OF_THE_DAY_EVENT));
    })
    .catch(() => {})
    .finally(() => { pending = false; });
}
