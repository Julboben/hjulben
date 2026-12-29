// Encodes a film in the browser, frame by frame, and its sound, into an MP4.
import { writeMp4 } from './mp4.mjs';

const H264 = { small: 'avc1.640028', large: 'avc1.640033' };
// Beyond this many pixels a second the small level can't be used.
const LARGE_FROM = 1920 * 1088 * 30;
// The encoder is fed this many frames ahead, so a long film doesn't fill the memory.
const QUEUE = 8;
const SAMPLES_EACH = 1024;
// What Chrome's AAC encoder puts before the first sound, in samples.
const PRIMING = 2112;

/** @param {{ width: number, height: number, fps: number, bitrate: number }} film */
export function createVideoEncoder({ width, height, fps, bitrate }) {
  const frames = [];
  let config = null, failure = null, count = 0;
  const encoder = new VideoEncoder({
    output(chunk, metadata) {
      config ??= metadata?.decoderConfig && new Uint8Array(metadata.decoderConfig.description);
      frames.push({ data: bytesOf(chunk), key: chunk.type === 'key' });
    },
    error(error) { failure = error; },
  });
  encoder.configure({ codec: width * height * fps > LARGE_FROM ? H264.large : H264.small, width, height, framerate: fps, bitrate, avc: { format: 'avc' } });
  return {
    /** Adds what `picture`, a canvas or an image, shows as the next frame. */
    async add(picture) {
      while (encoder.encodeQueueSize > QUEUE && !failure) await new Promise(resolve => encoder.addEventListener('dequeue', resolve, { once: true }));
      if (failure) throw failure;
      const frame = new VideoFrame(picture, { timestamp: Math.round(count * 1e6 / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: count % Math.round(fps) === 0 });
      frame.close();
      count++;
    },
    /**
     * The finished film as an MP4.
     * @param {{ samples: Int16Array, sampleRate: number, channels: number } | null} [sound] interleaved samples
     */
    async finish(sound = null) {
      await encoder.flush();
      if (failure) throw failure;
      return writeMp4({ width, height, fps, config, frames, sound: sound && await encodeSound(sound) });
    },
  };
}

function bytesOf(chunk) {
  const data = new Uint8Array(chunk.byteLength);
  chunk.copyTo(data);
  return data;
}

/** The sound as AAC, or null in a Chrome that can't encode it, as on Linux: the film is then silent. */
async function encodeSound({ samples, sampleRate, channels }) {
  const format = { codec: 'mp4a.40.2', sampleRate, numberOfChannels: channels, bitrate: 192_000 };
  if (!(await AudioEncoder.isConfigSupported(format)).supported) return null;
  const frames = [];
  let config = null, failure = null;
  const encoder = new AudioEncoder({
    output(chunk, metadata) {
      config ??= metadata?.decoderConfig && new Uint8Array(metadata.decoderConfig.description);
      frames.push(bytesOf(chunk));
    },
    error(error) { failure = error; },
  });
  encoder.configure(format);
  const perPart = sampleRate * channels;
  for (let first = 0; first < samples.length; first += perPart) {
    const data = samples.subarray(first, first + perPart);
    const part = new AudioData({ format: 's16', sampleRate, numberOfChannels: channels, numberOfFrames: data.length / channels, timestamp: Math.round(first / channels / sampleRate * 1e6), data });
    encoder.encode(part);
    part.close();
  }
  await encoder.flush();
  if (failure) throw failure;
  return { config, sampleRate, channels, samplesEach: SAMPLES_EACH, skip: PRIMING, frames };
}
