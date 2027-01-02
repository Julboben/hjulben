// Every prop type the editor offers draws without throwing: still and
// moving, flipped and turned, and its glow by day and after dark. Drawing
// code only fails when a line runs, so a stray name in one prop's drawing
// (a leftover variable after a refactor, say) breaks the game and the editor
// for any trail that uses it, while every other check passes. This runs each
// one against a canvas that accepts any call, and counts what it paints: a
// type missing from PROP_ART in js/prop-art.js draws nothing, without an error.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';

const STYLE_KEYS = new Set(['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'globalCompositeOperation',
  'imageSmoothingEnabled', 'font', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline', 'filter']);
let painted = 0;
const paint = () => { painted++; };
// A 2D context that takes any drawing call and remembers any style set on it.
const anyContext = () => new Proxy({
  getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
  measureText: () => ({ width: 10 }),
  fillRect: paint, drawImage: paint, fill: paint, stroke: paint,
}, {
  get: (target, key) => (key in target ? target[key]
    : typeof key === 'string' && /^[a-z]/.test(key) && !STYLE_KEYS.has(key) ? () => {} : target[key]),
  set: (target, key, value) => { target[key] = value; return true; },
});
globalThis.OffscreenCanvas = class { constructor(width, height) { Object.assign(this, { width, height }); } getContext() { return anyContext(); } };

const { createGameArt } = await import('../js/drawing.js');
const { propWallFit } = await import('../js/prop-placement.js');
const { GLOW_WORM_XS } = await import('../js/cave-props.js');
const { ROOF_SPANS, roofColumns, roofLine } = await import('../js/roof-line.js');

const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
const from = html.indexOf('id="selection-prop-type"');
const list = html.slice(from, html.indexOf('</select>', from));
const types = [...new Set([...list.matchAll(/<option value="([a-z0-9-]+)"/g)].map((match) => match[1]))];
assert.ok(types.length > 50, `found the editor's prop types (${types.length})`);

const art = createGameArt(anyContext());
// Ground, and a roof over part of it for the props that hang from one.
const trail = normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [], props: [],
  start: { x: 120, y: null, facing: 1 },
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'stone', 'ground'), rectangle(300, 0, 1400, 120, 'stone', 'wall')],
});
const scenes = [
  undefined,
  { time: 3.3, riderX: 610, riderY: 300, wind: 0.6, landing: { x: 590, y: 320, time: 3, strength: 1 } },
  // Just passed (a halfway flag, a mailbox) and just paid (a stall).
  { time: 3.3, riderX: 610, riderY: 300, passed: { split: 12.3, age: 0.1 }, paid: { time: 3.2 } },
  // Startled (the animals): freezing, then well away.
  { time: 3.3, riderX: 610, riderY: 300, flight: { age: 0.05, dir: 1 } },
  { time: 3.3, riderX: 610, riderY: 300, flight: { age: 0.4, dir: -1 } },
];
// These show only on a back wall or under water, which the trail here has none of.
const UNSEEN = new Set(['gold-vein', 'rosette', 'glazed-lion', 'bubbles']);
const failures = [];
for (const type of types) {
  const prop = { type, x: 600, y: 320 };
  painted = 0;
  try {
    const fit = propWallFit(trail, prop);
    for (const scene of scenes)
      for (const flip of [false, true])
        for (const rotation of [0, 0.3])
          art.drawProp(type, 600, 320, 1, 0, () => 0, type === 'sign' ? 'HI' : '', fit, flip, scene, rotation);
    for (const dark of [false, true]) art.drawPropGlow(type, 600, 320, () => 0, false, 2, { trail, prop, fit, dark });
    if (!painted && !UNSEEN.has(type)) failures.push(`${type}: draws nothing`);
  } catch (error) {
    failures.push(`${type}: ${error.message}`);
  }
}
assert.deepEqual(failures, [], `every prop draws:\n${failures.join('\n')}`);

// Glow-worms sit on the roof right above each of them: they follow a slope,
// and leave out the part past the roof's end.
{
  const ceiling = (points, type = 'glow-worms', y = 200) => propWallFit(normalizeTrail({
    ...trail, terrainBlocks: [rectangle(0, 320, 3000, 620, 'stone', 'ground'), { id: 'roof', material: 'stone', outer: { nodes: points.map(([x, y]) => ({ x, y })) }, inner: [] }],
  }), { type, x: 600, y });
  const sloped = ceiling([[300, 0], [900, 0], [900, 180], [300, 120]]);
  assert.ok(Math.abs(sloped.ceiling + 50) < 2, `the roof is found above the anchor (${sloped.ceiling})`);
  assert.ok(sloped.roofs.every((roof, index) => roof !== null && Math.abs(roof - (GLOW_WORM_XS[index] + 1) * 0.1) < 2), `worms follow the slope (${sloped.roofs})`);
  const ending = ceiling([[300, 0], [607, 0], [607, 150], [300, 150]]);
  assert.ok(ending.roofs.every((roof, index) => (roof === null) === (GLOW_WORM_XS[index] + 1 > 7)), `no worms past the end of the roof (${ending.roofs})`);
  // The same goes for every other prop that spreads along the roof. None of it
  // starts below the rock over it, where daylight would show between them. They
  // are right under it here, as a strip light further down hangs on rods.
  for (const type of Object.keys(ROOF_SPANS)) {
    const { roofs } = ceiling([[300, 0], [900, 0], [900, 300], [300, 0]], type, 170);
    const xs = roofColumns(type);
    assert.ok(roofs.length === xs.length && roofs.every((roof, index) => Math.abs(roof - (xs[index] + 1) / 2) < 2), `${type} follows the slope (${roofs})`);
    const tops = new Map();
    const pixelRect = (x, y, width) => { for (let at = x; at < x + width; at += 2) tops.set(at, y); };
    const line = roofLine({ pixelRect }, type, roofs);
    for (const draw of [() => line.along(xs[0], 0, xs.length * 2, 2, '#000'), () => line.under(xs[0], -100, xs.length * 2, 200, '#000')]) {
      tops.clear();
      draw();
      xs.forEach((x, index) => assert.ok(tops.get(x) <= roofs[index] && tops.get(x) > roofs[index] - 2, `${type} touches the roof at ${x}`));
    }
  }
}

// After dark a lit window shines in front of what is behind it only: the tree
// and the flowers drawn after it hide its light, while the bush drawn before
// it and the tree further along don't.
{
  const { stackGlows } = await import('../js/prop-index.js');
  const items = [['bush', 0], ['window', 0], ['flowers', 0], ['tree', 10], ['tree', 400]].map(([type, x]) => ({ prop: { type, x } }));
  const { order, covers } = stackGlows(items, ({ prop }) => ({ left: prop.x - 20, right: prop.x + 20, top: -40, bottom: 0 }));
  assert.deepEqual(covers.map((cover) => cover.item), [items[2], items[3]], 'only what stands in front of a lit window hides it');
  assert.ok(covers.every((cover) => cover.order > order.get(items[1].prop)), 'and it is drawn after the window');
  assert.deepEqual(stackGlows(items, () => null).covers, [], 'props that are not drawn hide nothing');
}

console.log(`Prop drawing tests passed (${types.length} types).`);
