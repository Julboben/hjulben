// The trail of the day: one official trail, the same for everyone, that
// changes at midnight in Copenhagen. It follows from the date and the career
// alone, so nothing is stored, and the dev server can tell it too.
import { createHash } from 'node:crypto';

const DAY_MS = 86_400_000;
// Days go round the career's first, middle and last third, so however far a
// rider has come, a trail from its easy start is never more than two days off.
const PARTS = 3;

const COPENHAGEN = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen', hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});

/** What a clock in Copenhagen shows at `time`, as if it were UTC. */
function copenhagenClock(time) {
  const part = Object.fromEntries(COPENHAGEN.formatToParts(time).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
}

/** When day number `day` (counted from 1970) starts in Copenhagen. Its clocks change later in the night, so the offset at midnight UTC is midnight's own. */
function startOfDay(day) {
  const utc = day * DAY_MS;
  return utc - (copenhagenClock(utc) - utc);
}

const shuffleKey = id => createHash('sha256').update(id).digest('hex');

/**
 * The trail of the day at `now`, and when its day starts and ends. Each part
 * of the career goes through its trails in a shuffled order that stays the
 * same, so none comes back before the rest of its part has had a day.
 * @param {string[]} ids the official trails' catalog ids, in career order
 * @returns {{ trail: string, since: number, until: number }}
 */
export function trailOfTheDay(ids, now = Date.now()) {
  const day = Math.floor(copenhagenClock(now) / DAY_MS);
  const part = day % PARTS;
  const from = index => Math.round(index * ids.length / PARTS);
  const trails = ids.slice(from(part), from(part + 1)).sort((a, b) => (shuffleKey(a) < shuffleKey(b) ? -1 : 1));
  return { trail: trails[Math.floor(day / PARTS) % trails.length], since: startOfDay(day), until: startOfDay(day + 1) };
}
