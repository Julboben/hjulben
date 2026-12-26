// @ts-check
// The rows a trail's board and the riders ranking are both made of.
import { session } from '../state.js';
import { genderBadge } from './customizer.js';

// Runs made without a savegame have no name.
export const runnerName = name => name || 'RIDER';

// This device's runs carry the save's id. World runs only carry a name,
// which is reserved for an online rider, so it is only trusted for one.
export const isMine = run => Boolean(session.saveGame && (
  (run.saveId && run.saveId === session.saveGame.createdAt) ||
  (run.playerId && run.playerId === session.saveGame.playerId) ||
  (run.name && session.saveGame.token && run.name === session.saveGame.name)
));

/**
 * A row in the shape of a run, held while the world board loads so nothing
 * moves when the runs arrive. The rows light up in turn, down the board.
 * @param {number} place
 */
export function loadingRow(place) {
  const row = document.createElement('li');
  row.className = 'leaderboard-row skeleton';
  row.setAttribute('aria-hidden', 'true');
  row.style.setProperty('--row', String(place - 1));
  const rank = document.createElement('span');
  rank.className = 'leaderboard-rank';
  rank.textContent = String(place).padStart(2, '0');
  const block = name => {
    const part = document.createElement('span');
    part.className = name;
    return part;
  };
  const lines = block('skeleton-lines');
  lines.append(block('skeleton-name'), block('skeleton-detail'));
  row.append(rank, block('skeleton-avatar'), lines, block('skeleton-time'));
  return row;
}

/** A board row with no rider in it: `text` stands where they would. */
export function openRow(place, text) {
  const row = document.createElement('li');
  row.className = 'leaderboard-row open';
  const rank = document.createElement('span');
  rank.className = 'leaderboard-rank';
  rank.textContent = String(place).padStart(2, '0');
  const empty = document.createElement('span');
  empty.className = 'leaderboard-open';
  empty.textContent = text;
  row.append(rank, empty);
  return row;
}

/**
 * A board row's start, which a run's time or a rider's score follows: its
 * rank, the rider's avatar, and their name over `detail`, marked as the
 * player's own when it is.
 * @param {number} rank
 * @param {{ name: string | null, look: any }} rider
 * @param {HTMLElement} avatar
 * @param {...(string | Node)} detail
 */
export function boardRow(rank, rider, avatar, ...detail) {
  const mine = isMine(rider);
  const row = document.createElement('li');
  row.className = 'leaderboard-row' + (rank === 1 ? ' podium-1' : '');
  row.classList.toggle('mine', mine);
  const rankLabel = document.createElement('span');
  rankLabel.className = 'leaderboard-rank';
  rankLabel.textContent = String(rank).padStart(2, '0');
  // The rider's gender before their name, as in the rider list.
  const gender = rider.look?.gender === 'female' ? 'female' : 'male';
  const copy = document.createElement('span');
  copy.className = 'leaderboard-copy';
  const name = document.createElement('strong');
  name.textContent = runnerName(rider.name);
  const spoken = document.createElement('span');
  spoken.className = 'sr-only';
  spoken.textContent = ', ' + gender;
  name.append(spoken);
  const nameLine = document.createElement('span');
  nameLine.className = 'save-slot-name';
  nameLine.append(genderBadge(gender), name);
  if (mine) {
    // Outside the name, so a long name is cut short and the tag stays whole.
    const you = document.createElement('span');
    you.className = 'leaderboard-you';
    you.textContent = '· YOU';
    nameLine.append(you);
  }
  const detailLine = document.createElement('small');
  detailLine.append(...detail);
  copy.append(nameLine, detailLine);
  row.append(rankLabel, avatar, copy);
  return row;
}

/** The break between the top of a board and the player's own row further down. */
export function gapRow() {
  const gap = document.createElement('li');
  gap.className = 'leaderboard-gap';
  gap.setAttribute('aria-hidden', 'true');
  gap.textContent = '⋯';
  return gap;
}
