// Trail ids and the career: an official or bonus trail is known by its file
// name without its number, so moving it keeps its leaderboard, best times
// and replay, and the trails a save has open are worked out from the trails
// it finished, so moving or adding trails never locks anyone out.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { trailHash } from '../js/trail-hash.js';
import { catalogId } from './generate-trail-catalog.mjs';
import { replayFile, repoRoot } from './lib/trails.mjs';

// --- Ids ---------------------------------------------------------------------------

assert.equal(catalogId('official', '05-windmill-hills'), 'official:windmill-hills', 'the number only sets the order');
assert.equal(catalogId('bonus', '01-the-bonny-tyler'), 'bonus:the-bonny-tyler');
assert.equal(catalogId('official', 'no-number'), 'official:no-number');
assert.equal(catalogId('custom', '04-my-trail'), 'custom:04-my-trail', 'custom trails keep their whole name');

// Every official and bonus file is in the catalog under its own id, and two
// files that only differ in their number would share one.
const catalog = JSON.parse(readFileSync(repoRoot + 'trails/catalog.json', 'utf8'));
for (const source of ['official', 'bonus']) {
  const files = readdirSync(repoRoot + 'trails/' + source).filter(file => file.endsWith('.json'));
  const ids = files.map(file => catalogId(source, file.replace(/\.json$/, '')));
  assert.equal(new Set(ids).size, ids.length, `no two ${source} files share an id`);
  for (const id of ids) assert.ok(catalog.trails.some(entry => entry.id === id), `${id} is in the catalog (run npm run trails)`);
}
assert.equal(replayFile({ id: 'official:windmill-hills' }), 'windmill-hills.json', 'a replay is named by the id');

// --- The open trails -------------------------------------------------------------

// trails.js loads the catalogs when imported, and state.js asks the window
// about reduced motion.
globalThis.window = /** @type {any} */ ({ matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {} });
globalThis.localStorage = /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {} });
globalThis.fetch = /** @type {any} */ (async url => {
  const path = fileURLToPath(url);
  if (!existsSync(path)) return { ok: false, status: 404 };
  const body = JSON.parse(readFileSync(path, 'utf8'));
  if (path.endsWith('/trails/catalog.json')) body.trails[0].hash = '00000000';
  return { ok: true, headers: new Headers(), json: async () => body };
});
const { bonusTrailEntries, officialTrailEntries } = await import('../js/trails.js');
const { progressOf, trailKey, unlockedOf } = await import('../js/state.js');
const first = officialTrailEntries[0];
assert.equal(trailKey(first), `${first.id}@${trailHash(first.trail)}`, 'a local trail file takes precedence over a stale catalog hash');
const last = officialTrailEntries.length - 1;
const finished = (...indices) => ({ bestTimes: Object.fromEntries(indices.map(index => [trailKey(officialTrailEntries[index]), 10])) });

assert.equal(unlockedOf(null), 0, 'without a save only the first trail is open');
assert.equal(unlockedOf(finished()), 0);
assert.equal(unlockedOf(finished(0)), 1, 'finishing a trail opens the next');
assert.equal(unlockedOf(finished(0, 1, 2)), 3);
assert.equal(unlockedOf(finished(last)), last, 'finishing the last trail opens nothing past it');
// A trail edited since is still finished: its best time is under an older hash.
const edited = { bestTimes: { [officialTrailEntries[2].id + '@00000000']: 10 } };
assert.equal(unlockedOf(edited), 3, 'a trail counts as finished under any version of it');
// A trail added before ones already finished doesn't lock them: the trails
// finished stay open, whatever their place.
assert.equal(unlockedOf(finished(0, 1, 3, 4)), 5, 'trails finished stay open when a new one comes before them');
// The stored place is ignored: a save from before keeps what it finished, by id.
assert.equal(unlockedOf({ ...finished(0), unlocked: 9 }), 1, 'the stored place is not used');

assert.equal(progressOf({ ...finished(0, 1), unlocked: 9, achievements: {}, stats: {} }).trails, 2, 'progress counts the trails finished, not the stored place');

// ?debug=1 opens every trail, without counting any as finished.
globalThis.location = /** @type {any} */ ({ hostname: 'localhost', search: '?debug=1' });
assert.equal(unlockedOf(finished()), last, 'debug mode opens every trail');
assert.equal(progressOf({ ...finished(0), achievements: {}, stats: {} }).trails, 1, 'and counts only what was finished');
globalThis.location = /** @type {any} */ ({ hostname: '192.168.1.20', search: '?debug=1' });
assert.equal(unlockedOf(finished()), last, 'and works on the local network, for testing on a phone');
for (const hostname of ['example.com', 'deploy-preview-1--example.netlify.app', '10.example.com']) {
  globalThis.location = /** @type {any} */ ({ hostname, search: '?debug=1' });
  assert.equal(unlockedOf(finished()), 0, `but never on a public address such as ${hostname}`);
}
delete globalThis.location;

// --- Gear in the Garage ----------------------------------------------------------

const { lookItem, newlyUnlockedItems, ownsWith } = await import('../js/cosmetics.js');
const { lookItemProgress, markGearSeen, unseenGear } = await import('../js/state.js');
const rider = (save = {}) => ({ playerId: 'rider-1', ...finished(), achievements: {}, stats: {}, ...save });
const gearProgress = (slot, id, save) => lookItemProgress(lookItem(slot, id), progressOf(rider(save)));
assert.equal(gearProgress('outfit', 'dungarees', { stats: { apples: 137 } }), '137 / 500', 'a locked item counts towards its lifetime goal');
assert.equal(gearProgress('bike', 'classic', finished(0, 1)), '2 / ' + officialTrailEntries.length, 'and towards a career goal');
assert.equal(gearProgress('outfit', 'prisoner', {}), '', 'a secret achievement keeps its goal to itself');
assert.equal(gearProgress('outfit', 'mx', {}), '', 'an item everyone has counts nothing');

// A rider with no record has seen what they had won; what they win after is new until seen.
assert.deepEqual(unseenGear(rider()), [], 'a rider from before the badges starts with nothing new');
const won = rider(finished(0, 1, 2));
// Three trails win the hoodie. Times of 10 seconds win gold on two of them,
// which is far from the ten golds the tuxedo asks for.
assert.deepEqual(unseenGear(won), ['outfit:hoodie'], 'gear is new once won');
assert.equal(gearProgress('outfit', 'tuxedo', finished(0, 1, 2)), '2 / 10', 'a gold goal counts golds');
markGearSeen(won, ['outfit:hoodie']);
assert.deepEqual(unseenGear(won), [], 'and stops being new once seen');

// Cold Snap: gold on an official trail with snow.
const snowGolds = (entry, seconds) => progressOf(rider({ bestTimes: { [trailKey(entry)]: seconds } })).snowGolds;
const whiteout = officialTrailEntries.find(entry => entry.id === 'official:whiteout');
assert.equal(snowGolds(whiteout, whiteout.trail.medals.gold), 1, 'gold in the snow counts');
assert.equal(snowGolds(whiteout, whiteout.trail.medals.gold + 1), 0, 'silver does not');
assert.equal(snowGolds(officialTrailEntries[0], 1), 0, 'nor does gold in the sun');

// Total Eclipse takes gold on The Bonny Tyler, and an edit to the trail doesn't take it back.
const bonny = bonusTrailEntries.find(entry => entry.id === 'bonus:the-bonny-tyler');
const winsCurls = (key, seconds) => ownsWith(progressOf(rider({ bestTimes: { [key]: seconds } })))('hair', 'big-curls');
assert.ok(winsCurls(trailKey(bonny), bonny.trail.medals.gold), 'gold wins the curls');
assert.ok(!winsCurls(trailKey(bonny), bonny.trail.medals.gold + 1), 'silver does not');
assert.ok(winsCurls(bonny.id + '@0ld', bonny.trail.medals.gold), 'gold from before an edit still does');
// Improving a time to gold is news: the progress from before the run must not see it.
{
  const save = rider({ bestTimes: { [trailKey(bonny)]: bonny.trail.medals.gold + 1 } });
  const before = progressOf(save);
  save.bestTimes[trailKey(bonny)] = bonny.trail.medals.gold;
  assert.ok(newlyUnlockedItems(before, progressOf(save)).some(item => item.id === 'big-curls'), 'a silver improved to gold announces the curls');
}

// The Garage fills up with the career: a cup per gold achievement, Coda once petted.
const { garageRoom } = await import('../js/state.js');
assert.equal(garageRoom(null), null, 'without a rider the garage stays bare');
assert.deepEqual(garageRoom(rider()), { route: 0, cups: 0, nisse: false, coda: false }, 'a new rider has an empty garage');
// Apple Valley's gold is above the helper's time of 10 seconds.
const busy = garageRoom(rider({ ...finished(1), achievements: { 'pet-coda': 1 } }));
assert.equal(busy.route, 1 / officialTrailEntries.length, 'the map shows the route so far');
assert.equal(busy.cups, 1, 'a first gold puts a cup on the shelf');
assert.ok(busy.coda, 'Coda moves in once petted');

console.log('Career tests passed.');
