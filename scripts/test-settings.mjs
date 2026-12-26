// Drives Settings in headless Chrome: a choice is kept on the device, the
// ghost with the rider too, and Reset asks for a second press, which leaving
// takes back. The controls' keys, the gamepad diagram and the volume's keys
// are in test-controls.mjs.
//
//   node scripts/test-settings.mjs
import { openMenuPage } from './lib/menu-page.mjs';

const { check, finish, load, page } = await openMenuPage('Settings test');

await load(1280, 800);
await page(`
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  storage.createSave(0, {}, trails.length, 'Tester');`);
await load(1280, 800);

const SETTINGS = `
  const { session, DEFAULT_PREFERENCES } = await import('/js/state.js');
  const { loadPreferences, loadSaveSlots } = await import('/js/storage.js');
  const { loadTheme } = await import('/js/theme.js');
  const { trails } = await import('/js/trails.js');
  const options = setting => [...document.querySelectorAll('.setting-option[data-setting="' + setting + '"]')];
  const pressed = setting => options(setting).find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.value;
  const other = setting => options(setting).find(button => button.getAttribute('aria-pressed') === 'false');
  const kept = () => loadPreferences(DEFAULT_PREFERENCES);
  const reset = document.getElementById('reset-settings');`;

const chosen = await page(`
  ${SETTINGS}
  t.click('menu-settings'); await t.frames(3);
  const toggle = document.querySelector('.setting-switch[data-setting]'), { setting } = toggle.dataset;
  const was = toggle.getAttribute('aria-checked');
  toggle.click();
  const flipped = { was, now: toggle.getAttribute('aria-checked'), text: toggle.firstElementChild.textContent, on: kept()[setting] === toggle.dataset.on, same: kept()[setting] === session.preferences[setting] };
  const ghost = other('ghost');
  ghost.click();
  const raced = { wanted: ghost.dataset.value, now: pressed('ghost'), rider: loadSaveSlots(trails.length)[0].ghost, device: kept().ghost };
  const theme = options('theme').find(button => button.dataset.value === 'dark');
  theme.click();
  const themed = { now: pressed('theme'), kept: loadTheme() };
  const volume = document.getElementById('setting-volume');
  volume.value = '30';
  volume.dispatchEvent(new Event('input', { bubbles: true }));
  const heard = document.getElementById('setting-volume-value').textContent;
  volume.dispatchEvent(new Event('change', { bubbles: true }));
  return { flipped, raced, themed, heard, volume: kept().volume };`);
check('a switch flips and says so', chosen.flipped.now !== chosen.flipped.was && chosen.flipped.text === (chosen.flipped.now === 'true' ? 'on' : 'off') && chosen.flipped.on === (chosen.flipped.now === 'true') && chosen.flipped.same, JSON.stringify(chosen));
check('the ghost to race goes with the rider and the device', chosen.raced.now === chosen.raced.wanted && chosen.raced.rider === chosen.raced.wanted && chosen.raced.device === chosen.raced.wanted, JSON.stringify(chosen));
check('the theme is kept for the editor too', chosen.themed.now === 'dark' && chosen.themed.kept === 'dark', JSON.stringify(chosen));
check('the volume shows as it is dragged and is kept when let go', chosen.heard === '30' && chosen.volume === 30, JSON.stringify(chosen));

const reset = await page(`
  ${SETTINGS}
  const label = reset.textContent.trim();
  reset.click();
  const armed = reset.textContent.trim();
  t.click('menu-settings'); await t.frames(3);
  t.click('menu-settings'); await t.frames(3);
  const left = { label: reset.textContent.trim(), volume: kept().volume };
  reset.click();
  reset.click();
  return { label, armed, left, after: reset.textContent.trim(), volume: document.getElementById('setting-volume').value, theme: loadTheme(), marked: pressed('theme'),
    rider: loadSaveSlots(trails.length)[0].ghost === DEFAULT_PREFERENCES.ghost, all: Object.keys(DEFAULT_PREFERENCES).every(name => JSON.stringify(kept()[name]) === JSON.stringify(DEFAULT_PREFERENCES[name])), defaultVolume: String(DEFAULT_PREFERENCES.volume) };`);
check('Reset asks for a second press', reset.armed === 'CLICK AGAIN TO RESET', JSON.stringify(reset));
check('and leaving takes the first one back', reset.left.label === reset.label && reset.left.volume === 30, JSON.stringify(reset));
check('pressed twice it resets everything, the rider\'s ghost and the theme with it', reset.after === reset.label && reset.all && reset.rider && reset.theme === 'system' && reset.marked === 'system' && reset.volume === reset.defaultVolume, JSON.stringify(reset));

await finish();
