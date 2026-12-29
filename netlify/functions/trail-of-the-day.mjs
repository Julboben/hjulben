// The trail of the day, the same for everyone (see ../lib/trail-of-the-day.mjs).
//   GET /api/trail-of-the-day -> { trail, since, until }
// `trail` is the trail's catalog id, and `since` and `until` when its day
// starts and ends, in milliseconds.
import { HttpError, json, respond } from '../lib/auth.mjs';
import { officialTrailIds } from '../lib/shipped-trails.mjs';
import { trailOfTheDay } from '../lib/trail-of-the-day.mjs';

export default req => respond(async () => {
  if (req.method !== 'GET') throw new HttpError(405, 'method not allowed');
  return json(trailOfTheDay(await officialTrailIds(new URL(req.url).origin)));
});

export const config = { path: '/api/trail-of-the-day' };
