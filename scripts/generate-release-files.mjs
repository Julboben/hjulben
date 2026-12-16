// Writes js/version.js from package.json, so the menu shows the right version,
// and js/changelog.js from CHANGELOG.md for the What's new screen.
//
//   node scripts/generate-release-files.mjs          rewrite them if needed
//   node scripts/generate-release-files.mjs --check  fail if one is out of date (CI)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readChangelog, plainText } from './lib/changelog.mjs';

const check = process.argv.includes('--check');
const root = join(import.meta.dirname, '..');

/** Writes a generated module, or fails in --check mode when it is stale. */
function generate(file, source, content, summary) {
  const path = join(root, file);
  let current = '';
  try { current = readFileSync(path, 'utf8').replaceAll('\r\n', '\n'); } catch {}
  if (current === content) return;
  if (check) {
    console.error(`${file}: out of date with ${source}. Run \`npm run release:files\` and commit the result.`);
    process.exit(1);
  }
  writeFileSync(path, content);
  console.log(`${file}: ${summary}`);
}

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
generate('js/version.js', 'package.json',
  `// Generated from package.json by scripts/generate-release-files.mjs; do not edit.\nexport const VERSION = ${JSON.stringify(version)};\n`,
  `updated to ${version}`);

// The What's new screen reads the release notes from a module, so they are
// precached with the rest of the game and work offline.
const changelog = readChangelog();
if (changelog.errors.length) {
  console.error(changelog.errors.join('\n'));
  process.exit(1);
}
const releases = changelog.releases.map(release => ({
  ...release,
  changes: release.changes.map(change => ({ ...change, text: plainText(change.text) }))
}));
generate('js/changelog.js', 'CHANGELOG.md', [
  '// Generated from CHANGELOG.md by scripts/generate-release-files.mjs; do not edit.',
  "/** @type {{ version: string, date: string, changes: { type: 'new' | 'improved' | 'fixed', text: string }[] }[]} */",
  `export const RELEASES = ${JSON.stringify(releases, null, 2)};`,
  '',
].join('\n'), `updated, ${releases.length} releases`);
