// Mine props: their art stays on the art grid and within the bounds it is
// cached or culled in, stalagmites, stalactites and columns meet the ground and the roof, a
// gold vein only shows in rock, and what moves is still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { PAINTED_PROPS, canRotate, isPaintOnly } from '../js/prop-rules.js';
import { paintedBounds } from '../js/painted-props.js';
import { propSpan, propWallFit } from '../js/prop-placement.js';
import {
  BARRELS_BOUNDS,
  BARREL_BOUNDS,
  COLUMN_HALF,
  COLUMN_REACH,
  KIBBLE_BOUNDS,
  LONG_STALACTITE_BOUNDS,
  MINE_LAMP_BOUNDS,
  MINE_LAMP_HEIGHT,
  RUBBLE_BOUNDS,
  STALAGMITE_BOUNDS,
  STALAGMITE_XS,
  VEIN_BOUNDS,
  WINCH_BOUNDS,
  WINCH_REACH,
  WINCH_ROPE,
  drawBarrel,
  drawBarrels,
  drawGlint,
  drawGoldVein,
  drawKibble,
  drawLongStalactite,
  drawMineLamp,
  drawRockColumn,
  drawRubble,
  drawStalagmite,
  drawWinch,
  drawWinchRope,
  dripstoneKind,
  longStalactiteLength,
  longStalactiteXs,
  veinGlints,
  veinKind,
} from '../js/mine-props.js';

const ROCK = { dark: '#303030', base: '#606060', light: '#909090' };
// Stone ground at 320, with a brick roof down to 120 from x 1000 to 1400.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'stone', 'ground'), rectangle(1000, 0, 1400, 120, 'brick', 'roof')],
  start: { x: 120, y: null, facing: 1 }, props,
});
const prop = (type, x, extra = {}) => ({ type, x, y: null, layer: 'back', ...extra });

/** The rectangles `draw` draws, each checked to be on the art grid. */
function rects(name, draw, empty = false) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.ok(width > 0 && height > 0, `${name} draws nothing empty`);
      assert.match(color, /^#[0-9a-f]{6}$/, `${name} draws in a colour`);
      list.push([x, y, x + width, y + height]);
    },
  });
  assert.ok(empty || list.length, `${name} draws something`);
  return list;
}
function staysWithin(name, draw, [left, top, right, bottom]) {
  for (const [x0, y0, x1, y1] of rects(name, draw))
    assert.ok(x0 >= left && y0 >= top && x1 <= right && y1 <= bottom, `${name} at ${[x0, y0, x1, y1]} is within its bounds`);
}
/** The first x at which `kindOf` gives each kind. */
function oneOfEach(kindOf) {
  const found = new Map();
  for (let x = 0; x < 2000; x += 7) if (!found.has(kindOf(x))) found.set(kindOf(x), x);
  return [...found];
}

// Cached art is cut off at its bounds, so all of it has to fit.
staysWithin('rubble', (tools) => drawRubble(tools, ROCK), RUBBLE_BOUNDS);
staysWithin('barrel', drawBarrel, BARREL_BOUNDS);
staysWithin('barrels', drawBarrels, BARRELS_BOUNDS);
staysWithin('winch', drawWinch, WINCH_BOUNDS);
staysWithin('kibble', drawKibble, KIBBLE_BOUNDS);
staysWithin('mine lamp', drawMineLamp, MINE_LAMP_BOUNDS);
for (const [kind] of oneOfEach(dripstoneKind))
  STALAGMITE_XS.forEach((_, index) => staysWithin(`stalagmite ${index} of ${kind}`, (tools) => drawStalagmite(tools, index, kind, ROCK), STALAGMITE_BOUNDS));
// Long stalactites run from inside the roof to their full length, and shorten under a low one.
for (const [kind] of oneOfEach(dripstoneKind))
  longStalactiteXs(kind).forEach((_, index) => {
    const full = longStalactiteLength(index, kind, Infinity);
    for (const length of new Set([full, longStalactiteLength(index, kind, 20), longStalactiteLength(index, kind, -50)])) {
      assert.ok(length >= 8 && length <= full);
      const name = `long stalactite ${index} of ${kind}, ${length} long`, draw = (tools) => drawLongStalactite(tools, index, kind, length, ROCK);
      staysWithin(name, draw, LONG_STALACTITE_BOUNDS);
      const list = rects(name, draw);
      assert.ok(Math.min(...list.map(([, y]) => y)) < 0 && Math.max(...list.map(([, , , y]) => y)) >= length, `${name} hangs from the roof to its tip`);
    }
  });
for (const [kind, x] of oneOfEach(veinKind)) {
  staysWithin(`vein ${kind}`, (tools) => drawGoldVein(tools, x), VEIN_BOUNDS);
  assert.ok(veinGlints(x).length > 0);
}
assert.ok(oneOfEach(dripstoneKind).length > 1 && oneOfEach(veinKind).length > 1, 'they vary by where they stand');

// A column reaches a sloping roof and floor, whatever the height between them.
for (const height of [40, 150, COLUMN_REACH]) {
  const roof = (x) => -height + x * 0.3, floor = (x) => x * -0.2;
  const list = rects('rock column', (tools) => drawRockColumn(tools, ROCK, roof, floor, 0.4));
  assert.ok(list.every(([x0, , x1]) => x0 >= -COLUMN_HALF && x1 <= COLUMN_HALF));
  for (let x = -8; x < 8; x += 2) {
    const here = list.filter(([x0, , x1]) => x0 <= x && x1 > x);
    assert.ok(Math.min(...here.map(([, y]) => y)) <= roof(x), `it meets the roof at ${x}`);
    assert.ok(Math.max(...here.map(([, , , y]) => y)) >= floor(x), `and the floor at ${x}`);
  }
}

// Its fit finds the roof above, or none, and the colours of the ground.
{
  const column = prop('rock-column', 1200, { y: 320 });
  const fit = propWallFit(trail([column]), column);
  assert.ok(fit.roofs.every((roof) => Math.abs(roof + 200) <= 2), `the roof is 200 up (${fit.roofs[0]})`);
  const open = prop('rock-column', 600);
  assert.ok(propWallFit(trail([open]), open).roofs.every((roof) => roof === null));
  for (const type of ['stalagmites', 'rubble']) {
    const on = prop(type, 1200, { y: 320 });
    assert.deepEqual(propWallFit(trail([on]), on).colors, fit.colors);
  }
}

// Long stalactites follow the roof over each of them, and take its colours.
{
  const hanging = prop('long-stalactites', 1200, { y: 200 }), edge = prop('long-stalactites', 1395, { y: 200 });
  const fit = propWallFit(trail([hanging]), hanging);
  assert.ok(Math.abs(fit.ceiling + 80) <= 2 && fit.roofs.every((roof) => Math.abs(roof) <= 2), `the roof is level (${fit.roofs})`);
  assert.deepEqual(propWallFit(trail([edge]), edge).roofs.map((roof) => roof === null), longStalactiteXs(dripstoneKind(1395)).map((x) => x + 1 > 5), 'none hang past its end');
  const below = prop('stalagmites', 1200, { y: 320 });
  assert.notDeepEqual(fit.colors, propWallFit(trail([below]), below).colors, 'brick, not the stone of the ground');
}

// A mine lamp hangs where it is put, or above the ground.
{
  const lamp = prop('mine-lamp', 600), placed = prop('mine-lamp', 600, { y: 200 });
  const fit = propWallFit(trail([lamp]), lamp);
  assert.equal(fit.body, -MINE_LAMP_HEIGHT);
  assert.equal(propWallFit(trail([placed]), placed).body, 0);
  assert.ok(propSpan('mine-lamp', fit)[0] >= MINE_LAMP_HEIGHT - MINE_LAMP_BOUNDS[1]);
}

// A vein is painted on the rock, but can show in a back wall too.
assert.ok(PAINTED_PROPS.has('gold-vein') && !isPaintOnly('gold-vein') && isPaintOnly('graffiti'));
assert.deepEqual(paintedBounds('gold-vein'), VEIN_BOUNDS);
{
  // With no back wall there is nothing behind to show it in.
  const vein = prop('gold-vein', 600);
  assert.equal(propWallFit(trail([vein]), vein).paint, null);
}

// Its gold glints now and then, only where there is some, and never at time 0.
{
  const glints = veinGlints(600);
  assert.deepEqual(rects('glint', (tools) => drawGlint(tools, glints, 0, 0), true), []);
  let lit = 0;
  for (let time = 0.05; time < 40; time += 0.05) {
    assert.deepEqual(rects('glint', (tools) => drawGlint(tools, [], time, 0.3), true), []);
    const drawn = rects('glint', (tools) => drawGlint(tools, glints, time, 0.3), true);
    if (!drawn.length) continue;
    lit++;
    assert.ok(glints.some(([x, y]) => drawn[0][0] === x && drawn[0][1] === y), 'on the gold');
  }
  assert.ok(lit > 40 && lit < 200, `now and then (${lit} of 800)`);
}

// The winch's rope hangs straight down when still, and its bucket stays within what is culled.
{
  assert.deepEqual(drawWinchRope({ pixelRect() {} }, 0), [WINCH_ROPE.x, WINCH_ROPE.y + WINCH_ROPE.length]);
  const [x] = drawWinchRope({ pixelRect() {} }, 0.45);
  assert.ok(x + KIBBLE_BOUNDS[2] <= WINCH_REACH, `the bucket swings out to ${x + KIBBLE_BOUNDS[2]}`);
  assert.ok(WINCH_ROPE.y + WINCH_ROPE.length + KIBBLE_BOUNDS[3] <= 0, 'clear of the ground');
}

// They are known prop types. Only the winch faces a way.
{
  const types = ['stalagmites', 'long-stalactites', 'rock-column', 'rubble', 'gold-vein', 'mine-lamp', 'barrel', 'barrels', 'winch'];
  const warnings = validateTrail(trail(types.map((type, i) => prop(type, 300 + i * 80)))).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)), warnings.map((m) => m.text).join('\n'));
  assert.deepEqual(types.filter(canFlip), ['winch']);
  assert.deepEqual(types.filter(canRotate), ['gold-vein', 'barrel', 'barrels', 'winch']);
}

console.log('Mine tests passed.');
