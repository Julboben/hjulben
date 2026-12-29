// The official and bonus trails, as the deployed site serves them, so the
// server always matches the game build it runs beside.

// A warm instance may outlive a deploy, so the catalog it holds is fetched
// again after this long. It is small; the trail files are only fetched again
// when a run doesn't match (see verifyRun).
const CATALOG_MS = 60_000;

/** @type {((path: string) => Promise<any>) | null} */
let fileLoader = null;
/** @type {{ at: number, catalog: Promise<any[]> } | null} */
let catalogCache = null;
const trailCache = new Map();

/** Swaps where the site's files come from, for tests: `loader` gets a path such as '/trails/catalog.json' and returns its JSON. */
export function useSiteFiles(loader) {
  fileLoader = loader;
  catalogCache = null;
  trailCache.clear();
}

async function load(path, origin) {
  if (fileLoader) return fileLoader(path);
  const res = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

/** The catalog's official and bonus entries: { id, source, file, name, hash }. */
function shippedEntries(origin, fresh = false) {
  if (fresh || !catalogCache || Date.now() - catalogCache.at > CATALOG_MS) {
    const catalog = load('/trails/catalog.json', origin)
      .then(data => (data.trails ?? []).filter(item => ['official', 'bonus'].includes(item.source)));
    catalog.catch(() => { if (catalogCache?.catalog === catalog) catalogCache = null; });
    catalogCache = { at: Date.now(), catalog };
  }
  return catalogCache.catalog;
}

/**
 * A shipped trail by its catalog id, or null when there is none. `fresh`
 * fetches the catalog and the trail again, for a warm instance that may still
 * hold them from before a deploy.
 */
export async function shippedTrail(id, origin, { fresh = false } = {}) {
  if (fresh) trailCache.delete(id);
  if (!trailCache.has(id)) {
    trailCache.set(id, (async () => {
      const entry = (await shippedEntries(origin, fresh)).find(item => item.id === id);
      return entry ? load('/trails/' + entry.file, origin) : null;
    })().catch(error => { trailCache.delete(id); throw error; }));
  }
  return trailCache.get(id);
}

/**
 * The board key ('<id>@<hash>') of every shipped trail as it is now. Runs on
 * an older version of a trail keep their rows, under its old key, but no
 * longer count.
 * @returns {Promise<string[]>}
 */
export async function shippedTrailKeys(origin) {
  return (await shippedEntries(origin)).map(entry => `${entry.id}@${entry.hash}`);
}

/**
 * The board key and name of every shipped trail as it is now, in the
 * catalog's order.
 * @returns {Promise<{ key: string, name: string }[]>}
 */
export async function shippedTrailNames(origin) {
  return (await shippedEntries(origin)).map(entry => ({ key: `${entry.id}@${entry.hash}`, name: entry.name }));
}

/**
 * The catalog ids of the official trails, in career order.
 * @returns {Promise<string[]>}
 */
export async function officialTrailIds(origin) {
  return (await shippedEntries(origin)).filter(entry => entry.source === 'official').map(entry => entry.id);
}
