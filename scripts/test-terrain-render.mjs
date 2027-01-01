// The terrain renderer: block art is rasterised from the same compiled union
// that physics collides with, so these check the pixels against the physics,
// and the chunk cache against a stub canvas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildDom, createContextStub, installGlobals } from './lib/editor-harness.mjs';
import { SPIRAL_NODES, polygonBlock, rectangle, blockTrail } from './lib/terrain-fixtures.mjs';

const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
let failures = 0;
const check = (label, condition, detail = '') => {
  if (!condition) { failures++; console.log('FAIL', label, detail); }
  else console.log('ok  ', label);
};

buildDom(html);
const dom = installGlobals();
for (const match of html.matchAll(/\bid="([^"]+)"/g)) dom.element(match[1]);
const context = createContextStub();
// What a worker sends back: the pixels last put on a canvas, closed once the
// renderer is done with them.
globalThis.OffscreenCanvas = class {
  constructor(width, height) { this.width = width; this.height = height; }
  getContext() { return context; }
  transferToImageBitmap() {
    const bitmap = { pixels: context.calls.findLast(call => call[0] === 'putImageData')[1], closed: false, close() { this.closed = true; } };
    return bitmap;
  }
};

const { chunkPainterThread, createTerrainRenderer, rasterizeTerrainChunk } = await import('../js/terrain-render.js');
const { normalizeTrail } = await import('../js/trail-schema.js');
const { breakTerrainBlock, terrainGeometry, invalidateTerrain, terrainAt, updateTerrain } = await import('../js/terrain.js');
const { rideTerrain } = await import('../js/glass.js');
const { terrainSolidAt } = await import('../js/terrain-runtime.js');
const { terrainMaterials } = await import('../js/materials.js');
const { cutBlock } = await import('../js/terrain-geometry.js');
const { compositeColor } = await import('../js/drawing-tools.js');

const rgb = color => compositeColor(color, '#000000').join(',');
const pixelAt = (raster, left, top, x, y) => {
  const column = Math.floor((x - left) / 2), row = Math.floor((y - top) / 2);
  const offset = (row * raster.width + column) * 4;
  return raster.data[offset + 3] ? [...raster.data.slice(offset, offset + 3)].join(',') : null;
};

// 1. The spiral from the orchard copy, which drew floating grass bars and
// rims on its undersides in the game before the rasteriser.
{
  const trail = normalizeTrail(blockTrail([polygonBlock(SPIRAL_NODES)]));
  const compiled = terrainGeometry(trail);
  const left = 200, top = -320, width = 280, height = 240;
  const raster = rasterizeTerrainChunk(compiled, left, top, width, height);
  check('the spiral rasterises', raster.opaque);

  let uncovered = 0, stray = 0;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const x = left + column * 2 + 1, y = top + row * 2 + 1;
      const drawn = raster.data[(row * width + column) * 4 + 3] > 0;
      const solid = terrainSolidAt(compiled, x, y);
      // A pixel centre exactly on the outline is on the boundary either way.
      const onOutline = terrainSolidAt(compiled, x, y - 0.01) !== terrainSolidAt(compiled, x, y + 0.01)
        || terrainSolidAt(compiled, x - 0.01, y) !== terrainSolidAt(compiled, x + 0.01, y);
      if (solid && !drawn && !onOutline) uncovered++;
      // Art outside the solid is only the floor rim, grass tufts, and the
      // cliff lip, which stand on a floor at most a tuft's height below.
      if (drawn && !solid) {
        let near = false;
        for (let rise = 0; rise <= 12 && !near; rise += 2) near = terrainSolidAt(compiled, x, y + rise);
        // The cliff lip is a 4-pixel column drawn one pixel out in the air
        // beside a cliff top, so its own column has no floor within reach. It
        // is real art, so a floor top immediately beside it counts instead.
        // Genuine bleeding sits further from a cliff edge than this.
        if (!near) {
          for (const beside of [x - 2, x + 2]) {
            for (let offset = -4; offset <= 4; offset += 2) {
              if (!terrainSolidAt(compiled, beside, y + offset)) continue;
              // Solid beside and open above it: that is a cliff top beside us.
              if (!terrainSolidAt(compiled, beside, y + offset - 2)) near = true;
            }
          }
        }
        if (!near) stray++;
      }
    }
  }
  check('every solid pixel is drawn', uncovered === 0, `(${uncovered} solid pixels left empty)`);
  check('nothing is drawn floating in the air', stray === 0, `(${stray} pixels away from any floor)`);

  const grass = terrainMaterials.grass;
  check('the pocket under the peak is open', pixelAt(raster, left, top, 500, -90) === null);
  // The peak's underside above the pocket is a ceiling: dark edge, never grass.
  const underside = pixelAt(raster, left, top, 520, -140);
  check('a ceiling gets an edge, not a grass rim', underside !== rgb(grass.surface), `(${underside})`);
  check('the air just under a ceiling stays empty', pixelAt(raster, left, top, 520, -134) === null);
  // The pocket floor is a floor: grass on top.
  const floorY = terrainAt(trail, 500, -80).y;
  let rim = false;
  for (let y = floorY - 4; y < floorY + 4; y += 2) rim ||= pixelAt(raster, left, top, 500, y) === rgb(grass.surface);
  check('the pocket floor gets its grass rim', rim);
}

// 2. Chunks meet without seams: two halves rasterised apart match one whole.
{
  const trail = normalizeTrail(blockTrail([polygonBlock(SPIRAL_NODES)]));
  const compiled = terrainGeometry(trail);
  const whole = rasterizeTerrainChunk(compiled, 200, -320, 256, 240);
  const leftHalf = rasterizeTerrainChunk(compiled, 200, -320, 128, 240);
  const rightHalf = rasterizeTerrainChunk(compiled, 456, -320, 128, 240);
  let mismatched = 0;
  for (let row = 0; row < 240; row++) {
    for (let column = 0; column < 256; column++) {
      const half = column < 128 ? leftHalf : rightHalf, local = column % 128;
      for (let channel = 0; channel < 4; channel++) {
        if (whole.data[(row * 256 + column) * 4 + channel] !== half.data[(row * 128 + local) * 4 + channel]) { mismatched++; break; }
      }
    }
  }
  check('adjacent chunks match the whole exactly', mismatched === 0, `(${mismatched} pixels differ)`);
}

// 3. A cave stays open and its floor and roof are drawn.
{
  const carved = cutBlock(rectangle(0, 300, 800, 600, 'concrete'), [[300, 360], [500, 360], [500, 460], [300, 460]]);
  assert.ok(carved.changed, 'the cave cut works');
  const compiled = terrainGeometry(normalizeTrail(blockTrail([carved.blocks[0]])));
  const raster = rasterizeTerrainChunk(compiled, 256, 256, 160, 160);
  check('the middle of the cave is open', pixelAt(raster, 256, 256, 400, 410) === null);
  check('the rock around the cave is drawn', pixelAt(raster, 256, 256, 400, 480) !== null);
  check('the cave floor gets a surface rim', pixelAt(raster, 256, 256, 400, 461) === rgb(terrainMaterials.concrete.surface));
}

// 3b. Stone is drawn as stones: mortar between them, lit tops and shaded
// bottoms, and it continues across chunk edges.
{
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(0, 300, 800, 700, 'stone')])));
  const whole = rasterizeTerrainChunk(compiled, 256, 320, 128, 128);
  const stone = terrainMaterials.stone;
  const colors = new Set();
  for (let offset = 0; offset < whole.data.length; offset += 4) colors.add(whole.data.slice(offset, offset + 3).join(','));
  const mortar = compositeColor(stone.detail, stone.fill).join(',');
  check('stone has mortar', colors.has(mortar));
  check('stone has lit tops and shaded bottoms', colors.has(rgb(stone.layers[0])) && colors.has(rgb(stone.layers[1])));
  const top = rasterizeTerrainChunk(compiled, 256, 320, 128, 64);
  const bottom = rasterizeTerrainChunk(compiled, 256, 448, 128, 64);
  const joined = [...top.data, ...bottom.data];
  check('stone matches across chunk edges', joined.every((value, index) => value === whole.data[index]));
}

// 3c. Wood is drawn as planks: seams between them, lit tops and shaded
// bottoms, grain, and it continues across chunk edges.
{
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(0, 300, 800, 700, 'wood')])));
  const whole = rasterizeTerrainChunk(compiled, 256, 320, 128, 128);
  const wood = terrainMaterials.wood;
  const colors = new Set();
  for (let offset = 0; offset < whole.data.length; offset += 4) colors.add(whole.data.slice(offset, offset + 3).join(','));
  check('wood has seams', colors.has(compositeColor(wood.detail, wood.fill).join(',')));
  check('wood has lit tops and shaded bottoms', colors.has(rgb(wood.layers[0])) && colors.has(rgb(wood.layers[1])));
  const top = rasterizeTerrainChunk(compiled, 256, 320, 128, 64);
  const bottom = rasterizeTerrainChunk(compiled, 256, 448, 128, 64);
  const joined = [...top.data, ...bottom.data];
  check('wood matches across chunk edges', joined.every((value, index) => value === whole.data[index]));
}

// 3d. Copper is drawn as sheets: a seam with a glint beside it, upright all the
// way down, and it continues across chunk edges.
{
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(0, 300, 800, 700, 'copper')])));
  const whole = rasterizeTerrainChunk(compiled, 256, 320, 128, 128);
  const copper = terrainMaterials.copper;
  const seam = compositeColor(copper.detail, copper.fill).join(',');
  const colorAt = (column, row) => whole.data.slice((row * 128 + column) * 4, (row * 128 + column) * 4 + 3).join(',');
  const seams = Array.from({ length: 128 }, (_, column) => column).filter(column => colorAt(column, 60) === seam);
  check('copper has seams', seams.length >= 9, `(${seams.length})`);
  check('copper seams run upright', seams.every(column => colorAt(column, 60) === seam && colorAt(column, 110) === seam));
  const left = rasterizeTerrainChunk(compiled, 256, 320, 64, 128);
  const right = rasterizeTerrainChunk(compiled, 384, 320, 64, 128);
  const matches = (half, from) => half.data.every((value, index) => {
    const pixel = index >> 2;
    return value === whole.data[((pixel >> 6) * 128 + from + (pixel & 63)) * 4 + (index & 3)];
  });
  check('copper matches across chunk edges', matches(left, 0) && matches(right, 64));
}

// 3e. Roof tiles have a dark gap between their columns all the way down;
// plaster is plain but for its patches, with none of the ground's layers. Both
// continue across chunk edges.
for (const name of ['rooftile', 'plaster']) {
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(0, 300, 800, 700, name)])));
  const whole = rasterizeTerrainChunk(compiled, 256, 320, 128, 128);
  const material = terrainMaterials[name];
  const colorAt = (column, row) => whole.data.slice((row * 128 + column) * 4, (row * 128 + column) * 4 + 3).join(',');
  if (name === 'rooftile') {
    const gap = compositeColor(material.detail, material.fill).join(',');
    const gaps = Array.from({ length: 128 }, (_, column) => column).filter(column => Array.from({ length: 128 }, (_, row) => row).every(row => colorAt(column, row) === gap));
    check('roof tiles stand in even columns', gaps.length >= 17 && gaps.every((column, index) => !index || column - gaps[index - 1] === 7), `(${gaps})`);
  } else {
    let plain = 0, layers = 0;
    for (let row = 0; row < 128; row++) for (let column = 0; column < 128; column++) {
      if (colorAt(column, row) === rgb(material.fill)) plain++;
      if (material.layers.some(layer => colorAt(column, row) === rgb(layer))) layers++;
    }
    check('plaster is mostly plain', plain > 128 * 128 * .6 && plain < 128 * 128, `(${plain})`);
    check('plaster has no layers of ground', layers === 0, `(${layers})`);
  }
  const left = rasterizeTerrainChunk(compiled, 256, 320, 64, 128);
  const right = rasterizeTerrainChunk(compiled, 384, 320, 64, 128);
  const matches = (half, from) => half.data.every((value, index) => {
    const pixel = index >> 2;
    return value === whole.data[((pixel >> 6) * 128 + from + (pixel & 63)) * 4 + (index & 3)];
  });
  check(`${name} matches across chunk edges`, matches(left, 0) && matches(right, 64));
}

// 3f. A timber wall's frame fits its own block: a post at both ends and a rail
// along the top and foot, wherever it stands, and plaster showing in between.
{
  const [left, top, width, height] = [150, 310, 300, 150];
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(0, 700, 800, 900, 'dirt'), rectangle(left, top, left + width, top + height, 'timber')])));
  const { beams, fill } = terrainMaterials.timber;
  const chunk = rasterizeTerrainChunk(compiled, left, top, width / 2, height / 2);
  const colorAt = (column, row) => chunk.data.slice((row * width / 2 + column) * 4, (row * width / 2 + column) * 4 + 3).join(',');
  const isBeam = (column, row) => beams.map(rgb).includes(colorAt(column, row));
  const foot = height / 2 - 1;
  check('a timber wall has a rail along its foot', Array.from({ length: width / 2 - 24 }, (_, column) => column + 12).every(column => isBeam(column, foot - 2)));
  check('a timber wall shows plaster', Array.from({ length: width / 2 }, (_, column) => column).some(column => colorAt(column, 16) === rgb(fill)));
  const posts = Array.from({ length: width / 2 }, (_, column) => column).filter(column => [8, 14, 20].every(row => isBeam(column, row)));
  check('a timber wall has a post at both ends, right at the open air', [0, 1, 2, 3].every(column => posts.includes(column) && posts.includes(width / 2 - 1 - column)), `(${posts})`);
  check('a timber wall has posts between its bays', posts.length >= 8, `(${posts})`);
  const right = rasterizeTerrainChunk(compiled, left + 128, top, width / 2 - 64, height / 2);
  check('timber matches across chunk edges', right.data.every((value, index) => {
    const pixel = index >> 2, columns = width / 2 - 64;
    return value === chunk.data[(Math.floor(pixel / columns) * width / 2 + 64 + pixel % columns) * 4 + (index & 3)];
  }));
}

// 3g. Hay is loose straw with a cut edge along its foot, and continues across
// chunk edges. A round block of it is a rolled bale, whose coil is centred on
// the block wherever that stands.
{
  const hay = terrainMaterials.hay;
  const foot = compositeColor(hay.detail, hay.fill).join(',');
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(0, 300, 800, 700, 'dirt'), rectangle(200, 100, 600, 310, 'hay', 'stack')])));
  const whole = rasterizeTerrainChunk(compiled, 256, 128, 128, 128);
  check('a haystack has a cut edge along its foot', Array.from({ length: 128 }, (_, column) => column).every(column => pixelAt(whole, 256, 128, 257 + column * 2, 309) === foot));
  const colors = new Set();
  for (let offset = 0; offset < whole.data.length; offset += 4) colors.add(whole.data.slice(offset, offset + 3).join(','));
  check('hay has bright strands', colors.has(rgb(hay.layers[0])));
  const quarters = [[256, 128], [384, 128], [256, 256], [384, 256]].map(([left, top]) => ({ left, top, raster: rasterizeTerrainChunk(compiled, left, top, 64, 64) }));
  check('hay matches across chunk edges', quarters.every(({ left, top, raster }) => raster.data.every((value, index) => {
    const pixel = index >> 2;
    return value === whole.data[(((top - 128) / 2 + (pixel >> 6)) * 128 + (left - 256) / 2 + (pixel & 63)) * 4 + (index & 3)];
  })));

  const round = (cx, cy, rx, ry) => polygonBlock(Array.from({ length: 48 }, (_, index) => {
    const angle = index / 48 * Math.PI * 2;
    return [cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry];
  }), 'hay', `round-${cx}`);
  const shapes = terrainGeometry(normalizeTrail(blockTrail([rectangle(0, 700, 2000, 900, 'dirt'), round(300, 300, 40, 40), round(714, 418, 40, 40), round(1200, 300, 80, 40)])));
  // The middle of each shape, inside the shading along its sides.
  const middle = (cx, cy) => rasterizeTerrainChunk(shapes, cx - 16, cy - 16, 16, 16).data.join(',');
  check('a rolled bale looks the same wherever it stands', middle(300, 300) === middle(714, 418));
  check('an oval block is loose hay, not a bale', middle(1200, 300) !== middle(300, 300));
}

// 3h. Rock is cracked into blocks with lit edges but keeps no even joints, and
// steel is riveted in level plates. Both continue across chunk edges, along the
// slant of the rock too.
for (const name of ['rock', 'steel']) {
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(-400, 300, 800, 900, name)])));
  const material = terrainMaterials[name];
  const dark = compositeColor(material.detail, material.fill).join(',');
  for (const [left, top] of [[256, 384], [-128, 512]]) {
    const whole = rasterizeTerrainChunk(compiled, left, top, 128, 128);
    const colorAt = (column, row) => whole.data.slice((row * 128 + column) * 4, (row * 128 + column) * 4 + 3).join(',');
    const darkIn = row => Array.from({ length: 128 }, (_, column) => column).filter(column => colorAt(column, row) === dark).length;
    const rows = Array.from({ length: 128 }, (_, row) => row);
    if (name === 'rock') {
      check('rock has cracks', rows.some(row => darkIn(row) > 0));
      check('rock has no level joints', rows.every(row => darkIn(row) < 64));
    } else {
      const seams = rows.filter(row => darkIn(row) === 128);
      check('steel plates lie in level rows', seams.length >= 5 && seams.every((row, index) => !index || row - seams[index - 1] === 22), `(${seams})`);
      check('steel has rivets', rows.some(row => Array.from({ length: 128 }, (_, column) => column).filter(column => colorAt(column, row) === rgb(material.layers[0])).length > 20));
    }
    const quarters = [[0, 0], [64, 0], [0, 64], [64, 64]].map(([column, row]) => ({ column, row, raster: rasterizeTerrainChunk(compiled, left + column * 2, top + row * 2, 64, 64) }));
    check(`${name} matches across chunk edges`, quarters.every(({ column, row, raster }) => raster.data.every((value, index) => {
      const pixel = index >> 2;
      return value === whole.data[((row + (pixel >> 6)) * 128 + column + (pixel & 63)) * 4 + (index & 3)];
    })));
  }
}

// 3i. Bark has furrows running down it, each wandering a little, and they
// continue across chunk edges.
{
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(-400, 300, 800, 900, 'bark')])));
  const { detail, fill } = terrainMaterials.bark;
  const furrow = compositeColor(detail, fill).join(',');
  for (const [left, top] of [[256, 384], [-128, 512]]) {
    const whole = rasterizeTerrainChunk(compiled, left, top, 128, 128);
    const furrowsIn = row => Array.from({ length: 128 }, (_, column) => column).filter(column => whole.data.slice((row * 128 + column) * 4, (row * 128 + column) * 4 + 3).join(',') === furrow);
    const rows = Array.from({ length: 128 }, (_, row) => furrowsIn(row));
    check('every row of bark crosses furrows', rows.every(row => row.length >= 12 && row.length <= 24));
    check('a furrow runs on from row to row', rows.every((row, index) => !index || row.slice(1, -1).every(column => rows[index - 1].some(above => Math.abs(above - column) <= 2))));
    check('furrows wander', new Set(rows.map(row => row.join())).size > 20);
    const quarters = [[0, 0], [64, 0], [0, 64], [64, 64]].map(([column, row]) => ({ column, row, raster: rasterizeTerrainChunk(compiled, left + column * 2, top + row * 2, 64, 64) }));
    check('bark matches across chunk edges', quarters.every(({ column, row, raster }) => raster.data.every((value, index) => {
      const pixel = index >> 2;
      return value === whole.data[((row + (pixel >> 6)) * 128 + column + (pixel & 63)) * 4 + (index & 3)];
    })));
  }
}

// 3j. Sandstone and glazed tiles are laid in courses: mortar between them, each
// course shifted half a block, and they continue across chunk edges.
for (const [name, width, height] of [['sandstone', 26, 12], ['glazed', 12, 6]]) {
  const compiled = terrainGeometry(normalizeTrail(blockTrail([rectangle(0, 300, 800, 700, name)])));
  const whole = rasterizeTerrainChunk(compiled, 256, 320, 128, 128);
  const material = terrainMaterials[name];
  const mortar = compositeColor(material.detail, material.fill).join(',');
  const colorAt = (column, row) => whole.data.slice((row * 128 + column) * 4, (row * 128 + column) * 4 + 3).join(',');
  const rows = Array.from({ length: 128 }, (_, row) => row).filter(row => colorAt(40, row) === mortar && colorAt(41, row) === mortar);
  check(`${name} lies in level courses`, rows.length >= 8 && rows.every((row, index) => !index || row - rows[index - 1] === height), `(${rows})`);
  const joints = row => Array.from({ length: 128 }, (_, column) => column).filter(column => colorAt(column, row) === mortar);
  const upper = joints(rows[3] + 3), lower = joints(rows[4] + 3);
  check(`${name} shifts each course half a block`, upper.length >= 4 && lower.length >= 4
    && Math.abs(upper[1] - lower[1]) === width / 2, `(${upper} | ${lower})`);
  const top = rasterizeTerrainChunk(compiled, 256, 320, 128, 64);
  const bottom = rasterizeTerrainChunk(compiled, 256, 448, 128, 64);
  check(`${name} matches across chunk edges`, [...top.data, ...bottom.data].every((value, index) => value === whole.data[index]));
}

// 4. Where two blocks overlap, the later block's material shows.
{
  const compiled = terrainGeometry(normalizeTrail(blockTrail([
    rectangle(0, 300, 500, 700, 'grass', 'a'), rectangle(300, 300, 800, 700, 'brick', 'b'),
  ])));
  const raster = rasterizeTerrainChunk(compiled, 0, 256, 400, 256);
  const brick = terrainMaterials.brick;
  const inOverlap = pixelAt(raster, 0, 256, 401, 403);
  check('the later block wins the overlap', [rgb(brick.fill), brick.pattern && compositeColor('#4e2e2a99', brick.fill).join(',')].includes(inOverlap), `(${inOverlap})`);
  check('the earlier block shows outside it', pixelAt(raster, 0, 256, 150, 403) !== inOverlap);
  // No wall is drawn along the buried seam at x 300.
  const seam = pixelAt(raster, 0, 256, 301, 451);
  check('no edge is drawn along a buried seam', seam !== rgb(brick.edge) && seam !== rgb(terrainMaterials.grass.edge), `(${seam})`);
}

// 5. The chunk cache: block trails blit rasterised chunks, and sky costs nothing.
const drawCalls = (renderer, trail, x, y, w, h) => {
  context.calls.length = 0;
  renderer.draw(context, trail, x, y, w, h);
  return context.calls.map(call => call[0]);
};
{
  const renderer = createTerrainRenderer();
  const trail = normalizeTrail(blockTrail([rectangle(0, 300, 800, 600)]));
  const names = drawCalls(renderer, trail, 0, 0, 900, 600);
  check('a block trail puts rasterised pixels', names.includes('putImageData'));
  check('and blits its chunks', names.includes('drawImage'));
  check('without tracing canvas paths', !names.includes('bezierCurveTo') && !names.includes('fill'));
  check('its start sign is drawn live', names.includes('fillRect'));

  const again = drawCalls(renderer, trail, 0, 0, 900, 600);
  check('a second frame reuses every chunk', !again.includes('putImageData'));

  // An edit in one place rebuilds only the chunks in the columns it touched.
  trail.terrainBlocks.push(rectangle(1600, 200, 1700, 600, 'concrete', 'far'));
  invalidateTerrain(trail);
  drawCalls(renderer, trail, 0, 0, 900, 600);
  const rebuilt = drawCalls(renderer, trail, 0, 0, 900, 600).filter(name => name === 'putImageData').length;
  check('an edit far away leaves visible chunks cached', rebuilt === 0, `(${rebuilt} rebuilt)`);
  for (const node of trail.terrainBlocks[0].outer.nodes) node.y -= 40;
  invalidateTerrain(trail);
  const moved = drawCalls(renderer, trail, 0, 0, 900, 600).filter(name => name === 'putImageData').length;
  check('an edit in view rebuilds its chunks', moved > 0);

  // The same, for edits rebuilt in place as the editor makes them (updateTerrain).
  drawCalls(renderer, trail, 0, 0, 900, 600);
  for (const node of trail.terrainBlocks[1].outer.nodes) node.x += 30;
  updateTerrain(trail, new Set([trail.terrainBlocks[1]]));
  const farInPlace = drawCalls(renderer, trail, 0, 0, 900, 600).filter(name => name === 'putImageData').length;
  check('an edit far away, rebuilt in place, leaves visible chunks cached', farInPlace === 0, `(${farInPlace} rebuilt)`);
  for (const node of trail.terrainBlocks[0].outer.nodes) node.y += 40;
  updateTerrain(trail, new Set([trail.terrainBlocks[0]]));
  const nearInPlace = drawCalls(renderer, trail, 0, 0, 900, 600).filter(name => name === 'putImageData').length;
  check('an edit in view, rebuilt in place, rebuilds its chunks', nearInPlace > 0);
}
{
  const blocks = normalizeTrail(blockTrail([rectangle(0, 300, 800, 600)]));
  check('an empty sky chunk costs no blit', !drawCalls(createTerrainRenderer(), blocks, 0, -4000, 600, 600).includes('drawImage'));
  check('a trail with no terrain at all still draws', Array.isArray(drawCalls(createTerrainRenderer(), normalizeTrail(blockTrail([])), 0, 0, 600, 600)));
}

// 6. In the game, a worker paints the chunks around the view before the
// camera reaches them. The stand-in worker here runs the worker's own code
// when told to, so these check what the renderer asks of it and what it does
// with the replies.
const workers = [];
globalThis.Worker = class {
  constructor() { this.thread = chunkPainterThread(); this.inbox = []; this.terminated = false; workers.push(this); }
  terminate() { this.terminated = true; }
  postMessage(message) { this.inbox.push(structuredClone(message)); }
  /** Handles every message posted so far, and posts back the replies. */
  run() {
    for (const message of this.inbox.splice(0)) {
      const reply = this.thread(message);
      if (reply) this.onmessage({ data: reply });
    }
  }
};
{
  const trail = normalizeTrail(blockTrail([rectangle(0, 300, 3000, 800), rectangle(600, 200, 700, 300, 'glass', 'pane')]));
  const ride = rideTerrain(trail);
  const renderer = createTerrainRenderer({ worker: true });
  drawCalls(renderer, blockTrail([]), 0, 0, 900, 600);
  check('an empty layer starts no worker', workers.length === 0);
  const frame = x => drawCalls(renderer, ride, x, 0, 900, 600);
  const painted = calls => calls.filter(name => name === 'putImageData').length;

  check('the chunks in view are drawn at once', painted(frame(0)) > 0);
  const worker = workers.at(-1);
  const [terrain, ...asked] = worker.inbox;
  check('the worker gets the trail\'s blocks', terrain.blocks?.length === 2 && terrain.broken.length === 0);
  check('and is asked for two chunks around the view at a time', asked.length === 2 && asked.every(message => message.column !== undefined));
  for (let i = 0; i < 20 && worker.inbox.length; i++) { worker.run(); frame(0); }
  check('until every chunk around the view is painted', !worker.inbox.length);
  const moved = frame(512);
  check('a chunk it painted ahead is drawn without painting it here', painted(moved) === 0 && moved.includes('drawImage'));

  const same = (column, row) => {
    const reply = worker.thread({ version: terrain.version, key: '', column, row });
    return reply && [...reply.image.pixels.data].join() === [...rasterizeTerrainChunk(terrainGeometry(ride), column * 512, row * 512, 256, 256).data].join();
  };
  check('the worker paints the same pixels', same(1, 0));

  // A pane breaks while chunks are being painted for the terrain before; they
  // arrive after it broke.
  frame(1024);
  const late = worker.inbox.splice(0).map(message => worker.thread(message)).filter(reply => reply?.image);
  breakTerrainBlock(ride, 'pane', {});
  frame(0);
  const update = worker.inbox.find(message => message.broken);
  check('a broken pane sends the worker only which panes are broken', update && !update.blocks && update.broken.join() === 'pane');
  for (const data of late) worker.onmessage({ data });
  check('chunks painted before it broke are thrown away', late.length > 0 && late.every(reply => reply.image.closed));
  worker.run();
  const reply = worker.thread({ version: update.version, key: '', column: 1, row: 0 });
  check('and the worker paints the terrain without it', [...reply.image.pixels.data].join() === [...rasterizeTerrainChunk(terrainGeometry(ride), 512, 0, 256, 256).data].join());
}

// A worker that runs another release, or that can't load, is left out, and
// the page paints the chunks itself.
for (const [what, fail] of [
  ['from another release', (worker, reply) => worker.onmessage({ data: { ...reply, release: 'another' } })],
  ['that cannot load', worker => worker.onerror()],
]) {
  const trail = normalizeTrail(blockTrail([rectangle(0, 300, 3000, 800)]));
  const renderer = createTerrainRenderer({ worker: true });
  const frame = x => drawCalls(renderer, trail, x, 0, 900, 600);
  frame(0);
  const worker = workers.at(-1);
  const [reply] = worker.inbox.splice(0).map(message => worker.thread(message)).filter(Boolean);
  fail(worker, reply);
  check(`a worker ${what} is stopped`, worker.terminated);
  // Some of the chunks around the view are empty sky, which paints nothing.
  const ahead = Array.from({ length: 12 }, () => frame(0)).flat();
  check('and the page paints ahead itself', ahead.includes('putImageData') && !worker.inbox.length);
  frame(0);
  drawCalls(renderer, blockTrail([rectangle(0, 200, 900, 500)]), 0, 0, 900, 600);
  check('changing trails does not retry a lost worker', workers.at(-1) === worker);
}

// Props must survive a trail that has no ground line at all.
{
  const { propAlignmentSlope, propGroundOffset } = await import('../js/prop-placement.js');
  const carved = cutBlock(rectangle(0, 300, 1200, 800), [[400, 340], [700, 340], [700, 460], [400, 460]]);
  const trail = normalizeTrail(blockTrail([carved.blocks[0]]));
  assert.equal(trail.points, undefined, 'the trail really has no ground line');
  for (const prop of [
    { x: 550, y: null, type: 'fence' },
    { x: 550, y: 460, type: 'fence' },
    { x: 550, y: 460, type: 'tree' },
    { x: 550, y: 460, type: 'rock' },
    { x: 550, y: 100, type: 'bush' },
  ]) {
    let slope, offset;
    assert.doesNotThrow(() => { slope = propAlignmentSlope(trail, prop); }, `slope for ${prop.type}`);
    assert.doesNotThrow(() => { offset = propGroundOffset(trail, prop); }, `offset for ${prop.type}`);
    assert.ok(Number.isFinite(slope), `slope is a number for ${prop.type}`);
    assert.ok(Math.abs(offset(0)) < 1e-6, `a planted prop meets its ground for ${prop.type}`);
  }
  const onFloor = { x: 550, y: 460, type: 'fence' };
  const base = propGroundOffset(trail, onFloor);
  assert.ok(Math.abs(base(-33) - base(33)) < 40, 'a fence on a flat cave floor has a trail base');
  check('a prop on a block is not tilted by a surface far above it', Math.abs(propAlignmentSlope(trail, onFloor)) < 0.5);
}

// A floating prop keeps a trail base, so it reads as floating.
{
  const { propAlignmentSlope, propGroundOffset } = await import('../js/prop-placement.js');
  const trail = normalizeTrail(blockTrail([rectangle(0, 400, 600, 700)]));
  const floating = { x: 300, y: 200, type: 'tree' };
  assert.equal(propAlignmentSlope(trail, floating), 0, 'a floating prop is not tilted');
  const base = propGroundOffset(trail, floating);
  assert.equal(base(-16), 0, 'and its base is trail on the left');
  assert.equal(base(16), 0, 'and on the right');
}

// A finish is a point, not just an x: it can hang in the air, and the run
// still ends on its x.
{
  const { finishHeight: finishAt, validateTrail } = await import('../js/trail-schema.js');
  const bare = blockTrail([rectangle(0, 300, 2000, 600)]);
  const onGround = normalizeTrail({ ...bare, finish: { x: 1000, y: null } });
  check('a ground finish snaps to the surface', Math.abs(finishAt(onGround) - 300) < 2, `(at ${finishAt(onGround)})`);
  const inAir = normalizeTrail({ ...bare, finish: { x: 1000, y: 120 } });
  check('a finish can be placed in the air', finishAt(inAir) === 120);
  const missing = normalizeTrail({ ...bare, finish: { x: 1000 } });
  check('a missing finish y means ground, not y=0', Math.abs(finishAt(missing) - 300) < 2, `(at ${finishAt(missing)})`);
  check('a missing finish y normalizes to null', missing.finish.y === null);
  check('normalizing twice is stable', normalizeTrail(JSON.parse(JSON.stringify(missing))).finish.y === null);
  check('the editor and the game read one height', inAir.finish.y === finishAt(inAir));
  const past = normalizeTrail({ ...bare, finish: { x: 1000, y: 120 }, apples: [{ x: 1400, y: 120 }] });
  // Once the flower became the finish, the run no longer ends at the finish's
  // x, so an apple beyond it is still reachable and must not be reported.
  check('an apple past the finish x is not reported',
    !validateTrail(past).some((m) => /past the finish/.test(m.text)));
}

// The city backdrop's window hook paints in other colours; the next building
// column must still be filled with the building colour, at every time of day.
{
  const { createGameArt } = await import('../js/drawing.js');
  const fills = [];
  const recorder = () => {
    const target = { fillStyle: '#000' };
    return new Proxy(target, {
      get(object, property) {
        if (property in object) return object[property];
        if (property === 'fillRect') return (...args) => fills.push([object.fillStyle, ...args]);
        if (property === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
        if (property === 'createLinearGradient' || property === 'createRadialGradient') return () => ({ addColorStop() {} });
        return () => {};
      },
      set(object, property, value) { object[property] = value; return true; },
    });
  };
  const Offscreen = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class {
    constructor(width, height) { this.width = width; this.height = height; this.context = recorder(); }
    getContext() { return this.context; }
  };
  const art = createGameArt(recorder());
  for (const backdrop of ['city', 'town']) for (const [index, timeOfDay] of [12, 19, 0, 5, 20].entries()) {
    fills.length = 0;
    art.drawBackground({ width: 800, height: 400, palette: { backdrop, timeOfDay }, cameraX: 9000 + index * 777 });
    // Tall fills are the sky and the building bodies; windows are 4 tall.
    const bodies = fills.filter(([, , , , height]) => height > 40);
    const colours = new Set(bodies.map(([colour]) => colour));
    const lit = bodies.filter(([colour]) => colour === '#ffeaa8').length;
    check(`${backdrop} buildings at ${timeOfDay}:00 are filled with building colours only`, colours.size === 3 && lit === 0 && bodies.length > 0, `(${[...colours].join(', ')})`);
  }
  // The coast's sea reaches a level horizon, and an island over it is painted
  // in its own colours right down to the water.
  fills.length = 0;
  for (let cameraX = 0; cameraX < 60000; cameraX += 4000)
    art.drawBackground({ width: 800, height: 400, palette: { backdrop: 'coast' }, cameraX });
  // The far layer is drawn in 4-unit columns from its top to the strip's foot.
  const sea = fills.filter(([, , y, width, height]) => width === 4 && y + height === 520);
  const horizon = Math.max(...sea.map(([, , y]) => y));
  const islands = sea.filter(([, , y]) => y < horizon);
  check('the coast shows open sea out to a level horizon', sea.length - islands.length > islands.length && islands.length > 0);
  check('the coast\'s islands are painted down to the sea', islands.every(([colour, x, y]) =>
    fills.some(([other, ox, oy, , height]) => other !== colour && ox === x && oy === y && oy + height === horizon)));
  globalThis.OffscreenCanvas = Offscreen;
}

// A tall window only needs reflection strips for the rows inside the view.
{
  const { createLighting } = await import('../js/lighting.js');
  const lighting = createLighting({ current: null });
  const trail = blockTrail([rectangle(200, -400, 280, 400, 'glass')], { timeOfDay: 12 });
  lighting.prepare(trail);
  const view = createContextStub();
  const draw = (cameraX, clouded) => {
    context.calls.length = view.calls.length = 0;
    lighting.drawGlass(view, {
      trail, cameraX, cameraY: -11, width: 120, height: 60, sun: { x: 40, y: 10, clouded },
    }, 'terrain');
  };
  draw(0, 0);
  assert.equal(context.calls.length, 0, 'no glass canvas work for offscreen windows');
  draw(180, 0.5);
  assert.ok(view.calls.some(([op]) => op === 'drawImage'), 'partly cloudy glass still reflects');
  const strips = context.calls.filter(([op]) => op === 'fillRect');
  assert.ok(strips.length && strips.every(([, , y]) => y >= -12 && y < 52), 'reflections stay inside the snapped canvas');
  draw(180, 1);
  assert.equal(context.calls.length, 0, 'full cloud cover skips the glass pass');
  assert.equal(view.calls.length, 0, 'no reflection left over from the previous frame');
}

// The clouds drift downwind on the scene's clock, as far as the wind's
// strength takes them, and stand still in still air.
{
  const { createGameArt } = await import('../js/drawing.js');
  // Each canvas keeps its own fills, as the cloud layers are cached and drawn
  // again on later frames.
  const recorder = () => {
    const target = { fillStyle: '#000', fills: [], images: [] };
    return new Proxy(target, {
      get(object, property) {
        if (property in object) return object[property];
        if (property === 'fillRect') return (...args) => object.fills.push(args);
        if (property === 'clearRect') return () => { object.fills.length = 0; object.images.length = 0; };
        if (property === 'drawImage') return (...args) => object.images.push(args);
        if (property === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
        if (property === 'createLinearGradient' || property === 'createRadialGradient') return () => ({ addColorStop() {} });
        return () => {};
      },
      set(object, property, value) { object[property] = value; return true; },
    });
  };
  const Offscreen = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class {
    constructor(width, height) { this.width = width; this.height = height; this.context = recorder(); }
    getContext() { return this.context; }
  };
  const view = recorder();
  const art = createGameArt(view);
  const cell = 2;
  // Every cloud cell on screen, as "x,y", for each layer back to front: the
  // clouds are painted in runs of cells into their own canvases, and those
  // placed in the layer.
  const cloudsAt = (sceneTime, wind, windDirection = 'right') => {
    view.images.length = 0;
    art.drawBackground({
      width: 800, height: 400, full: false, sceneTime,
      palette: { timeOfDay: 12, weather: { sun: 0, clouds: 0.4, wind, windDirection } },
    });
    return view.images.filter(([image]) => image.context).map(([layer, left, top]) => {
      const cells = new Set();
      for (const [cloud, x, y] of layer.context.images)
        for (const [column, row, width] of cloud.context.fills)
          for (let c = column; c < column + width; c++) cells.add(`${left + (x + c) * cell},${top + (y + row) * cell}`);
      return cells;
    });
  };
  // Of the cells in the middle of the view that are cloud before or after
  // (`shift` along), the share that are cloud both times.
  const moved = (before, after, shift) => {
    let both = 0, either = 0;
    for (let x = 200; x < 600; x += cell)
      for (let y = 0; y < 400; y += cell) {
        const was = before.has(`${x},${y}`), is = after.has(`${x + shift},${y}`);
        if (was || is) either++;
        if (was && is) both++;
      }
    return either ? both / either : 1;
  };
  // The far layer drifts at 0.6 of the main one's speed, for depth.
  const drifts = [0.6, 1];
  const allMoved = (before, after, shift) =>
    before.length === drifts.length && before.every((cells, i) => moved(cells, after[i], shift * drifts[i]) === 1);
  const still = cloudsAt(0, 1);
  check('there are clouds to drift in both layers', still.length === 2 && still.every((cells) => moved(cells, new Set(), 0) === 0));
  check('a gale blows the clouds right, 24 units a second', allMoved(still, cloudsAt(5, 1), 120));
  check('and left when it blows the other way', allMoved(cloudsAt(0, 1, 'left'), cloudsAt(5, 1, 'left'), -120));
  check('a lighter wind moves them in proportion', allMoved(cloudsAt(0, 0.5), cloudsAt(5, 0.5), 60));
  check('the clouds stand still in still air', allMoved(cloudsAt(0, 0), cloudsAt(5, 0), 0));
  // Clouds sit in regular slots, so some still overlap where they were.
  check('the clouds really moved', moved(still[1], cloudsAt(5, 1)[1], 0) < 0.9);

  // The sky says how much of the sun the clouds hide: none in a clear sky,
  // all of it when overcast, and as broken cloud drifts past, sometimes none
  // and sometimes a good part of it.
  const cover = (clouds, sceneTime = 0) => art.drawBackground({
    width: 800, height: 400, full: false, sceneTime,
    palette: { timeOfDay: 12, weather: { sun: 1, clouds, wind: 1 } },
  });
  check('a clear sky hides none of the sun', cover(0) === 0);
  check('an overcast sky hides all of it', cover(1) === 1);
  // Far below the sky the sun is above the top of the view, and the clouds
  // move with it, so it is just as covered as it would be in sight.
  const seenFrom = (cameraY, clouds) => art.drawBackground({
    width: 800, height: 400, full: false, cameraY,
    palette: { timeOfDay: 12, weather: { sun: 1, clouds, wind: 0 } },
  });
  check('an overcast sky hides a sun above the view', seenFrom(3000, 1) === 1, seenFrom(3000, 1));
  for (const clouds of [0.32, 0.6])
    check(`a sun above the view is as covered as in sight (${clouds} cloud)`, seenFrom(3000, clouds) === seenFrom(0, clouds), `${seenFrom(3000, clouds)} ${seenFrom(0, clouds)}`);
  const passing = Array.from({ length: 120 }, (_, second) => cover(0.32, second));
  check('broken cloud passes over the sun and off it again', passing.includes(0) && Math.max(...passing) > 0.4, Math.max(...passing));

  // Start with scratch canvases from this recorder, not one from an earlier sky.
  const { drawCloudGlow } = await import('../js/clouds.js?glow');
  const layer = new OffscreenCanvas(400, 200);
  const glow = (radius, color, strength, scale, drift = 0) => {
    view.getTransform = () => ({ a: scale });
    drawCloudGlow(view, layer, drift, 0, { x: 200, y: 80, radius }, color, strength);
    const [mask] = view.images.at(-1);
    const [disc] = mask.context.images.at(-2);
    assert.equal(mask.context.images.at(-1)[1], drift - 200, 'the mask follows the moving clouds');
    return disc;
  };
  const noon = glow(36, '#fffedd', 1, 2);
  assert.equal(glow(36, '#fffedd', 1, 2, 8), noon, 'drift reuses the same disc');
  const overcast = glow(36, '#fffedd', 0.5, 2);
  assert.ok(overcast.context.globalAlpha < noon.context.globalAlpha, 'overcast dims the glow');
  const dusk = glow(36, '#ffccaa', 0.5, 2);
  assert.equal(dusk.context.fillStyle, '#ffccaa', 'the glow takes the sunset colour');
  const moon = glow(22, '#ffccaa', 0.5, 2);
  assert.ok(moon.width < dusk.width, 'a smaller light shrinks the disc');
  assert.equal(glow(22, '#ffccaa', 0.5, 4).width, moon.width * 2, 'the disc follows device scale');
  globalThis.OffscreenCanvas = Offscreen;
}

dom.restore();
console.log(failures ? `\n${failures} failing` : '\nTerrain render tests passed.');
process.exit(failures ? 1 : 0);
