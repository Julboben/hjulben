// Films saved runs as the game shows them, with its sound: the real game page,
// ridden step by step in headless Chrome, for trailers and clips.
//
//   node scripts/film.mjs .playtest/crashes/cannonball_mirage.json    a crash, from 4 s before it to 4 s after
//   node scripts/film.mjs tests/replays/windfall.json --from 5 --to 12    seconds 5 to 12 of a run
//   node scripts/film.mjs a.json b.json c.json                        several, at the same time
//
// Options:
//   --from S, --to S   the stretch to film, in seconds of the run (default: the whole run, or around its crash)
//   --size WxH         the picture in pixels (default 1920x1080; 1080x1920 for a phone)
//   --zoom N           pixels for each of the page's own (default 2.5); more shows less of the trail, bigger
//   --fps N            frames a second (default 60)
//   --slow N           how many times slower than real it plays (default 1)
//   --music            with the game's music
//   --hud              with the apples and the timer over the picture
//   --rewind           a crashed run ends with the game's rewind to the start line
//   --stills S         instead of a film, a picture every S seconds, to find the moments worth filming
//   --look JSON        what the rider wears, e.g. '{"bike":"scrambler"}'
//   --trail ID         the trail of a run that doesn't say, such as one from the leaderboard
//   --out DIR          where to write the films (default .playtest/films/)
//
// Runs come from scripts/cast-crashes.mjs, tests/replays/, scripts/playtest.mjs
// or the leaderboard. Needs Chrome, at CHROME_PATH or where macOS or Linux
// installs it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { REWIND_SECONDS } from '../js/rewind.js';
import { STEP } from '../js/config.js';
import { openStudio } from './lib/studio.mjs';
import { loadTrailArgument, repoRoot } from './lib/trails.mjs';

const args = process.argv.slice(2);
const option = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const FLAGS = ['--music', '--hud', '--rewind'];
const files = args.filter((arg, index) => !arg.startsWith('--') && !(args[index - 1]?.startsWith('--') && !FLAGS.includes(args[index - 1])));
if (!files.length) {
  console.log('Usage: node scripts/film.mjs <run file>... [--from S] [--to S] [--size WxH] [--zoom N] [--fps N] [--slow N] [--stills S] [--music] [--hud] [--rewind] [--look JSON] [--trail ID] [--out DIR]');
  process.exit(1);
}
const [width, height] = (option('--size') ?? '1920x1080').split('x').map(Number);
const zoom = Number(option('--zoom')) || 2.5, fps = Number(option('--fps')) || 60, slow = Number(option('--slow')) || 1;
const stillEvery = Number(option('--stills')) || 0;
const outDir = (option('--out') ?? repoRoot + '.playtest/films').replace(/\/?$/, '/');
// Around a crash, and the least film it takes to look right after encoding.
const BEFORE = 4, AFTER = 4;
const BITS_PER_PIXEL = 0.12;
// Films made at the same time: each has a Chrome of its own, which keeps a few cores busy.
const JOBS = 3;
async function film(file) {
  const run = JSON.parse(readFileSync(file, 'utf8'));
  const inputs = run.inputs ?? run.stretches.flat();
  const trail = loadTrailArgument(option('--trail') ?? run.trail).id;
  const steps = inputs.reduce((sum, [count]) => sum + count, 0), length = steps * STEP;
  const from = Number(option('--from') ?? (run.crash ? Math.max(0, run.crash.time - BEFORE) : 0));
  const to = Number(option('--to') ?? (run.crash ? run.crash.time + AFTER : length));
  await using studio = await openStudio({ width, height, zoom, custom: trail.startsWith('custom:'), soundSeconds: Math.ceil(to + 30) });
  await studio.openMenu({ look: JSON.parse(option('--look') ?? '{}'), preferences: { volume: 100, music: args.includes('--music') ? 'on' : 'off' } });
  await studio.showRideOnly({ hud: args.includes('--hud') });
  await studio.openRide(trail, { seed: run.seed, inputs });
  await studio.rideTo(Math.round(from / STEP));
  const name = basename(file, '.json') + (width < height ? '-tall' : '');
  if (stillEvery) {
    let time = from;
    for (; time < to; time += stillEvery) {
      await studio.rideTo(Math.round(time / STEP));
      if ((await studio.rideNow()).state === 'won') break;
      writeFileSync(`${outDir}${name}_${time.toFixed(1).padStart(5, '0')}s.png`, await studio.picture());
    }
    console.log(`${(outDir + name).replace(repoRoot, '')}_*.png: ${trail}, a picture every ${stillEvery} s from ${from} to ${time.toFixed(1)} s`);
    return;
  }
  const camera = await studio.startFilm({ fps, bitrate: Math.round(width * height * fps * BITS_PER_PIXEL) });
  for (let frame = 0; frame < Math.round((to - from) * slow * fps); frame++) await camera.frame(slow);
  if (args.includes('--rewind')) {
    await studio.page(`document.getElementById('crash-retry').click();`);
    for (let frame = 0; frame < Math.round((REWIND_SECONDS + 0.8) * fps); frame++) await camera.frame();
  }
  writeFileSync(outDir + name + '.mp4', await camera.finish());
  const { step, status, elapsed } = await studio.rideNow();
  // A cast run's inputs end in its crash, so a film may stop before there is one
  // to compare. The rewind ends in a new ride, which has none.
  const crashDue = status !== 'running' || step >= steps;
  if (run.crash && crashDue && !args.includes('--rewind') && elapsed !== run.crash.elapsed) {
    throw new Error(`${file}: the ride went another way than when it was cast: ${status} at ${elapsed} s rather than crashed at ${run.crash.elapsed} s. Cast it again.`);
  }
  console.log(`${(outDir + name).replace(repoRoot, '')}.mp4: ${trail}, ${from.toFixed(1)}-${to.toFixed(1)} s (${status} at ${elapsed.toFixed(2)} s, step ${step})`);
}

mkdirSync(outDir, { recursive: true });
const queue = [...files];
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
  while (queue.length) await film(queue.shift());
}));
