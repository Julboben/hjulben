// Opens the game in headless Chrome and drives the menu's screens, at a wide
// window and at a phone's size: opening a screen beside the column of home's
// buttons and closing it again by its ✕, its button, Escape or the browser's
// back, moving the selection between the column and the screen with the
// keys, the narrower layout that gives home's buttons way to the screen,
// the trails' thumbnails, drawn ahead, the previews drawn in the game,
// which wait until their screen opens, the flights between the backdrop and
// the ride (Continue and Resume ride into it, and Escape out of a ride the
// rider has set off on), the trail Continue leads to, the ghost's label
// that waits there until the rider sets off, the rewind a restart plays
// (see test-rewind.mjs for its recorder), where the Garage keeps its
// buttons, the medal times on the trail cards, riding a trail from its
// board, the logo's wheel rolling in, the bell with its panel and the
// server's news, and the credits.
//
//   node scripts/test-menu.mjs
//
// Needs Chrome, at CHROME_PATH or where macOS or Linux installs it. Without
// it the test is skipped; CI has it.
import { chromePath, launchChrome, sleep, startStaticServer } from './lib/chrome.mjs';

const BOOT_TIMEOUT_MS = 20_000;
const TOTAL_TIMEOUT_MS = 120_000;

if (!chromePath) {
  console.log('Menu test skipped: Chrome not found (set CHROME_PATH).');
  process.exit(0);
}

const failures = [];
const check = (label, condition, detail = '') => {
  if (!condition) {
    failures.push(label);
    console.log('FAIL', label, detail);
  } else console.log('ok  ', label);
};

// The repo as it is; the API answers nothing, as offline.
const server = await startStaticServer({
  handle(pathname, response) {
    if (!pathname.startsWith('/api/')) return false;
    response.writeHead(204, { 'Cache-Control': 'no-store' });
    response.end();
    return true;
  },
});
const base = `http://127.0.0.1:${server.address().port}/`;
const chrome = await launchChrome(chromePath);
const timer = setTimeout(async () => { console.error('Menu test timed out.'); await chrome.close(); process.exit(1); }, TOTAL_TIMEOUT_MS);
// Kept active: only the active tab gets animation frames, which the menu waits on.
const { session, evaluate } = await chrome.openTab();

/** Loads the game at `width` × `height` CSS pixels, `pixelRatio` device pixels each, and waits for the menu. */
async function load(width, height, pixelRatio = 1) {
  await chrome.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: pixelRatio, mobile: false }, session);
  // The previous document can still have a fully loaded menu as navigation starts.
  const previous = await evaluate('performance.timeOrigin');
  const { errorText } = await chrome.send('Page.navigate', { url: base }, session);
  if (errorText) throw new Error(`Loading ${base}: ${errorText}`);
  const started = Date.now();
  while (Date.now() - started < BOOT_TIMEOUT_MS) {
    const ready = await evaluate(`performance.timeOrigin !== ${previous} && document.readyState === 'complete' && !document.querySelector('[data-booting]') && document.getElementById('menu-screen')?.hidden === false`).catch(error => {
      if (/Execution context was destroyed|Cannot find context with specified id/.test(error.message)) return false;
      throw error;
    });
    if (ready) return;
    await sleep(100);
  }
  throw new Error(`The menu did not open within ${BOOT_TIMEOUT_MS / 1000} s`);
}

// Helpers in the page: the open screen, the selected control, and a key press.
const PAGE_HELPERS = `
  window.t = {
    view: () => document.getElementById('menu-screen').dataset.view,
    selected: () => document.querySelector('.menu-selected')?.id || null,
    selectedInColumn: () => Boolean(document.querySelector('#menu-home .menu-selected')),
    homeShown: () => document.getElementById('menu-home').getClientRects().length > 0,
    marked: () => document.querySelector('#menu-home [aria-current="page"]')?.id || null,
    click: id => document.getElementById(id).click(),
    key: code => document.activeElement
      .dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true })),
    frames: n => new Promise(resolve => { const step = () => (--n <= 0 ? resolve() : requestAnimationFrame(step)); requestAnimationFrame(step); }),
    until: async (ready, label) => {
      const end = performance.now() + 5000;
      while (!ready()) {
        if (performance.now() >= end) throw new Error('Timed out waiting for ' + label + ' in ' + t.view());
        await t.frames(1);
      }
    },
    // A canvas is clear until a preview, opaque sky and all, is painted into it.
    painted: canvas => canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] > 0,
    howArt: () => [...document.querySelectorAll('[data-how-art]')],
  };`;
const page = async expression => evaluate(`(async () => { ${expression} })()`);

// A sideways phone opens the rotation prompt during startup, before any ride.
await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: true }, session);
await load(844, 390);
check('a sideways phone finishes loading behind the rotation prompt', await evaluate(`document.getElementById('turn-upright').open`));
await chrome.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }, session);
await evaluate(PAGE_HELPERS);
await page('await t.frames(3)');
check('turning upright reveals the menu', await evaluate(`!document.getElementById('turn-upright').open && t.homeShown()`));
const controller = await page(`
  const { PAD } = await import('/js/input.js');
  const gas = document.querySelector('[data-action="up"]');
  const lean = document.querySelector('[data-action="forward"]');
  const axes = [0, 0];
  const buttons = Array.from({ length: 16 }, (_, index) => ({ pressed: false, value: index === PAD.rt ? .25 : 0 }));
  const pad = { connected: true, index: 0, id: 'Xbox', axes, buttons };
  let pads = [pad];
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
  await t.frames(2);
  const pressed = gas.classList.contains('held');
  axes[0] = .4;
  await t.frames(2);
  const leaning = lean.classList.contains('held');
  let updates = 0;
  const toggle = lean.classList.toggle.bind(lean.classList);
  lean.classList.toggle = (...args) => {
    if (args[0] === 'held') updates++;
    return toggle(...args);
  };
  axes[0] = .5;
  await t.frames(3);
  delete lean.classList.toggle;
  axes[0] = 0;
  await t.frames(2);
  const released = !lean.classList.contains('held') && gas.classList.contains('held');
  const retry = document.getElementById('retry-key');
  window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }));
  await t.frames(3);
  const touch = retry.hidden && gas.classList.contains('held');
  buttons[PAD.lt].value = .2;
  await t.frames(2);
  const reclaimed = !retry.hidden;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
  await t.frames(2);
  const keys = retry.textContent === 'R';
  pads = [null, { ...pad, index: 1 }];
  await t.frames(2);
  const switched = !retry.hidden && retry.textContent !== 'R';
  delete navigator.getGamepads;
  await t.frames(2);
  return { leaning, updates, released, touch, reclaimed, keys, switched, disconnected: pressed && !gas.classList.contains('held') };`);
check('moving the stick within one direction leaves the button display alone', controller.leaning && !controller.updates);
check('centering the stick releases lean without releasing gas', controller.released);
check('a held trigger leaves touch and keyboard prompts alone until a new press',
  controller.touch && controller.reclaimed && controller.keys, JSON.stringify(controller));
check('a second controller does not inherit held buttons from the first', controller.switched);
check('unplugging a controller releases its held on-screen buttons', controller.disconnected);
const pressures = await page(`
  const { createInput, PAD } = await import('/js/input.js');
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, index: 0, id: 'Xbox', axes: [0, 0], buttons };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
  const input = createInput({ element: document.body, buttons: [], isActive: () => true, onDevice() {}, onPress() {} });
  function read(value) {
    buttons[PAD.rt].value = buttons[PAD.lt].value = value;
    input.pollGamepad();
    return [input.pressure('up'), input.pressure('down')];
  }
  const curve = [0, .05, .15, .25, .5, .75, 1].map(read);
  const steady = [.5, .49, .51, .49, .51].map(read);
  const endpoints = [1, 0].map(read);
  buttons[PAD.a].pressed = buttons[PAD.x].pressed = true;
  const full = read(.5);
  const devices = new Set();
  input.noteRideDevices(devices);
  const padOnly = [...devices].join();
  buttons[PAD.a].pressed = buttons[PAD.x].pressed = false;
  input.keyDown(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
  const mixed = read(.5);
  input.noteRideDevices(devices);
  input.keyUp(new KeyboardEvent('keyup', { code: 'ArrowUp' }));
  const released = read(.5);
  delete navigator.getGamepads;
  return { curve, steady, endpoints, full, mixed, released, padOnly, devices: [...devices] };`);
check('the ride counts the controls used, including mixed inputs', pressures.padOnly === 'pad' && pressures.devices.join() === 'pad,keys');
check('triggers give finer low throttle and a wider deadzone before braking',
  JSON.stringify(pressures.curve) === JSON.stringify([[0, 0], [0, 0], [.05, 0], [.1, .1], [.35, .4], [.65, .7], [1, 1]]), JSON.stringify(pressures));
check('small trigger movements hold a single replay input without delaying full pressure or release',
  pressures.steady.every(([gas, brake]) => gas === .35 && brake === .4)
  && JSON.stringify(pressures.endpoints) === '[[1,1],[0,0]]', JSON.stringify(pressures));
check('digital controls override partial triggers only while held',
  pressures.full.join() === '1,1' && pressures.mixed.join() === '1,0.4' && pressures.released.join() === '0.35,0.4', JSON.stringify(pressures));
await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: false }, session);

// A burst can arrive before the first gesture's deferred echo is ready.
const echo = await page(`
  const { createAudio } = await import('/js/audio.js');
  const echoes = [], cutoffs = [];
  window.AudioContext = class extends AudioContext {
    createBiquadFilter() {
      const node = super.createBiquadFilter();
      const targets = [];
      cutoffs.push({ node, targets });
      const schedule = node.frequency.setTargetAtTime.bind(node.frequency);
      node.frequency.setTargetAtTime = (value, time, constant) => {
        targets.push(value);
        return schedule(value, time, constant);
      };
      return node;
    }
    createConvolver() {
      const node = super.createConvolver();
      echoes.push(node);
      return node;
    }
  };
  const scene = { state: 'running', underwater: false };
  const sounds = createAudio(() => scene);
  sounds.init();
  const before = cutoffs.length;
  sounds.scrape(300, 0);
  const distant = cutoffs.length;
  sounds.scrape(300, 1);
  const scrape = distant === before && cutoffs.length > distant;
  const initial = echoes.length;
  sounds.fireworkBurst();
  const ready = Boolean(echoes[0]?.buffer);
  sounds.thunder();
  await t.frames(4);
  sounds.update();
  scene.underwater = true;
  sounds.update();
  scene.underwater = false;
  sounds.update();
  const muffled = cutoffs.some(({ node, targets: [air, submerged, back] }) =>
    node.type === 'lowpass' && air > 10000 && submerged < 1500 && back === air);
  return { initial, ready, total: echoes.length, muffled, scrape };`);
check('a frame scrape is audible nearby but silent out of earshot', echo.scrape);
check('the first gesture leaves the echo for later', echo.initial === 0);
check('an early firework and thunder share one ready echo', echo.ready && echo.total === 1);
check('sound loses its high frequencies underwater and clears on resurfacing', echo.muffled);

// --- A first visit leads to Start riding: Trails waits for a rider.
await load(1280, 800, 2);
await evaluate(PAGE_HELPERS);
check('a first visit leaves Trails for when there is a rider', await evaluate(`document.getElementById('menu-trails').hidden`));
await page(`
  const { recordLeaderboardRun } = await import('/js/storage.js');
  const { trailKey, leaderboardTrails } = await import('/js/state.js');
  const key = trailKey(leaderboardTrails()[0]);
  ['keys', 'pad', 'touch', undefined].forEach((device, i) => recordLeaderboardRun(key, { time: 40 + i, name: 'Rider' + i, device }));`);
check('and the board has no RIDE without one, but its trail\'s medal times', await evaluate(`(() => {
  document.getElementById('menu-leaderboard').click();
  return document.getElementById('leaderboard-ride-bar').hidden && document.querySelectorAll('#leaderboard-trail-pick .trail-medals li').length === 3;
})()`));
const boardControls = await page(`
  await t.until(() => document.querySelector('.leaderboard-time'), 'local leaderboard times');
  return [...document.querySelectorAll('.leaderboard-time')].map(time => time.querySelector('.leaderboard-device')?.getAttribute('aria-label'));`);
check('the board labels each control type and leaves older times unmarked',
  boardControls.join() === 'Keyboard,Controller,Touch controls,', JSON.stringify(boardControls));
// From here on there is a rider.
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  storage.createSave(0, {}, trails.length, 'Tester');
})()`);

// --- A wide window: the column layout ------------------------------------
await load(1280, 800, 2);
await evaluate(PAGE_HELPERS);
check('wide: the column layout', await page(`return getComputedStyle(document.getElementById('menu-screen')).getPropertyValue('--menu-layout').trim() === 'column'`));
// The logo's wheel rolls in from the left edge as the game opens (see
// js/ui/logo-roll.js), and Continue's arrow hops once it stands.
const rolled = await page(`
  const logo = document.getElementById('menu-logo'), wheel = logo.firstElementChild, screen = document.getElementById('menu-screen');
  const arrow = document.getElementById('menu-continue');
  const still = () => wheel.dataset.icon === 'logo' && logo.children.length === 1 && !logo.classList.contains('rolling');
  for (let i = 0; i < 300 && !still(); i++) await t.frames(1);
  const opened = still() && arrow.classList.contains('hopping'), spot = wheel.getBoundingClientRect().left;
  const { rollLogoIn } = await import('/js/ui/logo-roll.js');
  let stopped = false;
  rollLogoIn(logo, screen, () => { stopped = true; });
  const from = wheel.getBoundingClientRect().right - screen.getBoundingClientRect().left;
  // Once its roll is over, the wheel must not turn on while the dirt settles.
  const roll = wheel.getAnimations().find(animation => !(animation instanceof CSSAnimation));
  const turns = new Set();
  for (let i = 0; i < 300 && !stopped; i++) {
    await t.frames(1);
    if (roll.playState === 'finished') turns.add(getComputedStyle(wheel).backgroundPositionX);
  }
  return { opened, from, stopped, still: still(), turns: [...turns], back: wheel.getBoundingClientRect().left === spot };`);
check('wide: the logo\'s wheel rolls in as the game opens', rolled.opened, JSON.stringify(rolled));
check('wide: from beyond the edge to its spot', rolled.from <= 0 && rolled.stopped && rolled.still && rolled.back, JSON.stringify(rolled));
// The turning icon's first frame, or the logo itself, centred.
check('wide: and stands still once it is there', rolled.turns.every(turn => turn === '0px' || turn === '50%'), JSON.stringify(rolled.turns));
// Before any screen opens: their previews wait.
check('wide: trail cards wait until Trails opens', await page(`return !document.querySelector('#menu-trail-grid .trail-card')`));
check('wide: rider slots wait until Riders opens', await page(`return !document.querySelector('#save-slots .save-slot')`));
check('wide: no preview of a closed screen paints on home', await page(`
  await t.frames(240);
  return t.howArt().length > 0 && t.howArt().every(canvas => !t.painted(canvas));`));
// The backdrop is sharp on home, where it is the view, and coarser behind a screen.
const backdrop = await page(`
  const canvas = document.getElementById('menu-background'), width = canvas.getBoundingClientRect().width;
  await t.frames(2);
  const home = canvas.width / width;
  t.click('menu-trails'); await t.frames(3);
  const open = canvas.width / width;
  t.click('menu-trails'); await t.frames(3);
  return { home, open };`);
check('wide: the backdrop is drawn at the screen\'s resolution on home', Math.abs(backdrop.home - 2) < 0.05, JSON.stringify(backdrop));
check('wide: and at half of it behind an open screen', Math.abs(backdrop.open - 1) < 0.05, JSON.stringify(backdrop));
check('wide: leaving Trails releases the cards', await page(`return !document.querySelector('#menu-trail-grid .trail-card')`));

const trails = await page(`t.click('menu-trails'); await t.frames(2); return { view: t.view(), home: t.homeShown(), marked: t.marked(), inColumn: t.selectedInColumn() }`);
check('wide: Trails opens beside home\'s buttons', trails.view === 'trails' && trails.home, JSON.stringify(trails));
check('wide: its button is marked', trails.marked === 'menu-trails', trails.marked);
check('wide: the selection moves into the screen', !trails.inColumn);
check('wide: its trails show their thumbnails, drawn ahead', await page(`
  const image = document.querySelector('#menu-trail-view .trail-preview');
  for (let i = 0; i < 300 && !(image.complete && image.naturalWidth); i++) await t.frames(1);
  return image.tagName === 'IMG' && image.naturalWidth === 576 && image.naturalHeight === 192;`));

check('the editor thumbnail follows in-place scenery edits', await page(`
  const { drawTrailPreview } = await import('/js/scene-preview.js');
  const { trails } = await import('/js/trails.js');
  const trail = { ...trails[0], preview: { x: 500, y: -200 }, props: [], timeOfDay: 12, weather: { clouds: 0 } };
  const canvas = document.createElement('canvas');
  const snapshot = () => {
    drawTrailPreview(canvas, trail);
    return canvas.toDataURL();
  };
  const empty = snapshot();
  const crystal = { type: 'crystal', layer: 'front', x: 500, y: -160 };
  trail.props.push(crystal);
  const added = snapshot();
  crystal.y -= 60;
  const moved = snapshot();
  trail.props.splice(0, 1);
  return added !== empty && moved !== added && moved !== empty && snapshot() === empty;`));

const crossing = await page(`
  t.key('ArrowLeft'); await t.frames(1);
  const left = t.selected();
  t.key('ArrowDown'); await t.frames(1);
  const down = t.selectedInColumn() && t.selected();
  t.key('ArrowRight'); await t.frames(1);
  return { left, down, right: t.selectedInColumn() };`);
check('wide: left crosses to the open screen\'s button', crossing.left === 'menu-trails', crossing.left);
check('wide: down stays in the column', crossing.down === 'menu-leaderboard', String(crossing.down));
check('wide: right crosses back to the screen', crossing.right === false);

const toggled = await page(`t.click('menu-trails'); await t.frames(2); return { view: t.view(), selected: t.selected() }`);
check('wide: the open screen\'s button closes it', toggled.view === 'home', toggled.view);
check('wide: back home, its button stays picked', toggled.selected === 'menu-trails', toggled.selected);

const closed = await page(`
  t.click('menu-leaderboard'); await t.frames(2);
  document.querySelector('#menu-leaderboard-view [data-menu-back]').click(); await t.frames(2);
  return { view: t.view(), selected: t.selected() };`);
check('wide: the ✕ closes a screen', closed.view === 'home' && closed.selected === 'menu-leaderboard', JSON.stringify(closed));

const escaped = await page(`
  t.click('menu-settings'); await t.frames(2);
  t.key('Escape'); await t.frames(2);
  return t.view();`);
check('wide: Escape closes a screen', escaped === 'home', escaped);

const switched = await page(`
  t.click('menu-trails'); await t.frames(2);
  t.click('menu-how-to');
  const slide = document.getElementById('menu-how-view').getAnimations()[0];
  slide?.pause();
  await t.frames(2);
  const waited = !slide || !t.painted(t.howArt()[0]);
  slide?.play();
  const state = history.state?.hjulben, marked = t.marked();
  for (let i = 0; i < 300 && !t.painted(t.howArt()[0]); i++) await t.frames(1);
  const painted = t.painted(t.howArt()[0]);
  history.back();
  for (let i = 0; i < 60 && t.view() !== 'home'; i++) await t.frames(1);
  return { state, marked, waited, painted, after: t.view() };`);
check('wide: another button switches the screen', switched.state === 'how' && switched.marked === 'menu-how-to', JSON.stringify(switched));
check('wide: its previews wait for the slide and paint once it opens', switched.waited && switched.painted);
check('wide: the browser\'s back then goes home, not to the screen before', switched.after === 'home', switched.after);

// --- A phone: home's buttons give way to the screen ------------------------
await load(390, 844);
await evaluate(PAGE_HELPERS);
check('phone: no column layout', await page(`return getComputedStyle(document.getElementById('menu-screen')).getPropertyValue('--menu-layout').trim() === ''`));
const phone = await page(`
  t.click('menu-trails'); await t.frames(2);
  const opened = { view: t.view(), home: t.homeShown() };
  document.querySelector('#menu-trail-view [data-menu-back]').click(); await t.frames(2);
  return { ...opened, back: t.view(), homeAgain: t.homeShown() };`);
check('phone: Trails replaces home\'s buttons', phone.view === 'trails' && !phone.home, JSON.stringify(phone));
check('phone: Back brings them back', phone.back === 'home' && phone.homeAgain, JSON.stringify(phone));

// --- Continue: flying from the backdrop into the ride ------------------------
// The rider has seen How to play, so Continue starts their next trail, the
// one the backdrop shows. They have a best run there, which rides along as
// their ghost.
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), state = await import('/js/state.js'), { RIDE_VERSION } = await import('/js/ride.js');
  storage.saveSeenHowTo();
  storage.saveGhost(state.trailKey(state.currentTrailEntry()), { time: 42.5, splits: [], startStep: 0, seed: 1, inputs: [], physics: RIDE_VERSION });
})()`);

// Send real touch sequences through Chrome so the buttons capture separate pointers.
await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }, session);
const [gas, lean] = await page(`
  t.click('menu-continue');
  const screen = document.getElementById('menu-screen');
  await t.until(() => screen.hidden, 'touch controls after Continue');
  return ['up', 'forward'].map((action, index) => {
    const box = document.querySelector('[data-action="' + action + '"]').getBoundingClientRect();
    return { id: index + 1, x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });`);
const touch = (type, touchPoints) => chrome.send('Input.dispatchTouchEvent', { type, touchPoints }, session);
const held = () => evaluate(`Array.from(document.querySelectorAll('[data-action].held'), button => button.dataset.action)`);
await touch('touchStart', [gas]);
await touch('touchStart', [gas, lean]);
const together = await held();
await touch('touchCancel', []);
const cancelled = await held();
await touch('touchStart', [gas]);
const again = await held();
await touch('touchEnd', []);
check('phone: gas and lean work together', together.includes('up') && together.includes('forward'), JSON.stringify(together));
check('phone: cancelling both touches releases them and gas responds to the next tap',
  !cancelled.length && again.length === 1 && again[0] === 'up' && !(await held()).length);
await touch('touchStart', [gas, lean]);
await chrome.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'ArrowUp', key: 'ArrowUp' }, session);
await touch('touchCancel', []);
const keyboardOnly = await held();
await chrome.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowUp', key: 'ArrowUp' }, session);
check('phone: cancelling touches leaves gas held until the keyboard lets go',
  keyboardOnly.length === 1 && keyboardOnly[0] === 'up' && !(await held()).length);
await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: false }, session);

/** The ghost's label under the apple count, as shown. */
const GHOST_LABEL = `
  const label = document.getElementById('ghost-label');
  const ghostLabel = { shown: !label.hidden && getComputedStyle(label).visibility === 'visible', text: label.textContent.replace(/\\s+/g, ' ').trim() };`;
await load(1280, 800, 2);
await evaluate(PAGE_HELPERS);
// Picked while the page is still hidden as it loads, Continue takes the focus
// once it shows, so Enter presses it.
check('Continue has the focus once the page has loaded', await page(`return document.activeElement?.id === 'menu-continue'`));
const flight = await page(`
  const screen = document.getElementById('menu-screen'), game = document.getElementById('game');
  performance.clearResourceTimings();
  t.click('menu-continue'); await t.frames(2);
  const flying = 'flying' in screen.dataset;
  for (let i = 0; i < 180 && !screen.hidden; i++) await t.frames(1);
  return { flying, landed: screen.hidden, riding: !game.classList.contains('menu-open'), arrived: 'arrived' in game.dataset };`);
check('Continue flies from the backdrop into the ride', flight.flying && flight.landed && flight.riding && flight.arrived, JSON.stringify(flight));
check('Continue reuses the backdrop terrain workers', await page(`
  return !performance.getEntriesByType('resource').some(entry => entry.name.endsWith('/terrain-worker.js'));`));
const waitingGhost = await page(`${GHOST_LABEL}
  return { ...ghostLabel, said: document.getElementById('announcer').textContent };`);
check('the ghost\'s label names it and its time before the rider sets off, and is read out', waitingGhost.shown && waitingGhost.text === 'You 0:42.5' && waitingGhost.said === 'Racing your best, 0:42.5.', JSON.stringify(waitingGhost));
// Before the rider sets off there is nothing to resume: Escape flies out to
// the menu with Continue and the trail moving behind it, and Escape again
// flies back into the ride waiting there.
const WAITING = `
  const screen = document.getElementById('menu-screen'), backdrop = document.getElementById('menu-background');
  const { session } = await import('/js/state.js');
  t.key('Escape'); await t.frames(2);
  const at = { open: !screen.hidden, flewOut: screen.dataset.flying === 'out', label: document.getElementById('active-save-label').textContent,
    title: document.getElementById('active-save-title').textContent, trail: session.trail.name, veil: Number(getComputedStyle(screen, '::before').opacity) };
  for (let i = 0; i < 180 && 'flying' in screen.dataset; i++) await t.frames(1);
  const drawn = backdrop.toDataURL();
  await t.frames(30);
  const moving = backdrop.toDataURL() !== drawn;
  t.key('Escape'); await t.frames(2);
  const flying = 'flying' in screen.dataset;
  for (let i = 0; i < 180 && !screen.hidden; i++) await t.frames(1);
  return { ...at, moving, flying, landed: screen.hidden, waiting: !session.ride.started };`;
const waiting = await page(WAITING);
check('Escape before setting off flies out to Continue, the trail moving behind it', waiting.open && waiting.flewOut && waiting.label === 'CONTINUE' && waiting.title === waiting.trail && waiting.moving, JSON.stringify(waiting));
check('and Escape flies back into the ride waiting there', waiting.flying && waiting.landed && waiting.waiting, JSON.stringify(waiting));
// Setting off makes the ride one to resume.
await page(`
  const game = document.getElementById('game');
  const { session } = await import('/js/state.js');
  game.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp', bubbles: true }));
  for (let i = 0; i < 120 && !session.ride.started; i++) await t.frames(1);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp' }));`);
// The fade takes half a second, which a busy machine draws in fewer frames.
const setOffGhost = await page(`
  const fading = document.getElementById('ghost-label');
  for (let i = 0; i < 120 && getComputedStyle(fading).visibility === 'visible'; i++) await t.frames(1);${GHOST_LABEL}
  return ghostLabel;`);
check('and fades once they set off', !setOffGhost.shown, JSON.stringify(setOffGhost));
// Escape mid-ride opens the menu at once, usable, while the backdrop flies
// out of the ride behind it, which holds still there.
const reopened = await page(`
  const menu = document.getElementById('menu-screen'), backdrop = document.getElementById('menu-background');
  t.key('Escape'); await t.frames(2);
  const at = { flying: menu.dataset.flying, open: !menu.hidden, usable: !menu.inert, selected: t.selected(), label: document.getElementById('active-save-label').textContent };
  for (let i = 0; i < 180 && 'flying' in menu.dataset; i++) await t.frames(1);
  const screen = menu.getBoundingClientRect(), box = backdrop.getBoundingClientRect();
  const landed = backdrop.toDataURL();
  const context = backdrop.getContext('2d');
  let draws = 0;
  const transform = context.setTransform;
  context.setTransform = function (...args) { draws++; return transform.apply(this, args); };
  await t.frames(30);
  delete context.setTransform;
  return { ...at, landed: !('flying' in menu.dataset), styled: backdrop.hasAttribute('style'), fits: box.width === screen.width && box.height === screen.height,
    still: backdrop.toDataURL() === landed, draws };`);
check('Escape opens the menu at once, Resume ride picked', reopened.open && reopened.usable && reopened.selected === 'menu-continue' && reopened.label === 'RESUME RIDE', JSON.stringify(reopened));
check('while the backdrop flies out of the ride, to land over the whole menu', reopened.flying === 'out' && reopened.landed && !reopened.styled && reopened.fits, JSON.stringify(reopened));
check('and the ride behind the menu holds still, as a paused ride does', reopened.still, JSON.stringify(reopened));
check('the menu leaves the paused ride on the canvas without redrawing it', reopened.draws === 0, JSON.stringify(reopened));
// Resume ride flies back into the ride the backdrop shows; Escape on the
// way can't stop it. Gas pressed in the menu is held when the ride carries on.
const resumed = await page(`
  const screen = document.getElementById('menu-screen'), game = document.getElementById('game');
  const { session } = await import('/js/state.js');
  const start = session.ride.elapsed;
  t.key('ArrowUp');
  t.click('menu-continue'); await t.frames(2);
  const flying = 'flying' in screen.dataset;
  t.key('Escape');
  await t.until(() => screen.hidden && session.ride.elapsed >= start + .3, 'riding after Resume');
  const throttle = session.ride.throttle;
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp' }));
  return { flying, landed: screen.hidden, riding: !game.classList.contains('menu-open'), throttle };`);
check('Resume ride flies back into the ride, past an Escape', resumed.flying && resumed.landed && resumed.riding, JSON.stringify(resumed));
check('gas pressed in the menu is held in the ride', resumed.throttle > 0.5, JSON.stringify(resumed));
// Gas let go of in the rider's name field, which keeps its keys to itself, is
// let go of in the ride too.
const letGo = await page(`
  const screen = document.getElementById('menu-screen');
  const { session } = await import('/js/state.js');
  const start = session.ride.elapsed;
  t.key('Escape');
  await t.until(() => !('flying' in screen.dataset), 'menu to settle');
  t.key('ArrowUp');
  document.getElementById('new-save-name').dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp', bubbles: true }));
  t.click('menu-continue');
  await t.until(() => screen.hidden && session.ride.elapsed >= start + .3, 'riding after leaving the name field');
  return { throttle: session.ride.throttle };`);
check('gas let go of in the name field is let go of in the ride', letGo.throttle < 0.5, JSON.stringify(letGo));
// Reduced motion turned on mid-flight lands the flight rather than leave the
// menu stuck over the ride.
await page(`
  const screen = document.getElementById('menu-screen');
  t.key('Escape');
  for (let i = 0; i < 180 && 'flying' in screen.dataset; i++) await t.frames(1);
  t.click('menu-continue'); await t.frames(2);`);
await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, session);
const stilled = await page(`
  const screen = document.getElementById('menu-screen');
  for (let i = 0; i < 30 && !screen.hidden; i++) await t.frames(1);
  return { landed: screen.hidden, usable: !screen.inert, riding: !document.getElementById('game').classList.contains('menu-open') };`);
await chrome.send('Emulation.setEmulatedMedia', { features: [] }, session);
// The page hears of the change a little later: wait for the game to before
// the rewind checks, which reduced motion turns into plain restarts.
await page(`
  const state = await import('/js/state.js');
  for (let i = 0; i < 60 && state.reducedMotion; i++) await t.frames(1);`);
check('reduced motion turned on mid-flight lands it', stilled.landed && stilled.usable && stilled.riding, JSON.stringify(stilled));

// --- Restarting: hands off the controls, the run rewinds to the start; with a
// hand on them, or once one is pressed, it starts again at once under a flourish
const RIDE = `
  const game = document.getElementById('game');
  const { session } = await import('/js/state.js');
  const ride = (type, code) => (type === 'keyup' ? window : game).dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  ride('keydown', 'ArrowUp');
  for (let i = 0; i < 300 && session.ride.elapsed < 1.3; i++) await t.frames(1);`;
const RIDE_AND_RESTART = `${RIDE}
  ride('keyup', 'ArrowUp');
  ride('keydown', 'KeyR'); ride('keyup', 'KeyR');
  const rewinding = 'rewinding' in game.dataset;`;
// The rewind is timed in seconds, not frames, so it is measured in seconds:
// a slow machine draws it in fewer frames. Its first frame may count a little
// of the time before R, so it can look a frame short of REWIND_SECONDS.
const rewound = await page(`${RIDE_AND_RESTART}
  const start = performance.now();
  for (let i = 0; i < 120 && 'rewinding' in game.dataset; i++) await t.frames(1);
  return { rewinding, seconds: (performance.now() - start) / 1000, back: !('rewinding' in game.dataset), elapsed: session.ride.elapsed, state: session.state };`);
check('R rewinds a run to the start', rewound.rewinding && rewound.back && rewound.seconds > 0.35 && rewound.elapsed === 0 && rewound.state === 'running', JSON.stringify(rewound));
const restartedGhost = await page(`${GHOST_LABEL}
  return ghostLabel;`);
check('and the ghost\'s label is back for the new run', restartedGhost.shown && restartedGhost.text === 'You 0:42.5', JSON.stringify(restartedGhost));
// Losing the focus during a rewind skips to the new run, which waits paused.
const blurred = await page(`${RIDE_AND_RESTART}
  await t.frames(3);
  window.dispatchEvent(new Event('blur'));
  await t.frames(2);
  const result = { rewinding, back: !('rewinding' in game.dataset), state: session.state, steps: session.ride.steps };
  document.getElementById('pause-overlay').click(); await t.frames(2);
  return result;`);
check('and losing the focus during it starts the run paused', blurred.rewinding && blurred.back && blurred.state === 'paused' && blurred.steps === 0, JSON.stringify(blurred));
const skipped = await page(`${RIDE_AND_RESTART}
  await t.frames(2);
  ride('keydown', 'ArrowUp'); await t.frames(2);
  const result = { rewinding, back: !('rewinding' in game.dataset), flourish: 'rewound' in game.dataset, gas: session.ride.throttle };
  ride('keyup', 'ArrowUp');
  return result;`);
check('and gas pressed during it skips to the run, gas held, under the flourish', skipped.rewinding && skipped.back && skipped.flourish && skipped.gas > 0, JSON.stringify(skipped));
const instant = await page(`${RIDE}
  ride('keydown', 'KeyR'); ride('keyup', 'KeyR');
  const at = { rewinding: 'rewinding' in game.dataset, flourish: 'rewound' in game.dataset, steps: session.ride.steps };
  for (let i = 0; i < 60 && 'rewound' in game.dataset; i++) await t.frames(1);
  ride('keyup', 'ArrowUp');
  return { ...at, ended: !('rewound' in game.dataset) };`);
check('gas held at R starts the run again at once, under the flourish', !instant.rewinding && instant.flourish && instant.steps === 0 && instant.ended, JSON.stringify(instant));
// A wait at the line isn't riding: a short ride after one restarts at once.
const waited = await page(`
  const game = document.getElementById('game');
  const { session } = await import('/js/state.js');
  const ride = (type, code) => (type === 'keyup' ? window : game).dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  ride('keydown', 'KeyR'); ride('keyup', 'KeyR');
  for (let i = 0; i < 120 && ('rewinding' in game.dataset || 'rewound' in game.dataset); i++) await t.frames(1);
  await t.frames(90);
  ride('keydown', 'ArrowUp');
  for (let i = 0; i < 120 && session.ride.elapsed < 0.4; i++) await t.frames(1);
  ride('keyup', 'ArrowUp');
  ride('keydown', 'KeyR'); ride('keyup', 'KeyR');
  return { rewinding: 'rewinding' in game.dataset, steps: session.ride.steps };`);
check('a short ride after a wait at the line restarts at once', !waited.rewinding && waited.steps === 0, JSON.stringify(waited));

// --- Buttons for a whole screen: in its head on a wide screen, where the page
// has them on a phone. A screen starts on what it shows, not on them.
const placed = `
  const inHead = id => Boolean(document.getElementById(id).closest('.menu-view-head'));
  const startsInHead = () => Boolean(document.querySelector('.menu-selected')?.closest('.menu-view-head'));
  t.click('menu-garage'); await t.frames(3);
  const garage = { view: t.view(), inHead: inHead('save-look'), pinned: getComputedStyle(document.querySelector('#save-look').closest('.action-bar')).position === 'fixed', startsInHead: startsInHead() };
  t.click('menu-garage'); await t.frames(2);
  t.click('menu-settings'); await t.frames(3);
  const settings = { view: t.view(), reset: inHead('reset-settings'), credits: inHead('show-credits'), about: !document.getElementById('settings-about').hidden, startsInHead: startsInHead() };
  const leads = { next: inHead('new-save-next'), status: inHead('save-status'), ride: inHead('how-ride'), pinned: getComputedStyle(document.getElementById('new-save-next-bar')).position === 'fixed' };
  return { garage, settings, leads };`;
await load(1280, 800, 2);
await evaluate(PAGE_HELPERS);
const wideScreens = await page(placed);
check('wide: the Garage\'s buttons sit in its head', wideScreens.garage.view === 'look' && wideScreens.garage.inHead && !wideScreens.garage.pinned, JSON.stringify(wideScreens.garage));
check('wide: and Settings\' Reset and Credits, without the About heading', wideScreens.settings.view === 'settings' && wideScreens.settings.reset && wideScreens.settings.credits && !wideScreens.settings.about, JSON.stringify(wideScreens.settings));
check('wide: a new rider\'s Next, with its status, and How to play\'s Let\'s Ride sit in their heads', wideScreens.leads.next && wideScreens.leads.status && wideScreens.leads.ride && !wideScreens.leads.pinned, JSON.stringify(wideScreens.leads));
check('wide: the screens start on what they show, past those buttons', !wideScreens.garage.startsInHead && !wideScreens.settings.startsInHead, JSON.stringify(wideScreens));
// The Garage and backdrop follow changes to reduced motion without reopening the menu.
await page(`
  t.click('menu-garage'); await t.frames(3);
  const preview = document.querySelector('#garage-look .look-preview').getContext('2d');
  const backdrop = document.getElementById('menu-background').getContext('2d');
  const draw = preview.drawImage, transform = backdrop.setTransform;
  preview.drawImage = function (...args) { t.previewDrawn = true; return draw.apply(this, args); };
  backdrop.setTransform = function (...args) { t.backdropDrawn = true; return transform.apply(this, args); };
  t.restoreDrawing = () => { delete preview.drawImage; delete backdrop.setTransform; };`);
for (const reduce of [true, false]) {
  await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] }, session);
  const motion = await page(`
    const state = await import('/js/state.js');
    for (let i = 0; i < 60 && state.reducedMotion !== ${reduce}; i++) await t.frames(1);
    t.previewDrawn = t.backdropDrawn = false;
    const start = await new Promise(requestAnimationFrame);
    while (await new Promise(requestAnimationFrame) - start < 250) {
      if (t.previewDrawn && t.backdropDrawn) break;
    }
    return { preview: t.previewDrawn, backdrop: t.backdropDrawn };`);
  check(`the Garage and backdrop ${reduce ? 'stop' : 'restart'} when reduced motion changes`,
    motion.preview === !reduce && motion.backdrop === !reduce, JSON.stringify(motion));
}
await page(`
  t.restoreDrawing();
  t.click('menu-garage'); await t.frames(2);`);
// Random rolls its die once and leaves it as it was, and a locked item's lock
// rattles; buttons sink as they are pressed, by a key or a gamepad too, and
// come back up.
const touches = await page(`
  t.click('menu-garage'); await t.frames(3);
  const random = document.querySelector('#menu-look-view .look-random'), width = random.offsetWidth;
  // What can be pressed is raised, and what can't lies flat.
  const raised = element => getComputedStyle(element).boxShadow !== 'none';
  const undo = document.querySelector('#menu-look-view .look-history');
  const undoFlat = undo.disabled && !raised(undo);
  random.click();
  const buttonsRaised = undoFlat && raised(random) && raised(undo);
  const rolls = random.dataset.iconBefore === 'dice-roll', steady = random.offsetWidth === width;
  for (let i = 0; i < 120 && random.dataset.iconBefore !== 'dice'; i++) await t.frames(1);
  const option = document.querySelector('#garage-look .look-option.locked');
  option.click();
  const rattles = option.querySelector('[data-icon="lock"]').getAnimations().length === 1;
  t.click('menu-garage'); await t.frames(2);
  document.getElementById('look-confirm-discard').click(); await t.frames(2);
  const trails = document.getElementById('menu-trails'), sunk = () => getComputedStyle(trails).translate === '2px 2px';
  const point = type => trails.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1 }));
  point('pointerdown');
  const pressed = sunk();
  point('pointerup');
  const lingers = sunk();
  for (let i = 0; i < 60 && sunk(); i++) await t.frames(1);
  const up = !sunk();
  trails.click();
  const byKey = sunk();
  trails.click(); await t.frames(2);
  for (let i = 0; i < 60 && sunk(); i++) await t.frames(1);
  // A finger that starts a scroll doesn't press; a tap does, however quick.
  const touch = type => trails.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 2, pointerType: 'touch' }));
  touch('pointerdown'); touch('pointercancel');
  await new Promise(resolve => setTimeout(resolve, 100));
  const scrolls = !sunk();
  touch('pointerdown'); touch('pointerup');
  const taps = sunk();
  for (let i = 0; i < 60 && sunk(); i++) await t.frames(1);
  t.click('menu-trails'); await t.frames(2);
  const cards = [...document.querySelectorAll('#menu-trail-grid .trail-card')];
  const cardsRaised = cards.some(card => card.disabled) && cards.every(card => raised(card) === !card.disabled);
  t.click('menu-trails'); await t.frames(2);
  return { scrolls, taps, cardsRaised, buttonsRaised, rolls, steady, landed: random.dataset.iconBefore === 'dice', rattles, pressed, lingers, up, byKey };`);
check('wide: Random rolls its die, locks rattle and buttons stand on their shadows and sink into them', Object.values(touches).every(Boolean), JSON.stringify(touches));
// Changelog, in the column beside the Garage, asks first about an unsaved look.
const guarded = await page(`
  t.click('menu-garage'); await t.frames(3);
  [...document.querySelectorAll('#garage-look .look-option')].find(option => option.getAttribute('aria-checked') === 'false' && !option.classList.contains('locked')).click();
  await t.frames(2);
  t.click('menu-whats-new'); await t.frames(2);
  const asked = document.getElementById('look-confirm').open, view = t.view();
  document.getElementById('look-confirm-discard').click(); await t.frames(2);
  return { asked, view };`);
check('wide: Changelog asks first about an unsaved look', guarded.asked && guarded.view === 'look', JSON.stringify(guarded));
// The narrowest wide screen has no room for the style step's buttons beside
// its title, so they go under it, in one row with the ✕.
await load(1080, 760);
await evaluate(PAGE_HELPERS);
const narrowHead = await page(`
  t.click('menu-first-ride'); await t.frames(2);
  document.getElementById('new-save-name').value = 'Tester';
  t.click('new-save-next'); await t.frames(3);
  const head = document.querySelector('#menu-save-view .menu-view-head').getBoundingClientRect();
  const title = document.getElementById('new-save-title').getBoundingClientRect();
  const boxes = [...document.querySelectorAll('#menu-save-view .menu-head-end button')].filter(button => button.offsetParent).map(button => button.getBoundingClientRect());
  return {
    inside: boxes.every(box => box.left >= head.left && box.right <= head.right),
    apart: boxes.every((box, i) => i === 0 || box.left >= boxes[i - 1].right),
    oneRow: boxes.every(box => box.top === boxes[0].top),
    underTitle: boxes[0].top >= title.bottom,
  };`);
check('wide: a narrow screen puts the style step\'s buttons under its title, in a row with the ✕', Object.values(narrowHead).every(Boolean), JSON.stringify(narrowHead));
await load(390, 844);
await evaluate(PAGE_HELPERS);
const phoneScreens = await page(placed);
check('phone: the Garage\'s buttons make a bar along the bottom', phoneScreens.garage.view === 'look' && !phoneScreens.garage.inHead && phoneScreens.garage.pinned, JSON.stringify(phoneScreens.garage));
check('phone: and a new rider\'s Next and Let\'s Ride make one too', !phoneScreens.leads.next && !phoneScreens.leads.status && !phoneScreens.leads.ride && phoneScreens.leads.pinned, JSON.stringify(phoneScreens.leads));
check('phone: and Reset and Credits stay in Settings', !phoneScreens.settings.reset && !phoneScreens.settings.credits && phoneScreens.settings.about, JSON.stringify(phoneScreens.settings));

// --- A new rider's steps: Next asks for a name, the steps lead to each
// other, and Back leaves the creator from either.
const steps = await page(`
  const step = () => document.getElementById('new-save-identity-step').hidden ? 2 : 1;
  t.click('menu-first-ride'); await t.frames(2);
  t.click('new-save-next'); await t.frames(1);
  const unnamed = { step: step(), status: document.getElementById('save-status').textContent };
  const styleOption = () => document.querySelector('#new-save-look .look-option');
  const choose = selector => {
    const choice = document.querySelector('#new-save-identity ' + selector + '[aria-checked="false"]');
    choice.focus();
    choice.click();
    return document.activeElement === choice && choice.getAttribute('aria-checked') === 'true';
  };
  const focused = choose('.look-gender') && choose('.look-option');
  const skin = document.querySelector('#new-save-identity .look-skins [aria-checked="true"] small').textContent;
  const deferred = !styleOption();
  const name = document.getElementById('new-save-name');
  name.value = 'Tester&';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('[data-save-mode="offline"]').click();
  const error = document.getElementById(name.getAttribute('aria-errormessage'));
  const invalid = name.ariaInvalid === 'true' && error?.textContent.includes('&');
  name.value = 'Tester';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  const corrected = name.ariaInvalid === 'false' && !error?.textContent;
  name.focus();
  t.key('Enter'); await t.frames(1);
  const forward = step();
  const tabFocused = document.activeElement.matches('#new-save-look .look-tab[aria-selected="true"]');
  const styled = Boolean(styleOption()) && document.querySelector('#new-save-look .look-preview').getAttribute('aria-label').includes(skin);
  t.click('new-save-step-1'); await t.frames(1);
  const backward = step();
  t.click('new-save-next'); await t.frames(1);
  document.querySelector('#menu-save-view [data-menu-back]').click(); await t.frames(2);
  return { unnamed, focused, invalid, corrected, deferred, styled, tabFocused, forward, backward, left: t.view() };`);
check('Enter in the name field moves focus to the active style tab', steps.tabFocused);
check('switching save mode keeps the name error linked until the rider corrects it', steps.invalid && steps.corrected);
check('choosing gender and skin tone keeps focus on the selected option', steps.focused);
check('the style options wait for step two and show the chosen skin tone', steps.deferred && steps.styled);
check('a new rider\'s Next without a name asks for one', steps.unnamed.step === 1 && steps.unnamed.status !== '', JSON.stringify(steps.unnamed));
check('and its steps lead to each other', steps.forward === 2 && steps.backward === 1, JSON.stringify(steps));
check('and Back leaves the creator from its second step', steps.left === 'home', steps.left);

// --- Continue leads on to the next trail not yet finished, not back to the
// one opened last.
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails, officialTrailEntries } = await import('/js/trails.js'), { trailKey } = await import('/js/state.js');
  officialTrailEntries.slice(0, 2).forEach(entry => storage.saveBest(0, trailKey(entry), 30, trails.length));
  storage.saveProgress(0, 0, 2, trails.length);
})()`);
await load(1280, 800, 2);
const next = await evaluate(`(async () => {
  const { trails } = await import('/js/trails.js');
  return { title: document.getElementById('active-save-title').textContent, third: trails[2].name };
})()`);
check('Continue names the next trail not yet finished', next.title === next.third, JSON.stringify(next));
// An earlier trail opened since, before the rider sets off on it, is the one
// Continue leads back to. Picked from Trails, the menu closed on that screen,
// whose veil home doesn't show even for a moment.
await evaluate(PAGE_HELPERS);
await page(`
  const screen = document.getElementById('menu-screen');
  t.click('menu-trails'); await t.frames(3);
  document.querySelector('#menu-trail-grid .trail-card').click();
  for (let i = 0; i < 180 && !screen.hidden; i++) await t.frames(1);
  await t.frames(30);`);
const earlier = await page(WAITING);
check('Continue leads back to an earlier trail opened, not the next one', earlier.label === 'CONTINUE' && earlier.title === earlier.trail && earlier.title !== next.third && earlier.landed, JSON.stringify(earlier));
check('and the menu opens on home without the veil of Trails, which it closed on', earlier.veil === 0, JSON.stringify(earlier));

// --- A trail card and its board show its medal times, the one won in its
// colour. The board rides the trail, or says what unlocks it.
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails, officialTrailEntries } = await import('/js/trails.js'), { trailKey } = await import('/js/state.js');
  storage.saveBest(0, trailKey(officialTrailEntries[0]), officialTrailEntries[0].trail.medals.silver, trails.length);
})()`);
await load(1280, 800, 2);
await evaluate(PAGE_HELPERS);
const cardMedals = await page(`
  t.click('menu-trails'); await t.frames(2);
  const items = [...document.querySelector('#menu-trail-grid .trail-card').querySelectorAll('.trail-medals li')];
  return { names: items.map(li => li.dataset.medal).join(), won: items.filter(li => li.classList.contains('won')).map(li => li.dataset.medal).join(), reached: items.filter(li => li.classList.contains('reached')).length };`);
check('a trail card lists its medals, gold first, with silver won and bronze beaten too', cardMedals.names === 'gold,silver,bronze' && cardMedals.won === 'silver' && cardMedals.reached === 2, JSON.stringify(cardMedals));
const board = await page(`
  const button = document.getElementById('leaderboard-ride');
  const state = () => ({
    shown: !document.getElementById('leaderboard-ride-bar').hidden, disabled: button.disabled, label: button.textContent.trim(),
    won: [...document.querySelectorAll('#leaderboard-trail-pick .trail-medals .won')].map(li => li.dataset.medal).join(),
  });
  t.click('menu-leaderboard'); await t.frames(2);
  const current = state();
  t.click('leaderboard-next'); await t.frames(1);
  const locked = state();
  t.click('leaderboard-trail-pick'); await t.frames(1);
  document.querySelector('#leaderboard-picker .leaderboard-pick').click(); await t.frames(1);
  const first = state();
  const screen = document.getElementById('menu-screen');
  button.click();
  for (let i = 0; i < 180 && !screen.hidden; i++) await t.frames(1);
  const { session } = await import('/js/state.js');
  return { current, locked, first, rode: screen.hidden && session.activeTrail.source === 'official' && session.activeTrail.index === 0 };`);
check('the board of the current trail has RIDE', board.current.shown && !board.current.disabled && board.current.label === 'RIDE', JSON.stringify(board.current));
check('a locked trail\'s RIDE is off and says what unlocks it', board.locked.shown && board.locked.disabled && board.locked.label.endsWith('TO UNLOCK'), JSON.stringify(board.locked));
check('the first trail\'s board shows the silver won among its medals', board.first.won === 'silver', JSON.stringify(board.first));
check('and its RIDE rides it', board.rode, JSON.stringify(board));

// --- Deleting a rider asks in the menu's own dialog, with Keep picked, so a
// double tap or a stray press deletes nothing; Escape keeps the rider too.
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  storage.createSave(1, {}, trails.length, 'Spare');
})()`);
await load(1280, 800, 2);
await evaluate(PAGE_HELPERS);
const removal = await page(`
  const dialog = document.getElementById('ask-confirm');
  const riders = () => document.querySelectorAll('#save-slots .delete-save').length;
  t.click('menu-riders'); await t.frames(2);
  const before = riders();
  document.querySelectorAll('#save-slots .delete-save')[1].click();
  // Before the next frame too, so a quick second Enter keeps the rider.
  const focusedAtOnce = document.activeElement.id;
  await t.frames(2);
  const asked = { open: dialog.open, focusedAtOnce, picked: t.selected(), title: document.getElementById('ask-confirm-title').textContent };
  document.activeElement.click(); await t.frames(2);
  const kept = !dialog.open && riders() === before;
  document.querySelectorAll('#save-slots .delete-save')[1].click(); await t.frames(2);
  t.key('Escape'); await t.frames(2);
  const escaped = !dialog.open && riders() === before && t.view() === 'riders';
  document.querySelectorAll('#save-slots .delete-save')[1].click(); await t.frames(2);
  t.click('ask-confirm-yes'); await t.frames(2);
  return { before, asked, kept, escaped, after: riders() };`);
check('deleting a rider asks first, with Keep picked', removal.asked.open && removal.asked.picked === 'ask-confirm-no' && removal.asked.title === 'Delete Spare?', JSON.stringify(removal));
check('and Keep has the focus as soon as it opens', removal.asked.focusedAtOnce === 'ask-confirm-no', JSON.stringify(removal));
check('and Keep keeps the rider', removal.kept, JSON.stringify(removal));
check('and so does Escape, which stays on Riders', removal.escaped, JSON.stringify(removal));
check('and Delete deletes', removal.after === removal.before - 1, JSON.stringify(removal));

// --- Each screen opens on what it is about: the active rider, the current
// trail, the board's trail, the open tab, or Back with nothing else to do.
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails, officialTrailEntries } = await import('/js/trails.js'), { trailKey } = await import('/js/state.js');
  storage.createSave(1, {}, trails.length, 'Freja');
  for (const entry of officialTrailEntries.slice(0, 3)) storage.saveBest(1, trailKey(entry), 60, trails.length);
  storage.saveActiveSlot(1);
})()`);
await load(1280, 800, 2);
await evaluate(PAGE_HELPERS);
const starts = await page(`
  const opened = async (button, before = () => {}) => {
    t.click(button); await t.frames(3);
    const picked = document.querySelector('.menu-selected');
    before();
    t.click(button); await t.frames(3);
    return picked;
  };
  const riders = (await opened('menu-riders'))?.textContent ?? '';
  const trails = await opened('menu-trails');
  const board = await opened('menu-leaderboard');
  const diagram = () => document.querySelector('#gamepad-diagram svg');
  const binding = () => document.querySelector('#key-bindings .key-binding');
  let deferred, firstDiagram;
  await opened('menu-settings', () => {
    deferred = !diagram() && !binding();
    t.click('settings-tab-controls');
    firstDiagram = diagram();
  });
  const settings = await opened('menu-settings');
  const achievements = await opened('menu-achievements');
  return {
    rider: riders.includes('SLOT 2') && riders.includes('Freja'),
    controls: deferred && Boolean(firstDiagram) && firstDiagram === diagram() && Boolean(binding()),
    trail: trails?.querySelector('.trail-number')?.textContent,
    board: board?.id, settings: settings?.id, achievements: achievements?.matches('[data-menu-back]'),
  };`);
check('Riders opens on the active rider', starts.rider, JSON.stringify(starts));
check('Trails opens on the current trail', starts.trail === '04', JSON.stringify(starts));
check('Leaderboard opens on its trail', starts.board === 'leaderboard-trail-pick', JSON.stringify(starts));
check('Settings opens on the tab it shows', starts.settings === 'settings-tab-controls', JSON.stringify(starts));
check('Controls builds its keys and controller diagram on first use and keeps the diagram', starts.controls);
check('Achievements, with nothing to act on, opens on Back', starts.achievements, JSON.stringify(starts));

const remap = await page(`
  t.click('menu-settings'); await t.frames(3);
  const { session } = await import('/js/state.js');
  const left = document.getElementById('left-control');
  const binding = () => [...document.querySelectorAll('.key-binding')].find(button => button.textContent.startsWith('Lean left'));
  const original = session.preferences.bindings.back.join();
  binding().click();
  t.click('settings-tab-general'); await t.frames(2);
  document.getElementById('settings-tab-general').focus();
  t.key('KeyJ');
  const abandoned = session.preferences.bindings.back.join() === original;
  t.click('settings-tab-controls');
  binding().click();
  t.key('Escape');
  const cancelled = document.activeElement === binding() && !binding().classList.contains('listening') && t.view() === 'settings';
  binding().click();
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  const listening = document.activeElement === binding() && binding().classList.contains('listening');
  t.key('KeyJ');
  const changed = document.activeElement === binding() && binding().querySelector('kbd').textContent === 'J'
    && left.getAttribute('aria-keyshortcuts') === 'J' && !left.getAttribute('aria-label').includes('arrow');
  binding().click();
  t.key('KeyR');
  const moved = !session.preferences.bindings.restart.length && session.preferences.bindings.back[0] === 'KeyR';
  const retry = document.getElementById('retry-key');
  const keyboardPrompts = () => {
    window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }));
    t.key('KeyJ');
  };
  keyboardPrompts();
  const restart = document.getElementById('restart-control');
  const unbound = retry.hidden && !retry.textContent && !restart.hasAttribute('aria-keyshortcuts');
  t.click('reset-settings');
  t.click('settings-tab-general');
  const disarmed = document.getElementById('reset-settings').textContent.trim() === 'RESET ALL SETTINGS';
  t.click('settings-tab-controls');
  document.querySelector('.key-reset').click();
  keyboardPrompts();
  const restored = !retry.hidden && retry.textContent === 'R' && restart.getAttribute('aria-keyshortcuts') === 'R'
    && document.getElementById('headlight').getAttribute('aria-keyshortcuts') === 'L';
  const reset = document.activeElement.matches('.key-reset') && session.preferences.bindings.back.join() === original;
  t.click('menu-settings'); await t.frames(3);
  return { abandoned, cancelled, listening, changed, moved, unbound, restored, disarmed, reset };`);
check('leaving Controls stops a pending key change', remap.abandoned);
check('Escape cancels remapping without leaving Settings', remap.cancelled);
check('a theme refresh leaves the selected binding listening', remap.listening);
check('rebinding lean keeps focus and announces only the new shortcut', remap.changed);
check('taking a shortcut removes it from its previous action', remap.moved);
check('Retry drops its badge when unbound and gets it back on reset', remap.unbound && remap.restored, JSON.stringify(remap));
check('changing settings tabs cancels a pending reset', remap.disarmed);
check('resetting keys restores the shortcuts and keeps focus on Reset', remap.reset);

const diagram = await page(`
  t.click('menu-settings'); await t.frames(3);
  const figure = document.getElementById('gamepad-diagram');
  figure.scrollIntoView();
  const { PAD } = await import('/js/input.js');
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: false, value: i === PAD.rt ? .25 : 0 }));
  const pad = { connected: true, index: 0, id: 'Xbox', axes: [.4, 0], buttons };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
  await t.until(() => figure.querySelector('svg.live'), 'controller diagram to light up');
  const lit = Boolean(figure.querySelector('svg .pressed'));
  let changes = 0;
  const observer = new MutationObserver(records => changes += records.length);
  observer.observe(figure, { subtree: true, attributes: true });
  await t.frames(4);
  observer.disconnect();
  delete navigator.getGamepads;
  await t.until(() => !figure.querySelector('.connected'), 'controller disconnect');
  const cleared = !figure.querySelector('.pressed, .live, .connected');
  t.click('menu-settings'); await t.frames(3);
  return { lit, changes, cleared };`);
check('the controller diagram stays still for held inputs and clears on disconnect',
  diagram.lit && !diagram.changes && diagram.cleared, JSON.stringify(diagram));

const navigation = await page(`
  const { PAD } = await import('/js/input.js');
  const { session, DEFAULT_PREFERENCES } = await import('/js/state.js');
  const { loadPreferences } = await import('/js/storage.js');
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, index: 0, id: 'Xbox', axes: [0, 0], buttons };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
  const press = async index => {
    buttons[index].pressed = true;
    await t.frames(2);
    buttons[index].pressed = false;
    await t.frames(2);
  };
  const question = document.getElementById('ask-confirm');
  question.showModal();
  await press(PAD.b);
  const dismissed = !question.open && t.view() === 'home';
  if (question.open) question.close();
  t.click('menu-settings'); await t.frames(3);
  t.click('settings-tab-general');
  const slider = document.getElementById('setting-volume');
  slider.focus();
  t.key('ArrowLeft');
  const noLean = !document.getElementById('left-control').classList.contains('held');
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
  const original = slider.valueAsNumber;
  await press(PAD.left);
  const lower = original - Number(slider.step);
  const adjusted = slider.valueAsNumber === lower && session.preferences.volume === lower
    && loadPreferences(DEFAULT_PREFERENCES).volume === lower && document.activeElement === slider;
  await press(PAD.right);
  const restored = slider.valueAsNumber === original && document.activeElement === slider;
  await press(PAD.down);
  const moved = document.activeElement !== slider && t.view() === 'settings';
  delete navigator.getGamepads;
  t.click('menu-settings'); await t.frames(3);
  return { dismissed, noLean, adjusted, restored, moved };`);
check('controller Back dismisses a question on home', navigation.dismissed);
check('adjusting volume with the keyboard does not hold a lean control', navigation.noLean);
check('controller left and right adjust and save volume without losing focus', navigation.adjusted && navigation.restored);
check('controller down leaves the volume slider', navigation.moved);

// --- A question asked over the Leaderboard keeps the arrows: they pick its
// answer and leave the board's trail alone.
const asking = await page(`
  t.click('menu-leaderboard'); await t.frames(3);
  const trail = () => document.getElementById('leaderboard-trail-number').textContent;
  const before = trail();
  const dialog = document.getElementById('ask-confirm');
  dialog.showModal(); await t.frames(2);
  t.key('ArrowRight'); await t.frames(2);
  const result = { before, after: trail(), selected: t.selected() };
  dialog.close(); await t.frames(1);
  t.click('menu-leaderboard'); await t.frames(2);
  return result;`);
check('the arrows answer a question over the Leaderboard, not step its trail', asking.after === asking.before && asking.selected?.startsWith('ask-confirm'), JSON.stringify(asking));

// --- The Riders tab ranks the world's riders in place of a trail's board:
// RIDE goes, the arrows leave the board's trail alone, an unreachable server
// says so, for either sort, and the screen opens on the tab again next time.
const riders = await page(`
  if (t.view() !== 'leaderboard') { t.click('menu-leaderboard'); await t.frames(2); }
  const trail = () => document.getElementById('leaderboard-trail-number').textContent;
  const shown = id => !document.getElementById(id).hidden;
  const before = trail();
  t.click('leaderboard-tab-riders'); await t.frames(2);
  document.getElementById('leaderboard-tab-riders').focus();
  t.key('ArrowRight'); await t.frames(2);
  const note = document.getElementById('ranking-note');
  for (let i = 0; i < 120 && note.hidden; i++) await t.frames(1);
  const open = { board: shown('leaderboard-trails'), ranking: shown('leaderboard-riders'), ride: shown('leaderboard-ride-bar'), trail: trail() === before, note: note.textContent };
  document.querySelector('[data-ranking-sort="records"]').click();
  const switched = { loading: Boolean(document.querySelector('#ranking-list .skeleton')), note: !note.hidden };
  t.click('menu-leaderboard'); await t.frames(2);
  t.click('menu-leaderboard'); await t.frames(2);
  const again = { ranking: shown('leaderboard-riders'), selected: document.getElementById('leaderboard-tab-riders').getAttribute('aria-selected'), ride: shown('leaderboard-ride-bar') };
  t.click('leaderboard-tab-trails'); await t.frames(2);
  return { open, switched, again, back: { board: shown('leaderboard-trails'), ride: shown('leaderboard-ride-bar') } };`);
check('Riders hides the trail\'s board and its RIDE', riders.open.ranking && !riders.open.board && !riders.open.ride, JSON.stringify(riders));
check('and the arrows don\'t step the board\'s trail behind it', riders.open.trail, JSON.stringify(riders));
check('an unreachable ranking says so', riders.open.note.startsWith('Couldn’t reach'), JSON.stringify(riders));
check('and the other sort says so at once, without rows that flash up to load', !riders.switched.loading && riders.switched.note, JSON.stringify(riders));
check('the Leaderboard opens on Riders again', riders.again.ranking && riders.again.selected === 'true', JSON.stringify(riders));
check('and without the hidden board\'s RIDE', !riders.again.ride, JSON.stringify(riders));
check('and Trails brings the board and RIDE back', riders.back.board && riders.back.ride, JSON.stringify(riders));

// --- A run into the world top ten is kept in the bell's log, and news about
// the ranking opens the Riders tab on the ranking by points.
const worldNews = await page(`
  const { notify, notificationsFor } = await import('/js/notifications.js');
  const { WORLD_TOP_EVENT } = await import('/js/online-leaderboard.js');
  const { leaderboardTrails } = await import('/js/state.js');
  const entry = leaderboardTrails()[0];
  const trail = entry.id + '@0123abcd';
  window.dispatchEvent(new CustomEvent(WORLD_TOP_EVENT, { detail: { playerId: 'p1', trail, rank: 7 } }));
  window.dispatchEvent(new CustomEvent(WORLD_TOP_EVENT, { detail: { playerId: 'p1', trail, rank: 1 } }));
  const logged = notificationsFor('p1').filter(item => item.key === 'world-top:p1').map(item => [item.label, item.text]);
  t.click('leaderboard-tab-riders'); await t.frames(2);
  document.querySelector('[data-ranking-sort="records"]').click();
  t.click('leaderboard-tab-trails'); await t.frames(2);
  notify({ key: 'world-test', playerId: null, label: 'OUT OF THE WORLD TOP 10', icon: 'arrow-down', title: 'World ranking', text: '', opens: { view: 'riders' } });
  t.click('notification-bell'); await t.frames(2);
  document.querySelector('#notification-panel .notification').click(); await t.frames(2);
  return {
    logged, expected: 'Your run on ' + entry.name + ' took you to #1 in the world.',
    view: t.view(), ranking: !document.getElementById('leaderboard-riders').hidden, ride: !document.getElementById('leaderboard-ride-bar').hidden,
    points: document.querySelector('[data-ranking-sort="points"]').getAttribute('aria-pressed'),
  };`);
check('a run into the world top ten is logged, only its latest', worldNews.logged.length === 1 && worldNews.logged[0][0] === 'WORLD NO. 1' && worldNews.logged[0][1] === worldNews.expected, JSON.stringify(worldNews));
check('and news about the ranking opens it, by points', worldNews.view === 'leaderboard' && worldNews.ranking && !worldNews.ride && worldNews.points === 'true', JSON.stringify(worldNews));

// --- The bell hides away from home, its panel marks what was new and reads
// it, and the back gesture closes the panel onto the bell.
const bell = await page(`
  const { notify, unreadCount } = await import('/js/notifications.js');
  const { session } = await import('/js/state.js');
  const button = document.getElementById('notification-bell'), panel = document.getElementById('notification-panel');
  const rider = session.saveGame?.playerId ?? null;
  const away = button.hidden;
  t.click('menu-leaderboard'); await t.frames(3);
  const home = { view: t.view(), bell: !button.hidden };
  notify({ key: 'bell-test', playerId: null, label: 'NEW VERSION', icon: 'update', title: 'Test', text: '', opens: { view: 'changelog' } });
  const before = { unread: unreadCount(rider), count: document.getElementById('notification-count').textContent, label: button.getAttribute('aria-label') };
  t.click('notification-bell'); await t.frames(3);
  const first = panel.querySelector('.notification');
  const open = { panel: panel.open, marked: first.classList.contains('unread'), picked: first.classList.contains('menu-selected'), unread: unreadCount(rider), count: document.getElementById('notification-count').hidden };
  notify({ key: 'bell-test-2', playerId: null, label: 'NEW VERSION', icon: 'update', title: 'Meanwhile', text: '', opens: { view: 'changelog' } });
  const meanwhile = { title: panel.querySelector('.notification strong').textContent, unread: unreadCount(rider) };
  history.back(); await t.until(() => !panel.open, 'the panel to close');
  await t.frames(2);
  const closed = { view: t.view(), selected: t.selected() };
  t.click('notification-bell'); await t.frames(3);
  const again = panel.querySelectorAll('.notification.unread').length;
  panel.querySelector('.notification').click(); await t.frames(3);
  const opened = { view: t.view(), panel: panel.open };
  document.querySelector('#menu-changelog-view [data-menu-back]').click(); await t.frames(3);
  return { away, home, before, open, meanwhile, closed, again, opened, back: t.view() };`);
check('the bell is on home only', bell.away && bell.home.view === 'home' && bell.home.bell, JSON.stringify(bell));
check('and counts what is unread', bell.before.unread > 0 && bell.before.count === String(bell.before.unread) && bell.before.label.includes(bell.before.count + ' unread'), JSON.stringify(bell));
check('its panel marks what was new, picks the first and reads all', bell.open.panel && bell.open.marked && bell.open.picked && bell.open.unread === 0 && bell.open.count, JSON.stringify(bell));
check('news while it is open shows there, read', bell.meanwhile.title === 'Meanwhile' && bell.meanwhile.unread === 0, JSON.stringify(bell));
check('the back gesture closes it onto the bell', bell.closed.view === 'home' && bell.closed.selected === 'notification-bell', JSON.stringify(bell));
check('opened again nothing is new, and an entry leads where it points', bell.again === 0 && bell.opened.view === 'changelog' && !bell.opened.panel && bell.back === 'home', JSON.stringify(bell));

// --- The server's news about the rider's trails goes into the log, a page at
// a time, each notice once.
const news = await page(`
  const { notificationsFor } = await import('/js/notifications.js');
  const { leaderboardTrails, session } = await import('/js/state.js');
  const entry = leaderboardTrails()[1], trail = entry.id + '@0123abcd';
  const pages = [
    { notifications: [{ id: 1, kind: 'record-lost', trail, name: 'Bo', time: 41.2, was: 42.5, at: Date.now() }], more: true },
    { notifications: [{ id: 2, kind: 'top-ten-lost', trail, name: 'Bo', time: 40, at: Date.now() }, { id: 3, kind: 'ranking-top-ten-lost', name: 'Bo', rank: 11, gap: 1, at: Date.now() }], more: false },
  ];
  const asked = [], real = window.fetch;
  window.fetch = async (url, options) => {
    const after = new URL(url, location.href).searchParams.get('after');
    if (after === null) return real(url, options);
    asked.push(Number(after));
    return Response.json(pages.shift() ?? { notifications: [], more: false });
  };
  Object.assign(session.saveGame, { token: 'test', playerId: 'p2' });
  document.dispatchEvent(new Event('visibilitychange'));
  await t.until(() => notificationsFor('p2').some(item => item.key.startsWith('ranking-top-ten-lost')), 'the news');
  const items = notificationsFor('p2').filter(item => item.playerId === 'p2').map(item => [item.key, item.label, item.title, item.text]);
  t.click('notification-bell'); await t.frames(3);
  [...document.querySelectorAll('#notification-panel .notification')].find(button => button.textContent.includes('WORLD RECORD LOST')).click(); await t.frames(3);
  const board = { view: t.view(), number: document.getElementById('leaderboard-trail-number').textContent };
  t.click('menu-leaderboard'); await t.frames(3);
  window.fetch = real;
  return { asked, items, board, name: entry.name, id: entry.id };`);
check('the server\'s news is fetched until there is no more', news.asked[0] === 0 && news.asked[1] === 1 && news.items.length === 3, JSON.stringify(news));
check('and says who took what', news.items.some(([key, label, title, text]) => key === 'record-lost:p2:' + news.id && label === 'WORLD RECORD LOST' && title === news.name && text.startsWith('Bo beat your world record with'))
  && news.items.some(([, , , text]) => text === 'Bo’s run put you at #11, 1 point from the top ten.'), JSON.stringify(news));
check('a lost record opens its trail\'s board', news.board.view === 'leaderboard' && news.board.number === '02', JSON.stringify(news));

// --- The credits roll, pause while held, and lead back to Settings.
const credits = await page(`
  t.click('menu-settings'); await t.frames(3);
  t.click('show-credits'); await t.frames(4);
  const frame = document.getElementById('credits'), roll = document.getElementById('credits-roll');
  const state = () => roll.getAnimations()[0]?.playState ?? 'none';
  const open = { view: t.view(), marked: t.marked(), blocks: roll.children.length, coda: t.painted(roll.querySelector('.credits-coda')), state: state() };
  frame.dispatchEvent(new PointerEvent('pointerdown')); await t.frames(1);
  const held = state();
  frame.dispatchEvent(new PointerEvent('pointerup')); await t.frames(1);
  const released = state();
  document.querySelector('#menu-credits-view [data-menu-back]').click(); await t.frames(3);
  return { open, held, released, back: t.view(), stopped: state() };`);
check('the credits roll, with Coda drawn', credits.open.view === 'credits' && credits.open.marked === 'menu-settings' && credits.open.blocks > 5 && credits.open.coda && credits.open.state === 'running', JSON.stringify(credits));
check('pause while held', credits.held === 'paused' && credits.released === 'running', JSON.stringify(credits));
check('and lead back to Settings, stopped', credits.back === 'settings' && credits.stopped === 'none', JSON.stringify(credits));

clearTimeout(timer);
await chrome.close();
server.close();
if (failures.length) {
  console.error(`Menu test failed: ${failures.join('; ')}`);
  process.exit(1);
}
console.log('Menu test passed.');
