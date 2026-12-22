// The game's menu in headless Chrome, for the tests that drive its screens:
// a server for the game, a tab to load it in, helpers in the page to press
// and wait with, and a tally of the checks.
//
// Needs Chrome, at CHROME_PATH or where macOS or Linux installs it. Without
// it the test is skipped; CI has it.
import { chromePath, launchChrome, sleep, startStaticServer } from './chrome.mjs';

// Only to end a test that hangs, so well past what a busy machine needs: the
// longest test takes a minute and a half on a slow CI machine.
const BOOT_TIMEOUT_MS = 60_000;
const TOTAL_TIMEOUT_MS = 240_000;

/** The API answering nothing, as offline. */
function answerNothing(response) {
  response.writeHead(204, { 'Cache-Control': 'no-store' });
  response.end();
}

// Helpers in the page: the open screen, the selected control, and a key press.
const PAGE_HELPERS = `
  window.t = {
    view: () => document.getElementById('menu-screen').dataset.view,
    selected: () => document.querySelector('.menu-selected')?.id || null,
    selectedInColumn: () => Boolean(document.querySelector('#menu-home .menu-selected')),
    homeShown: () => document.getElementById('menu-home').getClientRects().length > 0,
    marked: () => document.querySelector('#menu-home [aria-current="page"]')?.id || null,
    click: id => document.getElementById(id).click(),
    key: code => document.activeElement
      .dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true })),
    frames: n => new Promise(resolve => { const step = () => (--n <= 0 ? resolve() : requestAnimationFrame(step)); requestAnimationFrame(step); }),
    until: async (ready, label) => {
      const end = performance.now() + 5000;
      while (!ready()) {
        if (performance.now() >= end) throw new Error('Timed out waiting for ' + label + ' in ' + t.view());
        await t.frames(1);
      }
    },
    // A canvas is clear until a preview, opaque sky and all, is painted into it.
    painted: canvas => canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] > 0,
    howArt: () => [...document.querySelectorAll('[data-how-art]')],
  };`;

/**
 * Starts the server and Chrome for a test called `name`.
 * @param {string} name
 * @param {(response: import('node:http').ServerResponse) => void} [api] answers
 *   the game's API requests, each with its request in `response.req`
 */
export async function openMenuPage(name, api = answerNothing) {
  if (!chromePath) {
    console.log(`${name} skipped: Chrome not found (set CHROME_PATH).`);
    process.exit(0);
  }

  const failures = [];
  const check = (label, condition, detail = '') => {
    if (!condition) {
      failures.push(label);
      console.log('FAIL', label, detail);
    } else console.log('ok  ', label);
  };

  // The repo as it is, but for the API. A test loads the game several times,
  // and Chrome keeping its files saves fetching and compiling them all again.
  const server = await startStaticServer({
    cacheControl: 'max-age=3600',
    handle(pathname, response) {
      if (!pathname.startsWith('/api/')) return false;
      api(response);
      return true;
    },
  });
  // By name, as a passkey can't belong to an IP address.
  const base = `http://localhost:${server.address().port}/`;
  const chrome = await launchChrome(chromePath);
  const timer = setTimeout(async () => { console.error(`${name} timed out.`); await chrome.close(); process.exit(1); }, TOTAL_TIMEOUT_MS);
  // Kept active: only the active tab gets animation frames, which the menu waits on.
  const { session, evaluate } = await chrome.openTab();

  /** Loads the game at `width` × `height` CSS pixels, `pixelRatio` device pixels each, and waits for the menu. */
  async function load(width, height, pixelRatio = 1) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: pixelRatio, mobile: false }, session);
    // The previous document can still have a fully loaded menu as navigation starts.
    const previous = await evaluate('performance.timeOrigin');
    const { errorText } = await chrome.send('Page.navigate', { url: base }, session);
    if (errorText) throw new Error(`Loading ${base}: ${errorText}`);
    const started = Date.now();
    while (Date.now() - started < BOOT_TIMEOUT_MS) {
      const ready = await evaluate(`performance.timeOrigin !== ${previous} && document.readyState === 'complete' && !document.querySelector('[data-booting]') && document.getElementById('menu-screen')?.hidden === false`).catch(error => {
        if (/Execution context was destroyed|Cannot find context with specified id/.test(error.message)) return false;
        throw error;
      });
      if (ready) return evaluate(PAGE_HELPERS);
      await sleep(100);
    }
    throw new Error(`The menu did not open within ${BOOT_TIMEOUT_MS / 1000} s`);
  }

  return {
    check, evaluate, load,
    /** Sends a DevTools command to the tab. */
    send: (method, params) => chrome.send(method, params, session),
    /** Runs statements in the page, with its helpers as `t`, and returns what they return. */
    page: statements => evaluate(`(async () => { ${statements} })()`),
    /** Closes Chrome and the server, and ends the test by its checks. */
    async finish() {
      clearTimeout(timer);
      await chrome.close();
      server.close();
      if (failures.length) {
        console.error(`${name} failed: ${failures.join('; ')}`);
        process.exit(1);
      }
      console.log(`${name} passed.`);
    },
  };
}
