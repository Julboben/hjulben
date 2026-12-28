// A film studio for the game: the real game page in headless Chrome, with its
// clock, its sound and its controls in the studio's hands (see studio-page.js).
// Used by scripts/film.mjs and scripts/cut-film.mjs.
import { readFileSync } from 'node:fs';
import { chromePath, launchChrome, sleep, startStaticServer } from './chrome.mjs';
import { STEP } from '../../js/config.js';
import { DEV_SERVER_HEADER, DEV_SERVER_READ_ONLY } from '../../js/dev-server.js';

// An ordinary summer day, so no holiday dresses up the title.
const DATE = Date.UTC(2026, 5, 16, 10);
const BOOT_FRAMES = 600;
// A ride goes one physics step a frame, so each step gets its own input. A
// hair more than a step, so rounding never leaves one out.
const HAIR = 1e-6, STEP_MS = STEP * 1000 + HAIR;
// The game fills the picture, without the page around it.
const FILL = '.game { position: fixed !important; inset: 0; width: 100vw !important; height: 100vh !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }';
// What lies over the ride, and the part of it that belongs to it.
const OVER_RIDE = ['#menu', '#toast', '#crash-retry', '#control-area', '#scene-label', '#replay-label', '#notification-bell', '#achievement-popover'];
const HUD = ['.hud-pill', '#timer', '#timer-detail'];
const ENCODER_PAGE = '/__encoder__.html', SHOT = '/__shot__/';
// The game keeps its camera to itself. It is made here by a module around the
// game's own, which shows it to the studio, so a film can close in on the rider.
const CAMERA = '/js/camera.js', GAME_CAMERA = '/js/__camera__.js';
const CAMERA_WRAPPER = `export * from '${GAME_CAMERA}';
import { createCamera as create } from '${GAME_CAMERA}';
export const createCamera = () => (window.hjulbenStudio.camera = create());`;

/**
 * Opens the game.
 * @param {{ width: number, height: number, zoom?: number, seed?: number, soundSeconds?: number, custom?: boolean }} film
 *   the size of the picture in pixels. `zoom` is how many of them the page
 *   takes for one of its own, so a larger one shows less of the world, bigger.
 *   `custom` loads the custom trails too, which would make a film of the menu
 *   depend on the computer it is made on
 */
export async function openStudio({ width, height, zoom = 2, seed = 1, soundSeconds = 120, custom = false }) {
  if (!chromePath) throw new Error('Filming needs Chrome: install it or set CHROME_PATH.');
  const shots = new Map();
  const server = await startStaticServer({
    cacheControl: 'max-age=3600',
    handle(pathname, response) {
      // The game asks only a dev server for custom trails (see js/trails.js).
      if (custom && pathname === '/trails/catalog.json') response.setHeader(DEV_SERVER_HEADER, DEV_SERVER_READ_ONLY);
      if (pathname === ENCODER_PAGE) {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<!doctype html><meta charset="utf-8"><script type="module" src="/scripts/lib/encoder-page.mjs"></script>');
      } else if (pathname.startsWith(SHOT)) {
        response.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
        response.end(shots.get(pathname));
        shots.delete(pathname);
      } else if (pathname === CAMERA || pathname === GAME_CAMERA) {
        response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(pathname === CAMERA ? CAMERA_WRAPPER : readFileSync(new URL('../../js/camera.js', import.meta.url)));
      } else if (pathname.startsWith('/api/')) {
        // Nothing from the world board: a film never shows real riders' names.
        response.writeHead(204, { 'Cache-Control': 'no-store' });
        response.end();
      } else return false;
      return true;
    },
  });
  const base = `http://localhost:${server.address().port}`;
  const chrome = await launchChrome(chromePath);
  const encoder = await chrome.openTab();
  await chrome.send('Page.navigate', { url: base + ENCODER_PAGE }, encoder.session);
  for (let i = 0; !await encoder.evaluate('typeof hjulbenEncoder === "object"').catch(() => false); i++) {
    if (i > 100) throw new Error('The encoder page did not load.');
    await sleep(50);
  }
  const { session, evaluate } = await chrome.openTab();
  const send = (method, params) => chrome.send(method, params, session);
  await send('Page.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width: Math.round(width / zoom), height: Math.round(height / zoom), deviceScaleFactor: zoom, mobile: false });
  // Like the date, the page's look mustn't depend on the computer it is filmed on.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.hjulbenStudioSetup = ${JSON.stringify({ date: DATE, seed, soundSeconds })};\n${readFileSync(new URL('./studio-page.js', import.meta.url), 'utf8')}`,
  });
  /** Runs statements in the page and returns what they return. */
  const page = statements => evaluate(`(async () => { ${statements} })()`);
  const pass = (ms, each = 1000 / 60) => evaluate(`hjulbenStudio.pass(${ms}, ${each})`);

  /** Lets time pass, in frames of `each` ms, until `ready`, an expression in the page, holds. */
  async function until(ready, what, each = 1000 / 60) {
    for (let frame = 0; frame < BOOT_FRAMES; frame++) {
      if (await evaluate(`(async () => { await hjulbenStudio.settle(); await hjulbenStudio.tick(${each}); return Boolean(${ready}); })()`).catch(() => false)) return;
      await sleep(5);
    }
    throw new Error(`The studio waited in vain for ${what}.`);
  }

  async function load() {
    await send('Page.navigate', { url: base + '/' });
    await until(`document.readyState === 'complete' && !document.querySelector('[data-booting]') && document.getElementById('menu-screen')?.hidden === false`, 'the menu');
    await addStyle(FILL);
  }
  /** Adds a style to the page, which measures itself again. */
  const addStyle = css => page(`
    document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(css)} }));
    window.dispatchEvent(new Event('resize'));
  `);

  return {
    evaluate, page, pass, until, send,

    /**
     * Opens the menu for a rider who has finished the career, or got as far as
     * `next`, the id of the trail they ride next, which the menu shows behind it.
     * @param {{ name?: string, look?: object, preferences?: object, next?: string | null }} [rider]
     */
    async openMenu({ name = 'Hjulben', look = {}, preferences = {}, next = null } = {}) {
      await load();
      await page(`
        const storage = await import('/js/storage.js'), state = await import('/js/state.js'), { trails, officialTrailEntries, bonusTrailEntries } = await import('/js/trails.js');
        const { VERSION } = await import('/js/version.js');
        storage.createSave(0, {}, trails.length, ${JSON.stringify(name)});
        storage.saveSeenHowTo();
        storage.saveSeenVersion(VERSION);
        storage.savePreferences({ ...state.DEFAULT_PREFERENCES, ghost: 'off', ...${JSON.stringify(preferences)} });
        storage.saveLook(0, trails.length, ${JSON.stringify(look)}, () => true);
        const next = officialTrailEntries.findIndex(entry => entry.id === ${JSON.stringify(next)});
        for (const entry of next < 0 ? [...officialTrailEntries, ...bonusTrailEntries] : officialTrailEntries.slice(0, next)) storage.saveBest(0, state.trailKey(entry), (entry.trail.medals?.silver ?? 60) - 0.37, trails.length);
      `);
      await load();
    },

    /** Opens the trail editor, as the rider of openMenu. */
    async openEditor() {
      await send('Page.navigate', { url: `${base}/editor.html` });
      await until(`document.querySelectorAll('#trail-picker option').length > 1`, 'the editor');
    },

    /**
     * Opens a trail from the menu and rides a run on it, from the first step.
     * @param {string} trail its catalog id
     * @param {{ seed?: number, inputs: number[][] }} run as saved for a replay
     */
    async openRide(trail, { seed = 1, inputs }) {
      await page(`document.getElementById('menu-trails').click();`);
      await page(`document.getElementById('trails-tab-${trail.split(':')[0]}').click();`);
      // The seed is drawn as the trail is loaded (see initializeTrail in js/game.js).
      await page(`
        const { decodeInputs } = await import('/js/replay-codec.js');
        await hjulbenStudio.ride(decodeInputs(${JSON.stringify(inputs)}));
        hjulbenStudio.fixRandom((${seed} + 0.5) / 2 ** 31);
        document.querySelector('[data-trail-id="${trail}"]').click();
        hjulbenStudio.fixRandom(null);
      `);
      await until(`(await import('/js/state.js')).session.state === 'running'`, trail, STEP_MS);
      const ridden = await page(`return (await import('/js/state.js')).session.ride.seed;`);
      if (ridden !== seed) throw new Error(`The ride got the seed ${ridden}, not the run's ${seed}.`);
    },
    /** What the ride has come to: the steps taken, whether it still runs, and what the game is doing. */
    rideNow: () => page(`const { ride, state } = (await import('/js/state.js')).session; return { step: ride.steps, status: ride.status, elapsed: ride.elapsed, state };`),
    /** Rides on to `step`, unfilmed. */
    rideTo: step => evaluate(`hjulbenStudio.rideTo(${step}, ${STEP_MS})`),

    /** Clears the ride's picture of everything over it, but for the apples and the timer with `hud`. */
    showRideOnly: ({ hud = false } = {}) => addStyle(`
      .viewport { position: fixed !important; inset: 0; z-index: 1; border-radius: 0 !important; }
      ${[...OVER_RIDE, ...(hud ? [] : HUD)].join(', ')} { visibility: hidden !important; }
    `),

    /** A PNG of the page as it is now. */
    async picture() {
      const { data } = await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      return Buffer.from(data, 'base64');
    },

    /** The part of the trail the picture shows and where the rider is on it, or null in the menu. */
    view: () => page(`
      const { session } = await import('/js/state.js'), { rideFocus } = await import('/js/ride.js'), { gameViewport } = await import('/js/camera.js');
      if (!session.ride || session.state === 'menu') return null;
      const focus = rideFocus(session.ride), view = hjulbenStudio.camera.view(), { width, height } = gameViewport(innerWidth, innerHeight, devicePixelRatio);
      return { x: view.x, y: view.y, width, height, rider: [focus.x, focus.y] };
    `),

    /**
     * Starts filming. `frame` lets a frame's time pass, `slow` times slower
     * than real, and gives the page as it is then, as a PNG; `sound` gives
     * what was heard meanwhile, as takeSound in studio-page.js does, or null.
     */
    startReel({ fps }) {
      const spans = [];
      return {
        frame: async (slow = 1) => {
          // As many equal ticks as it takes for none to be longer than a step.
          const ms = 1000 / fps / slow, tick = ms / Math.ceil(ms / STEP_MS) + HAIR;
          const [from, to] = await page(`const from = hjulbenStudio.soundTime; await hjulbenStudio.pass(${ms}, ${tick}); return [from, hjulbenStudio.soundTime];`);
          spans.push({ from, to, seconds: 1 / fps });
          return this.picture();
        },
        sound: async () => (spans[0]?.from == null ? null : evaluate(`hjulbenStudio.takeSound(${JSON.stringify(spans)})`)),
      };
    },
    /** Starts a film, encoded as it is made: `frame` as in startReel; `finish` gives the MP4. */
    async startFilm({ fps, bitrate }) {
      await encoder.evaluate(`hjulbenEncoder.start(${JSON.stringify({ width, height, fps, bitrate })})`);
      const reel = this.startReel({ fps });
      let count = 0, adding = Promise.resolve();
      return {
        frame: async (slow = 1) => {
          const url = `${SHOT}${count++}`;
          shots.set(url, await reel.frame(slow));
          // Encoded while the next frame is made.
          await adding;
          adding = encoder.evaluate(`hjulbenEncoder.add(${JSON.stringify(url)})`);
        },
        finish: async () => {
          await adding;
          return Buffer.from(await encoder.evaluate(`hjulbenEncoder.finish(${JSON.stringify(await reel.sound())})`), 'base64');
        },
      };
    },

    async [Symbol.asyncDispose]() {
      await chrome.close();
      server.close();
    },
  };
}
