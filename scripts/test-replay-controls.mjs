// Watching a replay: the run kept to be shown at any moment
// (js/replay-run.js), which must be the ride as it was, and in headless
// Chrome its controls (js/ui/replay-controls.js): the timeline, pausing,
// stepping, the apples, the speed, the keys, the finish, and riding the trail
// from it, which must hand the bike's controls back.
//
//   node scripts/test-replay-controls.mjs
import assert from 'node:assert/strict';
import { createEffects } from '../js/effects.js';
import { decodeInputs } from '../js/replay-codec.js';
import { createReplayRun } from '../js/replay-run.js';
import { createRide, stepRide, RIDE_VERSION } from '../js/ride.js';
import { openMenuPage } from './lib/menu-page.mjs';
import { loadCatalogTrails, readJson, replayFile } from './lib/trails.mjs';

const official = loadCatalogTrails('official');
const recording = entry => readJson('tests/replays/' + replayFile(entry));
const entry = official[0], fixture = recording(entry);
const inputs = decodeInputs(fixture.inputs);
const dry = () => {};

// --- The run -----------------------------------------------------------------
const pose = ride => [ride.rear.x, ride.rear.y, ride.front.x, ride.front.y, ride.collected, ride.elapsed];
const live = createRide(entry.trail, { seed: fixture.seed });
/** The ride after each step, and the steps its apples were picked up at. */
const poses = [pose(live)], picked = [];
for (const input of inputs) {
  const before = live.collected;
  stepRide(live, input);
  poses.push(pose(live));
  if (live.collected > before) picked.push(poses.length - 1);
}
const run = createReplayRun(createRide(entry.trail, { seed: fixture.seed }), inputs, 0, dry);
for (const step of [900, 0, 61, inputs.length - 1, 300]) assert.deepEqual(pose(run.at(step)), poses[step], `step ${step} is shown as it was ridden`);
assert.equal(run.clamp(1e9), inputs.length - 1, 'the last moment shown is just before the finish');
assert.equal(run.nextApple(0), picked[0], 'the next apple is the first');
assert.equal(run.nextApple(picked.at(-1)), run.last, 'after the last apple comes the end');
assert.equal(run.previousApple(picked[1] + 10), picked[0], 'just past an apple, Previous goes to the one before');
assert.equal(run.previousApple(picked[0]), run.first, 'before the first apple is the start');
assert.deepEqual(run.apples, picked, 'the apples are marked where they were picked up');
{
  const input = (facing, held = {}) => ({ facing, leanInput: 0, accelerating: 0, braking: 0, ...held });
  const turning = createReplayRun(createRide(entry.trail), [input(1, { accelerating: 1 }), input(1, { leanInput: -.4 }), input(-1, { braking: 1 }), ...Array(60).fill(input(-1))], 0, dry);
  assert.deepEqual([1, 2, 3, 60].map(step => [...turning.heldAt(step)]), [['up'], ['back'], ['down', 'flip'], []], 'what the rider holds, and a turn for a moment');
}
{
  const passed = [];
  assert.deepEqual(pose(run.at(300, (ride, dt) => passed.push([ride.steps, dt]))), poses[300], 'followed on its way there, the moment is the same');
  assert.deepEqual([passed[0], passed.at(-1)[0]], [[240, 0], 300], 'the half second before it is ridden through');
}
const wade = official.find(({ trail }) => trail.name === 'Wet Feet');
/** The step the rider's boots are soaked at there. */
let soaked = 0;
{
  // Wet Feet, ridden through its water: how wet the rider is at a moment is
  // what it was when ridden to, whichever moments were shown before it.
  const { seed, inputs: encoded } = recording(wade);
  const waded = decodeInputs(encoded), ride = createRide(wade.trail, { seed }), effects = createEffects();
  effects.reset(wade.trail);
  const wet = [{ ...effects.riderWet }];
  for (const input of waded) {
    stepRide(ride, input);
    effects.riderWetness(ride);
    wet.push({ ...effects.riderWet });
  }
  soaked = wet.findIndex(({ boots }) => boots === 1);
  const last = waded.length - 1;
  assert.ok(soaked > 0 && wet[last].legs > 0, 'the rider gets wet');
  const shown = createReplayRun(createRide(wade.trail, { seed }), waded, 0, effects.soakRider);
  for (const step of [last, 0, soaked, soaked - 60, last - 30]) assert.deepEqual(shown.wetnessAt(step), wet[step], `the rider is as wet at step ${step} as when it was ridden`);
}
console.log('Replay run checks passed.');

// --- The controls --------------------------------------------------------------
const saved = ({ outcome, seed, inputs }) => ({ time: outcome.elapsed, splits: [], startStep: 0, seed, inputs, physics: RIDE_VERSION });
const look = { hair: 'ponytail' };
const { check, evaluate, finish, load, page, send } = await openMenuPage('Replay controls test', response => {
  const query = new URL(response.req.url, 'http://localhost').searchParams;
  const replay = saved(recording(official.find(({ id }) => query.get('trail')?.startsWith(id + '@')) ?? entry));
  const answer = query.has('ghost') ? { ghost: { name: 'Rider1', look, replay } }
    : { total: 1, near: [], runs: [{ rank: 1, time: replay.time, name: 'Rider1', look, date: Date.UTC(2026, 11, 1), replay: true }] };
  response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(answer));
});
await load(1280, 800);
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  storage.createSave(0, {}, trails.length, 'Tester');
})()`);
await load(1280, 800);

const STATE = `
  const { session } = await import('/js/state.js');
  const el = id => document.getElementById(id), timeline = el('replay-timeline');
  const state = () => ({ state: session.state, step: Number(timeline.value), collected: session.ride.collected, shown: !el('replay-controls').hidden, play: el('replay-play').getAttribute('aria-label') });
  const key = (code, more = {}) => el('game').dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...more }));`;
/** Watches the run on the board of an official trail. */
const watch = ({ trail } = entry) => page(`${STATE}
  t.click('menu-leaderboard');
  while (el('leaderboard-trail-name').textContent !== ${JSON.stringify(trail.name.toUpperCase())}) t.click('leaderboard-next');
  await t.until(() => document.querySelector('#leaderboard-list .leaderboard-watch'), 'the board');
  document.querySelector('#leaderboard-list .leaderboard-watch').click();
  await t.until(() => el('menu-screen').hidden, 'the replay');
  await t.frames(2);`);
await watch();
const opened = await page(`${STATE}
  await t.until(() => el('replay-marks').children.length === ${picked.length}, 'the apples on the timeline');
  return state();`);
check('a replay plays with its controls, every apple marked', opened.shown && opened.state === 'running' && opened.play === 'Pause', JSON.stringify(opened));

const paused = await page(`${STATE}
  t.click('replay-play'); await t.frames(2);
  const before = state(); await t.frames(10);
  return { before, after: state(), overlay: !el('pause-overlay').hidden };`);
check('Pause holds it, with the picture in full view', paused.before.state === 'paused' && paused.before.play === 'Play' && paused.after.step === paused.before.step && !paused.overlay, JSON.stringify(paused));

const moved = await page(`${STATE}
  // From the start: how far it played before it was paused is up to the machine.
  timeline.value = timeline.min; timeline.dispatchEvent(new Event('input')); await t.frames(2);
  const from = state().step, steps = {};
  t.click('replay-step-forward'); await t.frames(2); steps.on = state().step - from;
  t.click('replay-step-back'); await t.frames(2); steps.back = state().step - from;
  t.click('replay-next'); await t.frames(2); steps.next = state();
  timeline.value = timeline.max; timeline.dispatchEvent(new Event('input')); await t.frames(2); steps.end = state();
  t.click('replay-previous'); await t.frames(2); steps.previous = state();
  return steps;`);
check('the step buttons move a moment on and back', moved.on > 0 && moved.back === 0, JSON.stringify(moved));
check('Next goes to where the first apple is picked up, and Previous from the end to the last', moved.next.step === picked[0] && moved.next.collected === 1 && moved.previous.step === picked.at(-1), JSON.stringify(moved));
check('the timeline shows its end, without finishing', moved.end.step === inputs.length - 1 && moved.end.state === 'paused', JSON.stringify(moved.end));

const keys = await page(`${STATE}
  const speed = () => parseFloat(el('replay-speed').textContent), said = [speed()];
  key('ArrowDown'); said.push(speed()); key('ArrowUp'); key('ArrowUp'); said.push(speed()); key('ArrowUp'); said.push(speed());
  const from = state().step;
  key('ArrowLeft'); await t.frames(2); const left = state().step - from;
  key('ArrowLeft', { shiftKey: true }); await t.frames(2); const apple = state().step;
  key('Space'); await t.frames(2);
  const played = state(), tapped = [0, 1, 2, 3].map(() => { t.click('replay-speed'); return speed(); });
  return { said, left, apple, state: played, tapped };`);
check('the ride keys change the speed, step, go to an apple and play', keys.said.join() === '1,0.5,2,2' && keys.left < 0 && keys.apple < picked.at(-1) && keys.state.state === 'running', JSON.stringify(keys));
check('the speed button goes through the speeds and round again', keys.tapped.join() === '0.25,0.5,1,2', JSON.stringify(keys.tapped));

const held = await page(`${STATE}
  t.click('replay-play');
  const at = ${inputs.findIndex((input, step) => step > 60 && input.accelerating) + 1}, coasting = ${inputs.findIndex((input, step) => step > 60 && !input.accelerating) + 1};
  const gas = document.querySelector('[data-shows-input="up"]');
  const show = async step => { timeline.value = step; timeline.dispatchEvent(new Event('input')); await t.frames(2); return gas.classList.contains('held'); };
  const on = await show(at), off = await show(coasting);
  key('ArrowUp'); await t.frames(2);
  return { on, off, own: gas.classList.contains('held') };`);
check('the gas icon shows what the rider holds, not the player', held.on && !held.off && !held.own, JSON.stringify(held));

// Paused, the picture is drawn once for each moment, so the bike must already
// face the right way in it, not be caught on its way round, and at speed the
// hair must have come along with the head.
const turn = inputs.findIndex((input, step) => step && input.facing !== inputs[step - 1].facing) + 60;
const reach = step => Math.abs(poses[step][0] - poses[step - 8][0]);
const fastest = poses.map((_, step) => step).slice(120, -1).reduce((best, step) => (reach(step) > reach(best) ? step : best));
const jumps = await page(`${STATE}
  const show = async step => { timeline.value = step; timeline.dispatchEvent(new Event('input')); await t.frames(3); return el('canvas').toDataURL(); };
  const same = async step => {
    const before = await show(step - 90), far = await show(step);
    // By way of far off again, so nothing is left where it was drawn just now.
    await show(step - 90);
    await show(step - 8);
    return far === await show(step) && far !== before;
  };
  return { turn: await same(${turn}), fastest: await same(${fastest}) };`);
check('a moment looks the same wherever it is jumped to from', jumps.turn && jumps.fastest, JSON.stringify(jumps));

const resting = await page(`${STATE}
  // Just after the turn, while the bike is on its way round.
  timeline.value = ${turn - 50}; timeline.dispatchEvent(new Event('input')); await t.frames(3);
  const shown = el('canvas').toDataURL(), looks = [];
  for (let again = 0; again < 3; again++) { window.dispatchEvent(new Event('resize')); await t.frames(3); looks.push(el('canvas').toDataURL() === shown); }
  return looks;`);
check('drawn again while paused, it holds still', resting.every(Boolean), JSON.stringify(resting));

// A drag with a real mouse: the replay waits while it lasts, then plays on.
const spot = await page(`${STATE}
  t.click('replay-previous'); t.click('replay-play'); await t.frames(2);
  const box = timeline.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.bottom - 6, width: box.width };`);
const mouse = (type, x) => send('Input.dispatchMouseEvent', { type, x, y: spot.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
await mouse('mousePressed', spot.x);
await mouse('mouseMoved', spot.x - spot.width / 4);
const dragging = await page(`${STATE} await t.frames(3); return state();`);
await mouse('mouseReleased', spot.x - spot.width / 4);
const dropped = await page(`${STATE} await t.frames(3); return { ...state(), focus: document.activeElement.id };`);
check('dragging the timeline shows that moment, and it plays on when let go of', dragging.state === 'paused' && Math.abs(dragging.step / inputs.length - .25) < .02 && dropped.state === 'running' && dropped.focus === 'game', JSON.stringify({ dragging, dropped }));

const ended = await page(`${STATE}
  timeline.value = timeline.max; timeline.dispatchEvent(new Event('input'));
  await t.until(() => session.state === 'won', 'the finish');
  const won = { retry: !el('crash-retry').hidden };
  t.click('replay-play'); await t.frames(3);
  return { won, again: state(), retry: !el('crash-retry').hidden };`);
check('it still finishes, and Play then starts it over', ended.won.retry && !ended.retry && ended.again.state === 'running' && ended.again.step < 60, JSON.stringify(ended));

const again = await page(`${STATE}
  timeline.value = timeline.max; timeline.dispatchEvent(new Event('input'));
  await t.until(() => session.state === 'won', 'the finish');
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [{ connected: true, index: 0, id: 'Xbox', axes: [0, 0], buttons }] });
  await t.frames(3);
  buttons[0] = { pressed: true, value: 1 }; await t.frames(3);
  buttons[0] = { pressed: false, value: 0 }; await t.frames(3);
  delete navigator.getGamepads;
  return state();`);
check('so does A on a controller', again.shown && again.state === 'running' && again.step < 60, JSON.stringify(again));

const rode = await page(`${STATE}
  t.click('replay-ride'); await t.frames(3);
  key('ArrowUp'); await t.frames(3);
  return { ...state(), started: session.ride.started, gas: el('up-control').classList.contains('held'), controls: el('control-area').getClientRects().length > 0, icons: !el('replay-inputs').hidden, named: !el('replay-label').hidden };`);
check('Ride It starts the player\'s own run with the bike\'s controls back', !rode.shown && !rode.icons && !rode.named && rode.started && rode.gas && rode.controls, JSON.stringify(rode));

// --- The scene -------------------------------------------------------------------
// Wildwood's halfway flag flips to the rider's split as it is passed. Stepping
// on from there must leave it so, unlike jumping there from the start. Only
// the picture above the bike is compared, clear of the tracks it leaves.
// A rider who has finished the trails before it may watch its runs.
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js'), { leaderboardTrails, trailKey } = await import('/js/state.js');
  for (const entry of leaderboardTrails().slice(0, trails.length)) storage.saveBest(0, trailKey(entry), 999, trails.length);
})()`);
await load(1280, 800);
await watch(official.find(({ trail }) => trail.name === 'Wildwood'));
const scene = await page(`${STATE}
  const show = async step => { timeline.value = step; timeline.dispatchEvent(new Event('input')); await t.frames(3); };
  const sky = () => { const { width, height } = el('canvas'); return el('canvas').getContext('2d').getImageData(0, 0, width, Math.floor(height * .7)).data.join(); };
  t.click('replay-play'); await show(2500);
  t.click('replay-play'); await t.until(() => state().step > 2540, 'the flag passed'); t.click('replay-play'); await t.frames(3);
  const at = state().step + 4;
  await show(at); const passed = sky();
  await show(at + 4); await show(at); const kept = sky() === passed;
  await show(0); await show(at);
  return { kept, jumped: sky() === passed };`);
check('what the ride set off stays as the replay is stepped through, and is undone by going back before it', scene.kept && !scene.jumped, JSON.stringify(scene));

// With reduced motion the scene holds still, so once the rider has waded
// through, going back must bring back the same picture. It is of well before
// the water, whose ripples carry on.
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await load(1280, 800);
await watch(wade);
const dried = await page(`${STATE}
  const show = async step => { timeline.value = step; timeline.dispatchEvent(new Event('input')); await t.frames(3); return el('canvas').toDataURL(); };
  t.click('replay-play');
  const before = await show(${soaked - 480});
  await show(${soaked - 60});
  t.click('replay-play'); await t.until(() => state().step > ${soaked}, 'the water'); t.click('replay-play'); await t.frames(3);
  return await show(${soaked - 480}) === before;`);
check('back before the water, the rider is dry again', dried);
await send('Emulation.setEmulatedMedia', { features: [] });

// --- Phones --------------------------------------------------------------------
/** How the replay is laid out on a phone this tall. */
async function phone(width, height) {
  await load(width, height);
  await watch();
  return page(`
    const box = id => document.getElementById(id).getBoundingClientRect(), bar = box('replay-controls');
    const buttons = [...document.querySelectorAll('.replay-buttons button')].filter(button => button.offsetWidth).map(button => button.id);
    return { bar: bar.height, ends: bar.bottom, picture: box('canvas').bottom - bar.top, buttons: buttons.join(), named: document.getElementById('replay-label').innerText };`);
}
const tall = await phone(390, 844), short = await phone(375, 553);
check('the controls end at the bottom of a phone\'s screen, the picture filling the rest', [[tall, 844], [short, 553]].every(([shown, height]) => Math.abs(shown.ends - height) < 1 && Math.abs(shown.picture) < 2), JSON.stringify({ tall, short }));
check('they are the same on a tall and a short one', tall.bar === short.bar && tall.buttons === short.buttons && tall.buttons.split(',').length === 5, JSON.stringify({ tall, short }));
check('the rider is named under the apples', tall.named.trim() === 'Replay · Rider1', JSON.stringify(tall.named));

await finish();
