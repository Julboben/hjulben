// Opens the Leaderboard in headless Chrome against a world server of its own
// making, as an online rider: a trail's board as it loads and once it is
// there, the rider's own row below the top, the runs to watch, the arrows
// from trail to trail and the list to pick one from; and the riders ranking
// by points and by records, whose strips name each record and open its board.
// Also home's card for the trail of the day, and that trail's board.
// The offline board and the way in from the bell are in test-menu.mjs.
//
//   node scripts/test-leaderboard.mjs
import { openMenuPage } from './lib/menu-page.mjs';

// Shaped as the save keeps them, or it would drop them.
const RIDER = { playerId: '00000000-0000-4000-8000-000000000001', token: 'test.token', name: 'Tester' };

/** The board keys of the trails with a board, in its order, once the game has told them. */
let keys = [];
/** Holds the server's answers back while it is unsettled. */
let gate = Promise.resolve();
/** The answer to a run the rider posts. */
const POSTED = { rank: 3, total: 20, time: 45, best: 45, improved: true, record: false, crown: false, runs: [], near: [], ahead: null, behind: null, ranking: null };
/** What the server says is the trail of the day, or null where it can't. */
let day = null;
/** The days it tells before that one, each over three seconds after it was asked. */
const shortDays = [];
/** A run the game can play, on the first trail. */
let replay = null;

const run = (rank, time, name = 'Rider' + rank) => ({ rank, time, name, device: 'keys', look: {}, date: Date.UTC(2026, 11, 1), replay: true });
const firstTen = (total, near) => ({ total, near, runs: Array.from({ length: 10 }, (_, index) => run(index + 1, 40 + index)) });
const ranked = (rank, points, records, name = 'Rider' + rank) => ({ rank, points, records, name, look: {}, trails: 20 - rank, recordTrails: [] });

/** The world as the server tells it, by the request's query and rider; null where it can't. */
function worldServer(query, rider) {
  const trail = query.get('trail');
  if (query.has('ghost')) return { ghost: query.get('name') === 'Rider3' ? { name: 'Rider3', look: {}, replay } : null };
  if (query.has('mine')) return { standings: { [keys[0]]: { time: 61, recordTime: 40, rank: 15, total: 20, record: false } } };
  if (query.get('riders') === 'points') return {
    total: 30, trails: 25,
    riders: Array.from({ length: 10 }, (_, index) => ranked(index + 1, 2400 - index * 100, index === 0 ? 3 : index === 1 ? 1 : 0)),
    near: rider ? [ranked(14, 700, 0), ranked(15, 650, 0, rider), ranked(16, 600, 0)] : [],
  };
  if (query.get('riders') === 'records') return {
    total: 30, trails: 25, near: [],
    riders: [{ ...ranked(1, 2400, 3), recordTrails: [keys[0], keys[2], keys[4]] }, { ...ranked(2, 2300, 1), recordTrails: [keys[1]] }, ranked(3, 2200, 0)],
  };
  if (trail === keys[0]) return firstTen(20, rider ? [run(14, 60), run(15, 61, rider), run(16, 62)] : []);
  if (trail === keys[1]) return null;
  return { total: 1, near: [], runs: [run(1, 50)] };
}

const { check, evaluate, finish, load, page, send } = await openMenuPage('Leaderboard test', async response => {
  const { url, headers } = response.req;
  const { pathname, searchParams } = new URL(url, 'http://localhost');
  if (pathname === '/api/trail-of-the-day' && day) {
    const told = shortDays.length ? { ...shortDays.shift(), until: Date.now() + 3000 } : day;
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(told));
    return;
  }
  if (pathname !== '/api/leaderboard') { response.writeHead(204).end(); return; }
  await gate;
  if (response.req.method === 'POST') {
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(POSTED));
    return;
  }
  const answer = worldServer(searchParams, headers.authorization === 'Bearer ' + RIDER.token ? RIDER.name : null);
  response.writeHead(answer ? 200 : 500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(answer));
});

// The rider is made on one visit, and the test starts on the next.
await load(1280, 800);
({ keys, replay } = await page(`
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  const { leaderboardTrails, trailKey } = await import('/js/state.js');
  const { RIDE_VERSION } = await import('/js/ride.js');
  storage.createSave(0, {}, trails.length, 'Tester');
  storage.linkSave(0, trails.length, ${JSON.stringify(RIDER)});
  return {
    keys: leaderboardTrails().map(trailKey),
    replay: { time: 42, splits: [], startStep: 0, seed: 1, inputs: [], physics: RIDE_VERSION },
  };`));
let release;
gate = new Promise(resolve => { release = resolve; });
await load(1280, 800);

const ROWS = `
  const texts = selector => [...document.querySelectorAll(selector)].map(element => element.textContent);
  const text = id => document.getElementById(id).textContent;
  const shown = id => !document.getElementById(id).hidden;
  const rows = [...document.querySelectorAll('#leaderboard-list > li')];`;

// --- A trail's board ---------------------------------------------------------
const loading = await page(`
  t.click('menu-leaderboard'); await t.frames(3);
  ${ROWS}
  return { rows: rows.length, skeletons: rows.filter(row => row.matches('.skeleton[aria-hidden="true"]')).length, note: text('leaderboard-note'), selected: t.selected() };`);
check('a board shows rows waiting for its runs while it loads', loading.rows === 10 && loading.skeletons === 10 && loading.note === 'Fetching the world board', JSON.stringify(loading));
check('and opens on its trail', loading.selected === 'leaderboard-trail-pick', JSON.stringify(loading));
release();

const board = await page(`
  await t.until(() => document.querySelector('#leaderboard-list .mine'), 'the world board');
  ${ROWS}
  return {
    ranks: texts('#leaderboard-list .leaderboard-rank').join(), names: texts('#leaderboard-list strong'),
    scores: texts('#leaderboard-list .leaderboard-score small'), top: rows[0].classList.contains('podium-1'),
    gap: rows.findIndex(row => row.classList.contains('leaderboard-gap')), mine: rows.findIndex(row => row.classList.contains('mine')),
    you: texts('#leaderboard-list .leaderboard-you'), watch: document.querySelectorAll('#leaderboard-list .leaderboard-watch').length,
    avatars: document.querySelectorAll('#leaderboard-list .save-avatar canvas').length,
    meta: text('leaderboard-trail-meta'), number: text('leaderboard-trail-number'), note: shown('leaderboard-note'),
  };`);
check('the world\'s ten fastest stand first, each with an avatar', board.ranks.startsWith('01,02,03,04,05,06,07,08,09,10') && board.names[0].startsWith('Rider1') && board.top && board.avatars === 13, JSON.stringify(board));
check('with the points each time scores', board.scores[0] === '100 POINTS' && board.scores[9] === '82 POINTS', JSON.stringify(board));
check('a rider below them has their own row, after a gap and between the riders either side', board.gap === 10 && board.mine === 12 && board.ranks.endsWith('14,15,16') && board.you.join() === '· YOU', JSON.stringify(board));
check('the trail says how many riders it has', board.number === '01' && board.meta.includes(' · 20 RIDERS · 1 / ' + keys.length), JSON.stringify(board));
check('every run can be watched, and the loading note is gone', board.watch === 13 && !board.note, JSON.stringify(board));

const unwatchable = await page(`
  const watch = document.querySelectorAll('#leaderboard-list .leaderboard-watch')[1];
  watch.click();
  const busy = watch.disabled && watch.getAttribute('aria-busy') === 'true';
  await t.until(() => !document.getElementById('leaderboard-note').hidden, 'the note about the run');
  return { busy, again: !watch.disabled && !watch.hasAttribute('aria-busy'), note: document.getElementById('leaderboard-note').textContent };`);
check('a run that can\'t be fetched says so, and can be tried again', unwatchable.busy && unwatchable.again && unwatchable.note === 'Couldn’t load that run · Try again', JSON.stringify(unwatchable));

const stepped = await page(`
  ${ROWS}
  t.key('ArrowRight');
  await t.until(() => !document.querySelector('#leaderboard-list .skeleton') && shown('leaderboard-note'), 'the board that fails');
  const failed = { number: text('leaderboard-trail-number'), note: text('leaderboard-note'), open: texts('#leaderboard-list .leaderboard-open')[0] };
  t.click('leaderboard-next');
  await t.until(() => document.querySelector('#leaderboard-list strong'), 'the third board');
  const locked = { number: text('leaderboard-trail-number'), meta: text('leaderboard-trail-meta'), watch: document.querySelectorAll('.leaderboard-watch').length };
  t.click('leaderboard-prev'); await t.frames(1);
  t.key('ArrowLeft'); await t.frames(1);
  t.key('ArrowLeft'); await t.frames(1);
  const last = text('leaderboard-trail-meta');
  t.key('ArrowRight'); await t.frames(1);
  return { failed, locked, last, first: text('leaderboard-trail-number') };`);
check('the arrows step to the next trail, whose unreachable board says so', stepped.failed.number === '02' && stepped.failed.note.startsWith('Couldn’t reach the world board') && stepped.failed.open.startsWith('NO RUNS YET'), JSON.stringify(stepped));
check('a locked trail\'s runs can\'t be watched', stepped.locked.number === '03' && stepped.locked.meta.includes(' · 1 RIDER · ') && stepped.locked.watch === 0, JSON.stringify(stepped));
check('and the trails go round', stepped.last.endsWith(`${keys.length} / ${keys.length}`) && stepped.first === '01', JSON.stringify(stepped));

// --- The list of trails ------------------------------------------------------
const picker = await page(`
  ${ROWS}
  t.click('leaderboard-trail-pick');
  const first = () => document.querySelector('#leaderboard-picker .leaderboard-pick');
  await t.until(() => first()?.querySelector('.leaderboard-pick-points'), 'the rider\\'s standings');
  await t.frames(2);
  const open = {
    picks: document.querySelectorAll('#leaderboard-picker .leaderboard-pick').length, sections: texts('#leaderboard-picker .menu-section strong'),
    yours: first().querySelector('small').textContent, best: first().querySelector('.trail-best').textContent, picked: first().matches('.menu-selected[aria-current="true"]'),
    board: shown('leaderboard-list'), ride: shown('leaderboard-ride-bar'), expanded: document.getElementById('leaderboard-trail-pick').getAttribute('aria-expanded'),
  };
  t.key('Escape'); await t.until(() => !shown('leaderboard-picker'), 'the list to close');
  const closed = { view: t.view(), selected: t.selected(), board: shown('leaderboard-list'), ride: shown('leaderboard-ride-bar') };
  t.click('leaderboard-trail-pick'); await t.frames(2);
  document.querySelectorAll('#leaderboard-picker .leaderboard-pick')[3].click(); await t.frames(2);
  const picked = { number: text('leaderboard-trail-number'), open: shown('leaderboard-picker'), selected: t.selected() };
  t.click('leaderboard-trail-pick'); await t.frames(2);
  t.click('leaderboard-tab-riders'); await t.frames(1);
  t.click('leaderboard-tab-trails'); await t.frames(1);
  return { open, closed, picked, left: shown('leaderboard-picker') };`);
check('the trail opens a list of them all, by kind', picker.open.picks === keys.length && picker.open.sections.join() === 'OFFICIAL TRAILS,BONUS TRAILS' && !picker.open.board && !picker.open.ride && picker.open.expanded === 'true', JSON.stringify(picker));
check('on the trail shown, with the rider\'s own place and points', picker.open.picked && /^YOU .* · #15 \/ 20 · 66 POINTS$/.test(picker.open.yours) && picker.open.best.includes('40'), JSON.stringify(picker));
check('Escape closes only the list', picker.closed.view === 'leaderboard' && picker.closed.selected === 'leaderboard-trail-pick' && picker.closed.board && picker.closed.ride, JSON.stringify(picker));
check('and picking a trail shows its board', picker.picked.number === '04' && !picker.picked.open && picker.picked.selected === 'leaderboard-trail-pick', JSON.stringify(picker));
check('the Riders tab closes the list too', !picker.left, JSON.stringify(picker));

// --- The riders ranking --------------------------------------------------------
const points = await page(`
  ${ROWS}
  t.click('leaderboard-tab-riders');
  await t.until(() => document.querySelector('#ranking-list .mine'), 'the ranking');
  const list = [...document.querySelectorAll('#ranking-list > li')];
  return {
    total: text('ranking-total'), rows: list.length, gap: list.findIndex(row => row.classList.contains('leaderboard-gap')), mine: list.findIndex(row => row.classList.contains('mine')),
    first: list[0].querySelector('.leaderboard-copy small').textContent, second: list[1].querySelector('.leaderboard-copy small').textContent, third: list[2].querySelector('.leaderboard-copy small').textContent,
    crowns: document.querySelectorAll('#ranking-list .ranking-crown').length, score: list[0].querySelector('.ranking-score').textContent, strips: document.querySelectorAll('.record-strip').length,
  };`);
check('the ranking says how many riders and trails it counts', points.total === '30 RIDERS · 25 TRAILS', JSON.stringify(points));
check('by points, each rider\'s points, with their records and trails', points.score === '2\u00a0400 POINTS' && points.first === '3 RECORDS · 19/25 TRAILS' && points.second === '1 RECORD · 18/25 TRAILS' && points.third === '17/25 TRAILS' && points.crowns === 2 && !points.strips, JSON.stringify(points));
check('and the rider\'s own row below the top', points.rows === 14 && points.gap === 10 && points.mine === 12, JSON.stringify(points));

/** The strips, what the open tip names, and where the middle of a held mark is. */
const STRIPS = `
  ${ROWS}
  const strips = [...document.querySelectorAll('#ranking-list .record-strip')];
  const tip = () => document.querySelector('.record-tip b')?.textContent ?? null;
  const at = (strip, held) => { const box = strips[strip].querySelectorAll('i.held')[held].getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; };`;
const records = await page(`
  document.querySelector('[data-ranking-sort="records"]').click();
  await t.until(() => document.querySelector('.record-strip'), 'the ranking by records');
  ${STRIPS}
  const { leaderboardTrails, trailMarker } = await import('/js/state.js');
  const marks = [...strips[0].querySelectorAll('i')];
  const named = index => trailMarker(index) + ' ' + leaderboardTrails()[index].name.toUpperCase();
  const box = marks[0].getBoundingClientRect();
  const drawn = {
    marks: marks.length, held: marks.flatMap((mark, index) => mark.matches('.held') ? [index] : []).join(), none: strips[2].disabled,
    whole: box.width >= 1 && box.width === Math.round(box.width), fits: marks.at(-1).getBoundingClientRect().right <= strips[0].getBoundingClientRect().right + .5,
    detail: document.querySelector('#ranking-list .leaderboard-copy small').textContent, score: document.querySelector('#ranking-list .ranking-score').textContent,
  };
  strips[0].focus(); await t.frames(1);
  const keyed = [];
  for (let i = 0; i < 3; i++) { t.key('ArrowRight'); keyed.push(tip()); }
  const label = strips[0].getAttribute('aria-label');
  t.key('ArrowLeft');
  const back = tip();
  t.key('ArrowRight'); t.key('ArrowRight'); await t.frames(1);
  return { drawn, keyed, back, label, names: [0, 2, 4].map(named), moved: document.activeElement !== strips[0] && !tip() };`);
check('by records, a mark for every trail, gold where the rider holds it', records.drawn.marks === keys.length && records.drawn.held === '0,2,4' && records.drawn.none, JSON.stringify(records));
check('in whole pixels that fit the strip', records.drawn.whole && records.drawn.fits, JSON.stringify(records));
check('with the records counted and the points beside the trails', records.drawn.score === '3 RECORDS' && records.drawn.detail === '2\u00a0400 POINTS · 19/25 TRAILS', JSON.stringify(records));
check('the arrows name each record in turn, there and back', records.keyed.join() === records.names.join() && records.back === records.names[1] && records.label === 'Rider1’s records: ' + records.names[2], JSON.stringify(records));
check('and move on past the last', records.moved, JSON.stringify(records));

const pad = await page(`
  ${STRIPS}
  const { PAD } = await import('/js/input.js');
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [{ connected: true, index: 0, id: 'Xbox', axes: [0, 0], buttons }] });
  const press = async index => {
    buttons[index].pressed = true; await t.frames(2);
    buttons[index].pressed = false; await t.frames(2);
  };
  strips[0].focus(); await t.frames(1);
  await press(PAD.right);
  await press(PAD.right);
  const named = tip();
  await press(PAD.a);
  const opened = { board: shown('leaderboard-trails'), number: text('leaderboard-trail-number'), selected: t.selected() };
  t.click('leaderboard-tab-riders'); await t.frames(2);
  delete navigator.getGamepads;
  return { named, opened };`);
check('a gamepad steps the records and opens one\'s board', pad.named === records.names[1] && pad.opened.board && pad.opened.number === '03' && pad.opened.selected === 'leaderboard-tab-trails', JSON.stringify(pad));

// The mouse and a finger, sent through Chrome so the strip gets the pointers it would.
const mouse = (type, { x, y }, more = {}) => send('Input.dispatchMouseEvent', { type, x, y, ...more });
const tip = () => page('await t.frames(1); return document.querySelector(".record-tip b")?.textContent ?? null');
const openedBoard = () => page(`${ROWS} await t.frames(2); return shown('leaderboard-trails') ? text('leaderboard-trail-number') : null;`);
const markAt = (strip, held) => page(`${STRIPS} strips[${strip}].scrollIntoView({ block: 'center' }); await t.frames(2); return at(${strip}, ${held});`);
let spot = await markAt(0, 2);
await mouse('mouseMoved', spot);
const hovered = await tip();
await mouse('mouseMoved', { x: 5, y: 5 });
const left = await tip();
await mouse('mouseMoved', spot);
await mouse('mousePressed', spot, { button: 'left', clickCount: 1 });
await mouse('mouseReleased', spot, { button: 'left', clickCount: 1 });
const clicked = await openedBoard();
check('the mouse names the record it points at until it leaves', hovered === records.names[2] && left === null, JSON.stringify({ hovered, left }));
check('and a click opens its board', clicked === '05', JSON.stringify(clicked));

await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await page(`t.click('leaderboard-tab-riders'); await t.frames(2);`);
const touch = (type, touchPoints) => send('Input.dispatchTouchEvent', { type, touchPoints });
spot = await markAt(0, 0);
const second = await markAt(0, 1);
await touch('touchStart', [spot]);
const touched = await tip();
await touch('touchMove', [second]);
const slid = await tip();
await touch('touchEnd', []);
const lifted = await openedBoard();
check('a finger names the record under it as it slides, and opens it when lifted', touched === records.names[0] && slid === records.names[1] && lifted === '03', JSON.stringify({ touched, slid, lifted }));
await send('Emulation.setTouchEmulationEnabled', { enabled: false });

// --- Back on the first trail, a run that can be fetched is watched.
const watched = await page(`
  t.click('menu-leaderboard'); await t.frames(2);
  t.click('menu-leaderboard'); await t.frames(2);
  const number = document.getElementById('leaderboard-trail-number').textContent;
  document.querySelectorAll('#leaderboard-list .leaderboard-watch')[2].click();
  const screen = document.getElementById('menu-screen');
  await t.until(() => screen.hidden, 'the replay');
  const { session } = await import('/js/state.js');
  return { number, trail: session.activeTrail.index };`);
check('the Leaderboard opens on the current trail again, and a run there is watched', watched.number === '01' && watched.trail === 0, JSON.stringify(watched));

// --- The trail of the day ----------------------------------------------------------
const CARD = `
  ${ROWS}
  const card = document.getElementById('menu-day');
  const told = () => ({ shown: !card.hidden, locked: card.classList.contains('locked'), name: text('menu-day-name'), detail: text('menu-day-detail'), lock: shown('menu-day-lock'), place: shown('menu-day-place') && text('menu-day-rank') + ' ' + text('menu-day-total') });
  const names = (await import('/js/state.js')).leaderboardTrails().map(entry => entry.name);`;
/** Makes the trail at `index` the trail of the day, from `since` on, and opens the game anew. */
async function dayBreaks(index, since) {
  day = { trail: keys[index].split('@')[0], since, until: Date.now() + 3_600_000 };
  await page("localStorage.removeItem('hjulben-trail-of-the-day-v1');");
  await load(1280, 800);
}
const none = await page(`${CARD} return told();`);
check('home has no trail of the day until the server tells it', !none.shown, JSON.stringify(none));

await dayBreaks(2, Date.UTC(2026, 11, 1));
const lockedDay = await page(`
  ${CARD}
  await t.until(() => !card.hidden, 'the trail of the day');
  const home = told();
  card.click();
  await t.until(() => document.querySelector('#leaderboard-list strong'), 'its board');
  return {
    home, names, number: text('leaderboard-trail-number'), strip: shown('leaderboard-day') && text('leaderboard-day-next'), today: texts('#leaderboard-list .new-today small'),
    ride: document.getElementById('leaderboard-ride').disabled, watch: document.querySelectorAll('.leaderboard-watch').length, from: document.querySelector('#menu-home [aria-current]')?.id,
  };`);
check('a locked trail of the day says what unlocks it', lockedDay.home.locked && lockedDay.home.lock && lockedDay.home.name === lockedDay.names[2] && lockedDay.home.detail === `Finish ${lockedDay.names[1]} to unlock` && !lockedDay.home.place, JSON.stringify(lockedDay));
check('and opens its board, to look at but not to ride or watch', lockedDay.number === '03' && lockedDay.ride && lockedDay.watch === 0 && lockedDay.from === 'menu-day', JSON.stringify(lockedDay));
check('which says until when it is the trail of the day, and which runs are from today', /^NEW ONE AT /.test(lockedDay.strip) && lockedDay.today[0] === 'NEW TODAY', JSON.stringify(lockedDay));
const other = await page(`
  ${ROWS}
  t.click('leaderboard-prev'); await t.frames(1);
  const strip = shown('leaderboard-day');
  document.querySelector('#menu-leaderboard-view [data-menu-back]').click(); await t.frames(2);
  const back = t.selected();
  t.click('menu-leaderboard'); await t.frames(2);
  return { strip, back, from: document.querySelector('#menu-home [aria-current]')?.id };`);
check('another trail\'s board doesn\'t, and closing it goes back to the card', !other.strip && other.back === 'menu-day' && other.from === 'menu-leaderboard', JSON.stringify(other));

await dayBreaks(0, Date.now() - 3_600_000);
const openDay = await page(`
  ${CARD}
  await t.until(() => shown('menu-day-place'), 'the rider\\'s place on it');
  const home = told();
  card.click();
  await t.until(() => document.querySelector('#leaderboard-list .mine'), 'its board');
  return { home, today: document.querySelectorAll('#leaderboard-list .new-today').length };`);
check('an open one shows the rider\'s time to beat and their place', !openDay.home.locked && !openDay.home.lock && openDay.home.detail === 'Beat 1:01.0' && openDay.home.place === '#15 of 20', JSON.stringify(openDay));
check('and no run from before it is new', openDay.today === 0, JSON.stringify(openDay));

const faster = await page(`
  ${CARD}
  const { submitOnlineRun } = await import('/js/online-leaderboard.js');
  await submitOnlineRun('${keys[0]}', { look: {}, token: '${RIDER.token}', playerId: '${RIDER.playerId}', run: { inputs: [], seed: 1, physics: 1 } });
  return told();`);
check('a run posted while home is open updates the card', faster.detail === 'Beat 0:45.0' && faster.place === '#3 of 20', JSON.stringify(faster));

// The rider's best on this device is slower than their own on the world board.
await page(`
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  storage.saveBest(0, '${keys[0]}', 70, trails.length);`);
await load(1280, 800);
const elsewhere = await page(`${CARD} await t.until(() => shown('menu-day-place'), 'the place'); return told();`);
check('the time to beat is the rider\'s fastest on any device', elsewhere.detail === 'Beat 1:01.0', JSON.stringify(elsewhere));

day = null;
await load(1280, 800);
const kept = await page(`${CARD} return told();`);
await page(`localStorage.setItem('hjulben-trail-of-the-day-v1', JSON.stringify({ trail: ${JSON.stringify(keys[0].split('@')[0])}, since: 0, until: Date.now() - 1 }));`);
await load(1280, 800);
const over = await page(`${CARD} return told();`);
check('the device keeps it for the day, and drops it when the day is over', kept.shown && kept.name === openDay.home.name && !over.shown, JSON.stringify({ kept, over }));

// A day that is over soon after the game has opened, and the next one.
shortDays.push({ trail: keys[0].split('@')[0], since: 0 });
await dayBreaks(2, 0);
const midnight = await page(`
  ${CARD}
  await t.until(() => !card.hidden, 'the trail of the day');
  const before = told();
  const end = performance.now() + 10_000;
  while (told().name === before.name && performance.now() < end) await t.frames(1);
  return { before, after: told(), names };`);
check('home left open past midnight goes on to the next trail', midnight.before.name === midnight.names[0] && midnight.after.shown && midnight.after.name === midnight.names[2], JSON.stringify(midnight));

await finish();
