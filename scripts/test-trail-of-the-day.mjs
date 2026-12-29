// Checks how the server chooses the trail of the day: the days it starts and
// ends on in Copenhagen, summer time included, and the order the trails come in.
//
//   node scripts/test-trail-of-the-day.mjs
import assert from 'node:assert/strict';
import handler from '../netlify/functions/trail-of-the-day.mjs';
import { useSiteFiles } from '../netlify/lib/shipped-trails.mjs';
import { trailOfTheDay } from '../netlify/lib/trail-of-the-day.mjs';
import { readJson } from './lib/trails.mjs';

const ids = readJson('trails/catalog.json').trails.filter(({ source }) => source === 'official').map(({ id }) => id);
const HOUR = 3_600_000;
const at = iso => trailOfTheDay(ids, Date.parse(iso));
const span = iso => { const { since, until } = at(iso); return [since, until].map(time => new Date(time).toISOString()); };

// Midnight in Copenhagen is 23:00 UTC in winter and 22:00 in summer, and the
// days the clocks change on last 23 and 25 hours.
assert.deepEqual(span('2027-01-15T12:00:00Z'), ['2027-01-14T23:00:00.000Z', '2027-01-15T23:00:00.000Z']);
assert.deepEqual(span('2027-07-15T12:00:00Z'), ['2027-07-14T22:00:00.000Z', '2027-07-15T22:00:00.000Z']);
assert.deepEqual(span('2027-03-28T12:00:00Z'), ['2027-03-27T23:00:00.000Z', '2027-03-28T22:00:00.000Z']);
assert.deepEqual(span('2027-10-31T12:00:00Z'), ['2027-10-30T22:00:00.000Z', '2027-10-31T23:00:00.000Z']);
assert.equal(at('2027-01-15T22:59:59Z').trail, at('2027-01-14T23:00:00Z').trail, 'a trail keeps its day to the last second');
assert.notEqual(at('2027-01-15T23:00:00Z').trail, at('2027-01-15T22:59:59Z').trail, 'and midnight brings the next');

// Two years on end, each day starting as the one before it ends.
const days = [];
let time = Date.parse('2027-01-01T12:00:00Z');
for (let i = 0; i < 730; i++) {
  const day = trailOfTheDay(ids, time);
  if (i) assert.equal(day.since, days.at(-1).until);
  assert.ok(day.since <= time && time < day.until && ids.includes(day.trail));
  days.push(day);
  time = day.until + 12 * HOUR;
}
const chosen = days.map(({ trail }) => trail);
assert.equal(new Set(chosen).size, ids.length, 'every official trail gets a day');
const easy = new Set(ids.slice(0, Math.round(ids.length / 3)));
for (let i = 0; i + 3 <= chosen.length; i++) assert.equal(chosen.slice(i, i + 3).filter(id => easy.has(id)).length, 1, 'every three days have one of the career\'s first trails');
const soonest = Math.floor(ids.length / 3) * 3;
chosen.forEach((id, i) => assert.ok(!chosen.slice(i + 1, i + soonest).includes(id), `${id} is back too soon`));

useSiteFiles(async path => readJson(path.slice(1)));
const ask = method => handler(new Request('https://h.julben.dk/api/trail-of-the-day', { method }));
const answer = await ask('GET');
assert.equal(answer.status, 200);
assert.deepEqual(await answer.json(), trailOfTheDay(ids), 'the API tells today\'s');
assert.equal((await ask('POST')).status, 405);

console.log('Trail of the day: its days, its order and the API hold.');
