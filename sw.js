// Service worker. Everything the game loads (CORE: its code, its trails and
// their thumbnails) is served from the cache this worker filled when it
// installed: CACHE changes with their content, so every release installs a
// fresh copy of all of them and a page never mixes files from two releases,
// such as a new trail with code that doesn't know its materials. A new worker
// takes over the open pages as soon as it has installed (skipWaiting + claim).
// A page already running then asks for a reload it can't skip (see
// update-prompt.js): files it loads after that come from the new release, so
// it can't safely keep running the old one.
const CACHE = 'hjulben-2bc56885';
const CORE = [
  './',
  './css/dev-dot.css',
  './css/editor.css',
  './css/game.css',
  './css/icons.css',
  './css/loader.css',
  './css/tokens.css',
  './editor.html',
  './fonts/Jersey10-Regular.woff2',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/icon-maskable.svg',
  './icons/icon.svg',
  './index.html',
  './js/account.js',
  './js/achievements.js',
  './js/alpine-props.js',
  './js/apple.js',
  './js/audio.js',
  './js/beach-props.js',
  './js/bike-lamps.js',
  './js/bird-props.js',
  './js/camera.js',
  './js/cat-props.js',
  './js/cave-light-props.js',
  './js/cave-props.js',
  './js/cell-sheet.js',
  './js/challenge-link.js',
  './js/changelog.js',
  './js/city-props.js',
  './js/clouds.js',
  './js/coast-props.js',
  './js/config.js',
  './js/corgi-props.js',
  './js/cosmetics.js',
  './js/countryside-props.js',
  './js/debug-hud.js',
  './js/desert-props.js',
  './js/det-math.js',
  './js/dev-dot.js',
  './js/dev-server.js',
  './js/drawing.js',
  './js/dry-props.js',
  './js/dungeon-props.js',
  './js/easter-eggs.js',
  './js/editor/arrange.js',
  './js/editor/autosave.js',
  './js/editor/blocks.js',
  './js/editor/clipboard.js',
  './js/editor/describe-step.js',
  './js/editor/dom.js',
  './js/editor/draft-store.js',
  './js/editor/drafts.js',
  './js/editor/groups.js',
  './js/editor/history.js',
  './js/editor/hit-test.js',
  './js/editor/input.js',
  './js/editor/inspector.js',
  './js/editor/keys.js',
  './js/editor/locks.js',
  './js/editor/magnet.js',
  './js/editor/main.js',
  './js/editor/menu.js',
  './js/editor/minimap.js',
  './js/editor/objects.js',
  './js/editor/picker.js',
  './js/editor/playtest.js',
  './js/editor/preview.js',
  './js/editor/quick-pick.js',
  './js/editor/render.js',
  './js/editor/rotate.js',
  './js/editor/scale.js',
  './js/editor/segmented.js',
  './js/editor/selection.js',
  './js/editor/snap.js',
  './js/editor/state.js',
  './js/editor/status.js',
  './js/editor/thumbnails.js',
  './js/editor/toolbar.js',
  './js/editor/tools.js',
  './js/editor/trails.js',
  './js/editor/view.js',
  './js/editor/water.js',
  './js/editor/windsock.js',
  './js/editor/zoom-menu.js',
  './js/effects.js',
  './js/event-props.js',
  './js/farm-animal-props.js',
  './js/finish.js',
  './js/fire.js',
  './js/fireworks.js',
  './js/flock-props.js',
  './js/forest-props.js',
  './js/fps-meter.js',
  './js/game.js',
  './js/garage-backdrop.js',
  './js/glass.js',
  './js/graffiti-props.js',
  './js/haptics.js',
  './js/holidays.js',
  './js/input.js',
  './js/interactions.js',
  './js/lake-props.js',
  './js/light-field.js',
  './js/lighting.js',
  './js/local-store.js',
  './js/main.js',
  './js/materials.js',
  './js/mine-props.js',
  './js/mountain-props.js',
  './js/music.js',
  './js/nisse.js',
  './js/notifications.js',
  './js/online-leaderboard.js',
  './js/physics-debug.js',
  './js/physics.js',
  './js/player-shape.js',
  './js/prison-props.js',
  './js/rabbit-props.js',
  './js/ragdoll.js',
  './js/render.js',
  './js/replay-codec.js',
  './js/rewind.js',
  './js/ride.js',
  './js/rider-flex.js',
  './js/rider-hair.js',
  './js/rider-name.js',
  './js/scene-preview.js',
  './js/share-story.js',
  './js/shore-plants.js',
  './js/spider-props.js',
  './js/spike.js',
  './js/state.js',
  './js/storage.js',
  './js/street-props.js',
  './js/terrain-geometry.js',
  './js/terrain-render.js',
  './js/terrain-runtime.js',
  './js/terrain-worker.js',
  './js/terrain.js',
  './js/text-store.js',
  './js/theme.js',
  './js/time-of-day.js',
  './js/trail-hash.js',
  './js/trail-link.js',
  './js/trail-preview.js',
  './js/trail-schema.js',
  './js/trails.js',
  './js/types.js',
  './js/ui/customizer.js',
  './js/ui/flourish.js',
  './js/ui/gamepad-diagram.js',
  './js/ui/key-text.js',
  './js/ui/medal-art.js',
  './js/ui/medal-seal.js',
  './js/ui/medals.js',
  './js/ui/menu-scene.js',
  './js/ui/menu.js',
  './js/ui/overlay.js',
  './js/ui/pad-names.js',
  './js/ui/share-run.js',
  './js/ui/turn-upright.js',
  './js/unlocks.js',
  './js/update-prompt.js',
  './js/vehicle-physics.js',
  './js/version.js',
  './js/water-props.js',
  './js/water.js',
  './js/weather-fall.js',
  './js/weather.js',
  './js/woods-props.js',
  './js/wreck.js',
  './manifest.webmanifest',
  './trails/catalog.json',
  './trails/official/01-the-orchard.json',
  './trails/thumbnails/official/the-orchard-35ce4f1e.webp',
  './trails/official/02-apple-valley.json',
  './trails/thumbnails/official/apple-valley-afa13e1e.webp',
  './trails/official/03-windfall.json',
  './trails/thumbnails/official/windfall-458c3c35.webp',
  './trails/official/04-hay-lane.json',
  './trails/thumbnails/official/hay-lane-0c9361c5.webp',
  './trails/official/05-windmill-hills.json',
  './trails/thumbnails/official/windmill-hills-e1e0d0d5.webp',
  './trails/official/06-sky-ladder.json',
  './trails/thumbnails/official/sky-ladder-465d5ce0.webp',
  './trails/official/07-windmill-hill.json',
  './trails/thumbnails/official/windmill-hill-22e4661a.webp',
  './trails/official/08-floating-fields.json',
  './trails/thumbnails/official/floating-fields-6bf06a82.webp',
  './trails/official/09-high-orchard.json',
  './trails/thumbnails/official/high-orchard-3ec555bd.webp',
  './trails/official/10-splinter-ridge.json',
  './trails/thumbnails/official/splinter-ridge-b730a643.webp',
  './trails/official/11-kickback.json',
  './trails/thumbnails/official/kickback-15f69029.webp',
  './trails/official/12-stoppie-slope.json',
  './trails/thumbnails/official/stoppie-slope-edc9c2d6.webp',
  './trails/official/13-stump-drops.json',
  './trails/thumbnails/official/stump-drops-22e945ca.webp',
  './trails/official/14-switchback.json',
  './trails/thumbnails/official/switchback-c0487067.webp',
  './trails/official/15-wildwood.json',
  './trails/thumbnails/official/wildwood-ecc771cd.webp',
  './trails/official/16-dune-sea.json',
  './trails/thumbnails/official/dune-sea-1659dc2f.webp',
  './trails/official/17-kicker-canyon.json',
  './trails/thumbnails/official/kicker-canyon-6c536658.webp',
  './trails/official/18-the-sandpits.json',
  './trails/thumbnails/official/the-sandpits-02b1fe22.webp',
  './trails/official/19-hoodoo-crossing.json',
  './trails/thumbnails/official/hoodoo-crossing-a3bcb680.webp',
  './trails/official/20-mirage.json',
  './trails/thumbnails/official/mirage-3b29fc6f.webp',
  './trails/official/21-wet-feet.json',
  './trails/thumbnails/official/wet-feet-04aae6ac.webp',
  './trails/official/22-deep-end.json',
  './trails/thumbnails/official/deep-end-864683cb.webp',
  './trails/official/23-jetty-jump.json',
  './trails/thumbnails/official/jetty-jump-1d79b992.webp',
  './trails/official/24-boomerang.json',
  './trails/thumbnails/official/boomerang-43039b3c.webp',
  './trails/official/25-out-and-back.json',
  './trails/thumbnails/official/out-and-back-0e3e7e34.webp',
  './trails/official/26-low-bridge.json',
  './trails/thumbnails/official/low-bridge-034917c3.webp',
  './trails/official/27-lantern-mine.json',
  './trails/thumbnails/official/lantern-mine-ddd23da8.webp',
  './trails/official/28-sinkhole.json',
  './trails/thumbnails/official/sinkhole-f6672175.webp',
  './trails/official/29-the-shaft.json',
  './trails/thumbnails/official/the-shaft-1ba8e26c.webp',
  './trails/official/30-the-ring.json',
  './trails/thumbnails/official/the-ring-27ea636e.webp',
  './trails/official/31-underground-spirals.json',
  './trails/thumbnails/official/underground-spirals-c0076511.webp',
  './trails/official/32-kerbside.json',
  './trails/thumbnails/official/kerbside-ff9d1ec4.webp',
  './trails/official/33-killer-street.json',
  './trails/thumbnails/official/killer-street-32cff853.webp',
  './trails/official/34-spin-cycle.json',
  './trails/thumbnails/official/spin-cycle-928691f6.webp',
  './trails/official/35-night-shift.json',
  './trails/thumbnails/official/night-shift-371e2d15.webp',
  './trails/official/36-brake-point.json',
  './trails/thumbnails/official/brake-point-a5936882.webp',
  './trails/official/37-rooftops.json',
  './trails/thumbnails/official/rooftops-a3fd0a8a.webp',
  './trails/official/38-copenhagen-rooftops.json',
  './trails/thumbnails/official/copenhagen-rooftops-f82eae36.webp',
  './trails/official/39-sandcastle.json',
  './trails/thumbnails/official/sandcastle-a34940f1.webp',
  './trails/official/40-long-way-up.json',
  './trails/thumbnails/official/long-way-up-8f33d851.webp',
  './trails/official/41-whiteout.json',
  './trails/thumbnails/official/whiteout-7914b318.webp',
  './trails/official/42-big-air.json',
  './trails/thumbnails/official/big-air-50dd5ed9.webp',
  './trails/official/43-thunderhead.json',
  './trails/thumbnails/official/thunderhead-1bc33c3c.webp',
  './trails/official/44-elastic-summit.json',
  './trails/thumbnails/official/elastic-summit-2ad11ed7.webp',
  './trails/official/49-high-hopes.json',
  './trails/thumbnails/official/high-hopes-3b283fa6.webp',
  './trails/bonus/01-the-bonny-tyler.json',
  './trails/thumbnails/bonus/the-bonny-tyler-64cc0802.webp',
  './trails/bonus/02-the-mining-cave.json',
  './trails/thumbnails/bonus/the-mining-cave-7f8326e5.webp',
  './trails/bonus/03-proving-ground-i.json',
  './trails/thumbnails/bonus/proving-ground-i-e8e720d5.webp',
  './trails/bonus/04-world-1-1.json',
  './trails/thumbnails/bonus/world-1-1-156a364b.webp',
];

// The dev server (npm run dev) stays network-first for everything, so an edit
// shows on the next reload without regenerating the cache name.
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);
const CORE_PATHS = new Set(CORE.map(file => new URL(file, self.location.href).pathname));
// Past the browser's HTTP cache, so a release is precached as deployed.
const fresh = file => new Request(file, { cache: 'reload' });

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // All or nothing: with a file missing, the game would fetch it later from
    // whichever release is live by then. A failed install leaves the old
    // release running whole, and the browser tries again at its next check.
    const results = await Promise.allSettled(CORE.map(file => cache.add(fresh(file))));
    const failed = CORE.filter((_, index) => results[index].status === 'rejected');
    if (failed.length) {
      await caches.delete(CACHE);
      throw new Error('[sw] could not precache: ' + failed.join(', '));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (!LOCAL && CORE_PATHS.has(url.pathname)) {
    event.respondWith(cacheFirst(event));
    return;
  }
  event.respondWith(networkFirst(event));
});

async function cacheFirst(event) {
  const cache = await caches.open(CACHE);
  // Only a cache cleared by hand lacks a file.
  return await cache.match(event.request, { ignoreSearch: true }) ?? fetch(event.request);
}

// How long a network-first request may wait for the network: the short wait
// before a cached copy is used instead, and the hard limit when there is no
// cached copy, so a stalled connection fails the request instead of hanging it.
const SLOW_MS = 3000;
const GIVE_UP_MS = 15000;

async function networkFirst(event) {
  const cache = await caches.open(CACHE);
  try {
    // A slow network should not hold up the page, but giving up after the
    // short timeout would break a first load with nothing cached. So the
    // cached copy is used when there is one, and otherwise the fetch keeps
    // going, up to the hard limit.
    const network = fetch(event.request);
    // A fetch given up on may still fail later; that is nobody's business then.
    network.catch(() => {});
    const timeout = new Promise((resolve) => setTimeout(resolve, SLOW_MS, null));
    const response = await Promise.race([network, timeout]);
    if (response) {
      // waitUntil keeps the worker alive until the copy is stored.
      if (response.ok) event.waitUntil(cache.put(event.request, response.clone()));
      return response;
    }
    // Slow network: use the cached copy if there is one, else keep waiting.
    const cached = await cache.match(event.request, { ignoreSearch: true });
    if (cached) {
      // Keep the late response for next time, and ignore it if it fails.
      event.waitUntil(
        network
          .then((late) => late.ok && cache.put(event.request, late.clone()))
          .catch(() => {}),
      );
      return cached;
    }
    const giveUp = new Promise((_, reject) =>
      setTimeout(reject, GIVE_UP_MS - SLOW_MS, new Error('[sw] network timeout: ' + event.request.url)),
    );
    const late = await Promise.race([network, giveUp]);
    if (late.ok) event.waitUntil(cache.put(event.request, late.clone()));
    return late;
  } catch (error) {
    const cached = await cache.match(event.request, { ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}
