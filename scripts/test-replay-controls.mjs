// Watching a replay: the run kept to be shown at any moment
// (js/replay-run.js), which must be the ride as it was, and in headless
// Chrome its controls (js/ui/replay-controls.js): the timeline, pausing,
// stepping, the apples, the speed, the keys, the finish, and riding the trail
// from it, which must hand the bike's controls back.
//
//   node scripts/test-replay-controls.mjs
import assert from 'node:assert/strict';
import { decodeInputs } from '../js/replay-codec.js';
import { createReplayRun } from '../js/replay-run.js';
import { createRide, stepRide, RIDE_VERSION } from '../js/ride.js';
import { openMenuPage } from './lib/menu-page.mjs';
import { loadCatalogTrails, readJson, replayFile } from './lib/trails.mjs';

const entry = loadCatalogTrails('official')[0];
const fixture = readJson('tests/replays/' + replayFile(entry));
const inputs = decodeInputs(fixture.inputs);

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
const run = createReplayRun(createRide(entry.trail, { seed: fixture.seed }), inputs, 0);
for (const step of [900, 0, 61, inputs.length - 1, 300]) assert.deepEqual(pose(run.at(step)), poses[step], `step ${step} is shown as it was ridden`);
assert.equal(run.clamp(1e9), inputs.length - 1, 'the last moment shown is just before the finish');
assert.equal(run.nextApple(0), picked[0], 'the next apple is the first');
assert.equal(run.nextApple(picked.at(-1)), run.last, 'after the last apple comes the end');
assert.equal(run.previousApple(picked[1] + 10), picked[0], 'just past an apple, Previous goes to the one before');
assert.equal(run.previousApple(picked[0]), run.first, 'before the first apple is the start');
assert.deepEqual(run.apples, picked, 'the apples are marked where they were picked up');
{
  const input = (facing, held = {}) => ({ facing, leanInput: 0, accelerating: 0, braking: 0, ...held });
  const turning = createReplayRun(createRide(entry.trail), [input(1, { accelerating: 1 }), input(1, { leanInput: -.4 }), input(-1, { braking: 1 }), ...Array(60).fill(input(-1))], 0);
  assert.deepEqual([1, 2, 3, 60].map(step => [...turning.heldAt(step)]), [['up'], ['back'], ['down', 'flip'], []], 'what the rider holds, and a turn for a moment');
}
console.log('Replay run checks passed.');

// --- The controls --------------------------------------------------------------
const replay = { time: fixture.outcome.elapsed, splits: [], startStep: 0, seed: fixture.seed, inputs: fixture.inputs, physics: RIDE_VERSION };
const { check, evaluate, finish, load, page, send } = await openMenuPage('Replay controls test', response => {
  const query = new URL(response.req.url, 'http://localhost').searchParams;
  const answer = query.has('ghost') ? { ghost: { name: 'Rider1', look: {}, replay } }
    : { total: 1, near: [], runs: [{ rank: 1, time: replay.time, name: 'Rider1', look: {}, date: Date.UTC(2026, 11, 1), replay: true }] };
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
const watch = () => page(`${STATE}
  t.click('menu-leaderboard');
  await t.until(() => document.querySelector('#leaderboard-list .leaderboard-watch'), 'the board');
  document.querySelector('#leaderboard-list .leaderboard-watch').click();
  await t.until(() => el('menu-screen').hidden, 'the replay');
  await t.until(() => el('replay-marks').children.length === ${picked.length}, 'the apples on the timeline');
  return state();`);
const opened = await watch();
check('a replay plays with its controls, every apple marked', opened.shown && opened.state === 'running' && opened.play === 'Pause', JSON.stringify(opened));

const paused = await page(`${STATE}
  t.click('replay-play'); await t.frames(2);
  const before = state(); await t.frames(10);
  return { before, after: state(), overlay: !el('pause-overlay').hidden };`);
check('Pause holds it, with the picture in full view', paused.before.state === 'paused' && paused.before.play === 'Play' && paused.after.step === paused.before.step && !paused.overlay, JSON.stringify(paused));

const moved = await page(`${STATE}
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
  const speed = () => document.querySelector('[data-speed][aria-pressed="true"]').dataset.speed, said = [speed()];
  key('ArrowDown'); said.push(speed()); key('ArrowUp'); key('ArrowUp'); said.push(speed()); key('ArrowUp'); said.push(speed());
  const from = state().step;
  key('ArrowLeft'); await t.frames(2); const left = state().step - from;
  key('ArrowLeft', { shiftKey: true }); await t.frames(2); const apple = state().step;
  key('Space'); await t.frames(2);
  return { said, left, apple, state: state(), pressed: el('up-control').classList.contains('held') };`);
check('the ride keys change the speed, step, go to an apple and play', keys.said.join() === '1,0.5,2,2' && keys.left < 0 && keys.apple < picked.at(-1) && keys.state.state === 'running', JSON.stringify(keys));

const held = await page(`${STATE}
  t.click('replay-play');
  const at = ${inputs.findIndex((input, step) => step > 60 && input.accelerating) + 1}, coasting = ${inputs.findIndex((input, step) => step > 60 && !input.accelerating) + 1};
  const show = async step => { timeline.value = step; timeline.dispatchEvent(new Event('input')); await t.frames(2); return el('up-control').classList.contains('held'); };
  const gas = await show(at), none = await show(coasting);
  key('ArrowUp'); await t.frames(2);
  return { gas, none, own: el('up-control').classList.contains('held') };`);
check('the gas button shows what the rider holds, not the player', held.gas && !held.none && !held.own, JSON.stringify(held));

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

const rode = await page(`${STATE}
  t.click('replay-ride'); await t.frames(3);
  key('ArrowUp'); await t.frames(3);
  return { ...state(), started: session.ride.started, gas: el('up-control').classList.contains('held'), caption: el('restart-caption').textContent, replay: 'replay' in el('game').dataset };`);
check('Ride It starts the player\'s own run with the bike\'s controls back', !rode.shown && !rode.replay && rode.started && rode.gas && rode.caption === 'RESTART', JSON.stringify(rode));

// --- Phones --------------------------------------------------------------------
/** What fits under the trail on a phone this tall. */
async function phone(height) {
  await load(390, height);
  await watch();
  return page(`
    const shown = selector => document.querySelector(selector).getClientRects().length > 0, area = document.getElementById('control-area');
    return { buttons: shown('#up-control'), switches: shown('#sound-control'), icons: shown('.replay-inputs'), ride: shown('#replay-ride') || shown('#restart-control'), over: area.scrollHeight - area.clientHeight };`);
}
const tall = await phone(844), middle = await phone(790), short = await phone(664);
check('a tall phone shows the replay\'s controls over all of the bike\'s', tall.buttons && tall.switches && !tall.icons && tall.ride && tall.over <= 0, JSON.stringify(tall));
check('a shorter one leaves out the switches', middle.buttons && !middle.switches && !middle.icons && middle.ride && middle.over <= 0, JSON.stringify(middle));
check('and a short one shows icons for the buttons', !short.buttons && short.icons && short.ride && short.over <= 0, JSON.stringify(short));

await finish();
