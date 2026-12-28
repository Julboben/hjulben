// Tests the filming tools: a small casting finds a crash, and the film of it
// shows that very crash, as film.mjs compares the two to the last step, and
// it can be cut into a trailer.
// Needs Chrome to film; without it only the casting is checked.
//
//   node scripts/test-film.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STEP } from '../js/config.js';
import { chromePath } from './lib/chrome.mjs';
import { repoRoot } from './lib/trails.mjs';

const dir = mkdtempSync(join(tmpdir(), 'hjulben-film-')) + '/';
const run = (script, ...args) => execFileSync(process.execPath, [`scripts/${script}.mjs`, ...args], { cwd: repoRoot, encoding: 'utf8' });

/** The types of the boxes in `data`, which must fill it exactly. */
function boxes(data) {
  const types = [];
  let at = 0;
  for (; at < data.length; at += data.readUInt32BE(at)) types.push(data.toString('latin1', at + 4, at + 8));
  assert.equal(at, data.length, 'the boxes fill the file exactly');
  return types;
}

try {
  run('cast-crashes', 'jetty-jump', '--tries', '40', '--out', dir);
  const [file] = readdirSync(dir).filter(name => name.endsWith('.json'));
  assert.ok(file, 'forty clumsy riders give at least one crash worth watching');
  const crash = JSON.parse(readFileSync(dir + file, 'utf8'));
  assert.equal(crash.trail, 'official:jetty-jump');
  assert.ok(crash.crash.elapsed > 0 && crash.inputs.length > 1);

  if (!chromePath) console.log('Filming skipped: Chrome not found (set CHROME_PATH).');
  else {
    const said = run('film', dir + file, '--out', dir, '--size', '320x180', '--zoom', '0.5', '--fps', '15', '--music',
      '--from', String(crash.crash.time - 0.5), '--to', String(crash.crash.time + 0.5));
    assert.match(said, /crashed at/);
    const film = readFileSync(dir + file.replace('.json', '.mp4'));
    assert.deepEqual(boxes(film), ['ftyp', 'moov', 'mdat'], 'the index comes before the pictures');
    assert.equal(film.includes('mp4a'), process.platform !== 'linux', 'a film has sound wherever Chrome can encode it');

    // Second 1 to 2 ends before the crash, and at 25 frames a second no frame is a whole number of steps.
    const early = run('film', dir + file, '--out', dir, '--size', '320x180', '--zoom', '0.5', '--fps', '25', '--from', '1', '--to', '2');
    const [, reached] = early.match(/running at .*step (\d+)/);
    assert.ok(Math.abs(Number(reached) - 2 / STEP) <= 1, `a second of film is a second of the ride, which ended at step ${reached}`);

    const stills = () => readdirSync(dir).filter(name => name.endsWith('.png')).length;
    run('film', dir + file, '--out', dir, '--size', '320x180', '--zoom', '0.5', '--stills', '0.5', '--from', '1', '--to', '2');
    assert.equal(stills(), 2, '--stills takes a picture every so often');
    run('film', 'tests/replays/jetty-jump.json', '--out', dir, '--size', '320x180', '--zoom', '0.5', '--stills', '1000', '--from', '1000', '--to', '1001');
    assert.equal(stills(), 2, 'a ride has nothing to show after its finish');

    // A tenth of a second of silence, for a speaker.
    const wav = Buffer.alloc(44 + 1600);
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + 1600, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28);
    wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(1600, 40);
    writeFileSync(dir + 'line.wav', wav);
    writeFileSync(dir + 'edit.json', JSON.stringify({
      music: { trail: 'official:jetty-jump' },
      shots: [
        { run: file, crash: -0.4, for: 0.6, music: [[0, 16], [0.4, null]], zoom: [[0, 1], [0.2, 2, 0.2]], text: [{ text: 'TRY 1', style: 'count' }], voice: [{ file: 'line.wav', at: 0.1 }] },
        { run: file, crash: 0, for: 0.2, zoom: 2, on: [crash.crash.x, crash.crash.y] },
        { screen: 'game', for: 0.2, text: [{ text: 'HJULBEN', style: 'title' }] },
      ],
    }));
    const cut = () => run('cut-film', dir + 'edit.json', '--size', '320x180', '--fps', '10', '--out', dir + 'cut.mp4');
    assert.match(cut(), /filmed[^]*3 shots, 1\.0 s/);
    assert.deepEqual(boxes(readFileSync(dir + 'cut.mp4')), ['ftyp', 'moov', 'mdat']);
    assert.doesNotMatch(cut(), /filmed/, 'shots filmed before are used again');
  }
  console.log('Film tests passed.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
