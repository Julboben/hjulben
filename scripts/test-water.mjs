// Water bodies: the data format, validation, how the bike and rider behave in them, and the rainbow in a waterfall's spray.
import assert from 'node:assert/strict';
import { STEP } from '../js/config.js';
import { createEffects } from '../js/effects.js';
import { bikeSpeed, createRide, simulateRun, stepRide } from '../js/ride.js';
import { createBlankTrail, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { trailHash } from '../js/trail-hash.js';
import { WATER_SIZE, WATER_WIPEOUT_DEPTH, createWaterSurface, deepWater, normalizeWater, waterAt, wheelImmersion, windWaves } from '../js/water.js';
import { drawFallOnRider, drawStream, drawWaterfall, drawWaterfallFoot, drawWaterfallMist, flowEnds, inWaterfall, poolEnd, waterStreams, waterfallFrame, waterfallLevel, waterfalls } from '../js/waterfall.js';
import { resolveWeather } from '../js/weather.js';
import { terrainGeometry } from '../js/terrain.js';
import { polygonBlock, rectangle } from './lib/terrain-fixtures.mjs';
import { propSpan, propWallFit, waterPropAt } from '../js/prop-placement.js';
import { PROP_HANG, PROP_RISE } from '../js/prop-index.js';
import { OVERHANGING_PROPS } from '../js/prop-rules.js';
import { RAINBOW_BOUNDS, drawRainbow, rainbowGlow } from '../js/rainbow-props.js';
import { DRAGONFLY_RANGE, FISH_HALF, FISH_RANGE, FROG_LEAP, SURFACE_PROPS, WATER_PROPS, dragonflyAt, fishDart, fishSwim, frogLeap, risingBubbles } from '../js/water-props.js';

const flatTrail = (overrides = {}) => ({
  name: 'test', terrainBlocks: [rectangle(0, 320, 3000, 620)],
  start: { x: 120, y: null, facing: 1 }, finish: { x: 2800, y: null }, apples: [], spikes: [], ...overrides
});
// Ground at 320, then a pit from x 600 to 1000 whose floor is at 440.
const pitTrail = water => flatTrail({
  terrainBlocks: [rectangle(0, 320, 600, 620, 'grass', 'a'), rectangle(600, 440, 1000, 620, 'grass', 'b'), rectangle(1000, 320, 3000, 620, 'grass', 'c')],
  water,
});
const hold = (steps, input) => Array.from({ length: steps }, () => ({ facing: 1, leanInput: 0, accelerating: false, braking: false, ...input }));
const warnings = trail => validateTrail(trail).filter(message => message.type === 'warning').map(message => message.text);
const errors = trail => validateTrail(trail).filter(message => message.type === 'error').map(message => message.text);

// Format: sizes default and clamp, and normalized trails always carry a list.
{
  assert.deepEqual(normalizeWater({ x: 10, y: 20 }), { x: 10, y: 20, width: WATER_SIZE.width, depth: WATER_SIZE.depth });
  assert.deepEqual(normalizeWater({ x: 0, y: 0, width: 2, depth: 1 }), { x: 0, y: 0, width: WATER_SIZE.minWidth, depth: WATER_SIZE.minDepth });
  assert.deepEqual(normalizeTrail(createBlankTrail()).water, []);
  assert.deepEqual(normalizeTrail(flatTrail()).water, [], 'trails without water get an empty list');
  const wet = normalizeTrail(flatTrail({ water: [{ x: 400, y: 288, width: 500, depth: 32 }] }));
  assert.deepEqual(normalizeTrail(wet), wet, 'water normalizes idempotently');
  assert.ok(!deepWater(WATER_WIPEOUT_DEPTH) && deepWater(WATER_WIPEOUT_DEPTH + 1));
}

// Queries: the body is open water only where there is no terrain.
{
  const bodies = [{ x: 100, y: 100, width: 100, depth: 50 }];
  assert.ok(waterAt(bodies, 150, 120));
  assert.ok(!waterAt(bodies, 150, 99) && !waterAt(bodies, 250, 120));
  // A wheel resting on the floor is immersed by the full depth, never more.
  assert.equal(wheelImmersion(bodies, 150, 140, 10), 50);
}

// The hash only changes when a trail actually has water, so existing trails and
// their leaderboards keep their ids.
{
  const plain = normalizeTrail(flatTrail());
  assert.equal(trailHash(plain), trailHash({ ...plain, water: undefined }));
  assert.notEqual(trailHash(plain), trailHash({ ...plain, water: [{ x: 400, y: 288, width: 500, depth: 32 }] }));
}

// Validation: buried water and water over the start are flagged, bad sizes are errors.
{
  assert.ok(warnings(normalizeTrail(flatTrail({ water: [{ x: 60, y: 280, width: 200, depth: 60 }] }))).some(text => /start/i.test(text)));
  assert.ok(warnings(normalizeTrail(flatTrail({ water: [{ x: 1000, y: 400, width: 200, depth: 60 }] }))).some(text => /inside terrain/i.test(text)));
  assert.ok(errors({ ...normalizeTrail(flatTrail()), water: [{ x: 400, y: NaN, width: 100, depth: 30 }] }).length > 0);
  assert.deepEqual(warnings(normalizeTrail(pitTrail([{ x: 600, y: 330, width: 400, depth: 110 }]))).filter(text => /water/i.test(text)), []);
}

// A shallow ford is ridden through, but slows the bike down.
{
  const run = water => simulateRun(flatTrail({ water }), hold(400, { accelerating: true }));
  const dry = run([]);
  const ford = run([{ x: 400, y: 320 - WATER_WIPEOUT_DEPTH, width: 500, depth: WATER_WIPEOUT_DEPTH }]);
  assert.notEqual(ford.ride.status, 'crashed', 'a ford no deeper than the threshold is rideable');
  assert.ok(ford.ride.rear.x < dry.ride.rear.x - 20, 'water slows the bike');
}

// A wheel dropping into a dip in a ford's bed, deeper than a ford, is no
// wipe-out while the rider stays above the water: they ride on through.
{
  const dip = flatTrail({
    terrainBlocks: [polygonBlock([[0, 320], [560, 320], [620, 350], [820, 350], [845, 378], [870, 350], [1080, 350], [1140, 320], [3000, 320], [3000, 620], [0, 620]])],
    water: [{ x: 560, y: 320, width: 580, depth: 58 }],
  });
  const steady = Array.from({ length: 1400 }, (_, i) => ({ facing: 1, leanInput: 0, accelerating: i % 20 < 8, braking: false }));
  const { ride } = simulateRun(dip, steady);
  assert.equal(ride.status, 'running', `rides through the dip (${ride.crashCause})`);
  assert.ok(ride.rear.x > 1140, `and out of the ford (${ride.rear.x.toFixed(0)})`);
}

// Riding into deep water wipes the rider out, and the rider floats upright.
{
  const trail = pitTrail([{ x: 600, y: 330, width: 400, depth: 110 }]);
  const { ride, events } = simulateRun(trail, hold(400, { accelerating: true }), { settleSteps: 600 });
  assert.equal(ride.status, 'crashed');
  assert.equal(ride.crashCause, 'water');
  const crash = events.find(event => event.type === 'crash');
  assert.ok(crash.x > 600 && crash.x < 1000, 'the wipe-out happens in the water');
  assert.ok(events.some(event => event.type === 'splash' && !event.rider), 'the bike splashes in');
  assert.ok(events.some(event => event.type === 'splash' && event.rider), 'the rider splashes in');
  const points = ride.ragdoll.list, { head, foot } = ride.ragdoll.points;
  assert.ok(Math.abs(head.y - 330) < 6, `the rider floats with their head at the surface (${head.y.toFixed(1)})`);
  assert.ok(foot.y > head.y + 20, 'and their legs hanging below');
  assert.ok(points.every(point => point.y < 440 - 4), 'no part of the rider sinks to the floor');
  // A helmet's foam and air hold the head a little higher than a bare one.
  const bare = createRide(normalizeTrail(trail), { helmet: false });
  for (const input of [...hold(400, { accelerating: true }), ...hold(600, {})]) stepRide(bare, input);
  assert.ok(bare.ragdoll.points.head.y > head.y, `a bare head floats lower (${bare.ragdoll.points.head.y.toFixed(1)} under ${head.y.toFixed(1)})`);
}

// Water is deterministic, down to every ragdoll joint.
{
  const trail = pitTrail([{ x: 600, y: 330, width: 400, depth: 110 }]);
  const run = () => simulateRun(trail, hold(400, { accelerating: true }), { settleSteps: 240 }).ride.ragdoll.list.map(p => [p.x, p.y]);
  assert.deepEqual(run(), run());
}

// Water props find their place in the body they belong to.
{
  // The pit is open water from 600 to 1000, surface at 330, bed at 440.
  const pond = [{ x: 600, y: 330, width: 400, depth: 110 }];
  const trail = normalizeTrail(pitTrail(pond));
  const fit = prop => propWallFit(trail, prop);
  // Floating props rise to the surface from anywhere in the water, or settle
  // onto it from just above.
  assert.equal(fit({ x: 700, y: 400, type: 'lily' }).surface, 330 - 400);
  assert.equal(fit({ x: 700, y: 320, type: 'duck' }).surface, 10);
  assert.equal(fit({ x: 700, y: null, type: 'lily' }).surface, 330 - 440, 'with no y it floats over the bed');
  assert.equal(fit({ x: 300, y: null, type: 'lily' }).surface, null, 'no water, nothing to float on');
  // Seaweed and reeds grow from the bed, however high in the water they are placed.
  const weed = fit({ x: 800, y: 360, type: 'seaweed' });
  assert.equal(weed.bed, 440 - 360);
  assert.ok(weed.height > 40 && weed.height <= 110 - 6, 'seaweed stops under the surface');
  const reeds = fit({ x: 800, y: null, type: 'reeds' });
  assert.equal(reeds.bed, 0);
  assert.ok(reeds.height > 110, 'reeds reach out of the water');
  assert.equal(fit({ x: 300, y: null, type: 'reeds' }).height, 56, 'reeds stand on a dry bank too');
  // A fish swims at its depth, through open water only.
  const fish = { x: 620, y: 380, type: 'fish' };
  const swim = fit(fish);
  assert.equal(swim.swim, 0);
  assert.ok(swim.left <= 20 - FISH_HALF, 'the pit wall stops it, nose to tail');
  assert.equal(swim.right, FISH_RANGE);
  assert.equal(fit({ x: 800, y: null, type: 'fish' }).swim, (330 + 440) / 2 - 440, 'with no y it swims halfway down');
  assert.deepEqual(fishSwim(fish.x, swim, 0), { dx: 0, dy: 0, dir: 1 }, 'at rest it is at its anchor, facing its way');
  assert.equal(fishSwim(fish.x, swim, 0, true).dir, -1);
  for (let time = 0; time < 60; time += 0.37) {
    const { dx } = fishSwim(fish.x, swim, time);
    assert.ok(dx >= -swim.left - 1e-9 && dx <= swim.right + 1e-9, 'it stays in open water');
  }
  // Startled toward the wall, it dives instead, and stops short of the bed.
  const dart = fishDart(swim, { dx: 0, dy: 0 }, -1, 0.7);
  assert.equal(dart.dx, -swim.left);
  assert.ok(dart.dy > 0 && dart.dy <= swim.down && 380 + swim.down < 440, JSON.stringify(dart));
  const at = waterPropAt(trail, fish, 3);
  assert.equal(at.x, fish.x + fishSwim(fish.x, swim, 3).dx, 'startled from where it has swum to');
  // Culling covers the surface above a floating prop's anchor.
  assert.ok(propSpan('lily', fit({ x: 700, y: 400, type: 'lily' }))[0] >= 70);
  // The editor warns about water props with no water.
  const stray = normalizeTrail(pitTrail(pond));
  stray.props = [
    { x: 300, y: null, type: 'fish', layer: 'back' },
    { x: 300, y: null, type: 'lily', layer: 'back' },
    { x: 300, y: null, type: 'reeds', layer: 'back' },
    { x: 700, y: 400, type: 'duck', layer: 'front' },
  ];
  const props = warnings(stray).filter(text => /^Prop/.test(text));
  assert.equal(props.length, 2, props.join('\n'));
  assert.ok(props[0].includes('Prop 1 (fish)') && props[1].includes('Prop 2 (lily)'));
}

// The frog, the rowing boat, the bubbles and the dragonflies.
{
  for (const type of ['frog', 'boat', 'bubbles', 'dragonfly']) assert.ok(WATER_PROPS.has(type), `${type} is a water prop`);
  for (const type of ['frog', 'boat', 'dragonfly']) assert.ok(SURFACE_PROPS.has(type), `${type} finds the surface`);
  // A pond 400 wide from x 400, its surface at y 300 and 60 deep.
  const pond = normalizeTrail(flatTrail({
    terrainBlocks: [rectangle(0, 360, 3000, 620)],
    water: [{ x: 400, y: 300, width: 400, depth: 60 }],
  }));
  const frog = propWallFit(pond, { type: 'frog', x: 500, y: null });
  assert.equal(frog.surface, -60, 'the frog floats on the surface above the bed');
  const bubbles = propWallFit(pond, { type: 'bubbles', x: 600, y: null });
  assert.equal(bubbles.rise, 60, 'bubbles know how far they rise to the surface');
  // The frog leaps up and away from the rider, then splashes in.
  const mid = frogLeap(FROG_LEAP / 2, 1), done = frogLeap(FROG_LEAP + 0.3, -1);
  assert.ok(mid.flying && mid.dx > 0 && mid.dy < -20, 'it arcs up and away');
  assert.ok(!done.flying && done.dx < 0 && done.rings > 0, 'then splashes in, the rings spreading');
  // Bubbles rise now and then, never past the surface, and pop there.
  assert.deepEqual(risingBubbles(0, 60, 0.3), [], 'none at time 0');
  const seen = Array.from({ length: 400 }, (_, i) => risingBubbles(i * 0.05, 60, 0.3)).flat();
  assert.ok(seen.length && seen.every((b) => b.y <= 0 && b.y >= -60), 'from the bed to the surface');
  assert.ok(seen.some((b) => b.popped) && seen.some((b) => !b.popped), 'rising, then popping');
  assert.ok(Array.from({ length: 400 }, (_, i) => risingBubbles(i * 0.05, 60, 0.3).length).filter((n) => n === 0).length > 100, 'only now and then');
  // Dragonflies hover over the water within their range, darting between spots.
  const flights = Array.from({ length: 300 }, (_, i) => dragonflyAt(i * 0.05, 0.4, 0));
  assert.ok(flights.every((f) => Math.abs(f.x) <= DRAGONFLY_RANGE.x && f.y <= -DRAGONFLY_RANGE.low + 2 && f.y >= -DRAGONFLY_RANGE.high - 2), 'over the water, within range');
  assert.ok(new Set(flights.map((f) => f.x)).size > 3, 'and darting about');
  assert.deepEqual(dragonflyAt(0, 0.4, 0), dragonflyAt(0, 0.4, 0), 'still at time 0');
}

// The drawn surface: wind waves grow with the wind and the open water they
// blow over, and only rippling stays in a ford.
{
  const calm = windWaves(200, 60, 0), breeze = windWaves(200, 60, 0.4), gale = windWaves(200, 60, 1);
  assert.ok(calm.height < 0.5 && calm.chop === 0, 'still water lies flat');
  assert.ok(breeze.height > calm.height && gale.height > breeze.height, 'more wind, taller waves');
  const sea = windWaves(3000, 400, 1);
  assert.ok(sea.height > 12 && sea.swell > gale.swell, `a sea in a gale has real waves (${sea.height.toFixed(1)})`);
  assert.ok(sea.swellSpeed > gale.swellSpeed, 'and longer waves travel faster');
  assert.ok(windWaves(3000, 20, 1).height <= 7, 'shallow water cannot hold tall waves');
}

// The surface lies flat in still air, ripples where it is disturbed, holds
// still against the banks and settles again.
{
  const pond = normalizeTrail(pitTrail([{ x: 560, y: 360, width: 480, depth: 80 }]));
  const surface = createWaterSurface();
  surface.reset(pond.water, terrainGeometry(pond));
  const still = resolveWeather({ wind: 0 });
  surface.step(0.5, still);
  const line = () => Array.from({ length: 200 }, (_, i) => surface.offset(600 + i * 2, 360));
  assert.ok(line().every((offset) => offset === 0), 'still air, still water');
  surface.disturb(800, 360, 6, 6);
  let moved = 0;
  for (let frame = 0; frame < 30; frame++) {
    surface.step(1 / 60, still);
    moved = Math.max(moved, ...line().map(Math.abs));
  }
  assert.ok(moved >= 2, 'a splash sends ripples along the surface');
  assert.equal(surface.offset(601, 360), 0, 'the water holds still against the bank');
  assert.equal(surface.offset(500, 360), 0, 'and there is no surface over the ground beside it');
  for (let frame = 0; frame < 900; frame++) surface.step(1 / 60, still);
  assert.ok(line().every((offset) => offset === 0), 'the ripples die away');
  const windy = resolveWeather({ wind: 1 });
  surface.step(1, windy);
  assert.ok(line().some((offset) => offset !== 0), 'a gale raises waves');
  // Something floating rides the waves, less the further it is from the surface.
  const x = Array.from({ length: 200 }, (_, i) => 600 + i * 2).find((at) => Math.abs(surface.offset(at, 360)) >= 4);
  assert.equal(surface.carry(x, 360), surface.offset(x, 360), 'at the surface it moves with it');
  assert.ok(Math.abs(surface.carry(x, 372)) < Math.abs(surface.offset(x, 360)), 'under it, less');
  assert.equal(surface.carry(x, 400), 0, 'and deep down not at all');
  assert.equal(surface.carry(500, 360), 0, 'nor off the water');
}

// A pool set to pour over an end does, onto the ground or the water below,
// unless a bank, more water or too small a drop stops it.
{
  const fallsOf = trail => { const normal = normalizeTrail(trail); return waterfalls(terrainGeometry(normal), normal.water); };
  // A trough 100 up, with a bank at its left end and none at its right.
  const trough = (water, more = []) => flatTrail({
    terrainBlocks: [rectangle(0, 320, 3000, 620, 'stone', 'ground'), rectangle(600, 220, 800, 240, 'stone', 'trough'), rectangle(590, 200, 600, 240, 'stone', 'bank'), ...more],
    water,
  });
  const pours = { pourLeft: true, pourRight: true };
  const pool = { x: 600, y: 206, width: 200, depth: 14, ...pours };
  const [fall, ...rest] = fallsOf(trough([pool]));
  assert.equal(rest.length, 0, 'the bank holds its end in');
  assert.equal(fall.kind, 'end');
  assert.equal(fall.side, 1);
  assert.ok(Math.abs(fall.bottom - 320) <= 2, 'it falls to the ground');
  assert.equal(fall.landings[0].pool, false);
  assert.ok(inWaterfall([fall], 804, 212) && !inWaterfall([fall], 780, 280) && !inWaterfall([fall], 900, 280), 'only what is under the sheet is in it');
  const nearby = waterfallLevel([fall], 820, 260);
  assert.ok(nearby > waterfallLevel([fall], 1000, 260), 'the fall fades with distance');
  assert.equal(waterfallLevel([fall], 2000, 260), 0);
  assert.equal(waterfallLevel([], 0, 0), 0);

  assert.deepEqual(fallsOf(trough([pool], [rectangle(800, 200, 810, 240, 'stone', 'wall')])), [], 'a bank at both ends');
  assert.deepEqual(fallsOf(pitTrail([{ x: 560, y: 360, width: 480, depth: 80, ...pours }])), [], 'a pond in a pit');
  assert.deepEqual(fallsOf(flatTrail({ water: [{ x: 400, y: 310, width: 300, depth: 10, ...pours }] })), [], 'too small a drop');
  assert.deepEqual(fallsOf({ ...trough([pool]), terrainBlocks: [rectangle(600, 220, 800, 240, 'stone', 'trough'), rectangle(590, 200, 600, 240, 'stone', 'bank')] }), [], 'nowhere to land');
  const below = fallsOf(trough([pool, { x: 780, y: 290, width: 200, depth: 30 }])).find(one => one.top === 206);
  assert.equal(below.bottom, 290, 'it lands on the water below');
  assert.equal(below.landings[0].pool, true);
  assert.ok(nearby > waterfallLevel([below], 820, 260), 'a longer drop sounds stronger');
  assert.equal(fallsOf(trough([{ ...pool, width: 100 }, { ...pool, x: 700, width: 100 }])).length, 1, 'pools side by side are one');

  // Each end says what it does, for the editor.
  const endsOf = trail => {
    const normal = normalizeTrail(trail), compiled = terrainGeometry(normal);
    return [-1, 1].map(side => poolEnd(compiled, normal.water, normal.water[0], side).state);
  };
  assert.deepEqual(endsOf(trough([pool])), ['bank', 'pours']);
  assert.deepEqual(endsOf(trough([{ ...pool, width: 100 }, { ...pool, x: 700, width: 100 }])), ['bank', 'water']);
  assert.deepEqual(endsOf(flatTrail({ water: [{ x: 400, y: 310, width: 300, depth: 10, ...pours }] })), ['short', 'short']);
  assert.deepEqual(endsOf(flatTrail({ water: [{ x: 400, y: 318, width: 300, depth: 10, ...pours }] })), ['bank', 'bank'], 'a shore');
  assert.deepEqual(endsOf({ ...trough([pool]), terrainBlocks: [rectangle(600, 220, 800, 240, 'stone', 'trough')] }), ['nowhere', 'nowhere']);
  const still = { ...pool, pourLeft: false, pourRight: false };
  assert.deepEqual(endsOf(trough([still])), ['still', 'still']);
  assert.deepEqual(fallsOf(trough([still])), [], 'water stays in unless told to pour');
  assert.equal(poolEnd(terrainGeometry({ terrainBlocks: [] }), [pool], pool, 1).state, 'nowhere', 'with no ground at all it has nowhere to land');

  // Breaking the glass that holds a pool in lets it pour, which stirs the pool below.
  {
    const water = [pool, { x: 780, y: 290, width: 200, depth: 30 }];
    const held = normalizeTrail(trough(water, [rectangle(800, 200, 810, 240, 'glass', 'pane')])), broken = normalizeTrail(trough(water));
    const stirred = terrain => {
      const effects = createEffects();
      effects.reset(held);
      let most = 0;
      for (let step = 0; step < 600; step++) {
        effects.update(STEP, terrain);
        effects.water.step(STEP, resolveWeather({}));
        for (let x = 812; x < 900; x += 4) most = Math.max(most, Math.abs(effects.water.offset(x, 290)));
      }
      return most;
    };
    assert.equal(stirred(held), 0, 'held in, nothing stirs it');
    assert.ok(stirred(broken) > 0, 'once the glass is gone, the waterfall does');
  }
  assert.deepEqual(endsOf(trough([{ ...still, pourRight: true }])), ['still', 'pours'], 'one side at a time');

  // Down the front, past what holds the pool.
  const front = fallsOf(trough([{ ...pool, spill: { width: 60, position: 50 } }])).find(one => one.kind === 'front');
  assert.deepEqual([front.left, front.right, front.top, front.bottom], [670, 730, 206, 320]);
  assert.ok(inWaterfall([front], 700, 300) && !inWaterfall([front], 660, 300));
  const wide = waterfallLevel([front], 700, 260);
  assert.ok(wide > nearby, 'a broad curtain is louder than a thin sheet');
  assert.equal(waterfallLevel([front, fall], 700, 260), wide, 'nearby falls do not stack');

  // It is drawn within the view, and no wider than it is.
  const drawn = [];
  const ctx = /** @type {any} */ ({ save() {}, restore() {}, fillRect: (...rect) => drawn.push(rect) });
  for (const one of [fall, front]) for (const time of [0, 12.3]) {
    drawn.length = 0;
    drawWaterfall(ctx, one, time, 230, 300);
    assert.ok(drawn.length > 0);
    assert.ok(drawn.every(([x, , width]) => x >= one.left - 2 && x + width <= one.right + 2), 'inside the fall');
    assert.ok(drawn.every(([, y, , height]) => y >= 230 && y + height <= 300), 'inside the view');
    drawWaterfallMist(ctx, one, time);
    drawWaterfallFoot(ctx, one, time);
    assert.ok(drawn.flat().every(Number.isFinite));
  }

  // Both kinds of fall meet the moving pool, including the foam and spray.
  const curtain = fallsOf(trough([{ ...still, spill: { width: 60, position: 50 } }, { x: 600, y: 290, width: 200, depth: 30 }]))[0];
  const wave = x => x < 700 ? -4 : 6;
  drawn.length = 0;
  drawWaterfall(ctx, curtain, 0, 180, 230, wave);
  const lipAt = x => Math.min(...drawn.filter(rect => rect[0] === x).map(([, y]) => y));
  assert.equal(lipAt(690), 202, 'the lip rises with the upper pool');
  assert.equal(lipAt(710), 212, 'the lip dips with the upper pool');
  for (const one of [curtain, below]) {
    drawn.length = 0;
    drawWaterfall(ctx, one, 0, 230, 320, wave);
    const endAt = x => Math.max(...drawn.filter(rect => rect[0] === x).map(([, y, , height]) => y + height));
    if (one === curtain) {
      assert.equal(endAt(690), 286, 'the curtain stops at a crest');
      assert.equal(endAt(710), 296, 'the curtain reaches a trough');
    } else assert.equal(Math.max(...drawn.map(([, y, , height]) => y + height)), 296, 'the curved sheet reaches a trough');
    drawn.length = 0;
    drawWaterfallFoot(ctx, one, 0);
    assert.ok(drawn.some(([, y]) => y > 294), 'bubbles below the foam');
    const expected = drawn.map(([x, y, w, h]) => [x, y + wave(x), w, h]);
    drawn.length = 0;
    drawWaterfallFoot(ctx, one, 0, wave);
    assert.deepEqual(drawn, expected);

    drawn.length = 0;
    drawWaterfallMist(ctx, one, 0);
    const mist = drawn.map(([x, y, w, h]) => [x, y + wave(x + w / 2), w, h]);
    drawn.length = 0;
    drawWaterfallMist(ctx, one, 0, wave);
    assert.deepEqual(drawn, mist);

    const wheel = { x: one === curtain ? 710 : 832, y: 300 };
    const tyre = [{ a: wheel, b: wheel, r: 12 }];
    drawn.length = 0;
    drawFallOnRider(ctx, [one], tyre, 0, () => -4);
    assert.equal(drawn.length, 0, 'a crest covers the wheel completely');
    drawFallOnRider(ctx, [one], tyre, 0, () => 6);
    assert.ok(drawn.some(([, y]) => y === 288), 'a trough exposes the top of the wheel to the fall');
  }

  const [shallow] = fallsOf(trough([{ ...still, spill: { width: 60, position: 50 } }, { x: 600, y: 290, width: 200, depth: 30 }],
    [rectangle(680, 298, 720, 320, 'stone', 'shelf')]));
  drawn.length = 0;
  drawWaterfallFoot(ctx, shallow, 0.5);
  assert.ok(drawn.every(([x, y, , h]) => x < 680 || x >= 720 || y + h <= 298), 'churn stops at a submerged shelf');

  // The frame's offset turns with the axles, even when the wheels are on top.
  for (const [dx, dy, liftX, liftY] of [[40, 0, 0, -8], [24, 32, 6.4, -4.8], [0, 40, 8, 0], [-40, 0, 0, 8]]) {
    const rear = { x: 700, y: 260 }, front = { x: 700 + dx, y: 260 + dy };
    const { a, b } = waterfallFrame({ rear, front, angle: Math.atan2(dy, dx) });
    for (const [point, axle] of [[a, rear], [b, front]]) {
      assert.ok(Math.abs(point.x - axle.x - liftX) < 1e-9);
      assert.ok(Math.abs(point.y - axle.y - liftY) < 1e-9);
    }
  }

  // A curtain pours onto a rider standing in it, from where it strikes the top
  // of them, and leaves one beside it dry.
  const rider = (x) => [{ a: { x, y: 290 }, b: { x, y: 270 }, r: 6 }];
  for (const time of [0, 12.3]) {
    drawn.length = 0;
    drawFallOnRider(ctx, [fall, front], rider(700), time);
    assert.ok(drawn.length > 0, 'it strikes them');
    assert.ok(drawn.every(([x, y]) => x >= 670 - 16 && x < 730 + 16 && y >= 264 - 8 && y < 320), 'and stays near them');
  }
  drawn.length = 0;
  drawFallOnRider(ctx, [fall, front], rider(600), 0);
  assert.equal(drawn.length, 0, 'beside it, nothing');

  const head = { x: 700, y: 270 };
  const sprayReach = speed => {
    drawn.length = 0;
    drawFallOnRider(ctx, [front], [{ a: head, b: head, r: 8 }], 0.5, null, speed);
    return Math.max(...drawn.map(([x]) => Math.abs(x - head.x)));
  };
  const slow = sprayReach(40);
  assert.ok(drawn.some(([x, y]) => x < 692 && y === 266) && drawn.some(([x, y]) => x >= 708 && y === 266), 'water splits around the helmet');
  assert.ok(sprayReach(400) > slow && sprayReach(-400) > slow, 'fast entries spread spray in either direction');

  // On either side the sheet curves away from the lip before it hits the wheel.
  const [leftFall] = fallsOf(flatTrail({
    terrainBlocks: [rectangle(0, 320, 3000, 620), rectangle(600, 220, 800, 240, 'stone', 'trough')],
    water: [{ ...still, pourLeft: true }],
  }));
  for (const sheet of [leftFall, fall]) {
    const wheel = { x: sheet.edge + sheet.side * 30, y: 282 };
    drawn.length = 0;
    drawFallOnRider(ctx, [sheet], [{ a: wheel, b: wheel, r: 12 }], 0);
    assert.ok(drawn.some(([x, y]) => Math.abs(x - wheel.x) <= 2 && y === 270), 'foam on the tyre');
    drawn.length = 0;
    drawFallOnRider(ctx, [sheet], rider(sheet.edge + sheet.side * 8), 0);
    assert.equal(drawn.length, 0, 'dry under the arch');
  }
}

// Water that flows on runs downhill into a pool or over an edge, and from
// level ground and dips pours on over the front of a deck, down to ground too
// thick for that.
{
  const polygon = (id, points) => ({ id, material: 'stone', outer: { nodes: points.map(([x, y]) => ({ x, y, mode: 'corner' })) }, inner: [] });
  const source = { x: 600, y: 90, width: 200, depth: 10, spill: { width: 60, position: 50 }, flowsOn: true };
  const ground = rectangle(0, 700, 3000, 900, 'stone', 'ground'), trough = rectangle(600, 100, 800, 120, 'stone', 'trough');
  const flowOf = (terrainBlocks, water = [source]) => {
    const normal = normalizeTrail(flatTrail({ terrainBlocks: [ground, trough, ...terrainBlocks], water })), compiled = terrainGeometry(normal);
    return { falls: waterfalls(compiled, normal.water), streams: waterStreams(compiled, normal.water), ends: flowEnds(compiled, normal.water, normal.water[0]) };
  };
  const deck = rectangle(400, 300, 1000, 330, 'stone', 'deck');

  const level = flowOf([deck]);
  assert.deepEqual(level.falls.map(fall => [fall.left, fall.right, fall.bottom]), [[670, 730, 300], [670, 730, 700]], 'from a deck it pours on, as wide, to the ground');
  assert.equal(level.streams.length, 2, 'with a puddle on both');
  assert.deepEqual(level.ends.map(end => end.kind), ['puddle']);
  assert.ok(level.falls.every(fall => fall.body.y === 90), 'all of it from the same pool');
  const stepped = flowOf([rectangle(400, 300, 715, 330, 'stone', 'deck'), rectangle(715, 330, 1000, 360, 'stone', 'step')]);
  assert.deepEqual(stepped.falls.map(fall => [fall.kind, fall.bottom]), [['front', 330], ['front', 700]], 'even when its edge catches a step down');
  const stopped = flowOf([deck], [{ ...source, flowsOn: false }]);
  assert.deepEqual([stopped.falls.length, stopped.streams.length, stopped.ends.length], [1, 0, 0], 'unless told to, it stops where it lands');
  assert.equal(flowOf([rectangle(400, 300, 1000, 500, 'stone', 'block')]).falls.length, 1, 'a thick block keeps it');

  const slope = polygon('slope', [[400, 260], [1000, 340], [1000, 370], [400, 290]]);
  const downhill = flowOf([slope]);
  assert.equal(downhill.falls[1].kind, 'end', 'down a slope it runs off the end');
  assert.equal(downhill.falls[1].side, 1);
  assert.ok(Math.abs(downhill.falls[1].edge - 1000) <= 4 && Math.abs(downhill.falls[1].bottom - 700) <= 2);
  const basin = { x: 900, y: 324, width: 100, depth: 12 };
  const caught = flowOf([slope], [source, basin]);
  assert.equal(caught.falls.length, 1);
  assert.equal(caught.ends[0].kind, 'pool', 'or into a pool on the way');
  assert.equal(caught.ends[0].pool?.x, 900);
  assert.ok(caught.streams[0].right <= 904, 'where the stream ends');

  const dip = flowOf([polygon('cradle', [[500, 260], [700, 320], [900, 260], [900, 300], [700, 350], [500, 300]])]);
  assert.equal(dip.streams[0].level, 312, 'it gathers in a dip');
  assert.deepEqual([dip.falls[1].left, dip.falls[1].right, dip.falls[1].bottom], [670, 730, 700], 'and spills over its front');
  const beside = { ...source, x: 620 };
  const both = normalizeTrail(flatTrail({ terrainBlocks: [ground, trough, deck], water: [source, beside] }));
  assert.equal(waterfalls(terrainGeometry(both), both.water).length, 3, 'two that meet go on as one');
  assert.deepEqual(flowEnds(terrainGeometry(both), both.water, both.water[1]).map(end => end.kind), ['joins']);
  const off = normalizeTrail(flatTrail({ terrainBlocks: [trough, slope], water: [source] }));
  assert.deepEqual(flowEnds(terrainGeometry(off), off.water, off.water[0]).map(end => end.kind), ['lost'], 'with nothing below the edge');

  const drawn = [];
  const ctx = /** @type {any} */ ({ fillRect: (...rect) => drawn.push(rect) });
  for (const stream of [...level.streams, ...downhill.streams, ...dip.streams]) for (const time of [0, 12.3]) {
    drawn.length = 0;
    drawStream(ctx, stream, time);
    assert.ok(drawn.length > 0 && drawn.flat().every(Number.isFinite));
    assert.ok(drawn.every(([x, y, width]) => x >= stream.left && x + width <= stream.right && y >= stream.top - 2), 'inside the stream');
  }
}

// What spills over the front is kept inside the pool, and is only drawn: it
// changes neither the hash nor the ride. With nowhere to land, it warns.
{
  assert.deepEqual(normalizeWater({ x: 0, y: 0, width: 100, depth: 20, spill: { width: 160, position: 180 } }).spill, { width: 100, position: 100 });
  assert.equal(normalizeWater({ x: 0, y: 0, width: 100, depth: 20, spill: { width: 60 } }).spill?.position, 50, 'in the middle by default');
  assert.equal('spill' in normalizeWater({ x: 0, y: 0, width: 100, depth: 20, spill: { width: 0, position: 10 } }), false);
  const body = { x: 600, y: 360, width: 400, depth: 80 };
  const still = pitTrail([body]);
  assert.equal(trailHash({ ...still, water: [{ ...body, spill: { width: 60, position: 10 }, pourLeft: true, pourRight: true, flowsOn: true }] }), trailHash(still));
  const warned = warnings(pitTrail([{ ...body, spill: { width: 60, position: 10 } }]));
  assert.ok(warned.some(text => text.includes('pours down its front')));
  assert.ok(warnings(flatTrail({ water: [{ x: 400, y: 310, width: 300, depth: 10, pourLeft: true }] })).some(text => text.includes('pours over its left side, but the drop is too small')));
  assert.ok(!warnings(pitTrail([body])).some(text => text.includes('pours')));
}

// Falling water soaks the rider and throws spray off them.
{
  const trail = normalizeTrail(flatTrail({
    start: { x: 120, y: 306, facing: 1 },
    terrainBlocks: [rectangle(0, 320, 3000, 620, 'stone', 'ground'), rectangle(0, 180, 300, 200, 'stone', 'trough')],
    water: [{ x: 0, y: 170, width: 300, depth: 10, spill: { width: 200, position: 40 } }],
  }));
  const ride = createRide(trail), effects = createEffects();
  effects.reset(trail);
  for (let step = 0; step < 1 / STEP; step++) effects.riderWetness(ride);
  assert.equal(effects.riderWet.head, 1, 'soaked through');
  assert.ok(effects.particles.length > 0, 'and splashing');

  const out = createRide({ ...trail, start: { ...trail.start, x: 500 } });
  const random = Math.random;
  try {
    Math.random = () => 0;
    effects.particles.length = 0;
    effects.riderWetness(out);
    const drops = effects.particles.filter(p => p.drip);
    assert.equal(drops.length, 3, 'both tyres and the frame shed water after the fall');
    assert.ok(drops.every(p => Number.isFinite(p.vx) && Number.isFinite(p.vy)));
    effects.reset(trail);
    effects.riderWetness(out);
    assert.equal(effects.particles.length, 0, 'a fresh bike is dry');
  } finally {
    Math.random = random;
  }
}

// A single drip disappears into the pool and leaves a small, visible ripple.
{
  const pond = normalizeTrail(pitTrail([{ x: 600, y: 360, width: 400, depth: 80 }]));
  const effects = createEffects(), calm = resolveWeather({ wind: 0 });
  for (const still of [true, false]) {
    effects.reset(pond);
    effects.particles.push({ x: 800, y: 359, vx: 0, vy: 120, life: 1, splatter: true, drip: true });
    effects.update(1 / 60, pond, still);
    effects.prune();
    assert.equal(effects.particles.length, 0);
    let peak = 0;
    for (let i = 0; i < 30; i++) {
      effects.water.step(1 / 60, calm);
      peak = Math.max(peak, Math.abs(effects.water.offset(800, 360)));
    }
    assert.equal(peak, still ? 0 : 2, 'one pixel of ripple unless motion is reduced');
  }
}

// Riding through water stirs up its surface.
{
  const ford = normalizeTrail(flatTrail({ water: [{ x: 400, y: 296, width: 300, depth: 24 }], weather: { wind: 0 } }));
  const ride = createRide(ford), effects = createEffects();
  effects.reset(ford);
  const still = resolveWeather(ford.weather);
  let stirred = false;
  for (let step = 0; step < 600 && ride.status === 'running' && !stirred; step++) {
    const speed = bikeSpeed(ride);
    stepRide(ride, { accelerating: true, leanInput: 0 });
    effects.waterWake(ride, speed);
    effects.water.step(STEP, still);
    stirred = Array.from({ length: 150 }, (_, i) => effects.water.offset(400 + i * 2, 296)).some((offset) => offset !== 0);
  }
  assert.ok(stirred, 'the wheels leave ripples');
}

// Going into deep water lets go of bubbles, which rise and pop at the surface;
// wading through a ford doesn't, and with reduced motion they stay put and fade.
{
  const bubblesFrom = (trail, still = false) => {
    const ride = createRide(normalizeTrail(trail)), effects = createEffects();
    effects.reset(ride.trail);
    let most = 0, popped = 0, highest = Infinity;
    for (let step = 0; step < 900; step++) {
      const speed = bikeSpeed(ride);
      for (const event of stepRide(ride, ride.ragdoll ? {} : { accelerating: true, leanInput: 0 }))
        if (event.type === 'splash') effects.splash(event.x, event.y, event.speed, event.rider);
      effects.waterWake(ride, speed);
      effects.update(STEP, ride.trail, still);
      most = Math.max(most, effects.bubbles.length);
      popped += effects.bubbles.filter(bubble => bubble.popped && bubble.life > 0).length;
      for (const bubble of effects.bubbles) highest = Math.min(highest, bubble.y);
    }
    return { most, popped, highest, left: effects.bubbles.length };
  };
  const deep = bubblesFrom(pitTrail([{ x: 600, y: 330, width: 400, depth: 110 }]));
  assert.ok(deep.most > 10, `a crash into deep water lets go of bubbles (${deep.most})`);
  assert.ok(deep.popped > 0 && deep.highest >= 330 - 6, 'they pop at the surface, not above it');
  const ford = bubblesFrom(flatTrail({ water: [{ x: 400, y: 296, width: 300, depth: 24 }] }));
  assert.equal(ford.most, 0, 'wading through a ford makes none');
  const still = bubblesFrom(pitTrail([{ x: 600, y: 330, width: 400, depth: 110 }]), true);
  assert.ok(still.most > 0 && still.popped === 0, 'with reduced motion they fade where they are');
}

// Riding through a ford soaks the rider's boots and legs, not their head;
// out of it they drip, and dry off slowly.
{
  const ford = normalizeTrail(flatTrail({ water: [{ x: 400, y: 296, width: 300, depth: 24 }] }));
  const ride = createRide(ford), effects = createEffects();
  effects.reset(ford);
  const wettest = { boots: 0, legs: 0, body: 0, head: 0 };
  let leftAt = null, dripped = 0;
  for (let step = 0; step < 2000 && ride.status === 'running'; step++) {
    stepRide(ride, { accelerating: true, leanInput: 0 });
    const drops = effects.particles.length;
    effects.riderWetness(ride);
    if (leftAt !== null) dripped += effects.particles.length - drops;
    for (const part of Object.keys(wettest)) wettest[part] = Math.max(wettest[part], effects.riderWet[part]);
    if (leftAt === null && ride.rear.x > 760) leftAt = { step, wet: { ...effects.riderWet } };
    if (leftAt && step - leftAt.step === Math.round(2 / STEP)) break;
  }
  assert.ok(leftAt, 'the bike gets through the ford');
  assert.equal(wettest.boots, 1, 'the boots are soaked');
  assert.ok(wettest.legs > 0.4, 'the legs are wet');
  assert.equal(wettest.head, 0, 'the head stays dry');
  assert.ok(dripped > 0, 'the rider drips once out of the water');
  const drying = leftAt.wet.boots - effects.riderWet.boots;
  assert.ok(drying > 0.1 && drying < 0.3, `two seconds out of the water dry the boots a little (${drying.toFixed(2)})`);
  effects.reset(ford);
  assert.deepEqual({ ...effects.riderWet }, { boots: 0, legs: 0, body: 0, head: 0 }, 'a new ride starts dry');
}

// The rainbow in a fall's spray: the same on both sides, within its bounds, in
// front of the falls, and only there while the sun is out.
{
  const [left, top, right, bottom] = RAINBOW_BOUNDS;
  const cells = new Set();
  drawRainbow({
    pixelRect: (x, y, width, height, color) => {
      assert.ok([x, y, width, height].every(value => value % 2 === 0), 'the rainbow is on the art grid');
      assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, 'the rainbow is within its bounds');
      assert.match(color, /^#[0-9a-f]{8}$/, 'the rainbow is see-through');
      cells.add(`${x},${y},${color}`);
    },
  });
  for (const cell of cells) {
    const [x, y, color] = cell.split(',');
    assert.ok(cells.has(`${-Number(x) - 2},${y},${color}`), 'its two sides match');
  }
  assert.ok(PROP_RISE.rainbow >= -top && (PROP_HANG.rainbow ?? 0) >= bottom);
  assert.ok(OVERHANGING_PROPS.has('rainbow'));

  const weather = resolveWeather({ sun: 0.7 });
  const noon = rainbowGlow({ clock: 12, weather });
  assert.ok(noon > 0.9 && noon <= 1);
  assert.equal(rainbowGlow({ clock: 0, weather }), 0, 'there is none at night');
  assert.equal(rainbowGlow({ clock: 12, weather: resolveWeather({ sun: 0 }) }), 0, 'nor without sun');
  assert.ok(rainbowGlow({ clock: 12, weather, clouded: 0.5 }) < noon, 'a cloud over the sun fades it');
  for (let time = 0; time < 20; time += 0.5) assert.ok(rainbowGlow({ time, clock: 12, weather }, 0.3) <= 1);
  assert.deepEqual(validateTrail(normalizeTrail(flatTrail({ props: [{ type: 'rainbow', x: 600, y: 320, layer: 'back' }] }))).filter(({ text }) => /unknown type/.test(text)), []);
}

console.log('Water tests passed.');
