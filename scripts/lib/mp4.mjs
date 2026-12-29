// Writes encoded H.264 frames, and AAC sound to go with them, into an MP4 file:
// just the boxes a player needs. Browsers can encode video and sound
// (WebCodecs) but not put them in a file anything else can open. The index
// comes first and the two tracks take turns, so a film on a web page starts
// before all of it has loaded.

const text = value => [...value].map(letter => letter.charCodeAt(0));
const u16 = (...values) => values.flatMap(value => [value >>> 8 & 255, value & 255]);
const u32 = (...values) => values.flatMap(value => [value >>> 24 & 255, value >>> 16 & 255, value >>> 8 & 255, value & 255]);

/** A box: its length, its four-letter type and its contents, as bytes or other boxes. */
function box(type, ...parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 8);
  const bytes = new Uint8Array(size);
  bytes.set([...u32(size), ...text(type)]);
  let at = 8;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

// No rotation or scaling, in the format's fixed-point numbers.
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

// How much of one track comes before the other's turn, in seconds.
const TURN_SECONDS = 0.5;

/** An `esds` box: how the AAC decoder is set up, as MPEG-4 descriptors, each a tag, a length and its contents. */
function decoderSetup(config) {
  const descriptor = (tag, ...contents) => { const bytes = contents.flat(); return [tag, bytes.length, ...bytes]; };
  return box('esds', u32(0), descriptor(3, u16(1), [0],
    descriptor(4, [0x40, 0x15, 0, 0, 0], u32(0, 0), descriptor(5, [...config])),
    descriptor(6, [2])));
}

/**
 * A track: its samples in the order they are played, each lasting `each` of
 * the track's `rate` a second, shared out over turns.
 */
function track({ id, rate, each, samples, handler, header, entry, size, volume, skip = 0, keys = null }) {
  const perTurn = Math.max(1, Math.round(TURN_SECONDS * rate / each));
  const turns = [];
  for (let first = 0; first < samples.length; first += perTurn) turns.push(samples.slice(first, first + perTurn));
  const last = turns.length > 1 && turns.at(-1).length !== perTurn;
  const length = samples.length * each;
  return {
    turns,
    /** The track's boxes, once it is known where in the file each turn begins. */
    boxes: offsets => box('trak',
      box('tkhd', u32(3, 0, 0, id, 0, Math.round((length - skip) * MOVIE_RATE / rate), 0, 0, 0), u16(volume, 0), MATRIX, u32(size[0] << 16, size[1] << 16)),
      // What the encoder adds before the first sound is not played.
      ...(skip ? [box('edts', box('elst', u32(0, 1, Math.round((length - skip) * MOVIE_RATE / rate), skip), u16(1, 0)))] : []),
      box('mdia',
        box('mdhd', u32(0, 0, 0, rate, length), u16(0x55c4, 0)),
        box('hdlr', u32(0, 0), text(handler), u32(0, 0, 0), [0]),
        box('minf',
          header,
          box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
          box('stbl',
            box('stsd', u32(0, 1), entry),
            box('stts', u32(0, 1, samples.length, each)),
            ...(keys ? [box('stss', u32(0, keys.length, ...keys))] : []),
            box('stsc', u32(0, last ? 2 : 1, 1, turns[0].length, 1, ...(last ? [turns.length, turns.at(-1).length, 1] : []))),
            box('stsz', u32(0, 0, samples.length), u32(...samples.map(sample => sample.length))),
            box('stco', u32(0, turns.length), u32(...offsets)))))),
  };
}

const MOVIE_RATE = 1000;

/**
 * @param {{ width: number, height: number, fps: number, config: Uint8Array,
 *   frames: { data: Uint8Array, key: boolean }[],
 *   sound?: { config: Uint8Array, sampleRate: number, channels: number, samplesEach: number, skip: number, frames: Uint8Array[] } | null }} film
 *   `config` is the encoder's avcC description and `frames` are in the order they are shown.
 *   The sound's `config` is its AudioSpecificConfig, `samplesEach` how long each
 *   of its frames lasts and `skip` how many samples come before its beginning
 * @returns {Uint8Array}
 */
export function writeMp4({ width, height, fps, config, frames, sound = null }) {
  const ftyp = box('ftyp', text('isom'), u32(512), text('isomavc1mp41'));
  const tracks = [track({
    id: 1, rate: fps, each: 1, samples: frames.map(frame => frame.data), handler: 'vide', header: box('vmhd', u32(1, 0, 0)),
    entry: box('avc1',
      u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1),
      new Uint8Array(32), u16(24, 0xffff), box('avcC', config)),
    size: [width, height], volume: 0, keys: frames.flatMap((frame, index) => frame.key ? [index + 1] : []),
  })];
  if (sound) tracks.push(track({
    id: 2, rate: sound.sampleRate, each: sound.samplesEach, samples: sound.frames, handler: 'soun', header: box('smhd', u32(0, 0)),
    entry: box('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(sound.channels, 16, 0, 0), u32(sound.sampleRate << 16 >>> 0), decoderSetup(sound.config)),
    size: [0, 0], volume: 0x100, skip: sound.skip,
  }));

  // Every turn in the order it lies in the file, and where it begins, counted from the first.
  const turns = [], starts = tracks.map(() => []);
  let length = 0;
  for (let turn = 0; tracks.some(({ turns: own }) => turn < own.length); turn++) {
    tracks.forEach(({ turns: own }, index) => {
      if (!own[turn]) return;
      starts[index].push(length);
      for (const sample of own[turn]) { turns.push(sample); length += sample.length; }
    });
  }
  const seconds = Math.max(frames.length / fps, sound ? (sound.frames.length * sound.samplesEach - sound.skip) / sound.sampleRate : 0);
  const index = before => box('moov',
    box('mvhd', u32(0, 0, 0, MOVIE_RATE, Math.round(seconds * MOVIE_RATE), 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(tracks.length + 1)),
    ...tracks.map((each, at) => each.boxes(starts[at].map(start => start + before))));
  // The index is as long whatever offsets it holds; 8 is the mdat box's own header.
  const moov = index(ftyp.length + index(0).length + 8);
  const file = new Uint8Array(ftyp.length + moov.length + 8 + length);
  file.set(ftyp);
  file.set(moov, ftyp.length);
  let at = ftyp.length + moov.length;
  file.set([...u32(length + 8), ...text('mdat')], at);
  at += 8;
  for (const sample of turns) {
    file.set(sample, at);
    at += sample.length;
  }
  return file;
}
