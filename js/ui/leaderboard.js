// @ts-check
// The Leaderboard: a trail's board with the runs to watch, the list to pick
// the trail from, and the riders ranking on a tab of its own. The menu shows
// the screen, and starts the rides and the runs watched from it.
import {
  BOARD_VIEW_MAX_AGE, ONLINE_LEADERBOARD_EVENT, ONLINE_RANKING_EVENT, ONLINE_STANDINGS_EVENT, boardStatus, cachedOnlineBoard, fetchRiderGhost,
  isOnlineBoardLoading, isOnlineTrail, myStanding, onlineBoardStanding, refreshMyStandings, refreshOnlineBoard, settledWorldGhost
} from '../online-leaderboard.js';
import { RIDE_VERSION } from '../ride.js';
import {
  $, activeTrailIndex, bonusUnlock, isRankedSource, leaderboardTrails, pointsText, runTimeText, session, trailKey, trailMarker, trailPoints
} from '../state.js';
import { LEADERBOARD_SIZE, readBest, readGhost, readLeaderboard } from '../storage.js';
import { normalizeAuthor } from '../trail-schema.js';
import { TRAIL_OF_THE_DAY_EVENT, trailOfTheDay } from '../trail-of-the-day.js';
import { officialTrailEntries, trails } from '../trails.js';
import { boardRow, gapRow, isMine, loadingRow, openRow, runnerName } from './board-rows.js';
import { markMedal, medalLadder } from './medals.js';
import { menuSection } from './menu-section.js';
import { createRidersRanking } from './riders-ranking.js';

const BOARD_FAILED_NOTE = 'Couldn’t reach the world board · Showing runs from this device';
const BOARD_LOADING_NOTE = 'Fetching the world board';

/**
 * The best time shown on a trail's card or in the trail picker: the world's
 * if the board has been fetched, else this device's. Asks for the world
 * board in the background (throttled), so the lists fill in as it arrives.
 */
export function topTime(key) {
  refreshOnlineBoard(key);
  return readLeaderboard(key)[0]?.time ?? null;
}

/** Whether the player may ride a trail, and so watch runs on it. */
export function canRide(entry) {
  if (entry.source === 'official') return Boolean(session.saveGame) && officialTrailEntries.indexOf(entry) <= session.unlockedTrail;
  if (entry.source === 'bonus') return bonusUnlock(entry).open;
  return true;
}

/**
 * How to get the recorded run behind a board row, or null when it can't be
 * watched: this device's best or the world's at once, or another world
 * rider's from the server when asked for.
 * @returns {(() => Promise<object | null>) | null}
 */
function replayFor(run, key) {
  const same = replay => replay?.physics === RIDE_VERSION && Math.abs(replay.time - run.time) < .001;
  const local = readGhost(key);
  if (same(local)) return () => Promise.resolve(local);
  const world = settledWorldGhost(key);
  if (same(world) && (!run.name || run.name === world.name)) return () => Promise.resolve(world);
  if (!run.replay || !run.name) return null;
  // The rider may have gone faster since: their latest best is shown then.
  return () => fetchRiderGhost(key, run.name, run.time).then(replay => (replay?.physics === RIDE_VERSION ? replay : null));
}

/** Finishing the trail before an official one unlocks it. */
function lockedOfficialHint(entry) {
  const index = officialTrailEntries.indexOf(entry) - 1;
  return 'FINISH ' + trailMarker(index) + ' ' + officialTrailEntries[index].name.toUpperCase() + ' TO UNLOCK';
}

/** When the next trail of the day comes, on the player's own clock. */
function nextDayText(until) {
  const next = new Date(until);
  const midnight = next.getHours() === 0 && next.getMinutes() === 0;
  return 'NEW ONE AT ' + (midnight ? 'MIDNIGHT' : next.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }));
}

/**
 * A section of the picker: its title and what is in it.
 * @returns {[string, string]}
 */
function pickerSection(source) {
  if (source === 'official') return ['OFFICIAL TRAILS', 'Career trails'];
  if (source === 'bonus') return ['BONUS TRAILS', 'Extra shipped trails'];
  return ['CUSTOM TRAILS', 'Runs on this device'];
}

/**
 * The active rider's own time under a trail in the picker: with their world
 * rank and the points the time scores in the riders ranking once the server
 * has sent them, their place on this device's board for a custom trail, or
 * else just their best.
 */
function fillPickStanding(button) {
  const entry = leaderboardTrails()[Number(button.dataset.index)];
  const key = trailKey(entry);
  const save = session.saveGame;
  const world = myStanding(key);
  const local = entry.source === 'custom' && save ? readLeaderboard(key).find(run => run.saveId === save.createdAt) : null;
  const best = world?.time ?? local?.time ?? (save && entry.source !== 'custom' ? readBest(session.activeSaveSlot, key, trails.length) : null);
  const place = world ? ' · #' + world.rank + ' / ' + world.total : local ? ' · #' + local.rank : '';
  const yours = button.querySelector('.leaderboard-pick-copy small');
  yours.textContent = best == null ? '' : 'YOU ' + runTimeText(best) + place;
  if (world) {
    const points = document.createElement('span');
    points.className = 'leaderboard-pick-points';
    points.textContent = ' · ' + pointsText(trailPoints(world.recordTime, world.time)) + ' POINTS';
    yours.append(points);
  }
  yours.hidden = best == null;
}

/** A line under the board while it loads or about what went wrong, or none. */
function showBoardNote(text, loading = false) {
  const note = $('leaderboard-note');
  note.replaceChildren(text);
  if (loading) {
    const wheel = document.createElement('span');
    wheel.dataset.icon = 'wheel-spin';
    wheel.setAttribute('aria-hidden', 'true');
    note.prepend(wheel);
  }
  note.classList.toggle('loading', loading);
  note.hidden = !text;
}

// The screen shows a trail's board or the riders ranking, by its tab.
const showsTrailBoard = () => !$('leaderboard-trails').hidden;
const isPickerOpen = () => !$('leaderboard-picker').hidden;

/**
 * @param {{
 *   isOpen: () => boolean,
 *   select: (control: HTMLElement | null) => void,
 *   riderAvatar: (look: any) => HTMLElement,
 *   onRide: (index: number) => void,
 *   onWatchReplay: (run: { entry: any, data: object, name: string }) => void
 * }} hooks `isOpen` is whether the menu is on screen, `select` moves its
 *   selection, and `onRide` rides the trail at `index` in leaderboardTrails()
 */
export function createLeaderboard({ isOpen, select, riderAvatar, onRide, onWatchReplay }) {
  /** The board's trail, by its place in leaderboardTrails(). */
  let trailIndex = 0;
  const ranking = createRidersRanking({ riderAvatar, openBoard: openRecordBoard });

  const isShown = () => isOpen() && !$('menu-leaderboard-view').hidden;
  const isBoardShown = () => isShown() && showsTrailBoard();
  const shownBoardKey = () => trailKey(leaderboardTrails()[trailIndex]);

  /**
   * @param {object | undefined} run
   * @param {number} rank its rank, or its place on the board for an open row
   * @param {(() => Promise<object | null>) | null} [replay]
   * @param {number | null} [record] the world record's time, on a world board,
   *   to show under each time the points it scores in the riders ranking
   * @param {number} [since] when the day started, on the trail of the day's
   *   board, to tell which runs were ridden today
   */
  function leaderboardRow(run, rank, entry = null, replay = null, record = null, since = Infinity) {
    if (!run) return openRow(rank, rank > 1 ? '— — —' : 'NO RUNS YET · FINISH THE TRAIL TO CLAIM IT');
    const today = run.date >= since;
    const date = today ? 'NEW TODAY' : run.date ? new Date(run.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase() : 'CAREER BEST';
    // A world board's runs are all online, so only this device's runs say
    // where they were ridden.
    const where = run.name && run.slot === null ? '' : run.slot === null ? 'NO SAVE · ' : 'SLOT ' + (run.slot + 1) + ' · ';
    const row = boardRow(rank, run, riderAvatar(run.look), where + date);
    row.classList.toggle('new-today', today);
    const time = document.createElement('span');
    time.className = 'leaderboard-time';
    time.textContent = runTimeText(run.time);
    const control = run.device === 'keys' ? ['keyboard', 'Keyboard']
      : run.device === 'pad' ? ['gamepad', 'Controller']
      : run.device === 'touch' ? ['phone', 'Touch controls'] : null;
    if (control) {
      const icon = document.createElement('span');
      icon.className = 'leaderboard-device';
      icon.dataset.icon = control[0];
      icon.title = control[1];
      icon.setAttribute('role', 'img');
      icon.setAttribute('aria-label', control[1]);
      time.prepend(icon);
    }
    markMedal(time, entry?.trail?.medals, run.time);
    // Beside the medal drawn after the time, so the points go under both.
    const score = document.createElement('span');
    score.className = 'leaderboard-score';
    score.append(time);
    if (record) {
      const points = document.createElement('small');
      points.textContent = pointsText(trailPoints(record, run.time)) + ' POINTS';
      score.append(points);
    }
    row.append(score);
    if (replay) {
      const watch = document.createElement('button');
      watch.type = 'button';
      watch.className = 'leaderboard-watch';
      watch.setAttribute('aria-label', 'Watch the run by ' + runnerName(run.name));
      watch.title = 'Watch replay';
      const icon = document.createElement('span');
      icon.dataset.icon = 'play';
      icon.setAttribute('aria-hidden', 'true');
      watch.append(icon);
      watch.addEventListener('click', async () => {
        watch.disabled = true;
        watch.setAttribute('aria-busy', 'true');
        icon.dataset.icon = 'wheel-spin';
        const data = await replay();
        watch.disabled = false;
        watch.removeAttribute('aria-busy');
        icon.dataset.icon = 'play';
        // The player may have left the board, or moved to another, while it loaded.
        if (!isBoardShown() || shownBoardKey() !== trailKey(entry)) return;
        if (data) onWatchReplay({ entry, data, name: runnerName(run.name) });
        else showBoardNote('Couldn’t load that run · Try again');
      });
      row.classList.add('watchable');
      row.append(watch);
    }
    return row;
  }

  /** @param {boolean} [fresh] the player brought this board up, so fetch its latest runs */
  function buildBoard(fresh = false) {
    const entries = leaderboardTrails();
    trailIndex = (trailIndex + entries.length) % entries.length;
    const entry = entries[trailIndex];
    const key = trailKey(entry);
    if (fresh) refreshOnlineBoard(key, BOARD_VIEW_MAX_AGE);
    const runs = readLeaderboard(key);
    // Wait for the online board instead of showing local times that it then replaces.
    const loading = isOnlineBoardLoading(key);
    $('leaderboard-trail-number').textContent = trailMarker(trailIndex);
    $('leaderboard-trail-name').textContent = entry.name.toUpperCase();
    const author = normalizeAuthor(entry.trail?.author);
    const standing = loading ? null : onlineBoardStanding(key);
    $('leaderboard-trail-meta').textContent = entry.source.toUpperCase() + ' TRAIL'
      + (author ? ' · BY ' + author.toUpperCase() : '')
      + (standing?.total ? ' · ' + standing.total + (standing.total === 1 ? ' RIDER' : ' RIDERS') : '')
      + ' · ' + (trailIndex + 1) + ' / ' + entries.length;
    const today = trailOfTheDay();
    const day = today?.entry === entry ? today : null;
    $('leaderboard-day').hidden = !day;
    if (day) $('leaderboard-day-next').textContent = nextDayText(day.until);
    const watchable = canRide(entry);
    // Only the world board's top is the record the ranking scores against.
    const record = cachedOnlineBoard(key)?.[0]?.time ?? null;
    const row = (run, place) => leaderboardRow(run, run?.rank ?? place, entry, run && watchable ? replayFor(run, key) : null, record, day?.since);
    const top = runs.slice(0, LEADERBOARD_SIZE);
    const rows = Array.from({ length: LEADERBOARD_SIZE }, (_, index) => loading ? loadingRow(index + 1) : row(top[index], index + 1));
    // A rider below the top sees their own row too, between the riders either side.
    const near = standing?.near ?? [];
    if (near.length) rows.push(gapRow(), ...near.map(run => row(run, run.rank)));
    $('leaderboard-list').replaceChildren(...rows);
    syncRide(entry);
    // An unreachable world board falls back to this device's runs, and says so.
    const failed = !loading && isOnlineTrail(key) && boardStatus(key) === 'failed';
    showBoardNote(loading ? BOARD_LOADING_NOTE : failed ? BOARD_FAILED_NOTE : '', loading);
  }

  /**
   * The board's trail shows its medal times, the rider's best among them,
   * and the screen's RIDE rides it, or says what unlocks it while it is
   * locked. Without a rider there is nothing to ride with, so no RIDE.
   */
  function syncRide(entry) {
    const save = session.saveGame;
    const { medals } = entry.trail;
    const key = trailKey(entry);
    // A custom trail has no save best: its board keeps every rider's runs on this device.
    const best = !save ? null
      : isRankedSource(entry.source) ? readBest(session.activeSaveSlot, key, trails.length)
      : readLeaderboard(key).find(isMine)?.time ?? null;
    const copy = $('leaderboard-trail-pick').querySelector('.trail-copy');
    copy.querySelector('.trail-medals')?.remove();
    if (medals) copy.append(medalLadder(medals, best));
    $('leaderboard-ride-bar').hidden = !save || isPickerOpen() || !showsTrailBoard();
    if (!save) return;
    const open = canRide(entry);
    const button = /** @type {HTMLButtonElement} */ ($('leaderboard-ride'));
    button.disabled = !open;
    button.dataset.iconBefore = open ? 'flag' : 'lock';
    button.textContent = open ? 'RIDE' : entry.source === 'bonus' ? bonusUnlock(entry).hint : lockedOfficialHint(entry);
  }

  /** Opens the board of the trail at `index` in leaderboardTrails(), from a rider's records. */
  function openRecordBoard(index) {
    trailIndex = index;
    showTab('trails');
    select($('leaderboard-tab-trails'));
  }

  /**
   * Shows the trails' boards or the riders ranking, fetching what the tab shows.
   * @param {'trails' | 'riders'} tab
   * @param {import('../online-leaderboard.js').RankingSort} [sort] what the ranking
   *   is sorted by, or as it was
   */
  function showTab(tab, sort) {
    const onTrails = tab === 'trails';
    if (!onTrails) closePicker();
    $('leaderboard-tab-trails').setAttribute('aria-selected', String(onTrails));
    $('leaderboard-tab-riders').setAttribute('aria-selected', String(!onTrails));
    $('leaderboard-trails').hidden = !onTrails;
    $('leaderboard-riders').hidden = onTrails;
    if (onTrails) buildBoard(true);
    else {
      $('leaderboard-ride-bar').hidden = true;
      ranking.show(sort);
    }
  }

  /** Steps the board to the trail before or after its own. */
  function step(direction) {
    closePicker();
    trailIndex += direction;
    buildBoard(true);
  }

  function setPicker(open) {
    $('leaderboard-picker').hidden = !open;
    $('leaderboard-list').hidden = open;
    $('leaderboard-ride-bar').hidden = open || !session.saveGame || !showsTrailBoard();
    $('leaderboard-help').hidden = open;
    $('leaderboard-note').hidden = open || !$('leaderboard-note').textContent;
    $('leaderboard-trail-pick').setAttribute('aria-expanded', String(open));
  }

  function closePicker(focusTrail = false) {
    if (!isPickerOpen()) return false;
    setPicker(false);
    if (focusTrail) select($('leaderboard-trail-pick'));
    return true;
  }

  /** Lists every trail with a board, so one can be picked without stepping through the rest. */
  function openPicker() {
    refreshMyStandings();
    const items = [];
    let section = null;
    let current = null;
    leaderboardTrails().forEach((entry, index) => {
      if (entry.source !== section) {
        section = entry.source;
        items.push(menuSection(...pickerSection(section)));
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `leaderboard-pick ${entry.source}-pick`;
      const number = document.createElement('span');
      number.className = 'trail-number';
      number.textContent = trailMarker(index);
      const copy = document.createElement('span');
      copy.className = 'leaderboard-pick-copy';
      const name = document.createElement('strong');
      name.textContent = entry.name.toUpperCase();
      const yours = document.createElement('small');
      copy.append(name, yours);
      const best = document.createElement('span');
      best.className = 'trail-best';
      const top = topTime(trailKey(entry));
      best.textContent = top == null ? '—' : runTimeText(top);
      if (top != null) markMedal(best, entry.trail?.medals, top);
      button.dataset.index = String(index);
      button.append(number, copy, best);
      fillPickStanding(button);
      if (index === trailIndex) {
        button.setAttribute('aria-current', 'true');
        current = button;
      }
      button.addEventListener('click', () => {
        trailIndex = index;
        buildBoard(true);
        closePicker(true);
      });
      items.push(button);
    });
    $('leaderboard-picker').replaceChildren(...items);
    setPicker(true);
    requestAnimationFrame(() => select(current));
  }

  /** Opens the current trail's board, or the riders ranking when the screen was last left on it. */
  function open() {
    trailIndex = session.gameLoopStarted ? activeTrailIndex() : session.unlockedTrail;
    showTab(showsTrailBoard() ? 'trails' : 'riders');
  }

  /** Opens the board of the trail with catalog id `id`: the trail as it is now, even after a change. */
  function openBoard(id) {
    const index = leaderboardTrails().findIndex(entry => entry.id === id);
    if (index >= 0) trailIndex = index;
    showTab('trails');
  }

  // Fresh world results rebuild the board while the menu is on screen.
  window.addEventListener(ONLINE_LEADERBOARD_EVENT, () => {
    if (isOpen()) buildBoard();
  });
  window.addEventListener(TRAIL_OF_THE_DAY_EVENT, () => {
    if (isBoardShown()) buildBoard();
  });
  window.addEventListener(ONLINE_RANKING_EVENT, () => {
    if (isOpen()) ranking.build();
  });
  // The rider's places arrive after the trail picker has opened.
  window.addEventListener(ONLINE_STANDINGS_EVENT, () => {
    if (isPickerOpen()) $('leaderboard-picker').querySelectorAll('.leaderboard-pick').forEach(fillPickStanding);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !isShown()) return;
    if (showsTrailBoard()) refreshOnlineBoard(shownBoardKey(), BOARD_VIEW_MAX_AGE);
    else ranking.refresh();
  });
  $('leaderboard-tab-trails').addEventListener('click', () => showTab('trails'));
  $('leaderboard-tab-riders').addEventListener('click', () => showTab('riders'));
  $('leaderboard-prev').addEventListener('click', () => step(-1));
  $('leaderboard-next').addEventListener('click', () => step(1));
  $('leaderboard-ride').addEventListener('click', () => onRide(trailIndex));
  $('leaderboard-trail-pick').addEventListener('click', () => {
    if (isPickerOpen()) closePicker(true);
    else openPicker();
  });

  return {
    open, openBoard, closePicker, step,
    /** Opens the riders ranking, by points. */
    openRanking: () => showTab('riders', 'points'),
    /** Whether left and right step the board's trail: while a board is on screen, without the list of trails. */
    canStep: () => isBoardShown() && !isPickerOpen(),
    stepRecords: ranking.stepRecords,
    /** What the screen picks when it opens: the board's trail, or the ranking's tab. */
    start: () => (showsTrailBoard() ? $('leaderboard-trail-pick') : $('leaderboard-tab-riders')),
  };
}
