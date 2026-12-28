// The cutting room of scripts/cut-film.mjs: puts filmed shots together in the
// browser, closes in on the rider, writes the captions over them and mixes
// their sound with the game's music and a speaker's voice. In real time, unlike the studio.
import { createMusic, trailMood } from '../../js/music.js';
import { logoRoll, rollFrame } from '../../js/ui/logo-roll.js';
import { createVideoEncoder } from './video-encoder.mjs';

const SAMPLE_RATE = 48000;
const BITS_PER_PIXEL = 0.14;
// How long a shot's sound takes to come and go, so a cut doesn't click.
const CUT_FADE = 0.004;
// How many frames the closing in looks ahead and back, so it glides along with the rider.
const GLIDE = 6;
// The loudest sample of the finished film.
const PEAK = 0.89;
// How loud a speaker is, how much of the rest is left meanwhile, and how long that takes to change.
const SPEAKER = 1, UNDER_SPEAKER = 0.35, MAKE_WAY = 0.12;
// How long a caption takes to pop up, in seconds.
const POP = 0.1;
const INK = '#f6f3e8', ACCENT = '#ff8952', SHADOW = '#17262b';
/** How the captions look: their size as a part of the picture's height, and where their middle or left end is. The wheel rolls in beside a title. */
const STYLES = {
  count: { size: 0.13, x: 0.045, y: 0.12, align: 'left', color: ACCENT },
  line: { size: 0.115, x: 0.5, y: 0.86, align: 'center', color: INK },
  big: { size: 0.24, x: 0.5, y: 0.24, align: 'center', color: INK },
  title: { size: 0.4, x: 0.5, y: 0.23, align: 'center', color: INK },
  sub: { size: 0.1, x: 0.5, y: 0.47, align: 'center', color: INK },
  link: { size: 0.17, x: 0.5, y: 0.83, align: 'center', color: ACCENT },
};

// The title's wheel and the dirt it throws up as it brakes, from css/icons.css:
// the size of a frame, where it is beside the wheel, in the wheel's pixels, and
// how large the icon is drawn before it is cut into frames.
const WHEEL = { icon: 'logo-roll', width: 32, height: 32, x: 0, y: 0 }, DIRT = { icon: 'logo-dust', width: 36, height: 9, x: -6, y: 23 };
const ICON_SCALE = 8;
// How much of the title's size one of the wheel's pixels is, and the gap between them in those pixels.
const WHEEL_PIXEL = 1 / 48, TITLE_GAP = 5;
/** The icons' pictures by name. */
const icons = new Map();

const ease = t => 1 - (1 - t) ** 3;

/** How much closer than filmed the picture is `at` seconds into the shot: `zoom` is a number or `[at, zoom, over]` steps. */
function zoomAt(zoom, at) {
  if (typeof zoom === 'number') return zoom;
  let now = zoom[0][1];
  for (const [from, to, over = 0] of zoom) {
    if (at < from) break;
    now = over && at < from + over ? now + (to - now) * ease((at - from) / over) : to;
  }
  return now;
}

/**
 * Where in the picture, from 0 to 1 across and down, a shot closes in on
 * `frame`: the spot `on`, or the rider, evened out over the frames around.
 */
function focusAt({ views, on }, frame) {
  const inPicture = ({ x, y, width, height }, [spotX, spotY]) => [(spotX - x) / width, (spotY - y) / height];
  if (!views[frame]) return [0.5, 0.5];
  if (on) return inPicture(views[frame], on);
  const near = views.slice(Math.max(0, frame - GLIDE), frame + GLIDE + 1).map(view => inPicture(view, view.rider));
  return [0, 1].map(side => near.reduce((sum, spot) => sum + spot[side], 0) / near.length);
}

async function loadIcon({ icon, width, height }) {
  const [, svg] = /url\("data:image\/svg\+xml,(.*)"\)/.exec(getComputedStyle(document.documentElement).getPropertyValue(`--icon-${icon}`));
  const [, across] = /viewBox='0 0 (\d+)/.exec(decodeURIComponent(svg)), image = new Image();
  // An icon has no size of its own, which a canvas needs to cut frames from it.
  const sized = decodeURIComponent(svg).replace('<svg ', `<svg width='${across * ICON_SCALE}' height='${height * ICON_SCALE}' `);
  image.src = 'data:image/svg+xml,' + encodeURIComponent(sized);
  await image.decode();
  icons.set(icon, { image, frameWidth: width * ICON_SCALE, frameHeight: height * ICON_SCALE });
}

function drawCaption(context, { text, style = 'line', at = 0, for: length = Infinity, y }, now) {
  if (now < at || now >= at + length) return;
  const { width, height } = context.canvas, look = STYLES[style];
  // Narrower pictures get smaller words, so a line fits as it does in a wide one.
  const size = Math.round(Math.min(height, width * 0.75) * look.size);
  const x = look.x * width, middle = (y ?? look.y) * height;
  drawWords(context, text, look, size, style === 'title' ? x + drawWheel(context, text, size, x, middle, now - at) : x, middle, now - at);
}

/** Rolls the wheel in beside the title, as the game's menu does, and returns how far to the right the title makes room for it. */
function drawWheel(context, title, size, x, middle, now) {
  const pixel = Math.round(size * WHEEL_PIXEL);
  context.font = `${size}px "Jersey 10"`;
  const beside = (WHEEL.width + TITLE_GAP) * pixel;
  const left = Math.round(x - (beside + context.measureText(title).width) / 2), top = Math.round(middle - WHEEL.height / 2 * pixel);
  const { wheelAt, dustAt } = logoRoll(Math.ceil(left / pixel) + WHEEL.width);
  const draw = (part, frame, offset) => {
    const { image, frameWidth, frameHeight } = icons.get(part.icon);
    context.imageSmoothingEnabled = false;
    context.drawImage(image, frame * frameWidth, 0, frameWidth, frameHeight, left + (part.x + offset) * pixel, top + part.y * pixel, part.width * pixel, part.height * pixel);
  };
  const rolled = wheelAt(now), dirt = dustAt(now);
  draw(WHEEL, rollFrame(rolled), rolled);
  if (dirt !== null) draw(DIRT, dirt, 0);
  return beside / 2;
}

/** Writes `text` `now` seconds after it popped up. */
function drawWords(context, text, look, size, x, y, now) {
  const pop = Math.min(1, now / POP);
  context.save();
  context.translate(x, y);
  context.scale(1.35 - 0.35 * ease(pop), 1.35 - 0.35 * ease(pop));
  context.font = `${size}px "Jersey 10"`;
  context.textAlign = look.align;
  context.textBaseline = 'middle';
  const drop = Math.max(2, Math.round(size / 14));
  context.fillStyle = context.strokeStyle = SHADOW;
  context.lineJoin = 'miter';
  context.lineWidth = drop * 2;
  for (const by of [0, drop]) { context.strokeText(text, by, by); context.fillText(text, by, by); }
  context.fillStyle = look.color;
  context.fillText(text, 0, 0);
  context.restore();
}

/** The music of `trail` from its first note on, `seconds` of it. */
async function renderMusic(trail, seconds) {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const noise = context.createBuffer(1, SAMPLE_RATE, SAMPLE_RATE);
  const samples = noise.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  const music = createMusic(context, context.destination, noise);
  const target = { key: 'film', ...trailMood(trail), level: 1 };
  // The player only looks a little ahead, so it is asked for more all the way.
  const EVERY = 0.1;
  for (let at = 0; at < seconds; at += EVERY) {
    context.suspend(at).then(() => { music.update(target); context.resume(); });
  }
  return context.startRendering();
}
// The music's first note comes this long after it starts (see start in js/music.js).
const FIRST_NOTE = 0.05;

async function mixSound({ shots, music, seconds }) {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const squeeze = context.createDynamicsCompressor();
  squeeze.threshold.value = -18; squeeze.ratio.value = 4; squeeze.attack.value = 0.003; squeeze.release.value = 0.12;
  // Everything but the speaker, who is heard over it.
  const rest = context.createGain();
  squeeze.connect(rest); rest.connect(context.destination);
  const play = (buffer, from, at, length, volume) => {
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffer;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + CUT_FADE);
    gain.gain.setValueAtTime(volume, Math.max(at + CUT_FADE, at + length - CUT_FADE));
    gain.gain.linearRampToValueAtTime(0, at + length);
    source.connect(gain); gain.connect(squeeze);
    source.start(at, from, length);
  };
  for (const shot of shots) {
    if (!shot.hasSound || shot.sound === 0) continue;
    const samples = new Int16Array(await (await fetch(shot.url + 'sound')).arrayBuffer());
    const buffer = context.createBuffer(2, samples.length / 2, SAMPLE_RATE);
    for (const channel of [0, 1]) {
      const side = buffer.getChannelData(channel);
      for (let index = 0; index < side.length; index++) side[index] = samples[index * 2 + channel] / 32768;
    }
    play(buffer, 0, shot.start, shot.frames / shot.fps, shot.sound ?? 1);
  }
  if (music) {
    const tune = await renderMusic(music.trail, FIRST_NOTE + Math.max(...music.cues.map(({ at, to, from }) => from + to - at)));
    for (const { at, to, from } of music.cues) play(tune, FIRST_NOTE + from, at, to - at, music.volume ?? 1);
  }
  const spoken = [];
  for (const { start, voice } of shots) {
    for (const { url, at = 0, volume = 1 } of voice) {
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = await context.decodeAudioData(await (await fetch(url)).arrayBuffer());
      gain.gain.value = SPEAKER * volume;
      source.connect(gain); gain.connect(context.destination);
      const begins = start + at, ends = begins + source.buffer.duration;
      source.start(begins);
      spoken.push({ from: Math.max(0, begins - MAKE_WAY), to: ends });
    }
  }
  // Lines that overlap, or follow each other closely, are one stretch: the end
  // of the first would otherwise bring the rest back over the next.
  const stretches = [];
  for (const { from, to } of spoken.sort((a, b) => a.from - b.from)) {
    const last = stretches.at(-1);
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else stretches.push({ from, to });
  }
  for (const { from, to } of stretches) {
    rest.gain.setTargetAtTime(UNDER_SPEAKER, from, MAKE_WAY / 3);
    rest.gain.setTargetAtTime(1, to, MAKE_WAY);
  }
  const mixed = await context.startRendering();
  const sides = [mixed.getChannelData(0), mixed.getChannelData(1)];
  let loudest = 0;
  for (const side of sides) for (const value of side) loudest = Math.max(loudest, Math.abs(value));
  const samples = new Int16Array(mixed.length * 2);
  sides.forEach((side, channel) => { for (let index = 0; index < side.length; index++) samples[index * 2 + channel] = side[index] / (loudest || 1) * PEAK * 32767; });
  return { samples, sampleRate: SAMPLE_RATE, channels: 2 };
}

/** The finished film in base64, from the shots and the edit as scripts/cut-film.mjs lays them out. */
window.hjulbenCut = async ({ width, height, fps, shots, music }) => {
  await Promise.all([document.fonts.load('40px "Jersey 10"'), loadIcon(WHEEL), loadIcon(DIRT)]);
  const context = new OffscreenCanvas(width, height).getContext('2d');
  const encoder = createVideoEncoder({ width, height, fps, bitrate: Math.round(width * height * fps * BITS_PER_PIXEL) });
  const load = async (shot, frame) => createImageBitmap(await (await fetch(`${shot.url}${frame}`)).blob());
  for (const shot of shots) {
    let next = load(shot, 0);
    for (let frame = 0; frame < shot.frames; frame++) {
      const image = await next, now = frame / fps;
      if (frame + 1 < shot.frames) next = load(shot, frame + 1);
      const zoom = zoomAt(shot.zoom ?? 1, now), [x, y] = focusAt(shot, frame);
      const cutWidth = image.width / zoom, cutHeight = image.height / zoom;
      const left = Math.max(0, Math.min(image.width - cutWidth, x * image.width - cutWidth / 2));
      const top = Math.max(0, Math.min(image.height - cutHeight, y * image.height - cutHeight / 2));
      // The ride is pixel art, which stays crisp up close; a menu's words don't.
      context.imageSmoothingEnabled = !shot.views[frame];
      context.drawImage(image, left, top, cutWidth, cutHeight, 0, 0, width, height);
      image.close();
      for (const caption of shot.text ?? []) drawCaption(context, caption, now);
      await encoder.add(context.canvas);
    }
  }
  const seconds = shots.reduce((sum, shot) => sum + shot.frames, 0) / fps;
  return (await encoder.finish(await mixSound({ shots, music, seconds }))).toBase64();
};
