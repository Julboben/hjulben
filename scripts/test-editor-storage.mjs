// The editor's drafts and autosaves, and the trails saved in the browser, in
// a real browser: they are kept in IndexedDB, compressed, so a trail far
// larger than localStorage holds can be saved; what was kept in localStorage
// before moves over; a quick write as the page closes is never overwritten by
// a slower one started before it; and the playtest gets its trail without
// anything being stored.
//
//   node scripts/test-editor-storage.mjs
//
// Needs Chrome, at CHROME_PATH or where macOS or Linux installs it. Without
// it the test is skipped; CI has it.
import assert from 'node:assert/strict';
import { chromePath, launchChrome, sleep, startStaticServer } from './lib/chrome.mjs';

if (!chromePath) {
  console.log('Editor storage test skipped: Chrome not found (set CHROME_PATH).');
  process.exit(0);
}

const BLANK = '/__blank__.html';
await using server = await startStaticServer({
  handle(pathname, response) {
    if (pathname !== BLANK) return false;
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><title>blank</title>');
    return true;
  },
});
const base = `http://127.0.0.1:${server.address().port}`;
const problems = [];
await using chrome = await launchChrome(chromePath, {
  onAttached: (_sessionId, { type }) => (type === 'page' ? ['Runtime.enable'] : []),
});
chrome.on(({ method, params }) => {
  if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
});

const { session, evaluate } = await chrome.openTab();
const visit = async (path, ready) => {
  await chrome.send('Page.navigate', { url: base + path }, session);
  for (let i = 0; i < 200; i++) {
    await sleep(100);
    if (await evaluate(ready).catch(() => false)) return;
  }
  throw new Error(`${path} did not load${problems.length ? `: ${problems.join('; ')}` : ''}`);
};
// The editor has opened its trail once the picker lists the trails.
const openEditor = () => visit('/editor.html', 'document.querySelectorAll("#trail-picker option").length > 0');
const inEditor = body => evaluate(`(async () => {
  const drafts = await import('/js/editor/drafts.js');
  const store = await import('/js/editor/draft-store.js');
  ${body}
})()`);

// Drafts and an autosave as the editor kept them in localStorage before.
await visit(BLANK, 'document.title === "blank"');
await evaluate(`
  localStorage.setItem('hjulben-editor-drafts-v2-legacy', JSON.stringify([{ at: 1000, base: 'b', trail: { name: 'Old draft' } }]));
  localStorage.setItem('hjulben-editor-autosave-v1-legacy', JSON.stringify({ at: 2000, base: 'b', trail: { name: 'Old autosave' } }));
  localStorage.setItem('hjulben-playtest-v1', '{"name":"stale"}');
  (async () => {
    const orchard = await (await fetch('/trails/official/01-the-orchard.json')).json();
    localStorage.setItem('hjulben-browser-trails-v1', JSON.stringify([{ key: 'old-one', trail: { ...orchard, name: 'Old one' } }]));
  })();
`);
await sleep(300);

await openEditor();
const moved = await inEditor(`
  await store.whenWritten();
  return {
    draft: drafts.listDrafts('legacy').map(draft => draft.trail.name),
    autosave: drafts.readAutosave('legacy')?.trail.name,
    left: ['hjulben-editor-drafts-v2-legacy', 'hjulben-editor-autosave-v1-legacy', 'hjulben-playtest-v1'].filter(key => localStorage.getItem(key) !== null),
  };
`);
assert.deepEqual(moved.draft, ['Old draft'], 'a draft from localStorage moves over');
assert.equal(moved.autosave, 'Old autosave', 'and so does an autosave');
assert.deepEqual(moved.left, [], 'localStorage is cleared once they are written');

// Trails saved in the browser move over too, and a large one fits.
const library = await evaluate(`(async () => {
  const trails = await import('/js/trails.js');
  for (let i = 0; i < 40 && localStorage.getItem('hjulben-browser-trails-v1') !== null; i++) await new Promise(resolve => setTimeout(resolve, 50));
  const old = trails.trailEntries.find(entry => entry.id === 'browser:old-one');
  trails.saveBrowserTrail({ ...old.trail, name: 'Big', filler: 'z'.repeat(8e6) });
  return { old: old?.name, saved: await trails.browserTrailSaved(), left: localStorage.getItem('hjulben-browser-trails-v1') };
})()`);
assert.equal(library.old, 'Old one', 'a trail saved in localStorage before moves over');
assert.equal(library.left, null, 'and localStorage is cleared once it is written');
assert.equal(library.saved, true, 'a trail far larger than localStorage holds is saved');

// A trail several times larger than localStorage holds, and a write as the
// page closes racing a slower compressed one to the same key.
await inEditor(`
  drafts.addDraft('big', { name: 'Big', filler: 'x'.repeat(8e6) }, 'b');
  store.writeText('race', JSON.stringify('slow ' + 'y'.repeat(4e6)));
  store.writeText('race', JSON.stringify('closing'), { urgent: true });
  await store.whenWritten();
`);

await openEditor();
const reopened = await inEditor(`
  const big = drafts.listDrafts('big');
  const records = await new Promise((resolve, reject) => {
    const request = indexedDB.open('hjulben-editor');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const all = request.result.transaction('texts').objectStore('texts').getAll();
      all.onsuccess = () => resolve(all.result);
    };
  });
  return {
    drafts: drafts.listDrafts('legacy').length + big.length,
    size: big[0]?.trail.filler.length,
    largest: Math.max(...records.map(record => record.gzip ? record.gzip.byteLength : record.text.length)),
    race: JSON.parse(store.readText('race')),
    browser: (await import('/js/trails.js')).trailEntries.filter(entry => entry.storage === 'browser').map(entry => [entry.name, entry.trail.filler?.length ?? 0]),
  };
`);
assert.equal(reopened.drafts, 2, 'the drafts are there after a reload');
assert.equal(reopened.size, 8e6, 'the large draft is kept whole');
assert.ok(reopened.largest < 100_000, `and stored compressed (largest record ${reopened.largest} bytes)`);
assert.equal(reopened.race, 'closing', 'the write as the page closes wins over an earlier, slower one');
assert.deepEqual(reopened.browser, [['Old one', 0], ['Big', 8e6]], 'the browser\'s trails are there after a reload, whole and in order');

// The playtest reads its trail from the editor's window.
const playtest = await inEditor(`
  const { openPlaytest } = await import('/js/editor/playtest.js');
  openPlaytest();
  const frame = document.getElementById('playtest-frame');
  for (let i = 0; i < 100 && frame.contentWindow.location.search !== '?playtest=1'; i++) await new Promise(resolve => setTimeout(resolve, 100));
  const trails = await new frame.contentWindow.Function("return import('/js/trails.js')")();
  return { name: trails.readPlaytestTrail()?.name, stored: localStorage.getItem('hjulben-playtest-v1') };
`);
const editing = await evaluate(`import('/js/editor/state.js').then(module => module.editor.trail.name)`);
assert.equal(playtest.name, editing, 'the playtest gets the trail being edited');
assert.equal(playtest.stored, null, 'without storing it');

const route = await inEditor(`
  const { editor } = await import('/js/editor/state.js');
  const { PLAYTEST_RIDE_GLOBAL } = await import('/js/playtest-route.js');
  const { decodeInputs, encodeInputs } = await import('/js/replay-codec.js');
  const { simulateRun } = await import('/js/ride.js');
  const { normalizeTrail } = await import('/js/trail-schema.js');
  const game = document.getElementById('playtest-frame').contentWindow;
  const history = editor.history.length;
  for (let i = 0; i < 100 && !(game[PLAYTEST_RIDE_GLOBAL]?.points.length >= 3); i++) {
    game.document.getElementById('game').dispatchEvent(new game.KeyboardEvent('keydown', {
      key: 'ArrowUp', code: 'ArrowUp', bubbles: true, cancelable: true,
    }));
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  // Kept until the next ride sets off, so a restart before leaving loses nothing.
  const ridden = game[PLAYTEST_RIDE_GLOBAL];
  game.document.getElementById('game').dispatchEvent(new game.KeyboardEvent('keydown', { key: 'r', code: 'KeyR', bubbles: true, cancelable: true }));
  document.getElementById('close-playtest').click();
  await new Promise(requestAnimationFrame);
  const again = simulateRun(normalizeTrail(editor.trail), decodeInputs(encodeInputs(ridden.inputs)), { seed: ridden.seed }).ride;
  const end = editor.lastRide.points.findLast(point => point.step <= again.steps);
  const replays = again.steps - end.step < 4 && Math.abs((again.rear.x + again.front.x) / 2 - end.x) < 3;
  const button = document.getElementById('last-ride');
  const guides = document.getElementById('ride-guides');
  const shown = !guides.hidden && editor.lastRide?.visible && editor.lastRide.path instanceof Path2D;
  button.click();
  const hidden = !editor.lastRide?.visible;
  document.getElementById('follow-ride').click();
  const restored = editor.lastRide?.visible;
  const slider = document.getElementById('ride-time');
  const clock = document.getElementById('ride-clock');
  const start = clock.textContent;
  slider.value = slider.max;
  slider.dispatchEvent(new Event('input'));
  await new Promise(requestAnimationFrame);
  const ride = editor.lastRide;
  const scrubbed = ride.index > 0 && ride.index === ride.points.length - 1 && clock.textContent !== start &&
    Number.isFinite(ride.frames[ride.index].left) && ride.frames[ride.index].width === 640;
  const screen = document.getElementById('rider-screen');
  screen.value = '390x844';
  screen.dispatchEvent(new Event('change'));
  const frame = ride.frames[ride.index];
  const top = document.getElementById('editor-canvas').getBoundingClientRect().top +
    (frame.top - editor.cameraY) * editor.zoom;
  const phone = frame.height === 844 && ride.index === ride.points.length - 1 &&
    top >= guides.getBoundingClientRect().bottom &&
    top + frame.height * editor.zoom <= document.getElementById('toolbar').getBoundingClientRect().top;
  screen.value = '1280x720';
  screen.dispatchEvent(new Event('change'));
  const desktop = ride.frames[ride.index].width === 1024;
  slider.focus();
  slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const closed = document.getElementById('ride-timeline').hidden && !ride.frames;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK' }));
  const resumed = !!ride.frames && ride.index === ride.points.length - 1;
  const unchanged = history === editor.history.length;
  const { selectEntry } = await import('/js/editor/trails.js');
  selectEntry(1);
  return { shown, replays, hidden, restored, scrubbed, phone, desktop, closed, resumed, unchanged, cleared: guides.hidden && !editor.lastRide };
`);
assert.deepEqual(route, {
  shown: true, replays: true, hidden: true, restored: true, scrubbed: true, phone: true, desktop: true,
  closed: true, resumed: true, unchanged: true, cleared: true,
},
  'the live ride returns to the editor, can be hidden without editing and stays on its own trail');

// A high jump in empty space so Select cannot grab a prop or terrain instead.
const click = await inEditor(`
  const { setLastRide } = await import('/js/editor/follow-ride.js');
  const { centerOn } = await import('/js/editor/view.js');
  const points = [0, 40, 80, 40, 0].map((x, index) => ({
    x, y: -800, focus: { x, y: -800 }, facing: 1, step: index * 4, time: index / 30, speed: 0,
    rear: { x: x - 25, y: -800, grounded: true }, front: { x: x + 25, y: -800, grounded: true },
  }));
  setLastRide(points);
  centerOn(40, -800);
  await new Promise(requestAnimationFrame);
  const box = document.getElementById('editor-canvas').getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
`);
const mouse = (type, dx = 0) => chrome.send('Input.dispatchMouseEvent', {
  type, x: click.x + dx, y: click.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
}, session);
await mouse('mousePressed');
await mouse('mouseMoved', 36);
await mouse('mouseReleased', 36);
assert.equal(await evaluate(`document.getElementById('ride-timeline').hidden`), true, 'a marquee starting on the route does not seek');
await mouse('mousePressed');
await mouse('mouseReleased');
assert.deepEqual(await evaluate(`[
  document.getElementById('ride-timeline').hidden, document.getElementById('ride-time').value,
]`), [false, '1'], 'clicking the route opens Follow ride at the nearest sample');
assert.equal(await inEditor(`
  const { routeIndexAt, seekRoute } = await import('/js/editor/follow-ride.js');
  seekRoute(4);
  return routeIndexAt({ x: 40, y: -800 });
`), 3, 'on a retraced segment, seeking stays on the pass closest to the current time');

const picker = await inEditor(`
  const { openQuickPick } = await import('/js/editor/quick-pick.js');
  openQuickPick();
  const search = document.getElementById('picker-search');
  const sign = () => document.querySelector('#picker-results [data-value="prop:sign"] img');
  const focused = document.activeElement === search;
  const deferred = !sign().src;
  search.value = 'prop:sign';
  search.dispatchEvent(new Event('input'));
  for (let i = 0; i < 60 && !sign().src; i++) await new Promise(requestAnimationFrame);
  await sign().decode();
  const visible = sign().naturalWidth > 0;
  document.getElementById('picker').close();
  return { focused, deferred, visible };
`);
assert.deepEqual(picker, { focused: true, deferred: true, visible: true },
  'Quick Pick accepts a search before drawing props and loads the matching thumbnail');

await inEditor(`
  const { openQuickPick } = await import('/js/editor/quick-pick.js');
  for (const type of ['tree', 'pine', 'sign', 'corgi', 'palm', 'birch', 'pine']) {
    openQuickPick();
    document.querySelector('#picker-results [data-value="prop:' + type + '"]').click();
  }
`);
await openEditor();
const recent = await inEditor(`
  const { openQuickPick } = await import('/js/editor/quick-pick.js');
  const { chooseProp } = await import('/js/editor/toolbar.js');
  const values = () => [...document.querySelectorAll('#picker-results .picker-option')].map(node => node.dataset.value);
  const filter = text => {
    const search = document.getElementById('picker-search');
    search.value = text;
    search.dispatchEvent(new Event('input'));
    return values();
  };
  openQuickPick();
  const first = values().slice(0, 5);
  const unique = new Set(values()).size === values().length;
  const trees = filter('tree small');
  const category = document.querySelector('#picker-results h3').textContent;
  document.getElementById('picker').close();
  chooseProp();
  const umbrellas = filter('blue umbrella');
  document.getElementById('picker').close();
  return { first, unique, trees, category, umbrellas };
`);
assert.deepEqual(recent.first, ['prop:pine', 'prop:birch', 'prop:palm', 'prop:corgi', 'prop:sign']);
assert.ok(recent.unique && recent.category.startsWith('Props') && recent.trees.includes('prop:pine-small'));
assert.deepEqual(recent.umbrellas, ['parasol-blue']);

assert.deepEqual(problems, [], 'no exceptions');
console.log('Editor storage tests passed.');
