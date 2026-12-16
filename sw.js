// Service worker. Everything the game loads (CORE: its code, its trails and
// their thumbnails) is served from the cache this worker filled when it
// installed: CACHE changes with their content, so every release installs a
// fresh copy of all of them and a page never mixes files from two releases,
// such as a new trail with code that doesn't know its materials. A new worker
// takes over the open pages as soon as it has installed (skipWaiting + claim).
// A page already running then asks for a reload it can't skip (see
// update-prompt.js): files it loads after that come from the new release, so
// it can't safely keep running the old one.
//
// CACHE and CORE are filled in when the site is built (scripts/build-site.mjs),
// so the repo holds no list to keep up to date. Served from the repo itself,
// as by the dev server, CORE is empty and every file comes network-first: an
// edit shows on the next reload.
const CACHE = 'hjulben-dev';
const CORE = [];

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
  if (CORE_PATHS.has(url.pathname)) {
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
