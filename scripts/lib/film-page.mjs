// Films a run in the browser for scripts/render-trail.mjs: the game's own
// picture of every moment with the controls held under it, as an MP4 and as
// one sheet of stills for whoever can look at images but not play a video.
import { STEP } from '../../js/config.js';
import { drawScene } from '../../js/scene-preview.js';
import { writeMp4 } from './mp4.mjs';

const CONTROLS = { height: 64, font: 'ui-monospace, Menlo, monospace', labelWidth: 112 };
// How long TURN stays lit: turning takes a single step, too short to see.
const TURN_SHOWN = Math.round(0.25 / STEP);
const STILLS = { count: 12, columns: 3, width: 600, gap: 6 };
// The encoder is fed this many frames ahead, so a long film doesn't fill the memory.
const QUEUE = 8;
const H264 = 'avc1.640028';

/**
 * @param {{ trail: any, rideAt: (step: number) => any, inputs: any[],
 *   frames: { step: number, x: number, y: number }[], view: { width: number, height: number },
 *   size: { width: number, height: number }, scale: number, fps: number }} job
 *   `frames` is the film, one entry per frame: the moment of the run and the top left of
 *   what it shows, `view` world units drawn `size` pixels big
 * @returns {Promise<{ video: string, stills: string }>} an MP4 and a PNG, base64
 */
export async function filmRun({ trail, rideAt, inputs, frames, view, size, scale, fps }) {
  const canvas = new OffscreenCanvas(size.width, size.height + CONTROLS.height);
  const ctx = canvas.getContext('2d');
  const scene = document.createElement('canvas');
  // The film rests on its last moment, which needs only one still.
  const end = frames.findIndex(frame => frame.step === frames.at(-1).step);
  const stillAt = new Map(Array.from({ length: STILLS.count }, (_, index) => [Math.round(index * end / (STILLS.count - 1)), index]));
  const stillHeight = Math.round(STILLS.width * canvas.height / canvas.width);
  const sheet = new OffscreenCanvas(
    STILLS.columns * (STILLS.width + STILLS.gap) - STILLS.gap,
    Math.ceil(STILLS.count / STILLS.columns) * (stillHeight + STILLS.gap) - STILLS.gap);
  const sheetCtx = sheet.getContext('2d');

  const encoded = [];
  let config = null, failure = null;
  const encoder = new VideoEncoder({
    output(chunk, metadata) {
      config ??= metadata?.decoderConfig && new Uint8Array(metadata.decoderConfig.description);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      encoded.push({ data, key: chunk.type === 'key' });
    },
    error(error) { failure = error; },
  });
  encoder.configure({ codec: H264, width: canvas.width, height: canvas.height, framerate: fps, bitrate: 4e6, avc: { format: 'avc' } });

  for (const [index, { step, x, y }] of frames.entries()) {
    const camera = drawScene(scene, {
      trail, ride: rideAt(step), ...view, scale,
      focus: { x: x + view.width / 2, y: y + view.height / 2 }, anchor: [0.5, 0.5],
    });
    const shown = camera.worldToDevice;
    ctx.drawImage(scene, (x - camera.x) * shown, (y - camera.y) * shown, view.width * shown, view.height * shown, 0, 0, size.width, size.height);
    drawControls(ctx, size, inputs, step);
    const still = stillAt.get(index);
    if (still !== undefined) {
      sheetCtx.drawImage(canvas, still % STILLS.columns * (STILLS.width + STILLS.gap),
        Math.floor(still / STILLS.columns) * (stillHeight + STILLS.gap), STILLS.width, stillHeight);
    }
    while (encoder.encodeQueueSize > QUEUE && !failure) await new Promise(resolve => encoder.addEventListener('dequeue', resolve, { once: true }));
    if (failure) throw failure;
    const frame = new VideoFrame(canvas, { timestamp: Math.round(index * 1e6 / fps), duration: Math.round(1e6 / fps) });
    encoder.encode(frame, { keyFrame: index % fps === 0 });
    frame.close();
  }
  await encoder.flush();
  const stills = new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer());
  const video = writeMp4({ width: canvas.width, height: canvas.height, fps, config, frames: encoded });
  return { video: video.toBase64(), stills: stills.toBase64() };
}

/** The time and what the rider holds at `step`, in a bar under the picture. */
function drawControls(ctx, { width, height: top }, inputs, step) {
  const input = inputs[Math.max(0, step - 1)];
  const recent = inputs.slice(Math.max(0, step - TURN_SHOWN), step);
  const buttons = [
    ['LEAN ←', input.leanInput < 0], ['LEAN →', input.leanInput > 0], ['GAS', input.accelerating], ['BRAKE', input.braking],
    ['TURN', recent.some((each, index) => index > 0 && each.facing !== recent[index - 1].facing)],
  ];
  const middle = top + CONTROLS.height / 2;
  ctx.fillStyle = '#111c20';
  ctx.fillRect(0, top, width, CONTROLS.height);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `bold 20px ${CONTROLS.font}`;
  ctx.fillStyle = '#e8e2d0';
  ctx.fillText(`${(step * STEP).toFixed(1)} s`, 16, middle);
  ctx.textAlign = 'center';
  const each = (width - CONTROLS.labelWidth) / buttons.length;
  buttons.forEach(([label, held], index) => {
    const x = CONTROLS.labelWidth + index * each;
    ctx.fillStyle = held ? '#f1d35d' : '#26363b';
    ctx.beginPath();
    ctx.roundRect(x, top + 11, each - 10, CONTROLS.height - 22, 6);
    ctx.fill();
    ctx.fillStyle = held ? '#111c20' : '#7d8f92';
    ctx.fillText(label, x + (each - 10) / 2, middle + 1);
  });
}
