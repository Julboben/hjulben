// Rides in and out of the menu in headless Chrome: the flights between the
// backdrop and the ride (Continue and Resume ride into it, and Escape out of a
// ride the rider has set off on), what the ghost's label says until the rider
// sets off, the rewind a restart plays and the ways past it (see
// test-rewind.mjs for its recorder), and the trail Continue leads to.
//
// Most of its time is spent watching flights and rewinds play out, so it is
// kept apart from test-menu.mjs, to do so beside it.
//
//   node scripts/test-menu-rides.mjs
import { openMenuPage } from './lib/menu-page.mjs';

const { check, evaluate, finish, load, page, send } = await openMenuPage('Menu rides test');

// Counts the threads started to paint terrain, from before the page starts its first.
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.terrainWorkers = 0;
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options);
      if (String(url).endsWith('/terrain-worker.js')) terrainWorkers++;
    }
  };` });

// --- Continue: flying from the backdrop into the ride ------------------------
// The rider has seen How to play, so Continue starts their next trail, the
// one the backdrop shows. They have a best run there, which rides along as
// their ghost.
await load(1280, 800);
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js'), state = await import('/js/state.js'), { RIDE_VERSION } = await import('/js/ride.js');
  storage.createSave(0, {}, trails.length, 'Tester');
  storage.saveSeenHowTo();
  storage.saveGhost(state.trailKey(state.currentTrailEntry()), { time: 42.5, splits: [], startStep: 0, seed: 1, inputs: [], physics: RIDE_VERSION });
})()`);

/** The ghost's label under the apple count, as shown. */
const GHOST_LABEL = `
  const label = document.getElementById('ghost-label');
  const ghostLabel = { shown: !label.hidden && getComputedStyle(label).visibility === 'visible', text: label.textContent.replace(/\\s+/g, ' ').trim() };`;
await load(1280, 800, 2);
// Picked while the page is still hidden as it loads, Continue takes the focus
// once it shows, so Enter presses it.
check('Continue has the focus once the page has loaded', await page(`return document.activeElement?.id === 'menu-continue'`));
const flight = await page(`
  const screen = document.getElementById('menu-screen'), game = document.getElementById('game');
  await t.until(() => terrainWorkers, 'the backdrop to start a terrain worker');
  window.backdropWorkers = terrainWorkers;
  t.click('menu-continue'); await t.frames(2);
  const flying = 'flying' in screen.dataset;
  for (let i = 0; i < 180 && !screen.hidden; i++) await t.frames(1);
  return { flying, landed: screen.hidden, riding: !game.classList.contains('menu-open'), arrived: 'arrived' in game.dataset };`);
check('Continue flies from the backdrop into the ride', flight.flying && flight.landed && flight.riding && flight.arrived, JSON.stringify(flight));
check('Continue reuses the backdrop terrain workers', await page(`return terrainWorkers === backdropWorkers;`));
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
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
const stilled = await page(`
  const screen = document.getElementById('menu-screen');
  for (let i = 0; i < 30 && !screen.hidden; i++) await t.frames(1);
  return { landed: screen.hidden, usable: !screen.inert, riding: !document.getElementById('game').classList.contains('menu-open') };`);
await send('Emulation.setEmulatedMedia', { features: [] });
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
await page(`
  const screen = document.getElementById('menu-screen');
  t.click('menu-trails'); await t.frames(3);
  document.querySelector('#menu-trail-grid .trail-card').click();
  for (let i = 0; i < 180 && !screen.hidden; i++) await t.frames(1);
  await t.frames(30);`);
const earlier = await page(WAITING);
check('Continue leads back to an earlier trail opened, not the next one', earlier.label === 'CONTINUE' && earlier.title === earlier.trail && earlier.title !== next.third && earlier.landed, JSON.stringify(earlier));
check('and the menu opens on home without the veil of Trails, which it closed on', earlier.veil === 0, JSON.stringify(earlier));

await finish();
