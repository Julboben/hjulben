// @ts-check
// The riders ranking, on the Leaderboard's Riders tab: every online rider by
// points or by records, whose records each open their trail's board.
import { BOARD_VIEW_MAX_AGE, cachedRanking, rankingStatus, refreshRanking } from '../online-leaderboard.js';
import { $, isRankedSource, leaderboardTrails, pointsText, trailKey, trailMarker } from '../state.js';
import { LEADERBOARD_SIZE } from '../storage.js';
import { boardRow, gapRow, loadingRow, openRow, runnerName } from './board-rows.js';

/** @typedef {import('../online-leaderboard.js').RankingSort} RankingSort */

// How far above or below a records strip a finger may be lifted and still
// open the board it names; further away, it lets go without opening one.
const RECORD_LET_GO = 30;

/** A count of world records, as 3 RECORDS. */
const recordsText = records => records + (records === 1 ? ' RECORD' : ' RECORDS');

/**
 * @param {{ riderAvatar: (look: any) => HTMLElement, openBoard: (index: number) => void }} hooks
 *   `openBoard` shows the board of the trail at `index` in leaderboardTrails()
 */
export function createRidersRanking({ riderAvatar, openBoard }) {
  /** @type {RankingSort} */
  let rankingSort = 'points';
  /** @type {NodeListOf<HTMLElement>} */
  const sortButtons = document.querySelectorAll('[data-ranking-sort]');
  /** The records strips on screen, each with how the keys and a gamepad step it (see stepRecords). */
  const recordStrips = new WeakMap();

  /**
   * A rider's row: what the ranking is sorted by stands where a run's time
   * would, and the rest under their name, with how many of the `trails` they
   * have a time on.
   */
  function rankingRow(rider, trails) {
    const byPoints = rankingSort === 'points';
    const finished = rider.trails + '/' + trails + ' TRAILS';
    const detail = [];
    if (!byPoints) detail.push(pointsText(rider.points) + ' POINTS · ');
    else if (rider.records) {
      const crown = document.createElement('span');
      crown.className = 'ranking-crown';
      crown.dataset.icon = 'crown';
      crown.setAttribute('aria-hidden', 'true');
      detail.push(crown, recordsText(rider.records) + ' · ');
    }
    const row = boardRow(rider.rank, rider, riderAvatar(rider.look), ...detail, finished);
    const score = document.createElement('span');
    score.className = 'leaderboard-time ranking-score';
    const label = document.createElement('small');
    label.textContent = byPoints ? 'POINTS' : rider.records === 1 ? 'RECORD' : 'RECORDS';
    score.append(byPoints ? pointsText(rider.points) : String(rider.records), ' ', label);
    row.append(score);
    if (!byPoints) {
      row.classList.add('ranking-records');
      row.append(recordStrip(rider));
    }
    return row;
  }

  /**
   * A rider's records in the ranking by records: a mark for every shipped
   * trail in the career's order, grouped by world, gold where they hold the
   * record. Pointing at the strip names the nearest record and a click opens
   * its board; a finger does the same by touching, sliding along and
   * lifting, so the marks never have to be hit exactly. With the keys or a
   * gamepad, left and right step through the records and confirm opens one.
   */
  function recordStrip(rider) {
    const held = new Set(rider.recordTrails);
    const strip = document.createElement('button');
    strip.type = 'button';
    strip.className = 'record-strip';
    const label = runnerName(rider.name) + '’s records';
    strip.setAttribute('aria-label', label);
    /** @type {{ mark: HTMLElement, index: number, entry: any, group: string }[]} */
    const records = [];
    let group = null;
    let groupBox = null;
    leaderboardTrails().forEach((entry, index) => {
      if (!isRankedSource(entry.source)) return;
      // Official trails by their world, as the career shows them, then the bonus trails.
      const name = entry.source === 'bonus' ? 'BONUS TRAIL' : (entry.trail.world ?? 'More trails').toUpperCase();
      if (name !== group || !groupBox) {
        group = name;
        groupBox = document.createElement('span');
        groupBox.className = 'record-strip-world';
        strip.append(groupBox);
      }
      const mark = document.createElement('i');
      if (held.has(trailKey(entry))) {
        mark.className = 'held';
        records.push({ mark, index, entry, group: name });
      }
      groupBox.append(mark);
    });
    // A rider without records keeps the strip, so every row lines up, but nothing to pick.
    if (!records.length) {
      strip.disabled = true;
      strip.setAttribute('aria-hidden', 'true');
      return strip;
    }

    const tip = document.createElement('span');
    tip.className = 'record-tip';
    const crown = document.createElement('span');
    crown.dataset.icon = 'crown';
    const tipName = document.createElement('b');
    const tipGroup = document.createElement('small');
    tip.append(crown, tipName, tipGroup);
    /** @type {typeof records[number] | null} */
    let active = null;

    /** Names `record` over its mark, kept inside the row at either end of the strip; null puts the name away. */
    function show(record) {
      active?.mark.classList.remove('active');
      active = record;
      if (!record) {
        tip.remove();
        strip.setAttribute('aria-label', label);
        return;
      }
      record.mark.classList.add('active');
      const name = trailMarker(record.index) + ' ' + record.entry.name.toUpperCase();
      tipName.textContent = name;
      tipGroup.textContent = record.group;
      strip.setAttribute('aria-label', label + ': ' + name);
      strip.append(tip);
      const box = strip.getBoundingClientRect();
      const row = strip.closest('.leaderboard-row').getBoundingClientRect();
      const mark = record.mark.getBoundingClientRect();
      const width = tip.offsetWidth;
      const left = Math.min(Math.max(mark.left + mark.width / 2 - width / 2, row.left + 4), row.right - 4 - width);
      tip.style.left = left - box.left + 'px';
    }
    const nearest = x => records.reduce((best, record) => {
      const mark = record.mark.getBoundingClientRect();
      const box = best.mark.getBoundingClientRect();
      return Math.abs(mark.left + mark.width / 2 - x) < Math.abs(box.left + box.width / 2 - x) ? record : best;
    });

    // A finger names the record under it while it is down and opens it when
    // lifted; the mouse names it on hover and opens it with a click.
    strip.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') return;
      strip.setPointerCapture(event.pointerId);
      show(nearest(event.clientX));
    });
    strip.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' || strip.hasPointerCapture(event.pointerId)) show(nearest(event.clientX));
    });
    strip.addEventListener('pointerup', event => {
      if (event.pointerType === 'mouse' || !active) return;
      const box = strip.getBoundingClientRect();
      const record = active;
      show(null);
      if (event.clientY > box.top - RECORD_LET_GO && event.clientY < box.bottom + RECORD_LET_GO) openBoard(record.index);
    });
    // Scrolling the list takes the finger over, and lets go of the record.
    strip.addEventListener('pointercancel', () => show(null));
    strip.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') show(null);
    });
    strip.addEventListener('blur', () => show(null));
    // A finger opens the board as it lifts, so only the mouse's click opens
    // one here, and Enter or a gamepad's confirm (a click without a pointer):
    // the first record when none is named yet, as it would be on first
    // stepping into the strip.
    strip.addEventListener('click', event => {
      if (event.detail === 0 && !active) show(records[0]);
      else if (active) openBoard(active.index);
    });
    recordStrips.set(strip, direction => {
      const at = active ? records.indexOf(active) + direction : direction > 0 ? 0 : records.length - 1;
      if (at < 0 || at >= records.length) return false;
      show(records[at]);
      return true;
    });
    return strip;
  }

  /**
   * Steps a records strip to the record before or after the one it names, for
   * the keys and a gamepad; false when `control` isn't a records strip or it
   * is already at its first or last record, so the selection moves on.
   * @param {Element | null} control
   * @param {number} direction
   * @returns {boolean}
   */
  const stepRecords = (control, direction) => recordStrips.get(control)?.(direction) ?? false;

  /**
   * Sizes the records strips' marks to whole pixels, as wide as fit the
   * strip with the gaps the stylesheet puts between them, so the marks stay
   * crisp however many trails there are. Every strip is as wide as the next.
   */
  function sizeRecordMarks() {
    const strip = $('ranking-list').querySelector('.record-strip');
    if (!strip?.clientWidth) return;
    const groups = strip.querySelectorAll('.record-strip-world');
    const marks = strip.querySelectorAll('i').length;
    const groupGap = parseFloat(getComputedStyle(strip).columnGap) || 0;
    const markGap = parseFloat(getComputedStyle(groups[0]).columnGap) || 0;
    const room = strip.clientWidth - (groups.length - 1) * groupGap - (marks - groups.length) * markGap;
    $('ranking-list').style.setProperty('--record-mark', Math.max(1, Math.floor(room / marks)) + 'px');
  }
  new ResizeObserver(sizeRecordMarks).observe($('ranking-list'));

  const refresh = () => refreshRanking(rankingSort, BOARD_VIEW_MAX_AGE);

  /** Fills the ranking in with what the server has sent. */
  function build() {
    sortButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.rankingSort === rankingSort));
    });
    const status = rankingStatus(rankingSort);
    const ranking = cachedRanking(rankingSort);
    // Short enough to share a line with the sort switch on the narrowest phones.
    $('ranking-total').textContent = ranking?.total
      ? ranking.total + (ranking.total === 1 ? ' RIDER · ' : ' RIDERS · ') + ranking.trails + ' TRAILS'
      : 'OFFICIAL + BONUS TRAILS';
    /** @type {HTMLElement[]} */
    let rows;
    if (status === 'loading') rows = Array.from({ length: LEADERBOARD_SIZE }, (_, index) => loadingRow(index + 1));
    else if (!ranking) rows = [];
    else if (!ranking.riders.length) rows = [openRow(1, 'NO RIDERS YET · FINISH A TRAIL ONLINE TO CLAIM IT')];
    else {
      rows = ranking.riders.map(rider => rankingRow(rider, ranking.trails));
      if (ranking.near.length) rows.push(gapRow(), ...ranking.near.map(rider => rankingRow(rider, ranking.trails)));
    }
    $('ranking-list').replaceChildren(...rows);
    sizeRecordMarks();
    const note = $('ranking-note');
    note.textContent = status === 'failed' ? 'Couldn’t reach the world ranking · Try again later' : '';
    note.hidden = !note.textContent;
  }

  /** Shows the ranking, sorted by `sort` when given, and fetches it again. */
  function show(sort = rankingSort) {
    rankingSort = sort;
    refresh();
    build();
  }
  sortButtons.forEach(button => button.addEventListener('click', () => show(/** @type {RankingSort} */ (button.dataset.rankingSort))));

  return { build, refresh, show, stepRecords };
}
