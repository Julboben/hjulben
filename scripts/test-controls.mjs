// The controls in headless Chrome: a controller's sticks and triggers, which
// device the on-screen prompts follow, two fingers on a phone's buttons, and
// Settings' Controls tab, where keys are changed and the controller's diagram
// lights up, and a controller moving through the menu.
//
//   node scripts/test-controls.mjs
import { openMenuPage } from './lib/menu-page.mjs';

const { check, evaluate, finish, load, page, send } = await openMenuPage('Controls test');

// A sideways phone opens the rotation prompt during startup, before any ride.
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await load(844, 390);
check('a sideways phone finishes loading behind the rotation prompt', await evaluate(`document.getElementById('turn-upright').open`));
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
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
await send('Emulation.setTouchEmulationEnabled', { enabled: false });

// --- A phone's buttons, on the first trail of a rider who has seen How to play.
await evaluate(`(async () => {
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  storage.createSave(0, {}, trails.length, 'Tester');
  storage.saveSeenHowTo();
})()`);
await load(390, 844);
// Send real touch sequences through Chrome so the buttons capture separate pointers.
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
const [gas, lean] = await page(`
  t.click('menu-continue');
  const screen = document.getElementById('menu-screen');
  await t.until(() => screen.hidden, 'touch controls after Continue');
  return ['up', 'forward'].map((action, index) => {
    const box = document.querySelector('[data-action="' + action + '"]').getBoundingClientRect();
    return { id: index + 1, x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });`);
const touch = (type, touchPoints) => send('Input.dispatchTouchEvent', { type, touchPoints });
const held = () => evaluate(`Array.from(document.querySelectorAll('[data-action].held'), button => button.dataset.action)`);
await touch('touchStart', [gas]);
await touch('touchStart', [gas, lean]);
const together = await held();
await touch('touchCancel', []);
const cancelled = await held();
await touch('touchStart', [gas]);
const again = await held();
await touch('touchEnd', []);
const ended = await held();
check('phone: gas and lean work together', together.includes('up') && together.includes('forward'), JSON.stringify(together));
check('phone: cancelling both touches releases them and gas responds to the next tap',
  !cancelled.length && again.length === 1 && again[0] === 'up' && !ended.length, JSON.stringify({ cancelled, again, ended }));
await touch('touchStart', [gas, lean]);
await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'ArrowUp', key: 'ArrowUp' });
await touch('touchCancel', []);
const keyboardOnly = await held();
await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowUp', key: 'ArrowUp' });
check('phone: cancelling touches leaves gas held until the keyboard lets go',
  keyboardOnly.length === 1 && keyboardOnly[0] === 'up' && !(await held()).length);
await send('Emulation.setTouchEmulationEnabled', { enabled: false });

// --- Settings' Controls tab, and a controller in the menu.
await load(1280, 800, 2);
const remap = await page(`
  t.click('menu-settings'); await t.frames(3);
  t.click('settings-tab-controls');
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

await finish();
