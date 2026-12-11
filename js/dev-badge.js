// @ts-check
// A badge in the corner of the game's menu and the editor, on a developer's
// own machine or network, saying whether the dev server (npm run dev) is
// running now. The offline cache serves the game just the same after the
// server stops, and then trails can't be saved to their files, so the badge
// asks the server itself every few seconds rather than trusting how the page
// was loaded. Players never see it: it is never made on a public address.
import { DEV_SERVER_HEADER, DEV_SERVER_PING, DEV_SERVER_WRITABLE, isDevHost } from './dev-server.js';

const PING_EVERY_MS = 5000;

/** @typedef {'on' | 'read-only' | 'off' | null} DevServerState */

/**
 * Shows the badge in the corner of a container, and keeps it up to date
 * while the page is visible.
 * @param {HTMLElement} container
 * @param {string} offNote What a stopped server means on this page.
 */
export function showDevBadge(container, offNote) {
  if (!isDevHost(window.location.hostname)) return;
  const badge = document.createElement('div');
  badge.className = 'dev-badge';
  badge.setAttribute('role', 'status');
  /** @type {DevServerState} */
  let state = null;

  /** @param {DevServerState} next */
  const show = next => {
    if (next === state) return;
    state = next;
    // Another server on this machine, such as one serving a build of the
    // site, answers without the header: there is no dev server to speak of.
    if (!next) return badge.remove();
    badge.dataset.state = next;
    const dot = document.createElement('i');
    const label = { on: 'Dev', 'read-only': 'Dev · read-only', off: 'Dev server off' }[next];
    const note = document.createElement('small');
    note.textContent = offNote;
    badge.replaceChildren(dot, label, ...(next === 'off' ? [note] : []));
    if (!badge.isConnected) container.append(badge);
  };

  const ping = async () => {
    try {
      // A stopped server refuses at once; a hung one, such as one paused in a
      // debugger, never answers, and can't save trails either.
      const response = await fetch(new URL(`..${DEV_SERVER_PING}`, import.meta.url), {
        cache: 'no-store',
        signal: AbortSignal.timeout(2000),
      });
      const mark = response.headers.get(DEV_SERVER_HEADER);
      show(mark === null ? null : mark === DEV_SERVER_WRITABLE ? 'on' : 'read-only');
    } catch (_) {
      show('off');
    }
  };

  ping();
  setInterval(() => {
    if (!document.hidden) ping();
  }, PING_EVERY_MS);
  // Back to a tab that was hidden for a while: the server may have stopped
  // or started meanwhile, which shouldn't take a few seconds to show.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) ping();
  });
}
