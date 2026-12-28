// The tab beside the game in which scripts/lib/studio.mjs encodes its films,
// so the encoder keeps the browser's own time while the game's stands still.
import { createVideoEncoder } from './video-encoder.mjs';

const SAMPLE_RATE = 48000;
let encoder = null, context = null;

window.hjulbenEncoder = {
  start(film) {
    encoder = createVideoEncoder(film);
    context = new OffscreenCanvas(film.width, film.height).getContext('2d');
  },
  /** Adds the picture at `url` as the next frame. */
  async add(url) {
    const image = await createImageBitmap(await (await fetch(url)).blob());
    context.drawImage(image, 0, 0);
    image.close();
    await encoder.add(context.canvas);
  },
  /** The film in base64, with `sound` as takeSound in studio-page.js gives it. */
  async finish(sound) {
    const samples = sound && new Int16Array(Uint8Array.fromBase64(sound).buffer);
    return (await encoder.finish(samples && { samples, sampleRate: SAMPLE_RATE, channels: 2 })).toBase64();
  },
};
