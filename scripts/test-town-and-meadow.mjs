// Washing lines, the hot dog cart, neon signs, potted plants, windows, clocks,
// railings, bicycles, a fountain, low mountain plants and insects: their art stays on the art grid and within the bounds it
// is cached in, a wall line finds the walls it hangs between, the rest find the
// ground, and whatever moves holds still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { canRotate } from '../js/prop-rules.js';
import { propSpan, propWallFit } from '../js/prop-placement.js';
import { CLOCKS, drawClockHands } from '../js/clock-props.js';
import { HATCH_CENTRE, HOT_DOG_CART_BOUNDS, drawHotDogCart, drawHotDogCartLights } from '../js/hot-dog-props.js';
import { BUTTERFLIES, BUTTERFLY_RANGE, FIREFLIES, FIREFLY_RANGE, butterflyAt, drawButterfly, fireflyAt, insectsOut } from '../js/insect-props.js';
import { MEADOW_BOUNDS, MEADOW_PLANTS, MEADOW_SLOPE, drawMeadowPlant } from '../js/meadow-props.js';
import { NEON_HEIGHT, NEON_SIGNS, drawNeonHalo, drawNeonSign, drawNeonTubes } from '../js/neon-props.js';
import { JAR_LAYOUT_COUNT, POTS, jarsLayout } from '../js/pot-props.js';
import { BICYCLES_BOUNDS, BICYCLES_ROW_COUNT, FOUNTAIN, FOUNTAIN_BOUNDS, RAILING_BOUNDS, RAILING_LENGTH, bicyclesRow, drawBicycles, drawFountain, drawFountainWater, drawRailing, fountainWater } from '../js/square-props.js';
import { FRAMES } from '../js/street-props.js';
import { SWAN_BOATS } from '../js/swan-props.js';
import { PENNANT_FRAMES, SHIPS, SHIP_LIGHTS, SHIP_PARTS, SHIP_PENNANT, SHIP_VIEW } from '../js/ship-props.js';
import { SURFACE_PROPS } from '../js/water-props.js';
import { SHOP_AWNINGS, WINDOWS, windowLit } from '../js/window-props.js';
import { CLOTHESLINE, WALL_LINE, WASHING_FRAMES, drawClothesline, drawWallLine, washingBounds, washingFrame, washingLean, washingOn } from '../js/washing-props.js';
import { rectangle } from './lib/terrain-fixtures.mjs';

const wall = (left, right, id) => ({ ...rectangle(left, 0, right, 330, 'brick', id), layer: 'back' });
// Ground at 320; a courtyard between back walls from x 1000 to 1200, and a
// block of terrain at 1500 in front of a back wall that runs from 1300 to 2000.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [
    rectangle(0, 320, 3000, 620, 'brick', 'ground'), rectangle(1500, 100, 1540, 330, 'brick', 'pier'),
    wall(800, 1000, 'west'), wall(1200, 1280, 'east'), wall(1300, 2000, 'hall'),
  ],
  start: { x: 120, y: null, facing: 1 }, props,
});
const prop = (type, x, extra = {}) => ({ type, x, y: null, layer: 'back', ...extra });
const fitOf = (type, x, extra) => {
  const one = prop(type, x, extra);
  return propWallFit(trail([one]), one);
};

/** The rectangles `draw` draws, each checked to be on the art grid and within `bounds`. */
function rects(name, draw, [left, top, right, bottom]) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.match(color, /^#[0-9a-f]{6}$/, `${name} draws in a colour`);
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${name} at ${[x, y, width, height]} is within ${[left, top, right, bottom]}`);
      list.push([x, y, x + width, y + height]);
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}

// However the washing blows, and whatever hangs there, it stays in its sprite.
const gales = [[null, 0, 0], ...Array.from({ length: WASHING_FRAMES }, (_, frame) => [1, -1].map((downwind) => [frame, 1, washingLean(1, downwind)])).flat()];
for (const seed of [10, 250, 333, 720])
  for (const [frame, wind, lean] of gales) {
    for (const grounds of [[0, 0], [-40, 40], [40, -40]])
      rects('clothesline', (tools) => drawClothesline(tools, grounds, seed, frame, wind, lean), washingBounds(-CLOTHESLINE.half, CLOTHESLINE.half, grounds, CLOTHESLINE.height));
    for (const reach of [10, 46, WALL_LINE.reach])
      rects('wall line', (tools) => drawWallLine(tools, -reach, reach, seed, frame, wind, lean), washingBounds(-reach, reach, [0, 0]));
  }

// A wide gap gets more washing than a narrow one, all of it clear of the walls.
for (const seed of [10, 250, 333, 720]) {
  assert.ok(washingOn(300, seed).length > washingOn(100, seed).length);
  assert.deepEqual(washingOn(20, seed), []);
  for (const [, middle] of washingOn(300, seed)) assert.ok(middle > 14 && middle < 286);
}

// It hangs still at time 0 and in still air, and goes through all its frames in a breeze.
assert.equal(washingFrame(0, 1, 0.3), null);
assert.equal(washingFrame(9, 0, 0.3), null);
assert.equal(new Set(Array.from({ length: 100 }, (_, i) => washingFrame(1 + i * 0.05, 0.3, 0.3))).size, WASHING_FRAMES);

// A wall line finds the walls either side of it, or terrain in front of a back wall.
{
  const near = (value, expected) => assert.ok(Math.abs(value - expected) <= 2, `${value} is about ${expected}`);
  const yard = fitOf('clothesline-wall', 1080, { y: 100 });
  near(yard.left, -80);
  near(yard.right, 120);
  assert.equal(yard.body, 0);
  const hall = fitOf('clothesline-wall', 1400, { y: 200 });
  near(hall.right, 100);
  assert.equal(hall.left, -WALL_LINE.loose, 'the back wall it hangs in front of is not a wall to hang from');
  const open = fitOf('clothesline-wall', 400);
  assert.deepEqual(open, { left: -WALL_LINE.loose, right: WALL_LINE.loose, body: -WALL_LINE.height });
  assert.ok(propSpan('clothesline-wall', open)[0] >= WALL_LINE.height);
}
assert.deepEqual(fitOf('clothesline', 400).grounds.map(Math.round), [0, 0]);

// The cart, and its lights over it.
rects('hot dog cart', drawHotDogCart, HOT_DOG_CART_BOUNDS);
for (const [left, top, right, bottom] of rects('its lights', drawHotDogCartLights, HOT_DOG_CART_BOUNDS))
  assert.ok(Math.abs((left + right) / 2 - HATCH_CENTRE[0]) < 60 && top >= -80 && bottom <= -40, 'only the hatch and the bulbs light up');

// A sign's tubes and their glow stay on its board.
for (const [type, { bounds }] of Object.entries(NEON_SIGNS)) {
  for (const draw of [drawNeonSign, drawNeonTubes, drawNeonHalo]) rects(type, (tools) => draw(tools, type), bounds);
  assert.equal(fitOf(type, 900).body, -NEON_HEIGHT);
  assert.equal(fitOf(type, 900, { y: 100 }).body, 0);
}

for (const [type, { bounds, draw }] of Object.entries(SWAN_BOATS)) rects(type, draw, bounds);

// The ships and their parts stay in their bounds in every view, either way round,
// and their light is on them. A ship floats, and in front of the rider is only a hull.
for (const [type, { bounds, draw, lights }] of Object.entries({ ...SHIPS, ...SHIP_PARTS })) {
  for (const mirrored of [0, 1]) rects(type, (tools) => draw(tools, SHIP_VIEW.whole, mirrored), bounds);
  assert.equal(type in SHIP_LIGHTS, lights.length > 0);
  if (lights.length) assert.ok(rects(`${type} lit`, (tools) => draw(tools, SHIP_VIEW.lit), bounds).length > 0);
  for (const [x, y] of lights) assert.ok(x > bounds[0] && x < bounds[2] && y > bounds[1] && y < bounds[3], `${type}'s light is on it`);
}
for (let frame = 0; frame < PENNANT_FRAMES; frame++) rects('pennant', (tools) => SHIP_PENNANT.draw(tools, frame), SHIP_PENNANT.bounds);
for (const [type, { bounds, draw }] of Object.entries(SHIPS)) {
  assert.ok(SURFACE_PROPS.has(type), `${type} floats`);
  assert.ok(Math.min(...rects(`${type}'s hull`, (tools) => draw(tools, SHIP_VIEW.hull), bounds).map(([, top]) => top)) >= -140, 'the hull has no masts');
  assert.equal(fitOf(type, 400).hullOnly, false);
  assert.equal(fitOf(type, 400, { layer: 'front' }).hullOnly, true);
}

for (const [type, { bounds, draw }] of Object.entries(POTS)) rects(type, draw, bounds);
// Every way the jars stand stays in their bounds, and a trail's jars differ.
for (let layout = 0; layout < JAR_LAYOUT_COUNT; layout++) rects(`jars ${layout}`, (tools) => POTS.jars.draw(tools, layout), POTS.jars.bounds);
assert.equal(new Set(Array.from({ length: 40 }, (_, i) => jarsLayout(i * 37))).size, JAR_LAYOUT_COUNT, 'all the layouts turn up');
assert.equal(jarsLayout(301), jarsLayout(301), 'the same at the same x');

// Every window, by day and lit, stays in its bounds, its lamplight glows from
// within them, and about half the windows of a facade are lit, the same ones
// every night.
for (const [type, { bounds, draw, light }] of Object.entries(WINDOWS)) {
  for (const lit of [0, 1]) rects(`${type} ${lit ? 'lit' : 'by day'}`, (tools) => draw(tools, lit), bounds);
  assert.ok(light[0] > bounds[0] && light[0] < bounds[2] && light[1] > bounds[1] && light[1] < bounds[3], `${type}'s light is on its glass`);
}
const facade = Array.from({ length: 200 }, (_, i) => windowLit(-900 + (i % 20) * 60, -110 - Math.floor(i / 20) * 72));
const share = facade.filter(Boolean).length / facade.length;
assert.ok(share > 0.4 && share < 0.7, `about half the windows are lit (${share})`);
assert.equal(windowLit(-842, -398), windowLit(-842, -398), 'the same window every night');

// An awning's flutter stays in its bounds, and its lit front stays under it.
for (const type of SHOP_AWNINGS) {
  const { bounds, draw } = WINDOWS[type];
  for (let frame = 0; frame < FRAMES; frame++) rects(`${type} in frame ${frame}`, (tools) => draw(tools, frame + 2), bounds);
  rects(`${type}'s lit front`, (tools) => draw(tools, 1), [bounds[0], -42, bounds[2], bounds[3]]);
}

// Railing panels a length apart share a post: the last post of one is drawn
// just as the first of the next.
{
  const cells = new Map();
  drawRailing({ pixelRect: (x, y, _width, _height, color) => cells.set(`${x},${y}`, color) });
  rects('railing', drawRailing, RAILING_BOUNDS);
  for (const [cell, color] of cells) {
    const [x, y] = cell.split(',').map(Number);
    const next = cells.get(`${x - RAILING_LENGTH},${y}`);
    if (next) assert.equal(next, color, `the shared post matches at ${cell}`);
  }
}

// However the bicycles stand they stay in their bounds, and a trail's differ.
for (let row = 0; row < BICYCLES_ROW_COUNT; row++) rects(`bicycles ${row}`, (tools) => drawBicycles(tools, row), BICYCLES_BOUNDS);
assert.equal(new Set(Array.from({ length: 40 }, (_, i) => bicyclesRow(i * 37))).size, BICYCLES_ROW_COUNT, 'all the rows turn up');

// The fountain's water runs, without leaving the space it is culled by.
rects('fountain', drawFountain, FOUNTAIN_BOUNDS);
for (let time = 0; time < 6; time += 0.13)
  rects(`fountain's water at ${time}`, (tools) => drawFountainWater(tools, time, 0.4), [FOUNTAIN_BOUNDS[0], FOUNTAIN.rim - FOUNTAIN.jet - 8, FOUNTAIN_BOUNDS[2], 0]);
assert.notDeepEqual(fountainWater(1), fountainWater(1.2), 'the water runs');

// Every clock, and its lit dial alone, stays in its bounds, and its hands keep
// to its dial at any time of day. A dial reads the same from the left as from
// the right, so it can't be flipped, which would turn its hands backwards.
for (const [type, { bounds, draw, dial, light }] of Object.entries(CLOCKS)) {
  rects(`${type} by day`, (tools) => draw(tools), bounds);
  const face = [-dial.radius, dial.cy - dial.radius, dial.radius, dial.cy + dial.radius];
  rects(`${type}'s lit dial`, (tools) => draw(tools, 1), face);
  const colors = new Map();
  draw({ pixelRect: (x, y, _width, _height, color) => colors.set(`${x},${y}`, color) }, 1);
  for (const [cell, color] of colors) {
    const [x, y] = cell.split(',').map(Number);
    assert.equal(colors.get(`${-x - 2},${y}`), color, `${type}'s dial is the same on both sides`);
  }
  assert.deepEqual(light, [0, dial.cy], `${type} glows from the middle of its dial`);
  assert.equal(canFlip(type), false, `${type} can't be flipped`);
  const hands = (clock) => rects(`${type}'s hands at ${clock}`, (tools) => drawClockHands(tools, type, clock, false), face);
  for (let clock = 0; clock < 24; clock += 0.37) hands(clock);
  const reach = (clock) => {
    const drawn = hands(clock);
    return {
      left: -Math.min(...drawn.map(([left]) => left)), right: Math.max(...drawn.map(([, , right]) => right)),
      up: dial.cy - Math.min(...drawn.map(([, top]) => top)), down: Math.max(...drawn.map(([, , , bottom]) => bottom)) - dial.cy,
    };
  };
  const noon = reach(12), three = reach(3), half = reach(6.5);
  assert.ok(noon.up > dial.minute.length - 2 && noon.left === noon.right, `${type}'s hands both point straight up at twelve`);
  assert.ok(three.right >= dial.hour.length - 1 && three.right > three.left && three.up === noon.up, `${type} shows three o'clock`);
  assert.ok(half.down > dial.minute.length - 2 && half.up < noon.up, `${type}'s minute hand points down at half past`);
  assert.deepEqual(hands(8), hands(20), `${type} shows the same at eight in the morning and the evening`);
}

// Low plants follow the ground, and grow only where there is some to grow on.
for (const type of MEADOW_PLANTS)
  for (let x = 0; x < 2000; x += 83) {
    for (const slope of [-1, 0, 1]) rects(type, (tools) => drawMeadowPlant(tools, type, x, (local) => local * slope), MEADOW_BOUNDS);
    const edge = rects(type, (tools) => drawMeadowPlant(tools, type, x, (local) => (local < 0 ? 0 : MEADOW_SLOPE * 3)), MEADOW_BOUNDS);
    assert.ok(Math.max(...edge.map(([, , right]) => right)) <= 8, `${type} stops at a cliff's edge`);
  }

// Insects keep to their range, hold still at time 0, and stay in out of the rain.
for (let index = 0; index < BUTTERFLIES; index++)
  for (const phase of [0, 0.4, 0.9])
    for (let time = 0; time < 60; time += 0.13)
      rects('butterfly', (tools) => drawButterfly(tools, index, butterflyAt(time, phase, index)), [-BUTTERFLY_RANGE.x, -BUTTERFLY_RANGE.y, BUTTERFLY_RANGE.x, 0]);
for (let index = 0; index < FIREFLIES; index++)
  for (const phase of [0, 0.4, 0.9])
    for (let time = 0; time < 60; time += 0.13) {
      const { x, y, glow } = fireflyAt(time, phase, index);
      assert.ok(Math.abs(x) + 10 <= FIREFLY_RANGE.x && y - 10 >= -FIREFLY_RANGE.y && y < 0 && glow >= 0 && glow <= 1);
      if (time === 0) assert.ok(glow > 0.5, 'all of them show while they hold still');
    }
assert.ok(insectsOut({ rain: 0, snow: 0, wind: 0.3 }));
for (const weather of [{ rain: 0.5 }, { snow: 0.5 }, { wind: 0.9 }]) assert.ok(!insectsOut(weather));

// They are known prop types, and none faces a way.
{
  const turning = ['hot-dog-cart', ...Object.keys(POTS)];
  const types = [...turning, 'clothesline', 'clothesline-wall', ...Object.keys(NEON_SIGNS), ...MEADOW_PLANTS, 'butterflies', 'fireflies'];
  const warnings = validateTrail(trail(types.map((type, i) => prop(type, 300 + i * 80)))).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)), warnings.map((m) => m.text).join('\n'));
  assert.deepEqual(types.filter(canFlip), []);
  assert.deepEqual(types.filter(canRotate), turning);
}

console.log('Town and meadow tests passed.');
