// Opens Achievements in headless Chrome: what is earned, locked, counting or
// a secret, and the medals, which count up to the ones won since the rider
// last looked. What earns each is in test-achievements.mjs.
//
//   node scripts/test-achievements-screen.mjs
import { ACHIEVEMENTS } from '../js/achievements.js';
import { openMenuPage } from './lib/menu-page.mjs';

const { check, finish, load, page } = await openMenuPage('Achievements screen test');

/** Wins gold on the official trail at `index`. */
const winGold = index => page(`
  const storage = await import('/js/storage.js'), { trails, officialTrailEntries } = await import('/js/trails.js'), { trailKey } = await import('/js/state.js');
  if (!storage.loadSaveSlots(trails.length)[0]) {
    storage.createSave(0, {}, trails.length, 'Tester');
    storage.recordAchievements(0, trails.length, [], { flips: 40 });
  }
  const entry = officialTrailEntries[${index}];
  storage.saveBest(0, trailKey(entry), entry.trail.medals.gold, trails.length);`);

const SCREEN = `
  const row = name => [...document.querySelectorAll('#achievement-list .achievement')].find(row => row.querySelector('strong').textContent === name.toUpperCase());
  const tally = () => [...document.querySelectorAll('#medal-tally li')].map(item => item.dataset.medal + ' ' + item.querySelector('strong').textContent + (item.classList.contains('none') ? ' none' : '')).join();`;

await load(1280, 800);
await winGold(0);
await load(1280, 800);
const first = await page(`
  ${SCREEN}
  t.click('menu-achievements'); await t.frames(3);
  const flips = row('Frequent Flyer');
  return {
    tally: tally(), rows: document.querySelectorAll('#achievement-list .achievement').length, sections: document.querySelectorAll('#achievement-list .menu-section').length,
    earned: document.querySelectorAll('.achievement.earned').length, summary: document.getElementById('achievements-summary').textContent, detail: document.getElementById('menu-achievements-detail').textContent,
    check: Boolean(row('Golden Touch')?.querySelector('.achievement-state [data-icon="check"]')),
    counting: { state: flips.querySelector('.achievement-state').textContent, bar: flips.querySelector('.achievement-bar').style.getPropertyValue('--progress') },
    secrets: [...document.querySelectorAll('.achievement strong')].filter(name => name.textContent === 'SECRET').length, leaked: Boolean(row('Spin Cycle')),
  };`);
check('every achievement has a row, under its group', first.rows === ACHIEVEMENTS.length && first.sections > 1, JSON.stringify(first));
check('with the earned ones checked and counted', first.check && first.earned > 0 && first.summary.startsWith(`Tester has earned ${first.earned} of ${ACHIEVEMENTS.length} achievements`) && first.detail === `${first.earned} / ${ACHIEVEMENTS.length} earned`, JSON.stringify(first));
check('one that counts shows how far it is', first.counting.state.includes('40') && first.counting.bar === '0.4', JSON.stringify(first));
check('and a secret stays one', first.secrets > 0 && !first.leaked, JSON.stringify(first));
check('the medals won are counted, and the rest dimmed', first.tally === 'gold 1,silver 0 none,bronze 0 none', JSON.stringify(first));

await winGold(1);
await load(1280, 800);
const second = await page(`
  ${SCREEN}
  t.click('menu-achievements'); await t.frames(3);
  const start = tally();
  await t.until(() => tally().startsWith('gold 2'), 'the medals to count up');
  t.click('menu-achievements'); await t.frames(3);
  t.click('menu-achievements'); await t.frames(3);
  return { start, again: tally() };`);
check('a medal won since the last look counts up from what was there', second.start.startsWith('gold 1') && second.again.startsWith('gold 2'), JSON.stringify(second));

await finish();
