// Opens the Trails screen in headless Chrome: the career's cards under their
// worlds, a trail opened since the last look springing its lock, the bonus
// trails with what opens them, and the custom ones, imported from a file and
// ridden. The cards' medal times and thumbnails are in test-menu.mjs.
//
//   node scripts/test-trails-screen.mjs
import { openMenuPage } from './lib/menu-page.mjs';

const { check, finish, load, page } = await openMenuPage('Trails screen test');

/** What the Trails screen shows. */
const TRAILS = `
  const texts = selector => [...document.querySelectorAll(selector)].map(element => element.textContent);
  const cards = () => [...document.querySelectorAll('#menu-trail-grid .trail-card')];
  const statusOf = card => card.querySelector('.trail-copy small').textContent;
  const headings = () => [...document.querySelectorAll('#menu-trail-grid .menu-section')].map(heading => heading.querySelector('strong').textContent + ': ' + heading.querySelector('small').textContent);
  const shown = id => !document.getElementById(id).hidden;
  const tab = () => document.querySelector('[data-trails-tab][aria-selected="true"]').dataset.trailsTab;`;

// A rider with two trails behind them, and the first one's nisse, is made on
// one visit, and the test starts on the next.
await load(1280, 800);
const catalog = await page(`
  const storage = await import('/js/storage.js'), { trails, officialTrailEntries, bonusTrailEntries } = await import('/js/trails.js'), { trailKey, nisseKey } = await import('/js/state.js');
  storage.createSave(0, {}, trails.length, 'Tester');
  officialTrailEntries.slice(0, 2).forEach(entry => storage.saveBest(0, trailKey(entry), 90, trails.length));
  const hiding = officialTrailEntries.find(entry => entry.trail.nisse);
  storage.recordNisse(0, trails.length, nisseKey(hiding));
  const worlds = Map.groupBy(officialTrailEntries, entry => entry.trail.world);
  return {
    official: officialTrailEntries.length, bonus: bonusTrailEntries.length, worlds: [...worlds].map(([world, entries]) => [(world ?? 'More trails').toUpperCase(), entries.length]),
    hiding: officialTrailEntries.indexOf(hiding),
  };`);
await load(1280, 800);

// --- The career ----------------------------------------------------------------
const career = await page(`
  ${TRAILS}
  t.click('menu-trails'); await t.frames(3);
  const all = cards();
  return {
    view: t.view(), tab: tab(), count: all.length, headings: headings(), numbers: texts('#menu-trail-grid .trail-number').slice(0, 2),
    statuses: all.slice(0, 4).map(statusOf), disabled: all.filter(card => card.disabled).length, times: texts('#menu-trail-grid .trail-best').slice(0, 3),
    current: all.findIndex(card => card.matches('[aria-current="true"].menu-selected')), nisser: all.flatMap((card, index) => card.querySelector('.trail-nisse') ? [index] : []),
    springing: all.filter(card => card.matches('.unlocking')).length, import: shown('trail-import'),
  };`);
check('Trails opens on the career, a card for every trail', career.view === 'trails' && career.tab === 'official' && career.count === catalog.official && career.numbers.join() === '01,02' && !career.import, JSON.stringify(career));
check('under a heading for each world, with what is finished there', career.headings.length === catalog.worlds.length && career.headings[0] === `${catalog.worlds[0][0]}: 2 / ${catalog.worlds[0][1]} FINISHED · 1 NISSE` && career.headings.at(-1).endsWith(': LOCKED'), JSON.stringify(career));
check('the current trail is picked, those after it locked', career.current === 2 && career.statuses.map(status => status.split(' · ')[0]).join() === 'UNLOCKED,UNLOCKED,CURRENT TRAIL,LOCKED' && career.disabled === catalog.official - 3, JSON.stringify(career));
check('with the rider\'s times', career.times[0].startsWith('1:30') && career.times[2] === '—', JSON.stringify(career));
check('and only the nisse they found', career.nisser.join() === String(catalog.hiding), JSON.stringify(career));

// --- A trail opened since is locked a moment longer, then lights up.
await page(`
  const storage = await import('/js/storage.js'), { trails, officialTrailEntries } = await import('/js/trails.js'), { trailKey } = await import('/js/state.js');
  storage.saveBest(0, trailKey(officialTrailEntries[2]), 90, trails.length);`);
await load(1280, 800);
const opened = await page(`
  ${TRAILS}
  t.click('menu-trails'); await t.frames(3);
  const fresh = cards()[3];
  const springing = cards().flatMap((card, index) => card.matches('.unlocking') ? [index] : []);
  await t.until(() => fresh.matches('.lighting'), 'the opened card to light up');
  const lit = !fresh.matches('.unlocking') && !fresh.querySelector('.springing');
  t.click('menu-trails'); await t.frames(3);
  t.click('menu-trails'); await t.frames(3);
  return { springing, lit, again: cards().filter(card => card.matches('.unlocking')).length };`);
check('a trail opened since springs its lock and lights up', !career.springing && opened.springing.join() === '3' && opened.lit, JSON.stringify(opened));
check('only the first time Trails shows it', opened.again === 0, JSON.stringify(opened));

// --- The bonus trails ------------------------------------------------------------
const bonus = await page(`
  ${TRAILS}
  t.click('trails-tab-bonus'); await t.frames(2);
  const open = { tab: tab(), labelled: document.getElementById('menu-trail-panel').getAttribute('aria-labelledby'), count: cards().length, heading: headings()[0], number: texts('.trail-number')[0], kind: cards().every(card => card.matches('.bonus-trail-card')) };
  const locked = cards().filter(card => card.disabled);
  t.click('menu-trails'); await t.frames(3);
  t.click('menu-trails'); await t.frames(3);
  return { open, hints: locked.map(statusOf), back: tab() };`);
check('Bonus shows the bonus trails', bonus.open.tab === 'bonus' && bonus.open.labelled === 'trails-tab-bonus' && bonus.open.count === catalog.bonus && bonus.open.heading.startsWith('BONUS TRAILS') && bonus.open.number === 'B01' && bonus.open.kind, JSON.stringify(bonus));
check('and says what opens the locked ones', bonus.hints.length > 0 && bonus.hints.every(hint => hint && !hint.startsWith('BONUS TRAIL')), JSON.stringify(bonus));
check('and Trails opens on the tab it was left on', bonus.back === 'bonus', JSON.stringify(bonus));

// --- The custom trails -----------------------------------------------------------
const custom = await page(`
  ${TRAILS}
  const status = document.getElementById('import-trail-status');
  const importFile = async (name, content) => {
    const files = new DataTransfer(), input = document.getElementById('import-trail-file'), before = status.textContent;
    files.items.add(new File([content], name));
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await t.until(() => status.textContent !== before, 'the import of ' + name);
    return { text: status.textContent, error: status.classList.contains('error'), cleared: !input.files.length };
  };
  t.click('trails-tab-custom'); await t.frames(2);
  const empty = { text: document.querySelector('.trail-grid-empty')?.textContent ?? '', import: shown('trail-import') };
  const broken = await importFile('broken.json', '{');
  const trail = await (await fetch('/trails/official/01-the-orchard.json')).json();
  const kept = await importFile('mine.json', JSON.stringify({ ...trail, name: 'My Orchard', author: 'Bo' }));
  const [card] = cards();
  const imported = { tab: tab(), count: cards().length, number: card.querySelector('.trail-number').textContent, name: card.querySelector('strong').textContent, status: statusOf(card) };
  await t.until(() => t.painted(card.querySelector('canvas')), 'the custom trail\\'s preview');
  t.click('trails-tab-official'); await t.frames(1);
  const cleared = status.textContent === '';
  t.click('trails-tab-custom'); await t.frames(1);
  cards()[0].click();
  await t.until(() => document.getElementById('menu-screen').hidden, 'the ride');
  const { session } = await import('/js/state.js');
  return { empty, broken, kept, imported, cleared, ridden: session.trail.name, source: session.activeTrail.source };`);
check('Custom says how to get a trail, and imports one', custom.empty.text.startsWith('No custom trails yet') && custom.empty.import, JSON.stringify(custom));
check('a file that is no trail says so', custom.broken.error && custom.broken.text.startsWith('Could not import broken.json'), JSON.stringify(custom));
check('an imported trail gets a card, with its preview drawn', !custom.kept.error && custom.kept.cleared && custom.kept.text === 'Imported “My Orchard”. It is saved in this browser.' && custom.imported.count === 1 && custom.imported.number === 'C01' && custom.imported.name === 'MY ORCHARD' && custom.imported.status === 'CUSTOM · SAVED IN BROWSER · BY BO', JSON.stringify(custom));
check('leaving Custom puts the message away', custom.cleared, JSON.stringify(custom));
check('and its card rides it', custom.ridden === 'My Orchard' && custom.source === 'custom', JSON.stringify(custom));

await finish();
