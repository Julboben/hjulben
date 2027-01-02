// The props of a mine shaft: their art stays on the art grid and within the
// bounds it is cached or culled in, ropes reach the roof and the floor, track
// tears off at a drop, and what moves is still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { canRotate } from '../js/prop-rules.js';
import { RAIL_TOP } from '../js/cave-props.js';
import { RAIL_REACH, propSpan, propWallFit } from '../js/prop-placement.js';
import {
  CAGE,
  CAGE_BOUNDS,
  CAGE_LIGHT,
  COLLAR,
  GUIDES,
  HEADGEAR,
  HEADGEAR_BOUNDS,
  HOOK,
  HOOK_LIGHT,
  LANTERN_HOOK_BOUNDS,
  TORN_TRACK,
  TOWER_REACH,
  WINDING_TOWER_BOUNDS,
  drawCageLamp,
  drawCageRope,
  drawHeadgear,
  drawLanternHook,
  drawLiftCage,
  drawShaftCollar,
  drawShaftGuides,
  drawShaftRope,
  drawTornTrack,
  drawWindingTower,
  headgearFrame,
} from '../js/pit-props.js';

// Ground at 320 with a shaft 200 wide and 300 deep from x 1000, and a roof 400 up from x 1600 to 2000.
const trail = (props) => normalizeTrail({
  name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
  terrainBlocks: [
    rectangle(0, 320, 1000, 900, 'stone', 'left'), rectangle(1200, 320, 3000, 900, 'stone', 'right'),
    rectangle(1000, 620, 1200, 900, 'stone', 'bottom'), rectangle(1600, -200, 2000, -80, 'stone', 'roof'),
  ],
  start: { x: 120, y: null, facing: 1 }, props,
});
const prop = (type, x, y = null, extra = {}) => ({ type, x, y, layer: 'back', ...extra });
const fitOf = (...args) => {
  const placed = prop(...args);
  return propWallFit(trail([placed]), placed);
};

/** The rectangles `draw` draws, each checked to be on the art grid. */
function rects(name, draw) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.ok(width > 0 && height > 0, `${name} draws nothing empty`);
      assert.match(color, /^#[0-9a-f]{6}$/, `${name} draws in a colour`);
      list.push([x, y, x + width, y + height]);
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}
function staysWithin(name, draw, [left, top, right, bottom]) {
  for (const [x0, y0, x1, y1] of rects(name, draw))
    assert.ok(x0 >= left && y0 >= top && x1 <= right && y1 <= bottom, `${name} at ${[x0, y0, x1, y1]} is within its bounds`);
}

staysWithin('cage', drawLiftCage, CAGE_BOUNDS);
staysWithin('cage lamp', drawCageLamp, CAGE_BOUNDS);
staysWithin('tower', drawWindingTower, WINDING_TOWER_BOUNDS);
staysWithin('hook', drawLanternHook, LANTERN_HOOK_BOUNDS);
for (const swing of [-0.3, 0.3]) staysWithin('swung hook', (tools) => drawLanternHook(tools, swing), LANTERN_HOOK_BOUNDS);
for (let frame = 0; frame < HEADGEAR.frames; frame++) staysWithin(`wheel ${frame}`, (tools) => drawHeadgear(tools, frame), HEADGEAR_BOUNDS);
for (const dir of [-1, 1]) staysWithin('torn track', (tools) => drawTornTrack(tools, 0, dir, 0), [-TORN_TRACK.reach, RAIL_TOP - 2, TORN_TRACK.reach, TORN_TRACK.drop + 4]);

// The wheel stands still at time 0 and then goes through its whole turn.
assert.equal(headgearFrame(0), 0);
assert.equal(new Set(Array.from({ length: 200 }, (_, i) => headgearFrame(i * 0.05 + 0.01))).size, HEADGEAR.frames);

// A cage's rope goes up to the roof over it, or is cut short where there is none.
{
  const under = fitOf('lift-cage', 1800, 250), open = fitOf('lift-cage', 600, 250);
  assert.ok(Math.abs(under.roof + 330) <= 2, `up to the roof (${under.roof})`);
  assert.equal(open.roof, CAGE.ring - CAGE.rope);
  const ys = rects('rope', (tools) => drawCageRope(tools, under.roof)).flatMap(([, y0, , y1]) => [y0, y1]);
  assert.ok(Math.min(...ys) <= under.roof + 2 && Math.max(...ys) >= CAGE.ring);
  assert.ok(propSpan('lift-cage', under)[0] >= -under.roof, 'and it is not culled while the rope shows');
  assert.ok(Math.abs(under.guides - 70) <= 2 && open.guides === null, 'rails run on to the floor, where there is a roof to hold them');
  assert.ok(propSpan('lift-cage', under)[1] >= under.guides);
  assert.ok(CAGE_LIGHT.y > CAGE_BOUNDS[1] && CAGE_LIGHT.y < 0);
}

// A tower's rope runs down an open shaft, and no further than its foot on solid ground.
{
  const over = fitOf('winding-tower', 1100, 320), standing = fitOf('winding-tower', 600), high = fitOf('winding-tower', 600, 320 - TOWER_REACH - 20);
  assert.ok(Math.abs(over.floor - 300) <= 2, `down the shaft (${over.floor})`);
  assert.ok(standing.floor <= 2 && high.floor === 0);
  assert.ok(Math.max(...rects('shaft rope', (tools) => drawShaftRope(tools, over.floor)).map(([, , , y]) => y)) >= over.floor);
  assert.ok(propSpan('winding-tower', over)[1] >= over.floor);
}

// The shaft's rails fill the whole stretch, with ties between them but none behind the cage, and the cage runs between them in line with the tower's rope.
{
  const reach = GUIDES.inner + GUIDES.width;
  const list = rects('guides', (tools) => drawShaftGuides(tools, -330, 70));
  assert.ok(list.every(([x0, y0, x1, y1]) => x0 >= -reach && x1 <= reach && y0 >= -330 && y1 <= 70));
  assert.ok(Math.min(...list.map(([, y]) => y)) === -330 && Math.max(...list.map(([, , , y]) => y)) === 70);
  const ties = list.filter(([x0]) => x0 === -GUIDES.inner);
  assert.ok(ties.length && ties.every(([, y0, , y1]) => y1 <= -104 || y0 >= CAGE_BOUNDS[3]));
  assert.ok(CAGE_BOUNDS[2] <= GUIDES.inner && COLLAR.half > reach);
  staysWithin('collar', drawShaftCollar, [-COLLAR.half, COLLAR.top, COLLAR.half, COLLAR.top + COLLAR.height]);
  const ropeX = (draw) => new Set(rects('rope', draw).map(([x]) => x));
  assert.deepEqual(ropeX((tools) => drawCageRope(tools, -330)), ropeX((tools) => drawShaftRope(tools, 300)));
}

// Track follows the floor to a drop, as a cart's rails do.
{
  const track = fitOf('mine-track', 940);
  assert.deepEqual(track, fitOf('minecart', 940));
  assert.ok(track.left === RAIL_REACH && track.right <= 62 && !track.rightWall, 'it stops at the shaft');
}

// A lantern's hook goes where it is put, or above the ground.
{
  const fit = fitOf('lantern-hook', 600);
  assert.equal(fit.body, -HOOK.height);
  assert.equal(fitOf('lantern-hook', 600, 200).body, 0);
  assert.ok(propSpan('lantern-hook', fit)[0] >= HOOK.height - LANTERN_HOOK_BOUNDS[1]);
  assert.ok(HOOK_LIGHT.y < HOOK.height, 'clear of the ground');
}

// They are known prop types. The tower and the hook face a way; none can be rotated.
{
  const types = ['lift-cage', 'winding-tower', 'mine-track', 'lantern-hook'];
  const warnings = validateTrail(trail(types.map((type, i) => prop(type, 300 + i * 80)))).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)), warnings.map((m) => m.text).join('\n'));
  assert.deepEqual(types.filter(canFlip), ['winding-tower', 'lantern-hook']);
  assert.deepEqual(types.filter(canRotate), []);
}

console.log('Pit tests passed.');
