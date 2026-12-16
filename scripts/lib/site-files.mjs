// The files the live site serves, for the deploy (scripts/build-site.mjs) and
// the console test. The service worker's precache list is written from the
// same files, so it can't name one the site lacks, and the docs, scripts and
// tests beside them stay off the web.
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { repoRoot } from './trails.mjs';

// Everything the two pages can request, besides the trail files and their
// thumbnails (listed in the catalog) and the service worker itself.
const included = /\.(js|css|html|webmanifest)$|^icons\/.*\.(svg|png)$|^fonts\/.*\.woff2$/;
// Top-level folders and files that are never served to players.
const skipTop = new Set(['sw.js', 'scripts', 'trails', 'tests', 'node_modules', 'dist', 'coverage', 'netlify']);
// Served but never requested by the pages, so left out of the precache. The
// social preview is the picture a shared link to the game shows.
const SITE_ONLY = ['sw.js', '_headers', 'robots.txt', 'social-preview.png'];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    const path = relative(repoRoot, full).replaceAll('\\', '/');
    if (dir === repoRoot && skipTop.has(entry.name)) continue;
    if (entry.isDirectory()) walk(full, out);
    else if (included.test(path)) out.push(path);
  }
  return out;
}

// Plain string order, identical on every machine, so the cache name is too.
const byPath = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The pages' own files, relative to the repo root, in a stable order. */
function pageFiles() {
  return walk(repoRoot).sort(byPath);
}

/** Every file a release of the game loads: the pages' files, and the shipped trails, their thumbnails and catalog. */
function precacheFiles() {
  const catalog = JSON.parse(readFileSync(join(repoRoot, 'trails/catalog.json'), 'utf8'));
  const trails = catalog.trails.flatMap(entry => [entry.file, entry.thumbnail].filter(Boolean).map(file => `trails/${file}`));
  return [...pageFiles(), 'trails/catalog.json', ...trails];
}

/**
 * sw.js with its cache name and precache list filled in. The name is a hash of
 * the list, every file on it and sw.js itself, so each release that changes
 * any of them gets a cache of its own.
 */
function filledServiceWorker(files) {
  const source = readFileSync(join(repoRoot, 'sw.js'), 'utf8');
  const hash = createHash('sha256').update(files.join('\n')).update(source);
  for (const file of files) hash.update('\n').update(readFileSync(join(repoRoot, file)));
  const core = ['./', ...files.map(file => `./${file}`)].map(file => `  '${file}',\n`).join('');
  const filled = {
    "const CACHE = 'hjulben-dev';": `const CACHE = 'hjulben-${hash.digest('hex').slice(0, 8)}';`,
    'const CORE = [];': `const CORE = [\n${core}];`,
  };
  return Object.entries(filled).reduce((text, [empty, full]) => {
    if (!text.includes(empty)) throw new Error(`sw.js: could not find "${empty}" to fill in.`);
    return text.replace(empty, full);
  }, source);
}

/**
 * Writes every file the site serves into `out`, replacing whatever was there:
 * those the game loads, the service worker that precaches them, and the host's
 * files. Returns how many files it holds.
 */
export function buildSite(out) {
  rmSync(out, { recursive: true, force: true });
  const precached = precacheFiles();
  const files = [...precached, ...SITE_ONLY];
  for (const file of files) cpSync(join(repoRoot, file), join(out, file));
  writeFileSync(join(out, 'sw.js'), filledServiceWorker(precached));
  return files.length;
}
