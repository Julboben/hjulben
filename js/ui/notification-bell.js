// @ts-check
// The bell in the home view's corner counts what the rider hasn't seen, and
// drops down a panel with the log (see js/notifications.js). Opening it reads
// all. The server's news about other riders' runs is fetched into the log here.
import { fetchNotifications } from '../account.js';
import { RECORD_LOOK } from '../cosmetics.js';
import { NOTIFICATIONS_EVENT, lastNoticeId, markRead, notificationsFor, notify, ringsFor, setLastNoticeId, unreadCount } from '../notifications.js';
import { WORLD_TOP_EVENT, refreshMyStandings } from '../online-leaderboard.js';
import { $, leaderboardTrails, reducedMotion, riderLook, runTimeText, session } from '../state.js';
import { cleanRiderName } from '../storage.js';
import { playAgain } from './flourish.js';
import { keyTextNodes } from './key-text.js';

/** @typedef {Parameters<typeof notify>[0]} Entry */

const riderId = () => session.saveGame?.playerId ?? null;

// In English like the rest of the game, whatever the browser's language.
const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function agoText(at) {
  const minutes = Math.round((at - Date.now()) / 60000);
  if (minutes > -1) return 'just now';
  if (minutes > -60) return relativeTime.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours > -24) return relativeTime.format(hours, 'hour');
  return relativeTime.format(Math.round(hours / 24), 'day');
}

/**
 * A log entry for the server's news about another rider's run on one of
 * this rider's trails: one entry per kind and trail, opening its board.
 * @returns {Entry}
 */
function boardNotice(playerId, notice, { label, icon, text }) {
  const trail = String(notice.trail);
  const id = trail.replace(/@.*/, '');
  const rival = cleanRiderName(notice.name) || 'Another rider';
  return {
    key: `${notice.kind}:${playerId}:${id}`, playerId, at: Number(notice.at) || Date.now(), label, icon,
    title: leaderboardTrails().find(entry => entry.id === id)?.name ?? 'A trail', text: text(rival),
    opens: { view: 'leaderboard', trail },
  };
}

const BOARD_NOTICES = {
  'record-lost': notice => ({
    label: 'WORLD RECORD LOST', icon: 'crown',
    // The record that changes its holder's look takes it along, if they wear the curls.
    text: rival => `${rival} beat your world record with ${runTimeText(Number(notice.time))}, ahead of your ${runTimeText(Number(notice.was))}.`
      + (String(notice.trail).replace(/@.*/, '') === RECORD_LOOK.trail && riderLook()[RECORD_LOOK.slot] === RECORD_LOOK.id
        ? ' Your curls lose their hairspray shine.' : ''),
  }),
  'top-ten-lost': notice => ({
    label: 'OUT OF THE TOP TEN', icon: 'arrow-down',
    text: rival => `${rival} pushed you out of the top ten with ${runTimeText(Number(notice.time))}.`,
  }),
};

/**
 * A log entry for the server's news that another rider's run pushed this
 * one out of the world top ten. Only the latest is kept; it opens the
 * ranking.
 * @returns {Entry}
 */
function rankingNotice(playerId, notice) {
  const rival = cleanRiderName(notice.name) || 'Another rider';
  const gap = Number(notice.gap);
  return {
    key: `${notice.kind}:${playerId}`, playerId, at: Number(notice.at) || Date.now(),
    label: 'OUT OF THE WORLD TOP 10', icon: 'arrow-down', title: 'World ranking',
    text: `${rival}’s run put you at #${Number(notice.rank)}, ${gap} ${gap === 1 ? 'point' : 'points'} from the top ten.`,
    opens: { view: 'riders' },
  };
}

/**
 * @param {{
 *   isShown: () => boolean,
 *   select: (control: HTMLElement) => void,
 *   onShown: () => void,
 *   onOpen: (opens: import('../notifications.js').NotificationTarget) => void,
 * }} menu
 *   whether home is on screen, how a control is selected, what to do once the
 *   panel is shown, and where a picked entry leads
 */
export function createNotificationBell({ isShown, select, onShown, onOpen }) {
  const panel = /** @type {HTMLDialogElement} */ ($('notification-panel'));
  // What was unread when it came into the panel: still marked new while it is
  // open, though opening it has read it.
  let newInPanel = new Set();

  /** Shows the bell on home, with its count. */
  function sync() {
    const count = unreadCount(riderId());
    $('notification-bell').hidden = !isShown();
    $('notification-bell').setAttribute('aria-label', count ? `Notifications, ${count} unread` : 'Notifications');
    $('notification-count').hidden = !count;
    $('notification-count').textContent = count > 9 ? '9+' : String(count);
    // Something new rings it, once, when the rider can see it.
    if (!$('notification-bell').hidden && ringsFor(riderId()) && !reducedMotion) playAgain($('notification-bell'), 'ringing');
  }

  function buildList() {
    const items = notificationsFor(riderId());
    for (const item of items) if (!item.read) newInPanel.add(item.key);
    $('notification-list').replaceChildren(...items.map(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'notification' + (newInPanel.has(item.key) ? ' unread' : '');
      const icon = document.createElement('span');
      icon.dataset.icon = item.icon;
      icon.setAttribute('aria-hidden', 'true');
      const copy = document.createElement('span');
      copy.className = 'notification-copy';
      const label = document.createElement('small');
      label.textContent = item.label + ' · ' + agoText(item.at);
      const title = document.createElement('strong');
      title.textContent = item.title;
      const text = document.createElement('span');
      text.replaceChildren(...keyTextNodes(item.text));
      copy.append(label, title, text);
      button.append(icon, copy);
      button.addEventListener('click', () => onOpen(item.opens));
      return button;
    }));
    $('notification-empty').hidden = items.length > 0;
  }

  function open() {
    newInPanel = new Set();
    buildList();
    // The panel hangs from the bell, wherever the menu's frame puts it, and
    // ends inside the frame.
    const bell = $('notification-bell').getBoundingClientRect();
    const frame = $('menu-screen').getBoundingClientRect();
    panel.style.setProperty('--drop-top', `${bell.bottom + 12}px`);
    panel.style.setProperty('--drop-right', `${innerWidth - bell.right}px`);
    panel.style.setProperty('--drop-bottom', `${innerHeight - frame.bottom + 14}px`);
    panel.style.setProperty('--notch-right', `${bell.width / 2 - 7}px`);
    panel.showModal();
    onShown();
    // Read once shown: the bell clears, while the list still marks what was new.
    markRead(riderId());
    requestAnimationFrame(() => {
      if (panel.open) select(panel.querySelector('.notification') ?? $('notification-close'));
    });
  }

  /** Closes the panel; false when it wasn't open. */
  function close() {
    if (!panel.open) return false;
    panel.close();
    return true;
  }

  // A rider's own run that takes them into the world top ten, or to first
  // place, is kept in the log too, after the results screen has cheered it.
  window.addEventListener(WORLD_TOP_EVENT, event => {
    const { playerId, trail, rank } = /** @type {CustomEvent} */ (event).detail;
    if (!playerId) return;
    const id = trail.replace(/@.*/, '');
    const name = leaderboardTrails().find(entry => entry.id === id)?.name ?? 'a trail';
    notify({
      key: `world-top:${playerId}`, playerId, label: rank === 1 ? 'WORLD NO. 1' : 'WORLD TOP 10', icon: 'crown',
      title: 'World ranking', text: `Your run on ${name} took you to #${rank} in the world.`, opens: { view: 'riders' },
    });
  });

  let fetching = false;
  // Asked again while fetching, maybe for another rider: fetch once more after.
  let askedAgain = false;

  /** Takes the active online rider's news from the server into the log. */
  async function refresh() {
    if (fetching) { askedAgain = true; return; }
    const save = session.saveGame;
    if (!save?.token) return;
    fetching = true;
    try {
      let page;
      do {
        page = await fetchNotifications(save.token, save.playerId, lastNoticeId(save.playerId));
        for (const notice of page?.notices ?? []) {
          const kind = BOARD_NOTICES[notice.kind];
          if (kind) notify(boardNotice(save.playerId, notice, kind(notice)));
          // A lost record may change the rider's look.
          if (notice.kind === 'record-lost') refreshMyStandings({ fresh: true });
          else if (notice.kind === 'ranking-top-ten-lost') notify(rankingNotice(save.playerId, notice));
          setLastNoticeId(save.playerId, notice.id);
        }
      } while (page?.more);
    } finally {
      fetching = false;
      if (askedAgain) { askedAgain = false; refresh(); }
    }
  }

  $('notification-bell').addEventListener('click', open);
  // Not left on, or it would ring again each time the bell is shown.
  $('notification-bell').addEventListener('animationend', () => $('notification-bell').classList.remove('ringing'));
  $('notification-close').addEventListener('click', close);
  // A click on the menu outside the panel lands on its backdrop, and closes it.
  panel.addEventListener('click', event => { if (event.target === panel) close(); });
  panel.addEventListener('close', () => {
    sync();
    if (isShown()) select($('notification-bell'));
  });
  window.addEventListener(NOTIFICATIONS_EVENT, () => {
    sync();
    // News that arrives while the panel is open shows there, and counts as read.
    if (panel.open && unreadCount(riderId())) { buildList(); markRead(riderId()); }
  });

  return { panel, sync, close, refresh };
}
