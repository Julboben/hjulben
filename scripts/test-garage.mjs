// Drives the Garage in headless Chrome as an online rider, against a world
// server that says whether they hold the crown: dressing the rider and saving
// it, the question asked before an unsaved look is left, petting Coda until
// he wins the rider gear, and gear that comes and goes while the Garage is
// open. Where its buttons sit and how its preview draws are in test-menu.mjs.
//
//   node scripts/test-garage.mjs
import { openMenuPage } from './lib/menu-page.mjs';

/** Whether the rider holds the crown, and what keeps the server from saying so. */
let crown = false;
let gate = Promise.resolve();

const { check, finish, load, page } = await openMenuPage('Garage test', async response => {
  const { pathname, searchParams } = new URL(response.req.url, 'http://localhost');
  if (pathname !== '/api/leaderboard' || !searchParams.has('mine')) { response.writeHead(204).end(); return; }
  await gate;
  response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify({ standings: {}, crown }));
});

/** The Garage's items and buttons, the question it asks, and the look saved. */
const GARAGE = `
  const { session } = await import('/js/state.js');
  const text = id => document.getElementById(id).textContent;
  const garage = document.getElementById('garage-look'), save = document.getElementById('save-look'), question = document.getElementById('look-confirm');
  const tab = part => garage.querySelector('[data-look-part="' + part + '"]').click();
  const item = (slot, id) => garage.querySelector('[data-look-slot="' + slot + '"][data-look-item="' + id + '"]');
  const worn = slot => garage.querySelector('[data-look-slot="' + slot + '"][aria-checked="true"]')?.dataset.lookItem;
  const other = slot => garage.querySelector('[data-look-slot="' + slot + '"][aria-checked="false"][aria-disabled="false"]');`;

// The rider, one pat from a won outfit, is made on one visit, and the test
// starts on the next.
await load(1280, 800);
await page(`
  const storage = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  storage.createSave(0, { gender: 'female' }, trails.length, 'Tester');
  storage.linkSave(0, trails.length, { playerId: '00000000-0000-4000-8000-000000000001', token: 'test.token', name: 'Tester' });
  storage.recordAchievements(0, trails.length, ['pet-coda'], { pets: 24 });`);
await load(1280, 800);

// --- Dressing the rider ----------------------------------------------------------
const dressed = await page(`
  t.click('menu-garage'); await t.frames(3);
  ${GARAGE}
  const open = { view: t.view(), rider: text('garage-rider'), slot: text('garage-slot'), flat: save.disabled, tabbed: document.querySelector('.menu-selected').matches('#garage-look .look-tab[aria-selected="true"]') };
  tab('bike');
  const before = worn('bikeColor');
  const locked = garage.querySelector('.look-option.locked');
  locked.click();
  const hint = garage.querySelector('.look-detail small').textContent;
  const refused = worn('bikeColor') === before && save.disabled;
  other('bikeColor').click(); await t.frames(1);
  const picked = worn('bikeColor'), ready = !save.disabled;
  document.querySelector('#menu-look-view [aria-label="Undo"]').click(); await t.frames(1);
  const undone = worn('bikeColor') === before && save.disabled;
  return { open, hint, refused, changed: picked !== before, ready, undone };`);
check('the Garage opens on its rider, with nothing to save', dressed.open.view === 'look' && dressed.open.rider === 'Tester, female' && dressed.open.slot === 'SAVE SLOT 1' && dressed.open.flat && dressed.open.tabbed, JSON.stringify(dressed));
check('a locked item says what wins it and stays off', dressed.refused && dressed.hint.length > 0, JSON.stringify(dressed));
check('a change can be saved, and undone', dressed.changed && dressed.ready && dressed.undone, JSON.stringify(dressed));

// --- Leaving with an unsaved look asks first ----------------------------------------
const asked = await page(`
  ${GARAGE}
  tab('bike');
  const saved = session.look.bikeColor;
  other('bikeColor').click();
  const draft = worn('bikeColor');
  const selected = async () => { await t.frames(3); return t.selected(); };
  document.querySelector('#menu-look-view [data-menu-back]').click();
  const back = { open: question.open, selected: await selected() };
  t.click('look-confirm-cancel');
  const kept = { open: question.open, view: t.view(), selected: await selected(), draft: worn('bikeColor') === draft };
  t.click('menu-trails');
  const column = { open: question.open, view: t.view() };
  t.key('Escape');
  const escaped = { open: question.open, view: t.view(), selected: await selected() };
  document.querySelector('#menu-look-view [data-menu-back]').click(); await t.frames(2);
  question.dispatchEvent(new Event('cancel', { cancelable: true }));
  const closed = { open: question.open, selected: await selected() };
  document.querySelector('#menu-look-view [data-menu-back]').click(); await t.frames(2);
  t.click('look-confirm-discard'); await t.frames(3);
  const discarded = { open: question.open, view: t.view(), same: session.look.bikeColor === saved };
  t.click('menu-garage'); await t.frames(3);
  const again = worn('bikeColor') === saved && save.disabled;
  other('bikeColor').click();
  const chosen = worn('bikeColor');
  document.querySelector('#menu-look-view [data-menu-back]').click(); await t.frames(2);
  t.click('look-confirm-save'); await t.frames(3);
  const { loadSaveSlots } = await import('/js/storage.js'), { trails } = await import('/js/trails.js');
  return { back, kept, column, escaped, closed, discarded, again, saved: { open: question.open, view: t.view(), worn: session.look.bikeColor === chosen, stored: loadSaveSlots(trails.length)[0].look.bikeColor === chosen } };`);
check('Back asks about an unsaved look, with Save picked', asked.back.open && asked.back.selected === 'look-confirm-save', JSON.stringify(asked));
check('Keep Editing stays, on Save, with the look as it was', !asked.kept.open && asked.kept.view === 'look' && asked.kept.selected === 'save-look' && asked.kept.draft, JSON.stringify(asked));
check('another screen\'s button asks too, and Escape keeps editing', asked.column.open && asked.column.view === 'look' && !asked.escaped.open && asked.escaped.view === 'look' && asked.escaped.selected === 'save-look', JSON.stringify(asked));
check('as does the back gesture', !asked.closed.open && asked.closed.selected === 'save-look', JSON.stringify(asked));
check('Discard goes home in the look saved before', !asked.discarded.open && asked.discarded.view === 'home' && asked.discarded.same && asked.again, JSON.stringify(asked));
check('and Save keeps the new one', !asked.saved.open && asked.saved.view === 'home' && asked.saved.worn && asked.saved.stored, JSON.stringify(asked));

// --- Coda petted wins the rider gear, there to try on at once -------------------------
const petted = await page(`
  t.click('menu-garage'); await t.frames(3);
  ${GARAGE}
  tab('bike');
  other('bikeColor').click();
  const draft = worn('bikeColor');
  tab('outfit');
  const before = item('outfit', 'corgi')?.getAttribute('aria-disabled');
  garage.querySelector('.look-coda').click(); await t.frames(2);
  tab('outfit');
  const won = item('outfit', 'corgi').getAttribute('aria-disabled');
  await t.until(() => item('outfit', 'corgi').querySelector('.look-new'), 'the NEW tag');
  tab('bike');
  const kept = worn('bikeColor') === draft;
  document.querySelector('#menu-look-view [data-menu-back]').click(); await t.frames(2);
  t.click('look-confirm-discard'); await t.frames(3);
  const badge = !document.getElementById('garage-new-badge').hidden;
  t.click('menu-garage'); await t.frames(3);
  const parts = garage.querySelectorAll('.look-tab');
  for (const button of parts) button.click();
  t.click('menu-garage'); await t.frames(3);
  return { before, won, kept, badge, seen: document.getElementById('garage-new-badge').hidden };`);
check('petting Coda wins gear there to try on at once, tagged new', petted.before !== 'false' && petted.won === 'false', JSON.stringify(petted));
check('and leaves the look being edited alone', petted.kept, JSON.stringify(petted));
check('home says there is new gear until every part has been seen', petted.badge && petted.seen, JSON.stringify(petted));

// --- The crown arrives, and later goes, with the Garage open ----------------------------
let release;
gate = new Promise(resolve => { release = resolve; });
crown = true;
await load(1280, 800);
await page(`
  t.click('menu-garage'); await t.frames(3);
  ${GARAGE}
  tab('bike');
  other('bikeColor').click();
  window.draft = worn('bikeColor');
  tab('helmet');
  window.before = item('helmet', 'crown')?.getAttribute('aria-disabled');`);
release();
const crowned = await page(`
  ${GARAGE}
  await t.until(() => item('helmet', 'crown')?.getAttribute('aria-disabled') === 'false', 'the crown');
  tab('bike');
  const kept = worn('bikeColor') === window.draft;
  tab('helmet');
  item('helmet', 'crown').click(); await t.frames(1);
  save.click(); await t.frames(3);
  return { before: window.before, kept, view: t.view(), helmet: session.look.helmet };`);
check('a crown won while the Garage is open can be put on', crowned.before !== 'false' && crowned.view === 'home' && crowned.helmet === 'crown', JSON.stringify(crowned));
check('and the look being edited keeps its changes', crowned.kept, JSON.stringify(crowned));

gate = new Promise(resolve => { release = resolve; });
crown = false;
await load(1280, 800);
const wearing = await page(`
  t.click('menu-garage'); await t.frames(3);
  ${GARAGE}
  tab('helmet');
  return worn('helmet');`);
release();
const uncrowned = await page(`
  ${GARAGE}
  await t.until(() => worn('helmet') !== 'crown', 'the crown to go');
  return { worn: worn('helmet'), flat: save.disabled, stored: session.saveGame.look.helmet };`);
check('a crown lost comes off, but stays on the save for when it is won back', wearing === 'crown' && uncrowned.flat && uncrowned.stored === 'crown', JSON.stringify({ wearing, uncrowned }));

await finish();
