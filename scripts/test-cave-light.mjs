// Cave light props: their art stays on the art grid and within the bounds it is
// cached or culled in, goblin's gold follows the rock round its bends, a light
// shaft falls to whatever is under it, and all of it is still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { canRotate } from '../js/prop-rules.js';
import { propSpan, propWallFit } from '../js/prop-placement.js';
import {
  AMBER_EXTENTS,
  AMBER_SHARD_BOUNDS,
  GOLD_REACH,
  GOLD_SPREAD,
  SHAFT_REACH,
  SHAFT_SLANT,
  amberKind,
  amberLight,
  amberShardXs,
  drawAmberShard,
  drawGoblinsGold,
  drawGoldGlints,
  drawLightShaft,
  shaftSpan,
} from '../js/cave-light-props.js';

// Stone ground at 320, with a stone roof down to 120 from x 1000 to 1400.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [rectangle(0, 320, 3000, 620, 'stone', 'ground'), rectangle(1000, 0, 1400, 120, 'stone', 'roof')],
  start: { x: 120, y: null, facing: 1 }, props,
});
const prop = (type, x, y) => ({ type, x, y, layer: 'back' });
const fitOf = (type, x, y) => {
  const placed = prop(type, x, y);
  return propWallFit(trail([placed]), placed);
};

// Where a prop sits on the rock is worked out once, not for every frame.
for (const type of ['goblins-gold', 'moss', 'vines', 'ivy', 'roots']) {
  const placed = prop(type, 1000, 100), on = trail([placed]);
  assert.equal(propWallFit(on, placed), propWallFit(on, placed), `${type} keeps its fit`);
}

/** The rectangles `draw` draws, each checked to be on the art grid and within `bounds`. */
function rects(name, draw, [left, top, right, bottom]) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${name} stays in its bounds (${x}, ${y})`);
      list.push([x, y, width, height, color].join());
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}

// Amber crystals come in clusters of every size, and the bigger light further.
{
  const kinds = [...new Set(Array.from({ length: 200 }, (_, x) => amberKind(x)))].sort();
  assert.deepEqual(kinds, [0, 1, 2, 3, 4]);
  const [left, top, right] = AMBER_EXTENTS;
  for (const kind of kinds) {
    amberShardXs(kind).forEach((x, index) => {
      rects(`amber ${kind}`, (tools) => drawAmberShard(tools, kind, index), AMBER_SHARD_BOUNDS);
      rects(`amber ${kind}`, (tools) => drawAmberShard({ pixelRect: (px, ...rest) => tools.pixelRect(px + Math.round(x / 2) * 2, ...rest) }, kind, index), [left, top, right, AMBER_SHARD_BOUNDS[3]]);
    });
    if (!kind) continue;
    assert.ok(amberLight(kind).reach > amberLight(kind - 1).reach && amberLight(kind).rise > amberLight(kind - 1).rise);
  }
}

// Goblin's gold lies along the surface nearest it, whichever way that faces.
{
  const floor = fitOf('goblins-gold', 600, 310).surface, roof = fitOf('goblins-gold', 1200, 130).surface;
  for (const [surface, offset, normal] of [[floor, 10, -1], [roof, -10, 1]]) {
    assert.equal(surface.length, GOLD_SPREAD + 1, 'a point every 2 units');
    assert.ok(surface.every(({ dy, ny }) => Math.abs(dy - offset) <= 2 && Math.abs(ny - normal) < 0.1), 'level, and facing out of the rock');
    assert.ok(surface.every(({ along }, index) => along === index * 2 - GOLD_SPREAD), 'in order along it');
  }
  // Round the roof's bottom corner: some on its underside, some up its side.
  const corner = fitOf('goblins-gold', 1400, 120).surface;
  assert.ok(corner.some(({ dx, dy }) => dx < -20 && Math.abs(dy) < 4) && corner.some(({ dx, dy }) => dy < -20 && Math.abs(dx) < 4), 'it turns the corner');
  // With no rock about, it lies level at its anchor.
  assert.ok(fitOf('goblins-gold', 600, 100).surface.every(({ dy }) => dy === 0));

  const bounds = [-GOLD_REACH, -GOLD_REACH, GOLD_REACH, GOLD_REACH];
  for (const surface of [floor, roof, corner, fitOf('goblins-gold', 600, 290).surface])
    for (const seed of [3, 600, 1215]) {
      rects('moss', (tools) => drawGoblinsGold(tools, surface, seed), bounds);
      const glints = (time) => rects('glints', (tools) => drawGoldGlints(tools, surface, seed, time), bounds);
      assert.deepEqual(glints(0), glints(0));
      // They change colour in their own time, and never move.
      const places = (list) => list.map((rect) => rect.split(',').slice(0, 4).join());
      assert.deepEqual(places(glints(4)), places(glints(9)));
      assert.notDeepEqual(glints(4), glints(9));
    }
}

// A light shaft falls from the roof to the floor, slanting down to the left.
{
  const fit = fitOf('light-shaft', 1200, 200);
  assert.ok(Math.abs(fit.ceiling + 80) <= 2 && Math.abs(fit.drop - 200) <= 4, `from the roof to the floor (${fit.ceiling}, ${fit.drop})`);
  assert.ok(propSpan('light-shaft', fit)[1] >= fit.ceiling + fit.drop);
  // Near the roof's left end it still falls past it to the ground.
  assert.ok(Math.abs(fitOf('light-shaft', 1010, 200).drop - 200) <= 4);

  const shaft = (drop, time) => {
    const drawn = [];
    const ctx = { fillRect: (...rect) => drawn.push([...rect, ctx.fillStyle, ctx.globalAlpha]) };
    drawLightShaft(ctx, { pixelRect: (...rect) => drawn.push(rect) }, drop, [182, 164, 204], 1200, time);
    assert.equal(ctx.globalAlpha, 1);
    assert.equal(ctx.globalCompositeOperation, 'source-over');
    return drawn;
  };
  for (const drop of [60, 201, SHAFT_REACH]) {
    const [left, right] = shaftSpan(drop);
    for (const [x, y, width, height] of shaft(drop, 7)) {
      assert.ok([x, y, width, height].every((value) => value % 2 === 0), 'on the art grid');
      assert.ok(x >= left - 2 && x + width <= right + 2 && y + height <= drop + 2, `within its span (${x}, ${y}, ${width})`);
    }
  }
  assert.ok(SHAFT_SLANT < 0, 'the sun is on the right');
  assert.deepEqual(shaft(200, 0), shaft(200, 0));
  assert.notDeepEqual(shaft(200, 0), shaft(200, 6), 'its dust drifts');
}

// They are known prop types, none faces a way, and only the crystal is turned by hand.
{
  const types = ['amber-crystal', 'goblins-gold', 'light-shaft'];
  const warnings = validateTrail(trail(types.map((type, i) => prop(type, 1100 + i * 80, 200)))).map((m) => m.text);
  assert.ok(!warnings.some((text) => /unknown type/.test(text)), warnings.join('\n'));
  assert.deepEqual(types.filter(canFlip), []);
  assert.deepEqual(types.filter(canRotate), ['amber-crystal']);
}

console.log('Cave light tests passed.');
