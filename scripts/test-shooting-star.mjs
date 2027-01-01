// The shooting star: only on a clear night, for about one ride in ten and the
// same one for the same ride, and drawn on the art grid until it burns out.
import assert from 'node:assert/strict';
import { normalizeTrail } from '../js/trail-schema.js';
import { STAR_CHANCE, STAR_SECONDS, clearNight, drawShootingStar, rideStar } from '../js/shooting-star.js';

const sky = (timeOfDay, weather = {}) => normalizeTrail({ name: 'test', timeOfDay, weather: { clouds: 0.3, ...weather } });
const night = sky(0);

assert.ok(clearNight(night));
assert.ok(clearNight(sky(22, { rain: 0.05 })), 'a few drops leave the sky clear');
for (const hour of [6, 12, 19, 20]) assert.ok(!clearNight(sky(hour)), `no shooting star at ${hour}`);
for (const weather of [{ clouds: 0.6 }, { rain: 0.3 }, { snow: 0.2 }, { fog: 0.3 }, { lightning: 0.5 }])
  assert.ok(!clearNight(sky(0, weather)), `no shooting star with ${JSON.stringify(weather)}`);

// Seeds spread as the game draws them.
const rides = 20000, seeds = Array.from({ length: rides }, (_, index) => Math.floor((index / rides) * 2 ** 31));
const stars = seeds.map(seed => rideStar(night, seed)).filter(Boolean);
assert.ok(Math.abs(stars.length / rides - STAR_CHANCE) < 0.01, `${stars.length} of ${rides} rides see one`);
assert.deepEqual(new Set(stars.map(star => star.dir)), new Set([-1, 1]), 'they go both ways');
const withStar = seeds.find(seed => rideStar(night, seed));
assert.deepEqual(rideStar(night, withStar), rideStar(night, withStar), 'a ride watched again has the same one');
assert.equal(rideStar(sky(12), withStar), null);

/** What is drawn of `star` at `age`, as [x, y, alpha]. */
function picture(star, age, width, height) {
  const pixels = [];
  const ctx = { globalAlpha: 1, save() {}, restore() {} };
  drawShootingStar(/** @type {any} */ (ctx), (x, y, w, h, color) => {
    for (const value of [x, y, w, h]) assert.ok(value % 2 === 0, 'it is on the art grid');
    assert.match(color, /^#[0-9a-f]{6}$/);
    assert.ok(ctx.globalAlpha > 0 && ctx.globalAlpha <= 1);
    pixels.push([x, y, ctx.globalAlpha]);
  }, star, age, width, height);
  return pixels;
}

// A laptop's view and a phone's.
for (const [width, height] of [[1440, 785], [390, 421]]) for (const star of stars.slice(0, 200)) {
  assert.equal(picture(star, -0.01, width, height).length, 0, 'nothing before it lights up');
  assert.equal(picture(star, STAR_SECONDS, width, height).length, 0, 'nothing once it has burnt out');
  for (let age = 0; age < STAR_SECONDS; age += 1 / 60) {
    const pixels = picture(star, age, width, height);
    assert.ok(pixels.length, 'it is there all the way');
    for (const [, y] of pixels) assert.ok(y >= 0 && y < height / 2, 'it stays in the upper half of the view');
  }
  const [x] = picture(star, 0, width, height)[0];
  assert.ok(x >= 0 && x < width, 'it lights up in view');
}
console.log('shooting star: clear nights only, one ride in ten, on the art grid');
