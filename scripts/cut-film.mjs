// Cuts a trailer: films the shots an edit file lists in the real game, puts
// them together with captions, close-ups, a speaker and the game's own music,
// and writes an MP4.
//
//   node scripts/cut-film.mjs <edit file>
//
// Options:
//   --size WxH    the picture in pixels (default 1920x1080)
//   --fps N       frames a second (default 30)
//   --fresh       film every shot again, after a change to the game
//   --out FILE    where to write the film (default .playtest/films/<edit file>.mp4)
//
// Filmed shots are kept in shots/ beside the film, so changing captions, close-ups,
// sound, speech, music or the order of the shots only takes as long as cutting them.
//
// An edit file is JSON, with all times in seconds:
//
//   music   { trail, volume }: the trail whose tune it plays, by its id
//   shots   what the film shows, one after the other
//
// A shot is a stretch of a run or a screen of the game:
//
//   name    what it is, for whoever edits it
//   for     how long it lasts in the film
//   run     a run file, as for scripts/film.mjs, relative to the edit file, with
//           `trail` if it doesn't say which
//   from    where in the run it starts, or `crash`, the same counted from the crash: -1.5 is before it
//   slow    how many times slower than real it plays
//   look    what the rider wears
//   screen  "game" or "editor" instead of a run, with `before`, statements to
//           run in the page before filming, and `do`, [[at, statements], ...] during it
//   seed    what chance in the page goes by, such as the garage's random looks (default 1)
//   width   how many of the page's own pixels the picture is across (default 768)
//   zoom    how much closer it shows the rider, or [[at, zoom, over], ...] to move closer during the shot
//   on      [x, y]: a spot on the trail to show closer instead of the rider
//   sound   how loud, where 1 is as in the game
//   music   [[at, from], ...]: `at` seconds into the shot, the tune plays on from `from` seconds
//           into it, or stops where that is null. It plays on into the next shots
//   voice   [{ file, at, volume }]: recorded speech, relative to the edit file. It may run on
//           into the next shots, and everything else is quieter while it lasts
//   text    [{ text, style, at, for, y }]: captions, styled as in STYLES in scripts/lib/cutting-page.mjs
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { STEP } from '../js/config.js';
import { chromePath, launchChrome, sleep, startStaticServer } from './lib/chrome.mjs';
import { openStudio } from './lib/studio.mjs';
import { loadTrailArgument, repoRoot } from './lib/trails.mjs';

const args = process.argv.slice(2);
const option = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const [editFile] = args;
if (!editFile || editFile.startsWith('--')) {
  console.log('Usage: node scripts/cut-film.mjs <edit file> [--size WxH] [--fps N] [--fresh] [--out FILE]');
  process.exit(1);
}
const [width, height] = (option('--size') ?? '1920x1080').split('x').map(Number);
const fps = Number(option('--fps')) || 30;
const outFile = resolve(option('--out') ?? `${repoRoot}.playtest/films/${basename(editFile, '.json')}.mp4`);
const SHOTS = dirname(outFile) + '/shots/';
const RIDE_WIDTH = 768;
// Shots filmed at the same time: each has a Chrome of its own, which keeps a few cores busy.
const JOBS = 3;
const SETTLE_MS = 700;

const edit = JSON.parse(readFileSync(editFile, 'utf8'));

/** What a shot is filmed from, without what is only done to it in the cut. */
function filming({ run, trail, from, crash, slow = 1, look = {}, screen = null, before = [], do: doing = [], seed = 1, width: across = RIDE_WIDTH }, frames) {
  const ride = run && JSON.parse(readFileSync(resolve(dirname(editFile), run), 'utf8'));
  return {
    frames, slow, look, screen, before, doing, seed, across, width, height, fps,
    ride: ride && {
      trail: loadTrailArgument(trail ?? ride.trail).id, seed: ride.seed, inputs: ride.inputs ?? ride.stretches.flat(),
      from: crash === undefined ? from ?? 0 : ride.crash.time + crash,
    },
  };
}

/** Films a shot into `dir`: its frames, what each shows of the trail, and its sound. */
async function shoot(shot, dir) {
  const { frames, slow, look, screen, before, doing, seed, across, ride } = shot;
  await using studio = await openStudio({ width, height, zoom: width / across, seed, custom: Boolean(ride?.trail.startsWith('custom:')), soundSeconds: Math.ceil((ride?.from ?? 0) + frames / fps + 30) });
  await studio.openMenu({ look, preferences: { volume: 100, music: 'off' } });
  if (ride) {
    await studio.showRideOnly();
    await studio.openRide(ride.trail, ride);
    await studio.rideTo(Math.round(ride.from / STEP));
  } else {
    if (screen === 'editor') await studio.openEditor();
    for (const statements of before) {
      await studio.page(statements);
      // Pictures and workers take the browser's time, not the page's.
      await studio.pass(SETTLE_MS);
      await sleep(SETTLE_MS);
    }
  }
  const reel = studio.startReel({ fps }), views = [], waiting = [...doing];
  for (let frame = 0; frame < frames; frame++) {
    while (waiting.length && waiting[0][0] <= frame / fps) await studio.page(waiting.shift()[1]);
    writeFileSync(dir + frame, await reel.frame(slow));
    views.push(ride ? await studio.view() : null);
  }
  const sound = await reel.sound();
  if (sound) writeFileSync(dir + 'sound', Buffer.from(sound, 'base64'));
  writeFileSync(dir + 'shot.json', JSON.stringify({ views, hasSound: Boolean(sound) }));
}

let laid = 0;
const shots = edit.shots.map(shot => {
  // Counted from the start of the film, so shots of half a frame don't add up to a film behind its music.
  const first = Math.round(laid * fps);
  laid += shot.for;
  const film = filming(shot, Math.round(laid * fps) - first);
  return { ...shot, film, key: createHash('sha256').update(JSON.stringify(film)).digest('hex').slice(0, 16) };
});
const toShoot = [...new Map(shots.map(shot => [shot.key, shot])).values()].filter(({ key }) => args.includes('--fresh') || !existsSync(SHOTS + key));
let done = 0;
await Promise.all(Array.from({ length: Math.min(JOBS, toShoot.length) }, async () => {
  while (toShoot.length) {
    const { key, film } = toShoot.shift();
    // Filmed under another name, so one that was interrupted isn't taken for a whole one.
    const dir = `${SHOTS}${key}.part/`;
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    await shoot(film, dir);
    rmSync(SHOTS + key, { recursive: true, force: true });
    renameSync(dir, SHOTS + key);
    console.log(`Shot ${++done} filmed (${film.ride?.trail ?? film.screen}), ${toShoot.length} waiting.`);
  }
}));

const PAGE = '/__cut__.html', SHOT = '/__shots__/', VOICE = '/__voices__/';
const voices = shots.flatMap(({ voice = [] }) => voice.map(({ file }) => resolve(dirname(editFile), file)));
const server = await startStaticServer({
  handle(pathname, response) {
    if (pathname === PAGE) {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/tokens.css"><link rel="stylesheet" href="/css/icons.css"><script type="module" src="/scripts/lib/cutting-page.mjs"></script>');
    } else if (pathname.startsWith(SHOT)) {
      response.writeHead(200, { 'Cache-Control': 'no-store' });
      response.end(readFileSync(SHOTS + pathname.slice(SHOT.length)));
    } else if (pathname.startsWith(VOICE)) {
      response.writeHead(200, { 'Cache-Control': 'no-store' });
      response.end(readFileSync(voices[Number(pathname.slice(VOICE.length))]));
    } else return false;
    return true;
  },
});
const chrome = await launchChrome(chromePath);
try {
  const { session, evaluate } = await chrome.openTab();
  await chrome.send('Page.navigate', { url: `http://localhost:${server.address().port}${PAGE}` }, session);
  for (let i = 0; !await evaluate('typeof hjulbenCut === "function"').catch(() => false); i++) {
    if (i > 100) throw new Error('The cutting room did not load.');
    await sleep(50);
  }
  let start = 0, spoken = 0;
  const laidOut = shots.map(({ key, film, zoom, on, sound, voice = [], text }) => {
    const shot = { url: `${SHOT}${key}/`, start, frames: film.frames, fps, zoom, on, sound, voice: voice.map(line => ({ ...line, url: VOICE + spoken++ })), text, ...JSON.parse(readFileSync(`${SHOTS}${key}/shot.json`, 'utf8')) };
    start += film.frames / fps;
    return shot;
  });
  mkdirSync(dirname(outFile), { recursive: true });
  // Each change in the music lasts until the next, or the end of the film.
  const changes = laidOut.flatMap((shot, index) => (shots[index].music ?? []).map(([at, from]) => ({ at: shot.start + at, from })));
  const cues = changes.map((change, index) => ({ ...change, to: changes[index + 1]?.at ?? start })).filter(({ from }) => from !== null);
  const music = cues.length && { ...edit.music, trail: loadTrailArgument(edit.music.trail).trail, cues };
  writeFileSync(outFile, Buffer.from(await evaluate(`hjulbenCut(${JSON.stringify({ width, height, fps, shots: laidOut, music })})`), 'base64'));
  console.log(`${outFile.replace(repoRoot, '')}: ${shots.length} shots, ${start.toFixed(1)} s`);
} finally {
  await chrome.close();
  server.close();
}
