// The fireworks for a new world record: where they go off, by what the view
// has room for, and in headless Chrome the outline of the scene that hides
// them and a whole show from the first rocket to the last star.
//
//   node scripts/test-fireworks.mjs
import assert from 'node:assert/strict';
import { planShow } from '../js/fireworks-plan.js';
import { openMenuPage } from './lib/menu-page.mjs';
import { blockTrail, rectangle } from './lib/terrain-fixtures.mjs';

// --- Where they go off -------------------------------------------------------
const width = 440, height = 240;
const card = { left: 160, right: 280, top: 70, bottom: 205 };
/** A repeatable Math.random (mulberry32). */
const seeded = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** A plan for a view whose pixels `sky` and `cave` say are solid. */
const plan = ({ sky, cave = sky, ...view }, seed) => planShow({
  width, height, card, notices: [], rider: { x: 100, y: 160 }, ...view,
  outline: inCave => ({ canvas: null, solid: Uint8Array.from({ length: width * height }, (_, at) => Number((inCave ? cave : sky)(at % width, Math.floor(at / width)))) }),
}, seeded(seed));
const within = (x, y, [left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom;

for (let seed = 1; seed <= 20; seed++) {
  const open = plan({ sky: (x, y) => y > 190 }, seed);
  assert.equal(open.setting, 'sky');
  assert.ok(open.places.every(({ y }) => y < height * .4), 'in the open they burst high in the sky');
  assert.ok(open.places[0].x < card.left && open.places[1].x > card.right, 'the first two go off either side of the card');
  assert.ok(open.places.every(place => place.open > .5), 'in sight, not behind the card');

  // A wall hides the left half of the sky: they all go off in the rest.
  const walled = plan({ sky: (x, y) => x < 220 || y > 190 }, seed);
  assert.equal(walled.setting, 'sky');
  assert.ok(walled.places.every(({ x }) => x > 220), 'where there is sky');

  // Two caves with a floor between them, the rider in the lower one.
  const chamber = [20, 80, 150, 180], above = [0, 0, 440, 60];
  const cave = plan({ sky: () => true, cave: (x, y) => !within(x, y, chamber) && !within(x, y, above) }, seed);
  assert.equal(cave.setting, 'cave');
  assert.ok(cave.places.every(({ x, y }) => within(x, y, chamber) && y <= 160), 'only in the rider\'s own cave, over them');
  assert.ok(cave.places[0].radius < open.places[0].radius * .8, 'and smaller');

  const buried = plan({ sky: () => true }, seed);
  assert.equal(buried.setting, 'front', 'with no room behind anything they go off in front');
  assert.equal(buried.outline, null);
  assert.ok(buried.places.every(({ x, y }) => within(x, y, [0, 0, width, height]) && !within(x, y, [card.left, card.top, card.right, card.bottom])), 'beside the card');
}
{
  // A phone: the card fills the width, so they go off over it.
  const phone = planShow({
    width: 195, height: 243, card: { left: 8, right: 187, top: 122, bottom: 333 }, notices: [], rider: { x: 60, y: 160 },
    outline: () => ({ canvas: null, solid: new Uint8Array(195 * 243) }),
  }, seeded(1));
  assert.equal(phone.setting, 'sky');
  assert.ok(phone.places.every(({ y }) => y < 122), 'over the card on a phone');
}
console.log('ok   where the fireworks go off');

// --- The outline and a show ----------------------------------------------------
const { check, finish, load, page } = await openMenuPage('Fireworks test');
await load(800, 600);
// Ground from y 300, and a back wall over its right half.
const trail = blockTrail([
  rectangle(-2000, 300, 2000, 900, 'grass', 'ground'),
  { ...rectangle(0, 0, 200, 300, 'concrete', 'back'), layer: 'back' },
]);
const seen = await page(`
  const { createRenderer } = await import('/js/render.js'), { createEffects } = await import('/js/effects.js');
  const { createFireworks } = await import('/js/fireworks.js'), { parkedRide } = await import('/js/scene-preview.js');
  const trail = ${JSON.stringify(trail)};
  const scene = document.createElement('canvas'), renderer = createRenderer(scene, { still: true }), effects = createEffects();
  // 400 by 400 world units, two device pixels for each of the art's.
  renderer.setViewport(400, 400, 2);
  renderer.reset(trail, 1);
  effects.reset(trail);
  const frame = { ride: parkedRide(trail), ghost: null, camera: { follow() {}, view: () => ({ x: -200, y: 0 }) }, effects, state: 'ready', full: true, debug: false };
  renderer.draw({ ...frame, dt: 0 });
  const at = ({ solid }, x, y) => solid[y * 200 + x];
  const sky = renderer.outline(frame, false), cave = renderer.outline(frame, true);
  const outline = { size: [sky.canvas.width, sky.canvas.height], sky: [at(sky, 40, 60), at(sky, 150, 60), at(sky, 40, 180)], cave: [at(cave, 40, 60), at(cave, 150, 60), at(cave, 40, 180)] };

  const layer = document.createElement('canvas'), card = document.createElement('div');
  scene.style.cssText = 'position: fixed; left: 0; top: 0; width: 400px; height: 400px';
  card.style.cssText = 'position: fixed; left: 130px; top: 200px; width: 140px; height: 150px';
  document.body.append(scene, card, layer);
  const launched = [], burst = [];
  const fireworks = createFireworks(layer, { onLaunch: (x, flight) => launched.push(x, flight), onBurst: x => burst.push(x) });
  let staged = 0;
  const stage = () => { staged++; return { scene, card, pills: [], notices: [], rider: { x: 200, y: 280 }, pixel: 2, bright: true, outline: cave => renderer.outline(frame, cave) }; };
  fireworks.step(1, stage);
  const before = [fireworks.active(), staged];
  fireworks.play();
  let seconds = 0, lit = 0;
  const shown = [];
  while (fireworks.active() && seconds < 20) {
    fireworks.step(1 / 30, stage);
    seconds += 1 / 30;
    if (fireworks.active() && Math.abs(seconds - 1.5) < 1 / 60) {
      shown.push(layer.hidden, layer.width, layer.height, layer.style.width);
      lit = layer.getContext('2d').getImageData(0, 0, 200, 200).data.filter((value, i) => i % 4 === 3 && value === 255).length;
      fireworks.refit();
    }
  }
  return { outline, before, launched, burst, seconds, staged, shown, lit, hidden: layer.hidden };`);
check('the outline has a pixel for each of the art\'s', seen.outline.size.join() === '200,200', JSON.stringify(seen.outline));
check('the land and a back wall stand in front of the sky', seen.outline.sky.join() === '0,1,1', JSON.stringify(seen.outline));
check('only the land stands in front of a cave\'s back wall', seen.outline.cave.join() === '0,0,1', JSON.stringify(seen.outline));
check('nothing happens before a record', !seen.before[0] && seen.before[1] === 0);
check('the layer is fitted to the scene, pixel for pixel', seen.shown.join() === 'false,200,200,400px', JSON.stringify(seen.shown));
check('the stars are drawn', seen.lit > 50, String(seen.lit));
check('each rocket is heard going up and bursting', seen.launched.length === 26 && seen.burst.length === 13 && seen.burst.every(x => x >= 0 && x <= 1), JSON.stringify([seen.launched.length, seen.burst.length]));
check('the show is planned once, and again when the view changes', seen.staged === 2, String(seen.staged));
check('it ends by itself and clears away', seen.seconds > 7 && seen.seconds < 10 && seen.hidden, String(seen.seconds));
await finish();
