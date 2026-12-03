// The official and bonus trails' thumbnails, drawn ahead by the game's own
// renderer in headless Chrome, so the Trails screen shows images instead of
// drawing every trail the first time it opens, which costs up to a quarter
// of a second a trail. Custom trails are still drawn in the game.
//
// An image is named by a hash of its pixels, so it keeps its name, and
// browsers their copy, until what it shows changes.
// trails/thumbnails/drawn.json records the hash of the trail file each image
// was drawn from: scripts/generate-trail-catalog.mjs --check fails when a
// trail has changed since, until the script draws them again.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromePath, launchChrome, sleep, startStaticServer } from './chrome.mjs';
import { repoRoot } from './trails.mjs';

/** Where the images go, inside trails/. */
export const THUMBNAIL_FOLDER = 'thumbnails';
const RECORD = join(repoRoot, 'trails', THUMBNAIL_FOLDER, 'drawn.json');

/** A hash of a trail's file, relative to trails/, whatever its line endings. */
export const trailFileHash = file =>
  createHash('sha256').update(readFileSync(join(repoRoot, 'trails', file), 'utf8').replaceAll('\r\n', '\n')).digest('hex');

/**
 * What the images were drawn from: each trail's image (relative to trails/)
 * and the hash of the file it was drawn from, by catalog id.
 * @returns {{ trails: Record<string, { file: string, from: string }> }}
 */
export function readDrawn() {
  return existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, 'utf8')) : { trails: {} };
}

export function writeDrawn(drawn) {
  writeFileSync(RECORD, `${JSON.stringify(drawn, null, 2)}\n`);
}

const PAGE = '/__thumbnails__.html';
// Lossless WebP: the same pixels as the game draws, in half the bytes of a
// PNG. Named by the pixels rather than the file, which another version of
// Chrome may encode differently.
const PAGE_SOURCE = `<!doctype html><meta charset="utf-8"><script type="module">
import { drawTrailPreview } from '/js/scene-preview.js';
window.hjulbenThumbnail = async trail => {
  const canvas = document.createElement('canvas');
  drawTrailPreview(canvas, trail);
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', pixels));
  return { url: canvas.toDataURL('image/webp', 1), digest: [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('') };
};
</script>`;

/**
 * Draws each `{ id, trail }` as the Trails screen shows it, into an image
 * named by its catalog id (`official:the-orchard`) and its pixels. Returns
 * each image's file, relative to trails/, by id; null without Chrome.
 * @returns {Promise<Map<string, string> | null>}
 */
export async function drawThumbnails(jobs) {
  if (!chromePath) return null;
  await using server = await startStaticServer({
    handle(pathname, response) {
      if (pathname !== PAGE) return false;
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(PAGE_SOURCE);
      return true;
    },
  });
  await using chrome = await launchChrome(chromePath);
  const { session, evaluate } = await chrome.openTab();
  await chrome.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}${PAGE}` }, session);
  let ready = false;
  for (let i = 0; i < 100 && !ready; i++) {
    await sleep(100);
    ready = await evaluate('typeof window.hjulbenThumbnail === "function"').catch(() => false);
  }
  if (!ready) throw new Error('the thumbnail page did not load');
  const files = new Map();
  for (const { id, trail } of jobs) {
    const { url, digest } = await evaluate(`hjulbenThumbnail(${JSON.stringify(trail)})`);
    const file = `${THUMBNAIL_FOLDER}/${id.replace(':', '/')}-${digest.slice(0, 8)}.webp`;
    const path = join(repoRoot, 'trails', file);
    // The same pixels are kept as they are, even if encoded differently now.
    if (!existsSync(path)) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
    files.set(id, file);
  }
  return files;
}
