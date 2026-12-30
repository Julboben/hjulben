// The editor's menus (the undo history, More, the zoom menu and the tools' ▾
// menus) in a real browser, pressed with a real mouse and keyboard: the
// browser opens, places and closes them, which no stand-in for it can show.
//
//   node scripts/test-editor-menus.mjs
//
// Needs Chrome, at CHROME_PATH or where macOS or Linux installs it. Without
// it the test is skipped; CI has it.
import assert from 'node:assert/strict';
import { chromePath, launchChrome, sleep, startStaticServer } from './lib/chrome.mjs';

if (!chromePath) {
  console.log('Editor menus test skipped: Chrome not found (set CHROME_PATH).');
  process.exit(0);
}

await using server = await startStaticServer();
await using chrome = await launchChrome(chromePath);
const { session, evaluate } = await chrome.openTab();
const send = (method, params) => chrome.send(method, params, session);

/** Waits until `ready`, an expression in the page, holds. */
async function until(ready, what) {
  for (let i = 0; i < 300; i++) {
    if (await evaluate(ready).catch(() => false)) return;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const KEYS = { Enter: 13, Escape: 27, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, a: 65, p: 80 };
const META = 4;
async function press(key, modifiers = 0) {
  const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
  const event = { key, code, modifiers, windowsVirtualKeyCode: KEYS[key] };
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...event, ...(key === 'Enter' && { text: '\r' }) });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
}
async function click(selector) {
  const at = await evaluate(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
}
const focus = id => evaluate(`document.getElementById('${id}').focus()`);
const open = () => evaluate(`[...document.querySelectorAll('.popup-menu:popover-open')].map(menu => menu.id).join()`);
/** What has focus: its id, or its words as they show. */
const focused = () => evaluate(`document.activeElement.id || document.activeElement.innerText.split('\\n')[0]`);
/** What the menus must leave alone: the selection, the tool, and where the trail's things are. */
const work = () => evaluate(`JSON.stringify([editor.selection, editor.tool, editor.trail.start, editor.trail.finish])`);

const MENUS = {
  'history-toggle': 'history-menu', 'more-toggle': 'more-menu', 'zoom-menu-toggle': 'zoom-menu',
  'tool-menu-block': 'block-menu', 'tool-menu-cut': 'cut-menu', 'tool-menu-apple': 'apple-menu', 'tool-menu-marker': 'marker-menu',
};

// A copy of a trail, as the ones that come with the game can't be edited, with
// everything selected and a step to undo.
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/editor.html` });
await until('document.querySelectorAll("#trail-picker option").length > 0', 'the editor');
await evaluate(`(async () => { window.editor = (await import('/js/editor/state.js')).editor; document.getElementById('duplicate-trail').click(); })()`);
await until('!editor.readOnly', 'the copy');
await focus('editor-canvas');
await press('a', META);
await press('ArrowRight');

for (const [button, menu] of Object.entries(MENUS)) {
  const before = await work();
  await click(`#${button}`);
  assert.equal(await open(), menu, `${button} opens its menu`);
  const place = await evaluate(`(() => {
    const menu = document.getElementById('${menu}').getBoundingClientRect(), anchor = document.getElementById('${button}').closest('.menu-anchor').getBoundingClientRect(), toolbar = document.getElementById('toolbar').getBoundingClientRect();
    const near = (a, b) => Math.abs(a - b) < 1;
    return {
      beside: near(menu.top, anchor.bottom + 8) || near(menu.bottom, anchor.top - 8) || near(menu.bottom, toolbar.top - 8),
      inLine: near(menu.left, anchor.left) || near(menu.right, anchor.right),
    };
  })()`);
  assert.deepEqual(place, { beside: true, inLine: true }, `${menu} hangs from its button`);
  await press('ArrowDown');
  await press('ArrowUp');
  await press('Escape');
  assert.equal(await open(), '', `Escape closes ${menu}`);
  assert.equal(await work(), before, `and the keys pressed in ${menu} do nothing else`);
  await click(`#${button}`);
  await click(`#${button}`);
  assert.equal(await open(), '', `a second press on ${button} closes its menu`);
  await click(`#${button}`);
  await click('.objects-head');
  assert.equal(await open(), '', `a press outside closes ${menu}`);
}

// By keyboard: the arrows go round the items, and Escape goes back to the button.
await focus('zoom-menu-toggle');
await press('Enter');
assert.equal(await focused(), 'ZOOM TO 100%', 'a menu opens on its first item');
await press('ArrowUp');
assert.equal(await focused(), 'GO TO START', 'up from the first item is the last');
await press('ArrowDown');
await press('ArrowDown');
assert.equal(await focused(), 'ZOOM TO FIT');
await press('Escape');
assert.equal(await focused(), 'zoom-menu-toggle', 'Escape goes back to the button');
await focus('history-toggle');
await press('Enter');
assert.equal(await evaluate(`document.activeElement.getAttribute('aria-current')`), 'step', 'the undo history opens on the step the trail is at');

// One menu at a time, and none over what opens on top of the editor.
await focus('more-toggle');
await press('Enter');
assert.equal(await open(), 'more-menu', 'opening a menu closes the one before');
await press('p', META);
assert.equal(await open(), '', 'the quick pick closes an open menu');
await press('Escape');
// It hands focus to the canvas a moment after it closes, which would take it
// from a menu opened before then.
await until(`document.activeElement.id === 'editor-canvas'`, 'the quick pick to hand focus back');

// Escape in the part of More that isn't a list of actions only closes it too.
const before = await work();
await click('#more-toggle');
await click('#validation h3');
assert.equal(await open(), 'more-menu', 'the validation list can be pressed without closing the menu');
await press('Escape');
assert.deepEqual([await open(), await work()], ['', before], 'Escape there closes the menu and does nothing else');

// Picking something closes the menu and does it.
await focus('tool-menu-apple');
await press('Enter');
await press('ArrowDown');
await press('Enter');
assert.deepEqual([await open(), await evaluate('editor.tool')], ['', 'apple'], 'picking the nisse closes the menu and takes up the Apple tool');
await click('#more-toggle');
await click('#rename-trail');
assert.deepEqual([await open(), await evaluate(`document.getElementById('rename-dialog').open`)], ['', true], 'Rename closes the menu and opens its dialog');
await click('#rename-cancel');
assert.equal(await focused(), 'more-toggle', 'which goes back to the button when closed');

// A trail with errors can't be shared: the menu comes back to show them.
await evaluate('editor.trail.finish = { x: 1e6, y: null }');
await click('#more-toggle');
await click('#share-trail');
assert.equal(await open(), 'more-menu', 'a refused share shows the errors in the menu');

console.log('Editor menus test passed.');
