// Street and rooftop props, and the graffiti: their art stays on the art grid
// and within the bounds it is cached in, what stands on a slope reaches the
// ground, and what turns, flutters or changes is still at time 0.
import assert from 'node:assert/strict';
import { canFlip, normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { canRotate, isPaintOnly } from '../js/prop-rules.js';
import { paintedBounds } from '../js/painted-props.js';
import { GRAFFITI_PIECES } from '../js/graffiti-props.js';
import {
  AERIAL_BOUNDS,
  AIR_CONDITIONER_BOUNDS,
  BUS_STOP_BOUNDS,
  CAFE_BOUNDS,
  CHIMNEYS,
  DISH_BOUNDS,
  FRAMES,
  ROOF_FAN_BOUNDS,
  TRAFFIC_BOUNDS,
  TRAFFIC_LAMPS,
  VENT_PIPES_BOUNDS,
  airConditionerFrame,
  chimneyBounds,
  drawAerial,
  drawAerialFoot,
  drawAirConditioner,
  drawBusStop,
  drawCafeTable,
  drawChimney,
  drawChimneyLead,
  drawDish,
  drawPoster,
  drawRoofFan,
  drawTrafficFoot,
  drawTrafficLamps,
  drawTrafficLight,
  drawVentPipes,
  parasolFrame,
  roofFanFrame,
  trafficLit,
} from '../js/street-props.js';

/** The rectangles `draw` draws, each checked to be on the art grid. */
function rects(name, draw) {
  const list = [];
  draw({
    pixelRect: (x, y, width, height, color) => {
      for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
      assert.ok(width > 0 && height > 0, `${name} draws nothing empty`);
      assert.match(color, /^(#[0-9a-f]{6}|rgba\(.+\))$/, `${name} draws in a colour`);
      list.push([x, y, x + width, y + height, color]);
    },
  });
  assert.ok(list.length, `${name} draws something`);
  return list;
}
function staysWithin(name, draw, [left, top, right, bottom]) {
  for (const [x0, y0, x1, y1] of rects(name, draw))
    assert.ok(x0 >= left && y0 >= top && x1 <= right && y1 <= bottom, `${name} at ${[x0, y0, x1, y1]} is within its bounds`);
}
const frames = Array.from({ length: FRAMES }, (_, frame) => frame);

// Cached art is cut off at its bounds, so all of it has to fit.
for (const type of Object.keys(CHIMNEYS)) staysWithin(type, (tools) => drawChimney(tools, type), chimneyBounds(type));
for (const frame of frames) {
  staysWithin('roof fan', (tools) => drawRoofFan(tools, frame), ROOF_FAN_BOUNDS);
  staysWithin('air conditioner', (tools) => drawAirConditioner(tools, frame), AIR_CONDITIONER_BOUNDS);
}
for (const frame of [null, ...frames]) staysWithin('café table', (tools) => drawCafeTable(tools, frame), CAFE_BOUNDS);
staysWithin('vent pipes', drawVentPipes, VENT_PIPES_BOUNDS);
staysWithin('aerial', drawAerial, AERIAL_BOUNDS);
staysWithin('satellite dish', drawDish, DISH_BOUNDS);
staysWithin('traffic light', drawTrafficLight, TRAFFIC_BOUNDS);
staysWithin('bus stop', drawBusStop, BUS_STOP_BOUNDS);
staysWithin('poster', drawPoster, BUS_STOP_BOUNDS);
for (const [type, { bounds, draw }] of Object.entries(GRAFFITI_PIECES)) {
  staysWithin(type, draw, bounds);
  assert.ok(isPaintOnly(type), `${type} is painted on the rock`);
  assert.deepEqual(paintedBounds(type), bounds);
}

// What stands upright on a slope is drawn live down to it.
for (const slope of [-0.5, 0, 0.5]) {
  const ground = (x) => x * slope;
  for (const [name, draw] of [
    ['chimney lead', (tools) => drawChimneyLead(tools, 'chimney', ground)],
    ['aerial foot', (tools) => drawAerialFoot(tools, ground)],
    ['traffic light foot', (tools) => drawTrafficFoot(tools, ground)],
  ]) {
    const list = rects(name, draw);
    for (const end of [Math.min, Math.max]) {
      const x = end(...list.map(([x0]) => x0));
      const lowest = Math.max(...list.filter(([x0]) => x0 === x).map(([, , , bottom]) => bottom));
      assert.ok(Math.abs(lowest - ground(x + 1)) <= 2, `${name} meets the ground at ${x}`);
    }
  }
}

// The fans turn, the roof's faster in a stronger wind, and start from rest.
{
  assert.equal(airConditionerFrame(0, 0.7), airConditionerFrame(0, 0.2));
  assert.equal(roofFanFrame(0, 0.1, 0.3), roofFanFrame(0, 1, 0.3), 'still at time 0, whatever the wind');
  const changes = (frameAt) => {
    let count = 0;
    for (let time = 1; time < 21; time += 0.02) if (frameAt(time) !== frameAt(time + 0.02)) count++;
    return count;
  };
  assert.ok(changes((time) => airConditionerFrame(time, 0.2)) > 20);
  assert.ok(changes((time) => roofFanFrame(time, 1, 0.2)) > 2 * changes((time) => roofFanFrame(time, 0.1, 0.2)));
  // The parasol flutters in a breeze only.
  assert.equal(parasolFrame(0, 1, 1, 0.2), null);
  assert.equal(parasolFrame(5, 0, 1, 0.2), null);
  assert.ok(changes((time) => parasolFrame(time, 0.5, -1, 0.2)) > 20);
}

// The traffic light goes round in order, and only what is lit is drawn lit.
{
  assert.deepEqual(trafficLit(0, 0.8), ['red'], 'red at time 0');
  const seen = [];
  for (let time = 0.01; time < 12; time += 0.05) {
    const lit = trafficLit(time).join(' ');
    if (seen.at(-1) !== lit) seen.push(lit);
  }
  assert.deepEqual(seen, ['red', 'red yellow', 'green', 'yellow']);
  for (const signal of Object.keys(TRAFFIC_LAMPS)) {
    const [cx, cy] = TRAFFIC_LAMPS[signal];
    assert.ok(rects(signal, (tools) => drawTrafficLamps(tools, [signal])).some(([x, y]) => Math.abs(x - cx) <= 4 && Math.abs(y - cy) <= 4));
  }
}

// They are known prop types, all lit from the right, so none of them flips.
{
  const types = [
    ...Object.keys(GRAFFITI_PIECES), ...Object.keys(CHIMNEYS),
    'roof-fan', 'air-conditioner', 'vent-pipes', 'aerial', 'satellite-dish', 'cafe-table', 'traffic-light', 'bus-stop',
  ];
  const trail = normalizeTrail({
    name: 'test', finish: { x: 2800, y: null }, apples: [], spikes: [],
    terrainBlocks: [rectangle(0, 320, 3000, 620, 'brick', 'ground')],
    start: { x: 120, y: null, facing: 1 }, props: types.map((type, i) => ({ type, x: 300 + i * 120, y: null, layer: 'back' })),
  });
  const warnings = validateTrail(trail).filter((m) => m.type === 'warning');
  assert.ok(!warnings.some((m) => /unknown type/.test(m.text)), warnings.map((m) => m.text).join('\n'));
  assert.ok(types.every((type) => canRotate(type) && !canFlip(type)));
}

console.log('Street tests passed.');
