// @ts-check
// The Achievements screen: the active rider's medals, and every achievement
// with whether it is earned, how far along it is, or that it is a secret.
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, statProgressText } from '../achievements.js';
import { $, medalsLastSeen, progressOf, reducedMotion, session } from '../state.js';
import { MEDALS } from '../trail-schema.js';
import { playAgain, sparkleBurst } from './flourish.js';
import { keyTextNodes } from './key-text.js';
import { medalCoin } from './medals.js';
import { menuSection } from './menu-section.js';

// A medal count that has grown starts counting up this many ms after the
// achievements screen opens, once it has slid in, and changes this far into
// its medal's quick turn (.turning in css/game/achievements.css), as the medal comes round.
const TALLY_COUNT_DELAY = 450;
const TALLY_TURN_HALF = 210;

/** How many achievements a rider has earned. */
export const earnedCount = progress => ACHIEVEMENTS.filter(a => progress.has(a.id)).length;

/** One achievement: earned, locked, counting towards its goal, or a secret. */
function achievementRow(achievement, progress) {
  const earned = progress.has(achievement.id);
  const hidden = achievement.secret && !earned;
  const row = document.createElement('div');
  row.className = 'achievement' + (earned ? ' earned' : '');
  const icon = document.createElement('span');
  icon.className = 'achievement-icon';
  icon.dataset.icon = hidden ? 'lock' : achievement.icon;
  icon.setAttribute('aria-hidden', 'true');
  const copy = document.createElement('span');
  copy.className = 'achievement-copy';
  const name = document.createElement('strong');
  name.textContent = hidden ? 'SECRET' : achievement.name.toUpperCase();
  const blurb = document.createElement('small');
  blurb.replaceChildren(...keyTextNodes(hidden ? achievement.hint ?? 'Keep riding to find out.' : achievement.blurb));
  copy.append(name, blurb);
  const state = document.createElement('span');
  state.className = 'achievement-state';
  if (earned) {
    const check = document.createElement('span');
    check.dataset.icon = 'check';
    state.append(check);
    state.setAttribute('aria-label', 'Earned');
  } else if (achievement.stat) {
    const count = Math.min(progress.stats[achievement.stat] || 0, achievement.goal);
    state.textContent = statProgressText(achievement, count);
    const bar = document.createElement('span');
    bar.className = 'achievement-bar';
    bar.style.setProperty('--progress', String(count / achievement.goal));
    copy.append(bar);
  } else {
    state.textContent = 'LOCKED';
  }
  row.append(icon, copy, state);
  return row;
}

/**
 * A medal count goes up: its medal turns over once, quickly, and as it
 * comes round the number steps up to `now`, with a few sparkles.
 */
function countMedals(item, coin, count, now) {
  playAgain(coin, 'turning');
  coin.addEventListener('animationend', () => coin.classList.remove('turning'), { once: true });
  setTimeout(() => {
    item.classList.remove('none');
    count.textContent = String(now);
    playAgain(count, 'counting');
    sparkleBurst(item, coin, { cell: 3, spots: [[-8, -5, 0], [8, -6, 60], [7, 6, 120], [-8, 5, 90]] });
  }, TALLY_TURN_HALF);
}

/** Lists the active rider's achievements, and counts their medals. */
export function buildAchievements() {
  const progress = progressOf(session.saveGame);
  if (!progress) return;
  // The medals won on the official trails, gold first, each trail counted
  // once by its best. A count that has grown since the screen was last
  // seen starts from where it was, then counts up as the screen comes in.
  const before = medalsLastSeen(session.saveGame, progress.medals);
  $('medal-tally').replaceChildren(...MEDALS.map(medal => {
    const now = progress.medals[medal];
    const shown = reducedMotion ? now : Math.min(before[medal], now);
    const item = document.createElement('li');
    item.dataset.medal = medal;
    item.classList.toggle('none', !shown);
    const coin = medalCoin(medal);
    const count = document.createElement('strong');
    count.textContent = String(shown);
    const name = document.createElement('small');
    name.textContent = medal.toUpperCase();
    item.append(coin, count, name);
    if (shown < now) setTimeout(() => countMedals(item, coin, count, now), TALLY_COUNT_DELAY);
    return item;
  }));
  $('achievements-summary').textContent = session.saveGame.name + ' has earned ' + earnedCount(progress)
    + ' of ' + ACHIEVEMENTS.length + ' achievements. Each rider earns their own.';
  const items = [];
  for (const group of ACHIEVEMENT_GROUPS) {
    items.push(menuSection(group.title, group.blurb));
    for (const achievement of ACHIEVEMENTS) if (achievement.group === group.id) items.push(achievementRow(achievement, progress));
  }
  $('achievement-list').replaceChildren(...items);
}
