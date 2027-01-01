// Scaffolds, trestles, posts and pergolas fit themselves to where they stand: a scaffold's lifts
// sit on the planks laid across its row, or it rises to the wall behind it, or
// stands alone in the open; a trestle's posts, and a post of its own, reach from
// the ground up to what is built over them; each of a pergola's posts runs down
// to its own ground. Their art stays on the art grid and within its bounds.
import assert from 'node:assert/strict';
import { normalizeTrail, validateTrail } from '../js/trail-schema.js';
import { rectangle } from './lib/terrain-fixtures.mjs';
import { canRotate } from '../js/prop-rules.js';
import { propSpan, propWallFit } from '../js/prop-placement.js';
import {
  SCAFFOLDS,
  TRESTLE_BAY,
  POSTS,
  POST_ALONE,
  drawPost,
  drawScaffolding,
  drawScaffoldingTimber,
  drawScaffoldBucket,
  drawTrestle,
  drawHeavyTrestle,
  scaffoldLifts,
  scaffoldTop,
} from '../js/scaffold-props.js';
import { PERGOLA, PERGOLAS, PERGOLA_BOUNDS, drawPergola } from '../js/garden-props.js';

// Ground at 400 everywhere.
const ground = () => rectangle(-2000, 400, 4000, 800, 'stone', 'ground');
const trail = (blocks, props) => normalizeTrail({
  name: 'test', finish: { x: 3000, y: null }, apples: [], spikes: [],
  terrainBlocks: [ground(), ...blocks],
  start: { x: 0, y: null, facing: 1 }, props,
});
// On the ground: with no y a scaffold would stand on the topmost plank across it.
const prop = (type, x, y = 400) => ({ type, x, y, layer: 'back' });
const back = (block) => ({ ...block, layer: 'back' });
const heights = (fit) => fit.lifts.map(({ y }) => -y);

for (const type of Object.keys(SCAFFOLDS)) {
  const { lift, rail, alone } = SCAFFOLDS[type];

  // Out in the open it stands its usual number of lifts, each of its own boards.
  {
    const t = trail([], [prop(type, 500)]);
    const fit = propWallFit(t, t.props[0]);
    assert.deepEqual(heights(fit), Array.from({ length: alone }, (_, i) => (i + 1) * lift), `${type} alone`);
    assert.ok(fit.lifts.every(({ own }) => own), `${type} alone lays its own boards`);
    assert.equal(scaffoldTop(type, fit.lifts), -alone * lift - rail);
    assert.deepEqual(validateTrail(t).filter((m) => m.type === 'error' && /prop/i.test(m.text)), [], `${type} is a known prop`);
    assert.ok(!canRotate(type), `${type} keeps its own angle`);
  }

  // Against a back wall it rises to the wall's top, in whole lifts.
  {
    const t = trail([back(rectangle(200, 100, 800, 420, 'brick', 'facade'))], [prop(type, 500)]);
    const fit = propWallFit(t, t.props[0]);
    const top = heights(fit).at(-1);
    assert.ok(top <= 300 + lift / 2 && top + lift > 300 + lift / 2, `${type} reaches the wall's top (${heights(fit)})`);
    assert.ok(fit.lifts.length > alone, `${type} is taller than alone against a tall wall`);
  }

  // Terrain planks across it set its lifts; a pallet just above a plank doesn't.
  {
    const planks = [
      rectangle(300, 305, 700, 312, 'wood', 'low'),
      rectangle(450, 275, 490, 305, 'brick', 'pallet'),
      rectangle(300, 120, 700, 128, 'wood', 'high'),
    ];
    const t = trail(planks, [prop(type, 500)]);
    const fit = propWallFit(t, t.props[0]);
    assert.equal(heights(fit)[0], 96, `${type} rests on the low plank (${heights(fit)})`);
    assert.equal(heights(fit).at(-1), 280, `${type} reaches the high plank (${heights(fit)})`);
    assert.ok(!heights(fit).includes(126), `${type} ignores the pallet`);
    // Between planks far apart it adds a lift of its own boards.
    assert.ok(fit.lifts.some(({ own }) => own), `${type} fills the gap between planks`);
    assert.ok(fit.lifts.filter(({ y }) => y === -96 || y === -280).every(({ own }) => !own), `${type} lays no boards on a plank`);
  }

  // Copies side by side measure as one row, so a plank over one lines up the others.
  {
    const width = SCAFFOLDS[type].posts.at(-1) - SCAFFOLDS[type].posts[0];
    const t = trail([rectangle(0, 300, 200, 308, 'wood', 'plank')], [prop(type, 100), prop(type, 100 + width), prop(type, 100 + width * 2)]);
    const fits = t.props.map((p) => propWallFit(t, p));
    for (const fit of fits) assert.deepEqual(heights(fit), heights(fits[0]), `${type} lifts line up along the row`);
    assert.equal(heights(fits[2])[0], 100);
    // One a gap away is a scaffold of its own.
    const apart = trail([rectangle(0, 300, 200, 308, 'wood', 'plank')], [prop(type, 100), prop(type, 100 + width * 3)]);
    assert.deepEqual(heights(propWallFit(apart, apart.props[1])), Array.from({ length: alone }, (_, i) => (i + 1) * lift));
    // Moving a copy fits the row again.
    const moving = trail([rectangle(0, 300, 200, 308, 'wood', 'plank')], [prop(type, 100), prop(type, 100 + width * 3)]);
    const far = moving.props[1];
    propWallFit(moving, far);
    far.x = 100 + width;
    assert.equal(heights(propWallFit(moving, far))[0], 100, `${type} refits when it joins a row`);
  }

  // Its span covers its art, and the art stays on the grid and inside its sprite.
  {
    const t = trail([], [prop(type, 500)]);
    const fit = propWallFit(t, t.props[0]);
    const [rise] = propSpan(type, fit);
    assert.ok(rise >= -scaffoldTop(type, fit.lifts), `${type} span covers its top`);
    const { posts } = SCAFFOLDS[type];
    const bounds = [posts[0] - 28, scaffoldTop(type, fit.lifts) - 16, posts.at(-1) + 28, 4];
    const draw = type === 'scaffolding' ? drawScaffolding : drawScaffoldingTimber;
    checkArt(type, (tools) => draw(tools, fit.lifts, () => 0, 0.3), bounds);
    checkArt(type, (tools) => draw(tools, fit.lifts, () => 0, 0.8), bounds);
  }
}

// The bucket hangs halfway down the timber scaffold, and swings with the wind.
{
  const lifts = scaffoldLifts('scaffolding-timber', [], null);
  const still = [], swung = [];
  drawScaffoldBucket({ pixelRect: (...r) => still.push(r.join()), pixelPath: () => {} }, lifts, 0);
  drawScaffoldBucket({ pixelRect: (...r) => swung.push(r.join()), pixelPath: () => {} }, lifts, 6);
  assert.notDeepEqual(still, swung, 'the bucket swings');
}

// A trestle's posts reach from the ground up to the ramp over them, wherever
// along the ramp it stands, whether placed under the ramp or on it.
{
  // A ramp rising to the right, 8 thick, over the ground at 400.
  const ramp = { ...rectangle(0, 0, 1, 1, 'wood', 'ramp'), outer: { id: 'ramp-outer', nodes: [[0, 380], [800, 60], [800, 68], [0, 388]].map(([x, y], i) => ({ id: `r${i}`, x, y, mode: 'corner', in: null, out: null, edge: 'straight' })) } };
  const t = trail([ramp], [prop('trestle', 200, 400), prop('trestle', 200, 250), prop('trestle', 200, null)]);
  const top = (x) => 380 - (x / 800) * 320, underside = (x) => top(x) + 8;
  // On the ground, in the air under the ramp, and on the ramp itself.
  const anchors = [400, 250, top(200)];
  const fits = t.props.map((p) => propWallFit(t, p));
  fits.forEach((fit, index) => {
    fit.posts.forEach((post, i) => {
      assert.ok(post, `trestle ${index} has post ${i}`);
      assert.ok(Math.abs(post.floor + anchors[index] - 400) < 1, `trestle ${index} post ${i} stands on the ground`);
      assert.ok(Math.abs(post.roof + anchors[index] - underside(200 + i * TRESTLE_BAY)) < 2, `trestle ${index} post ${i} reaches the ramp`);
    });
  });
  const fit = fits[0];
  // Out in the open, with nothing built over it, it has no posts.
  const open = trail([], [prop('trestle', 200, 400)]);
  assert.deepEqual(propWallFit(open, open.props[0]).posts, [null, null]);
  assert.ok(!canRotate('trestle'));
  const [rise, hang] = propSpan('trestle', fit);
  assert.ok(rise >= Math.max(...fit.posts.map((post) => -post.roof)) && hang >= 0, 'its span covers its posts');
  const highest = Math.min(...fit.posts.map((post) => post.roof)) - 8;
  checkArt('trestle', (tools) => drawTrestle(tools, fit.posts), [-12, highest, TRESTLE_BAY + 12, 8]);

  // A heavy one fits itself the same way. Its beams stay under the ramp, and line
  // up with the next bay's.
  const heavy = trail([ramp], [prop('trestle-heavy', 400, 400), prop('trestle-heavy', 400 + TRESTLE_BAY, 400)]);
  assert.ok(!canRotate('trestle-heavy'));
  const bays = heavy.props.map((p) => propWallFit(heavy, p));
  assert.deepEqual(bays[0].posts[1], bays[1].posts[0], 'bays side by side share a post');
  const beams = bays.map(({ posts }, bay) => {
    const roofs = posts.map((post) => post.roof), levels = new Set();
    checkArt('trestle-heavy', (tools) => drawHeavyTrestle(tools, posts), [-12, Math.min(...roofs) - 8, TRESTLE_BAY + 12, 8]);
    drawHeavyTrestle({
      pixelRect: (x, y, w) => {
        if (w <= 16) return;
        levels.add(y);
        for (const end of [x, x + w]) assert.ok(y > roofs[0] + ((roofs[1] - roofs[0]) * end) / TRESTLE_BAY, `a beam of bay ${bay} stays under the ramp`);
      },
      pixelPath: () => {},
    }, posts);
    return levels;
  });
  assert.ok(beams[0].size && [...beams[0]].every((y) => beams[1].has(y)), 'the beams line up from bay to bay');
}

// A post reaches from the ground up to the awning over it, whether placed under
// the awning or on it, and stands its own height out in the open.
{
  const awning = rectangle(100, 200, 300, 230, 'wood', 'awning');
  for (const type of Object.keys(POSTS)) {
    const t = trail([awning], [prop(type, 200, 400), prop(type, 200, 330), prop(type, 200, null), prop(type, 600, 400)]);
    const [on, below, above, open] = t.props.map((p) => propWallFit(t, p));
    assert.deepEqual(on, { floor: 0, roof: -170 });
    assert.deepEqual(below, { floor: 70, roof: -100 });
    assert.deepEqual(above, { floor: 200, roof: 30 });
    assert.deepEqual(open, { floor: 0, roof: -POST_ALONE });
    assert.ok(!canRotate(type));
    for (const fit of [on, below, above, open]) {
      const [rise, hang] = propSpan(type, fit);
      checkArt(type, (tools) => drawPost(tools, type, fit), [-POSTS[type], -rise, POSTS[type], hang]);
    }
  }
}

// Each of a pergola's posts stands on its own ground, on a roof sloping down
// to the right.
{
  const roof = { ...rectangle(0, 0, 1, 1, 'rooftile', 'roof'), outer: { id: 'roof-outer', nodes: [[0, 180], [400, 220], [400, 260], [0, 260]].map(([x, y], i) => ({ id: `p${i}`, x, y, mode: 'corner', in: null, out: null, edge: 'straight' })) } };
  for (const type of Object.keys(PERGOLAS)) {
    const t = trail([roof], [prop(type, 200, 200)]);
    const { grounds } = propWallFit(t, t.props[0]);
    grounds.forEach((ground, i) => assert.ok(Math.abs(ground - PERGOLA.posts[i] / 10) < 1, `${type} post ${i} stands on the roof`));
    const [left, top, right] = PERGOLA_BOUNDS;
    const [rise, hang] = propSpan(type, { grounds });
    assert.ok(rise >= -top);
    checkArt(type, (tools) => drawPergola(tools, type, grounds, 200), [left, top, right, hang]);
  }
}

/** Checks `draw` draws something, all of it on the art grid and within `bounds`. */
function checkArt(name, draw, [left, top, right, bottom]) {
  let count = 0;
  const pixelRect = (x, y, width, height) => {
    for (const value of [x, y, width, height]) assert.ok(value % 2 === 0, `${name} is on the art grid (${x}, ${y}, ${width}, ${height})`);
    assert.ok(x >= left && y >= top && x + width <= right && y + height <= bottom, `${name} stays in its bounds (${x}, ${y}, ${width}, ${height})`);
    count++;
  };
  const pixelPath = (points) => {
    for (const [x, y] of points) assert.ok(x >= left && y >= top && x <= right && y <= bottom, `${name} path stays in its bounds (${x}, ${y})`);
  };
  draw({ pixelRect, pixelPath });
  assert.ok(count, `${name} draws something`);
}

console.log('scaffolds: ok');
