// @ts-check
// New releases, for the game and the editor alike. The service worker
// (sw.js) installs a release in the background and takes over the open pages
// as soon as it has. A page that was already running then has to reload: the
// old release's files are gone from the cache, so anything it loads later
// comes from the new one, and the world board turns down runs from an old
// game. So it asks in a dialog that can't be dismissed, once the page says it
// is a good moment (see setUpdatePrompt).
//
// Imported first by each page's main module, so it is listening before the
// trails load: a release that takes over during that wait is not missed.

import { VERSION } from './version.js';

/** How often a page that stays open looks for a new release. */
const CHECK_EVERY = 60 * 60 * 1000;

/** A new release has taken over this page, which still runs the old one. */
let ready = false;
let reloading = false;
/** The page let the player put the reload off; see setUpdatePrompt. */
let postponed = false;
/** Whether the results of a run the world board turned down are still on screen; see updateForWorldBoard. */
let onTurnedDown = () => false;
/** Looks for a new release now, rather than at the next hourly check. */
let lookNow = () => {};
let canShow = () => false;
let canPostpone = () => false;
/** @type {() => Promise<void> | void} */
let beforeReload = () => {};

const dialog = /** @type {HTMLDialogElement | null} */ (document.getElementById('update-dialog'));
const reloadButton = /** @type {HTMLButtonElement | null} */ (document.getElementById('update-reload'));
const laterButton = /** @type {HTMLButtonElement | null} */ (document.getElementById('update-later'));
const laterNote = document.getElementById('update-later-note');

// The editor's playtest runs the game in a frame; the editor around it asks.
const embedded = window.parent !== window;

if ('serviceWorker' in navigator && window.isSecureContext && !embedded) {
  // On the dev server (npm run dev) the worker fetches every file from the
  // network first (see LOCAL in sw.js), so a reload always runs the latest
  // code and nothing goes stale. Every change there regenerates sw.js, which
  // would otherwise ask for a reload each time.
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (ready || local) return;
    // The first install, and one after a hard refresh, take over a page that
    // already runs their release, with nothing to reload for. So the worker's
    // release is read from its copy of version.js.
    const source = await fetch(new URL('./version.js', import.meta.url)).then(response => response.text(), () => '');
    if (ready || !source || source.includes(JSON.stringify(VERSION))) return;
    ready = true;
    offerUpdate();
  });

  /** @type {ServiceWorkerRegistration | null} */
  let registration = null;
  let checkedAt = 0;
  // The browser only looks for a new worker when a page loads, so a tab left
  // open, or a home-screen app resumed for days, looks for itself.
  const check = () => {
    if (!registration || ready || Date.now() - checkedAt < CHECK_EVERY) return;
    checkedAt = Date.now();
    registration.update().catch(() => {});
  };
  const register = () => navigator.serviceWorker.register('./sw.js').then(registered => {
    registration = registered;
    // Every load checks too: the browser's own check on reload can't be relied
    // on, and the page's files come from the cache.
    checkedAt = Date.now();
    return registered.update();
  }).catch(() => {});
  // The page's modules wait for the trails, so it has usually finished
  // loading by the time anything listens for load.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    check();
    // A reload put off earlier is asked for again on coming back.
    offerUpdate();
  });
  setInterval(check, CHECK_EVERY);
  lookNow = () => {
    if (!registration || ready) return;
    checkedAt = Date.now();
    registration.update().catch(() => {});
  };
}

if (dialog && reloadButton) {
  // Neither Esc nor a click outside closes it; closedby="none" in the markup
  // says the same to browsers that know it.
  dialog.addEventListener('cancel', event => event.preventDefault());
  // A browser may still close it on a second Esc; it opens again.
  dialog.addEventListener('close', () => {
    if (!reloading && !postponed) dialog.showModal();
  });
  reloadButton.addEventListener('click', reloadNow);
  laterButton?.addEventListener('click', () => {
    postponed = true;
    // Put off, it waits for the page's next good moment like any update.
    onTurnedDown = () => false;
    dialog.close();
  });
}

/**
 * How the page fits the prompt in. `canShow` says whether now is a good
 * moment; until a page says, it never is. `beforeReload` keeps what the page
 * has not stored yet. `canPostpone` lets the player put the reload off, for
 * when reloading would lose work the page could not store.
 * @param {{ canShow: () => boolean, beforeReload?: () => Promise<void> | void, canPostpone?: () => boolean }} options
 */
export function setUpdatePrompt(options) {
  canShow = options.canShow;
  beforeReload = options.beforeReload ?? (() => {});
  canPostpone = options.canPostpone ?? (() => false);
  offerUpdate();
}

/** Asks for the reload if a new release is waiting and now is a good moment. */
export function offerUpdate() {
  const turnedDown = onTurnedDown();
  if (!ready || !dialog || dialog.open || !(turnedDown || canShow())) return;
  const later = turnedDown || canPostpone();
  // Put off once, it asks again at the next good moment.
  postponed = false;
  if (laterButton) laterButton.hidden = !later;
  if (laterNote) laterNote.hidden = !later;
  dialog.showModal();
  reloadButton?.focus();
}

/**
 * The world board has turned down a run from this release as out of date:
 * asks for the update over that run's results, rather than at the next good
 * moment, looking for the new release first if it hasn't arrived yet. Once
 * the player has moved on (`stillShown` false) it waits like any update.
 * Later lets the player finish with the results.
 * @param {() => boolean} stillShown
 */
export function updateForWorldBoard(stillShown) {
  onTurnedDown = stillShown;
  const title = document.getElementById('update-title');
  const text = document.getElementById('update-text');
  if (title) title.textContent = 'Update to post runs';
  if (text) text.textContent = 'The world board runs a newer version of Hjulben, so this run stays on this device. Reload to keep playing; your progress is saved.';
  lookNow();
  offerUpdate();
}

/** Puts the reload off, when the prompt offers Later. */
export function putOffUpdate() {
  if (laterButton && !laterButton.hidden) laterButton.click();
}

/** Whether the prompt is on screen, so the page's own controls can leave it be. */
export const updatePromptOpen = () => Boolean(dialog?.open);

/** Reloads into the new release, once the page has stored what it needs to. */
export async function reloadNow() {
  if (reloading) return;
  reloading = true;
  if (reloadButton) reloadButton.disabled = true;
  try {
    await beforeReload();
  } finally {
    window.location.reload();
    // The page may yet stay, if the player turns down the browser's own
    // "leave this page?" for edits it couldn't store.
    setTimeout(() => {
      reloading = false;
      if (reloadButton) reloadButton.disabled = false;
    }, 1000);
  }
}
