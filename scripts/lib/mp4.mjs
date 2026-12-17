// Writes encoded H.264 frames into an MP4 file: just the boxes a player needs
// for one silent video track whose frames all last equally long. Browsers can
// encode video (WebCodecs) but not put it in a file anything else can open.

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

/**
 * @param {{ width: number, height: number, fps: number, config: Uint8Array,
 *   frames: { data: Uint8Array, key: boolean }[] }} video
 *   `config` is the encoder's avcC description, `frames` in the order they are shown
 * @returns {Uint8Array}
 */
export function writeMp4({ width, height, fps, config, frames }) {
  const ftyp = box('ftyp', text('isom'), u32(512), text('isomavc1'));
  const mdat = box('mdat', ...frames.map(frame => frame.data));
  const keys = frames.flatMap((frame, index) => frame.key ? [index + 1] : []);
  const avc1 = box('avc1',
    u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1),
    new Uint8Array(32), u16(24, 0xffff), box('avcC', config));
  const samples = box('stbl',
    box('stsd', u32(0, 1), avc1),
    box('stts', u32(0, 1, frames.length, 1)),
    box('stss', u32(0, keys.length, ...keys)),
    // All frames lie in one chunk, right after the mdat box's own header.
    box('stsc', u32(0, 1, 1, frames.length, 1)),
    box('stsz', u32(0, 0, frames.length, ...frames.map(frame => frame.data.length))),
    box('stco', u32(0, 1, ftyp.length + 8)));
  const media = box('mdia',
    box('mdhd', u32(0, 0, 0, fps, frames.length), u16(0x55c4, 0)),
    box('hdlr', u32(0, 0), text('vide'), u32(0, 0, 0), [0]),
    box('minf',
      box('vmhd', u32(1, 0, 0)),
      box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
      samples));
  const moov = box('moov',
    box('mvhd', u32(0, 0, 0, fps, frames.length, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(2)),
    box('trak',
      box('tkhd', u32(3, 0, 0, 1, 0, frames.length, 0, 0, 0, 0), MATRIX, u32(width << 16, height << 16)),
      media));
  const file = new Uint8Array(ftyp.length + mdat.length + moov.length);
  file.set(ftyp);
  file.set(mdat, ftyp.length);
  file.set(moov, ftyp.length + mdat.length);
  return file;
}
