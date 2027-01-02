import { terrainMaterials } from "./materials.js";
import { daylightField, lightFieldBlend } from "./light-field.js";
import { backWallGeometry, terrainAt, terrainGeometry } from "./terrain.js";
import { ringArea } from "./terrain-geometry.js";
import { trailBackWalls, trailTerrainBlocks } from "./trail-schema.js";
import { ART_PIXEL, createCanvas, compositeColor } from "./drawing-tools.js";
import { drawStartPennant } from "./prop-art.js";
import { resolveWeather, windSign } from "./weather.js";
import {
  compileTerrain,
  terrainBodySpans,
  mergeSpans,
  terrainColumnSpans,
  terrainBodyAt,
} from "./terrain-runtime.js";
import { VERSION } from "./version.js";

// Static terrain is rasterised once into square world-space chunks and then
// blitted. Chunk corners sit on the art-pixel grid, so a snapped camera maps
// each chunk pixel to exactly one buffer pixel.
const CHUNK_SIZE = 512;
const CHUNK_PIXELS = CHUNK_SIZE / ART_PIXEL;
const CHUNK_LIMIT = 96;
const CHUNK_MARGIN = 24;
// With a worker, how many chunks it is asked for at a time: few, so what it
// paints next follows the camera rather than a queue left behind it.
const PAINTS_IN_FLIGHT = 2;
// And how many chunks beyond the view, on every side, it paints ahead.
const PAINT_AHEAD = 1;
const GLASS_GLINT_REPEAT = 48;
// Stones sit on a jittered grid this many art pixels apart, alternate rows
// shifted half a stone like masonry; distances count rows this much more than
// columns, so the stones come out wider than they are tall.
const STONE_WIDTH = 15;
const STONE_HEIGHT = 10;
const STONE_FLATTEN = 1.4;
const STONE_GROWTH = 3;
// Natural rock is cracked into blocks about this many art pixels wide and tall.
// A pixel belongs to the block nearest to it, its distance counted in blocks
// each way and weighed by the reaches, and some blocks are up to ROCK_UNEVEN
// smaller than their neighbours.
const ROCK_WIDTH = 30;
const ROCK_HEIGHT = 17;
const ROCK_REACH_ACROSS = 18.6;
const ROCK_REACH_DOWN = 21.25;
const ROCK_UNEVEN = 7;
// Cut blocks and glazed tiles are laid in level courses, each shifted half a
// block from the one below; their sizes are in art pixels.
const COURSES = {
  blocks: { width: 26, height: 12 },
  tiles: { width: 12, height: 6 },
};
// Wood is laid as horizontal planks this many art pixels tall and long, each
// row's butt joints shifted by its own amount, like boards on a wall or deck.
const PLANK_HEIGHT = 9;
const PLANK_LENGTH = 34;
// Bark grows in upright ridges about this many art pixels wide, split into
// plates this tall. The furrows between them sway this far from side to side,
// with a new bend every BARK_BEND rows.
const BARK_RIDGE = 7;
const BARK_PLATE = 23;
const BARK_SWAY = 6;
const BARK_BEND = 11;
// Sheet metal has an upright folded seam every this many art pixels, as on a
// copper roof.
const SEAM_SPACING = 12;
// Steel is riveted from plates this many art pixels wide and tall, each row
// shifted half a plate, with a rivet every RIVET_SPACING along their edges.
const PLATE_WIDTH = 44;
const PLATE_HEIGHT = 22;
const RIVET_SPACING = 5;
// Clay roof tiles overlap in level courses, each tile rounded across, this
// many art pixels wide and tall.
const PANTILE_WIDTH = 7;
const PANTILE_HEIGHT = 7;
// Straw lies in level courses this many art pixels tall, and shows its cut
// ends this far up from a block's foot. A round block is a rolled bale, whose
// coil winds outwards this many units a turn.
const STRAW_COURSE = 9;
const STRAW_FOOT = 4;
const BALE_COIL = 11;
// Plaster is one even coat, with patches this many art pixels across where it
// was mended or has weathered.
const PATCH_WIDTH = 40;
const PATCH_HEIGHT = 26;
// A timber frame has beams this many units thick. Its bays and storeys are
// near these sizes, stretched to fit a whole number of them into the block.
const BEAM = 8;
const TIMBER_BAY = 64;
const TIMBER_STOREY = 70;
// Back walls are drawn as their material in shade, so they read as rock set
// back behind the riding surface. Where no daylight reaches, as in a cave,
// the shade is dark and a little cool, BACK_WALL_SHADE; where it does, the
// daylight bouncing off the ground around keeps the material's own colour,
// BACK_WALL_DAYLIGHT, so a sunlit hall looks like sand in shade rather than
// stone in the dark. Noon's daylight there (see daylightField) between
// DAYLIGHT_FROM and DAYLIGHT_FULL blends the two.
const BACK_WALL_SHADE = [0.5, 0.52, 0.58];
const BACK_WALL_DAYLIGHT = [0.6, 0.58, 0.56];
const DAYLIGHT_FROM = 0.35,
  DAYLIGHT_FULL = 0.9;
// After an edit, the daylight is baked again once the terrain has been left
// alone this long (ms), as a bake takes a few frames.
const DAYLIGHT_SETTLE = 250;

const materialFor = (name) => terrainMaterials[name] || terrainMaterials.grass;

// ---------------------------------------------------------------------------
// Start sign
// ---------------------------------------------------------------------------

/**
 * Where the start sign stands, or null when there is no ground for it: a little
 * behind the start, on the surface under the start rather than the topmost one.
 */
function startSignAnchor(trail) {
  const start = trail.start || { x: 90, y: null };
  const x = start.x - 62;
  const surface = terrainAt(
    trail,
    x,
    Number.isFinite(start.y) ? start.y : null,
  );
  return surface.solid ? { x, y: surface.y } : null;
}

function drawStartSign(context, trail, anchor, time, weather) {
  // Look for the ground just above the anchor, so the pole's base follows
  // the slope it stands on. The pennant flies in the trail's wind.
  const reference = anchor.y - 16;
  drawStartPennant(context, anchor.x, anchor.y, (localX) => {
    const surface = terrainAt(trail, anchor.x + localX, reference);
    return surface?.solid ? surface.y - anchor.y : 0;
  }, time, weather.wind, windSign(weather));
}

// ---------------------------------------------------------------------------
// Block terrain rasteriser
//
// Blocks are drawn straight from the compiled union that physics collides
// with: every art-pixel column asks for the union's solid spans at its centre,
// so what is drawn solid is exactly what the wheels touch. A span's top is a
// floor and gets the grass-and-edge rim; its bottom is a ceiling and a sharp
// sideways change between columns is a wall, and both get a thin edge. The
// fill details are measured from the floor above them.
// Colours are written straight into the pixel buffer from the palette, so no
// anti-aliasing ever has to be quantised away.
// ---------------------------------------------------------------------------

// Neighbouring columns whose floors are within this height of each other are
// the same sloped surface, and their rims are joined; further apart is a wall.
const RIM_JOIN = 12;
const TUFT_CLEARANCE = 14;
const TUFT_MAX_RISE = 6;

// Wall faces: how many art-pixel columns in from the air a wall's rim and
// shading reach, and how steep a face must be to count as a wall rather than a
// slope (distance to air × this must be less than the depth below the floor).
const WALL_REACH = 6;
const WALL_STEEPNESS = 2;
// Strata and pebbles repeat this far apart, so tall faces keep their texture.
const DETAIL_REPEAT = 120;
// Ledges: at most one per face in each course of this many art pixels.
const LEDGE_ROWS = 36;
// Fraction of wall courses that get no ledge; raise it for fewer ledges.
const LEDGE_CHANCE = 0.85;
// The first four dirt lines follow the surface; below this depth the layers are
// flat and set in world space, so they line up on both sides of a wall.
const SURFACE_STRATA = 130;
const DEEP_BAND = 44;
// A cliff edge needs at least this much drop beside it to get a lip.
const LIP_DROP = 16;
const SUNLIGHT = [255, 248, 226];

const mixColor = (a, b, t) =>
  a.map((value, index) => Math.round(value + (b[index] - value) * t));

/** A repeatable 0…1 value for two integers, the same in every chunk. */
function hash2(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const opaque = (color) => compositeColor(color, "#000000");
const materialColorCache = new Map();

function materialColors(name) {
  const cached = materialColorCache.get(name);
  if (cached) return cached;
  const material = materialFor(name);
  const fill = opaque(material.fill),
    edge = opaque(material.edge);
  const layers = material.layers.map(opaque);
  const light = layers[0],
    dark = layers[layers.length - 1];
  const colors = {
    fill,
    edge,
    surface: opaque(material.surface),
    layers,
    detail: compositeColor(material.detail, material.fill),
    brick:
      material.pattern === "brick"
        ? compositeColor(material.mortar, material.fill)
        : null,
    glass:
      material.pattern === "glass"
        ? compositeColor(material.detail, material.fill)
        : null,
    // Each stone gets one of three face tones, a lit top and a shaded bottom.
    stone:
      material.pattern === "stone"
        ? {
            mortar: compositeColor(material.detail, material.fill),
            faces: [fill, mixColor(fill, light, 0.4), mixColor(fill, dark, 0.35)],
            top: light,
            bottom: dark,
          }
        : null,
    // Each block of rock gets one of five face tones, some with a lit upper
    // edge, and a dark crack or only a soft line where it meets the next.
    rock:
      material.pattern === "rock"
        ? {
            crack: compositeColor(material.detail, material.fill),
            soft: mixColor(fill, dark, 0.7),
            lit: mixColor(fill, light, 0.75),
            faces: [fill, mixColor(fill, light, 0.16), mixColor(fill, dark, 0.2), mixColor(fill, dark, 0.38), mixColor(fill, light, 0.3)],
          }
        : null,
    // Each block or tile gets one of four tones close to each other, a lit top
    // and a shaded bottom.
    courses: COURSES[material.pattern]
      ? {
          ...COURSES[material.pattern],
          mortar: compositeColor(material.detail, material.fill),
          faces: [fill, mixColor(fill, light, 0.22), mixColor(fill, dark, 0.2), mixColor(fill, light, 0.1)],
          top: mixColor(fill, light, 0.55),
          bottom: mixColor(fill, dark, 0.45),
        }
      : null,
    // Each plank gets one of three tones, a lit top, a shaded bottom, and
    // darker grain and knots.
    wood:
      material.pattern === "wood"
        ? {
            seam: compositeColor(material.detail, material.fill),
            faces: [fill, mixColor(fill, light, 0.35), mixColor(fill, dark, 0.3)],
            top: light,
            bottom: dark,
            grain: mixColor(fill, dark, 0.6),
            knot: mixColor(dark, edge, 0.5),
          }
        : null,
    // Each plate of bark gets one of three tones, a lit left side and a shaded
    // right one, with dark furrows between the ridges.
    bark:
      material.pattern === "bark"
        ? {
            furrow: compositeColor(material.detail, material.fill),
            faces: [fill, mixColor(fill, light, 0.25), mixColor(fill, dark, 0.3)],
            lit: mixColor(fill, light, 0.75),
            shade: mixColor(fill, dark, 0.7),
            crack: mixColor(dark, edge, 0.35),
          }
        : null,
    columns:
      material.pattern === "columns"
        ? {
            crack: compositeColor(material.detail, material.fill),
            faces: [fill, mixColor(fill, light, 0.2), mixColor(fill, dark, 0.28), mixColor(fill, dark, 0.5)],
            light, dark,
          }
        : null,
    // Sheets of one tone, with a dark seam between them that catches the light
    // along its right side.
    sheet:
      material.pattern === "sheet"
        ? { seam: compositeColor(material.detail, material.fill), glint: mixColor(fill, light, 0.65) }
        : null,
    // Each plate gets one of three tones, a lit upper edge, rivets with a shadow
    // under them, and here and there a run of rust.
    plates:
      material.pattern === "plates"
        ? {
            seam: compositeColor(material.detail, material.fill),
            faces: [fill, mixColor(fill, light, 0.1), mixColor(fill, dark, 0.12)],
            top: mixColor(fill, light, 0.6),
            rivet: light,
            shadow: mixColor(fill, dark, 0.6),
            rust: compositeColor(material.rust, material.fill),
          }
        : null,
    // Each clay tile gets one of three tones, a lit roll down its middle and a
    // shadow beside its gap and under its lower lip.
    pantile:
      material.pattern === "pantile"
        ? {
            gap: compositeColor(material.detail, material.fill),
            faces: [fill, mixColor(fill, light, 0.2), mixColor(fill, dark, 0.22)],
            roll: mixColor(fill, light, 0.7),
            lip: mixColor(fill, dark, 0.7),
          }
        : null,
    // Strands from dark to bright over the fill, darker still under a course's
    // ragged ends and darkest along the block's foot.
    straw:
      material.pattern === "straw"
        ? {
            foot: compositeColor(material.detail, material.fill),
            shadow: mixColor(fill, dark, 0.75),
            dark: mixColor(fill, dark, 0.42),
            base: fill,
            light: mixColor(fill, light, 0.6),
            bright: light,
          }
        : null,
    // Beams over plaster, from their shaded side to their lit one.
    timber:
      material.pattern === "timber"
        ? { dark: opaque(material.beams[0]), base: opaque(material.beams[1]), light: opaque(material.beams[2]) }
        : null,
    // Plaster is plain but for its patches, a lighter and a darker one, and cracks.
    plaster:
      material.pattern === "plaster" || material.pattern === "timber"
        ? { faces: [mixColor(fill, light, 0.35), mixColor(fill, dark, 0.22)], crack: compositeColor(material.detail, material.fill) }
        : null,
    vegetation: material.vegetation ? opaque(material.vegetation) : null,
    // Wall faces toward the sun (air on the right) and away from it.
    glint: mixColor(light, SUNLIGHT, 0.3),
    lit: light,
    litSoft: mixColor(light, fill, 0.5),
    shade: dark,
    shadeDeep: mixColor(fill, dark, 0.5),
    crack: mixColor(edge, fill, 0.3),
  };
  // A see-through material carries its alpha as a fourth channel: the body
  // faint, the rims and glints that outline it stronger.
  if (material.alpha !== undefined) {
    const body = Math.round(material.alpha * 255),
      rim = Math.round((material.rimAlpha ?? material.alpha) * 255);
    for (const key of ["fill", "lit", "litSoft", "shade", "shadeDeep"])
      colors[key] = [...colors[key], body];
    colors.layers = colors.layers.map((color) => [...color, body]);
    for (const key of ["edge", "surface", "detail", "glass", "glint", "crack"])
      if (colors[key]) colors[key] = [...colors[key], rim];
  }
  materialColorCache.set(name, colors);
  return colors;
}

/** The top of the span in `spans` nearest to `top` within the join distance, or null. */
function joinedTop(spans, top) {
  let best = null;
  for (const span of spans) {
    const distance = Math.abs(span.top - top);
    if (
      distance <= RIM_JOIN &&
      (best === null || distance < Math.abs(best - top))
    )
      best = span.top;
  }
  return best;
}

function solidIn(spans, y) {
  for (const span of spans) if (y >= span.top && y < span.bottom) return true;
  return false;
}

/** Where two lists of spans, each sorted top to bottom, are both solid. */
function overlapSpans(a, b) {
  const out = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    const top = Math.max(a[i].top, b[j].top),
      bottom = Math.min(a[i].bottom, b[j].bottom);
    if (top < bottom) out.push({ top, bottom });
    if (a[i].bottom < b[j].bottom) i++;
    else j++;
  }
  return out;
}

/** The body whose material shows at `y`: the latest block among those solid there. */
function bodyIn(bodySpans, y) {
  let best = null;
  for (const span of bodySpans) {
    if (
      y >= span.top &&
      y < span.bottom &&
      (!best || span.topBody.blockIndex > best.blockIndex)
    )
      best = span.topBody;
  }
  return best;
}

/**
 * Rasterise the compiled block terrain into an RGBA buffer covering
 * `width` × `height` art pixels from world (`originX`, `originY`). Pure, so it
 * can be tested without a canvas.
 *
 * @returns {{ data: Uint8ClampedArray, width: number, height: number, opaque: boolean }}
 */
export function rasterizeTerrainChunk(
  compiled,
  originX,
  originY,
  width,
  height,
  pixel = ART_PIXEL,
) {
  const data = new Uint8ClampedArray(width * height * 4);
  const result = { data, width, height, opaque: false };
  const worldRight = originX + width * pixel,
    worldBottom = originY + height * pixel;
  const bounds = compiled?.bounds;
  if (
    !compiled?.bodies.length ||
    bounds.right < originX - 16 ||
    bounds.left > worldRight + 16 ||
    bounds.bottom < originY - 16 ||
    bounds.top > worldBottom + 16
  )
    return result;

  // 0 air, 1 plain fill, 2 fill detail, 3 rim or foliage. Pebbles may only
  // replace fill, so the rims always stay crisp.
  const kind = new Uint8Array(width * height);
  const column0 = Math.round(originX / pixel),
    row0 = Math.round(originY / pixel);
  const rowAt = (y) => Math.ceil(y / pixel - row0 - 0.5);
  const put = (column, row, color, what) => {
    if (column < 0 || column >= width || row < 0 || row >= height) return;
    const index = row * width + column,
      offset = index * 4;
    kind[index] = what;
    data[offset] = color[0];
    data[offset + 1] = color[1];
    data[offset + 2] = color[2];
    data[offset + 3] = color[3] ?? 255;
    result.opaque = true;
  };

  // WALL_REACH columns either side, so walls, joined rims and cliff lips at
  // the chunk's edges match the neighbouring chunk exactly.
  const bodySpans = [],
    spans = [];
  for (let column = -WALL_REACH; column < width + WALL_REACH; column++) {
    const own = terrainBodySpans(compiled, (column0 + column + 0.5) * pixel);
    bodySpans.push(own);
    spans.push(mergeSpans(own));
  }
  const spansAt = (column) => spans[column + WALL_REACH] || [];
  const bodiesAt = (column) => bodySpans[column + WALL_REACH] || [];
  const stoneCell = cachedCells(stoneGrid, stoneCellAt, column0, row0, width, height);
  const rockCell = cachedCells(rockGrid, rockCellAt, column0, row0, width, height);
  // Columns from `column` to the nearest air at `y` in one direction, or 0.
  const airDistance = (column, y, direction) => {
    for (let step = 1; step <= WALL_REACH; step++)
      if (!solidIn(spansAt(column + direction * step), y)) return step;
    return 0;
  };

  for (let column = 0; column < width; column++) {
    const x = (column0 + column + 0.5) * pixel;
    const own = bodiesAt(column),
      here = spansAt(column);
    const left = spansAt(column - 1),
      right = spansAt(column + 1);
    if (!here.some((span) => span.bottom >= originY - 8 && span.top <= worldBottom + 8)) continue;
    // The rows solid in every column within WALL_REACH either side, where no
    // wall face can be. That is most of a chunk, and looking for the air
    // beside each of its pixels was most of what drawing one cost.
    let buried = here;
    for (let step = 1; step <= WALL_REACH && buried.length; step++)
      buried = overlapSpans(overlapSpans(buried, spansAt(column - step)), spansAt(column + step));
    // The scan only moves down. Inside a buried interval even the immediate
    // neighbours are solid, so neither an edge nor a wall needs testing.
    let interval = 0;
    const single =
      own.length === 1 ? materialColors(own[0].topBody.material) : null;
    const wobble = [0, 1, 2, 3].map((i) => Math.sin(x * 0.022 + i) * 5);
    let previousBottom = -Infinity;
    for (const span of here) {
      const above = previousBottom;
      previousBottom = span.bottom;
      if (span.bottom < originY - 8 || span.top > worldBottom + 8) continue;
      // A sloped floor's rim covers the height it climbs across the column,
      // taken as halfway to each neighbour, so the grass line never breaks.
      const leftTop = joinedTop(left, span.top),
        rightTop = joinedTop(right, span.top);
      const midLeft = leftTop === null ? span.top : (span.top + leftTop) / 2;
      const midRight = rightTop === null ? span.top : (span.top + rightTop) / 2;
      const rimTop = Math.min(span.top, midLeft, midRight);
      const rimBottom = Math.max(span.top, midLeft, midRight);
      const floor =
        single ||
        materialColors((bodyIn(own, span.top + 0.01) || span.topBody).material);

      // Rim overhanging the floor into the air. Glass has none: its top is
      // outlined like its sides.
      const airFirst = Math.max(0, rowAt(Math.max(rimTop - 4, above)));
      const airLast = floor.glass ? 0 : Math.min(height, rowAt(span.top));
      for (let row = airFirst; row < airLast; row++) {
        const y = (row0 + row + 0.5) * pixel;
        put(column, row, y < rimTop - 2 ? floor.edge : floor.surface, 3);
      }

      const first = Math.max(0, rowAt(span.top)),
        last = Math.min(height, rowAt(span.bottom));
      for (let row = first; row < last; row++) {
        const y = (row0 + row + 0.5) * pixel;
        if (floor.glass && y < rimBottom + pixel) {
          put(column, row, floor.edge, 3);
          continue;
        }
        if (!floor.glass && y < rimBottom + 2) {
          put(column, row, floor.surface, 3);
          continue;
        }
        if (!floor.glass && y < rimBottom + 4) {
          put(column, row, floor.edge, 3);
          continue;
        }
        const colors =
          single || materialColors((bodyIn(own, y) || span.topBody).material);
        while (interval < buried.length && buried[interval].bottom <= y) interval++;
        const open = interval === buried.length || y < buried[interval].top;
        if (span.bottom - y < pixel || (open && (!solidIn(left, y) || !solidIn(right, y)))) {
          put(column, row, colors.edge, 3);
          continue;
        }
        let color = colors.fill,
          what = 1;
        if (colors.brick) {
          const course = Math.floor(y / 14);
          const joint = (((course % 2) + 2) % 2) * 15;
          if (y - course * 14 < 2 || (((x - joint) % 30) + 30) % 30 < 2) {
            color = colors.brick;
            what = 2;
          }
        } else if (colors.glass) {
          // Diagonal glints, a wide and a narrow one, in place of strata.
          const glint = (((x + y) % GLASS_GLINT_REPEAT) + GLASS_GLINT_REPEAT) % GLASS_GLINT_REPEAT;
          if (glint < 3 || (glint >= 7 && glint < 9)) {
            color = colors.glass;
            what = 2;
          }
        } else if (colors.columns) {
          color = columnShade(column0 + column, row0 + row, colors.columns);
          what = 2;
        } else if (colors.stone) {
          color = stoneShade(stoneCell, column0 + column, row0 + row, colors.stone);
          if (color !== colors.fill) what = 2;
        } else if (colors.rock) {
          color = rockShade(rockCell, column0 + column, row0 + row, colors.rock);
          if (color !== colors.fill) what = 2;
        } else if (colors.plates) {
          color = plateShade(column0 + column, row0 + row, colors.plates);
          if (color !== colors.fill) what = 2;
        } else if (colors.courses) {
          color = courseShade(column0 + column, row0 + row, colors.courses);
          if (color !== colors.fill) what = 2;
        } else if (colors.bark) {
          color = barkShade(column0 + column, row0 + row, colors.bark);
          if (color !== colors.fill) what = 2;
        } else if (colors.wood) {
          color = woodShade(column0 + column, row0 + row, colors.wood);
          if (color !== colors.fill) what = 2;
        } else if (colors.pantile) {
          color = pantileShade(column0 + column, row0 + row, colors.pantile);
          if (color !== colors.fill) what = 2;
        } else if (colors.straw) {
          const body = bodyIn(own, y) || span.topBody;
          const bale = rolledBale(body);
          if (bale) color = baleShade(x, y, bale, colors.straw);
          else {
            const foot = own.find((part) => part.topBody === body && y >= part.top && y < part.bottom)?.bottom ?? span.bottom;
            color = strawShade(column0 + column, row0 + row, Math.floor((foot - y) / pixel), colors.straw);
          }
          if (color !== colors.fill) what = 2;
        } else if (colors.plaster) {
          color =
            (colors.timber && timberShade(x, y, (bodyIn(own, y) || span.topBody).bounds, colors.timber)) ??
            plasterShade(column0 + column, row0 + row, colors.plaster) ??
            colors.fill;
          if (color !== colors.fill) what = 2;
        } else if (colors.sheet) {
          const across = (((column0 + column) % SEAM_SPACING) + SEAM_SPACING) % SEAM_SPACING;
          if (across < 2) {
            color = across === 0 ? colors.sheet.seam : colors.sheet.glint;
            what = 2;
          }
        } else {
          // Strata repeat all the way down; the first four are as before.
          const depth = y - span.top;
          const band = Math.round((depth - 27) / 30);
          // The surface lines thin out with depth and the flat deep layers take
          // their place, segment by segment, so where columns with very
          // different tops meet (the foot of a pillar) the join is ragged,
          // not a straight cut.
          const keep =
            1 - Math.max(0, depth - 40) / (SURFACE_STRATA - 40);
          if (
            band >= 0 &&
            band < 4 &&
            hash2(band, Math.floor(x / 24)) < keep
          ) {
            if (Math.abs(depth - (27 + band * 30 + wobble[band])) < 1) {
              color = colors.layers[band % colors.layers.length];
              what = 2;
            }
          } else if (depth > 30) {
            // Deeper down: flat sediment with uneven spacing, waves and gaps.
            const deep = Math.floor(y / DEEP_BAND);
            const seed = hash2(deep, 17);
            const lineY =
              deep * DEEP_BAND +
              8 +
              seed * (DEEP_BAND - 16) +
              Math.sin(x * (0.008 + seed * 0.02) + deep) * 4;
            const broken = hash2(deep, Math.floor(x / 48)) < 0.3;
            if (!broken && Math.abs(y - lineY) < 1) {
              color =
                hash2(deep, 3) < 0.5
                  ? colors.layers[0]
                  : colors.layers.at(-1);
              what = 2;
            }
          }
        }
        // Wall faces: a lit band toward the sun, shade on the far side, and
        // the odd ledge. Only steep faces count, so slopes are left alone. A
        // timber frame has corner posts there instead, lit on their own.
        if (!open || colors.timber) {
          put(column, row, color, what);
          continue;
        }
        const airRight = airDistance(column, y, 1),
          airLeft = airDistance(column, y, -1);
        const reach = Math.min(airRight || Infinity, airLeft || Infinity);
        if (reach !== Infinity && reach * pixel * WALL_STEEPNESS < y - span.top) {
          const lit = airRight > 0 && (!airLeft || airRight <= airLeft);
          const faceColumn = column0 + column + (lit ? reach : -reach);
          const faceColor = wallShade(
            colors,
            reach,
            lit,
            faceColumn,
            y,
            pixel,
          );
          if (faceColor) {
            color = faceColor;
            what = 3;
          }
        }
        put(column, row, color, what);
      }
    }
  }

  drawPebbles(
    compiled,
    originX,
    originY,
    worldRight,
    worldBottom,
    pixel,
    column0,
    row0,
    width,
    kind,
    put,
  );
  drawCliffLips(spansAt, bodiesAt, width, height, pixel, column0, row0, rowAt, put);
  drawTufts(compiled, originX, worldRight, pixel, column0, row0, put);
  return result;
}

/**
 * The stones around a block of world art pixels, `columns` × `rows` from
 * (`left`, `top`): each stone's centre and how much bigger than its
 * neighbours it is, seeded by its place so chunks agree. They are worked out
 * once per chunk rather than for each of a pixel's nine candidate stones.
 */
function stoneGrid(left, top, columns, rows) {
  const first = Math.floor(top / STONE_HEIGHT) - 1,
    last = Math.floor((top + rows - 1) / STONE_HEIGHT) + 1;
  // A row is shifted right by up to half a stone, and a pixel looks at the
  // stone either side of the one it is over.
  const firstAcross = Math.floor((left - (STONE_WIDTH >> 1)) / STONE_WIDTH) - 1,
    lastAcross = Math.floor((left + columns - 1) / STONE_WIDTH) + 1;
  const stride = lastAcross - firstAcross + 1;
  const count = (last - first + 1) * stride;
  const x = new Float64Array(count),
    y = new Float64Array(count),
    growth = new Float64Array(count);
  for (let r = first; r <= last; r++)
    for (let c = firstAcross; c <= lastAcross; c++) {
      const index = (r - first) * stride + c - firstAcross;
      x[index] = (c + 0.2 + hash2(c, r) * 0.6) * STONE_WIDTH;
      y[index] = (r + 0.2 + hash2(r + 4099, c) * 0.6) * STONE_HEIGHT;
      growth[index] = hash2(c + 7919, r) * STONE_GROWTH;
    }
  return { first, firstAcross, stride, x, y, growth };
}

/** Which stone of `stones` (see stoneGrid) the world art pixel (`column`, `row`) belongs to, as an id. */
function stoneCellAt(stones, column, row) {
  const near = Math.floor(row / STONE_HEIGHT);
  let best = Infinity,
    id = 0;
  for (let r = near - 1; r <= near + 1; r++) {
    const shift = (r & 1) * (STONE_WIDTH >> 1);
    const across = Math.floor((column - shift) / STONE_WIDTH);
    const offset = (r - stones.first) * stones.stride - stones.firstAcross;
    for (let c = across - 1; c <= across + 1; c++) {
      const dx = column - stones.x[offset + c] - shift;
      const dy = (row - stones.y[offset + c]) * STONE_FLATTEN;
      // Squared twice: `** 4` is a general power, and was most of what a
      // stone chunk cost to draw.
      const dx2 = dx * dx,
        dy2 = dy * dy;
      // A squarish distance gives blocky stones with clipped corners, and a
      // per-stone weight makes some stones bigger than their neighbours.
      const distance = Math.sqrt(Math.sqrt(dx2 * dx2 + dy2 * dy2)) - stones.growth[offset + c];
      if (distance < best) {
        best = distance;
        id = Math.imul(c, 73856093) ^ Math.imul(r, 19349663);
      }
    }
  }
  return id;
}

/**
 * Rock breaks into beds of angular blocks that lean across the page: where the
 * world art pixel (`column`, `row`) lies along and across them, in blocks.
 */
const rockAcross = (column, row) => (column + row * 0.45) / ROCK_WIDTH;
const rockDown = (column, row) => (row - column * 0.14) / ROCK_HEIGHT;

/** The blocks of rock around `columns` × `rows` world art pixels from (`left`, `top`), as stoneGrid has the stones. */
function rockGrid(left, top, columns, rows) {
  const right = left + columns - 1,
    bottom = top + rows - 1;
  const first = Math.floor(rockDown(right, top)) - 1,
    last = Math.floor(rockDown(left, bottom)) + 1;
  const firstAcross = Math.floor(rockAcross(left, top)) - 1,
    lastAcross = Math.floor(rockAcross(right, bottom)) + 1;
  const stride = lastAcross - firstAcross + 1;
  const count = (last - first + 1) * stride;
  const x = new Float64Array(count),
    y = new Float64Array(count),
    shrink = new Float64Array(count);
  for (let r = first; r <= last; r++)
    for (let c = firstAcross; c <= lastAcross; c++) {
      const index = (r - first) * stride + c - firstAcross;
      x[index] = c + 0.1 + hash2(c, r + 77) * 0.8;
      y[index] = r + 0.15 + hash2(c + 501, r) * 0.7;
      shrink[index] = hash2(c, r + 900) * ROCK_UNEVEN;
    }
  return { first, firstAcross, stride, x, y, shrink };
}

/** Which block of `rocks` (see rockGrid) the world art pixel (`column`, `row`) belongs to, as an id. */
function rockCellAt(rocks, column, row) {
  const along = rockAcross(column, row),
    down = rockDown(column, row);
  const across = Math.floor(along),
    near = Math.floor(down);
  let best = Infinity,
    id = 0;
  for (let r = near - 1; r <= near + 1; r++) {
    const offset = (r - rocks.first) * rocks.stride - rocks.firstAcross;
    for (let c = across - 1; c <= across + 1; c++) {
      // Adding the two ways up, rather than rounding them off, gives corners.
      const distance = Math.abs(along - rocks.x[offset + c]) * ROCK_REACH_ACROSS
        + Math.abs(down - rocks.y[offset + c]) * ROCK_REACH_DOWN + rocks.shrink[offset + c];
      if (distance < best) {
        best = distance;
        id = Math.imul(c, 73856093) ^ Math.imul(r, 19349663);
      }
    }
  }
  return id;
}

/**
 * `cellAt`, stoneCellAt or rockCellAt, in the grid `gridOf` makes, remembered
 * for the pixels of one chunk and a margin of two, since every pixel's shade
 * looks at the cells around it. Only those pixels may be asked for.
 */
function cachedCells(gridOf, cellAt, column0, row0, width, height) {
  const span = width + 4;
  let cells = null,
    known = null,
    grid = null;
  return (column, row) => {
    if (!cells) {
      cells = new Int32Array(span * (height + 4));
      known = new Uint8Array(cells.length);
      grid = gridOf(column0 - 2, row0 - 2, span, height + 4);
    }
    const index = (row - row0 + 2) * span + column - column0 + 2;
    if (!known[index]) {
      cells[index] = cellAt(grid, column, row);
      known[index] = 1;
    }
    return cells[index];
  };
}

/**
 * The colour of a stone-pattern pixel: mortar where one stone meets the next
 * to its right or below, a lit row under the mortar above a stone and a shaded
 * one over the mortar below it, and the stone's own face tone between.
 */
function stoneShade(cellAt, column, row, stone) {
  const mortar = (c, r, id) => id !== cellAt(c + 1, r) || id !== cellAt(c, r + 1);
  const id = cellAt(column, row);
  if (mortar(column, row, id)) return stone.mortar;
  if (mortar(column, row - 1, cellAt(column, row - 1))) return stone.top;
  if (mortar(column, row + 1, id)) return stone.bottom;
  return stone.faces[Math.floor(hash2(id, 7) * stone.faces.length)];
}

// Basalt cools into upright columns about this many art pixels wide, cracked
// across now and then. One lava flow lies on the next, each with columns of
// its own, over a thin bed of rubble.
const COLUMN_WIDTH = 11, FLOW = 84, RUBBLE = 9;
function columnShade(column, row, c) {
  const wave = Math.round(Math.sin(column * 0.021) * 9 + Math.sin(column * 0.057 + 2) * 4);
  const flow = Math.floor((row + wave) / FLOW), down = row + wave - flow * FLOW;
  const rubble = down < RUBBLE + Math.floor(hash2(column >> 3, flow) * 5);
  const W = rubble ? 7 : COLUMN_WIDTH, seed = flow * 131 + (rubble ? 50000 : 0);
  const side = (i) => i * W + Math.floor(hash2(i, seed + 5) * (rubble ? 4 : 7));
  const shiftedRow = rubble ? down + Math.floor(hash2(Math.floor(column / W), seed) * 5) : row;
  let i = Math.floor(column / W);
  if (column < side(i)) i--;
  const u = column - side(i), w = side(i + 1) - side(i);
  if (u === 0) return hash2(i, seed + 2) < 0.7 ? c.crack : mixColor(c.faces[0], c.dark, 0.85);
  const tall = rubble ? 6 : 24 + Math.floor(hash2(i, seed + 8) * 26), shifted = shiftedRow + Math.floor(hash2(i, seed + 6) * 60);
  const block = Math.floor(shifted / tall), r = shifted - block * tall;
  const face = c.faces[Math.floor(hash2(i, block + seed + 7) * c.faces.length)];
  // The joint dips in the middle, as the column is round to us.
  const joint = u > 1 && u < w - 2 && !rubble ? 1 : 0;
  if (rubble || hash2(i, block + seed + 90) < 0.75) {
    if (r === joint) return c.crack;
    if (r === joint + 1) return mixColor(face, c.light, 0.5);
  }
  if (rubble) return face;
  // Lit from the right: the face turned that way, and a bright arris between the two.
  const turn = Math.max(3, Math.round(w * (0.45 + hash2(i, seed + 31) * 0.25)));
  if (u === turn) return mixColor(face, c.light, 0.45);
  if (u > turn) return mixColor(face, c.light, 0.2);
  if (u === 1) return mixColor(face, c.dark, 0.6);
  return face;
}

/**
 * The colour of a pixel of natural rock at world art pixel (`column`, `row`):
 * a crack along about half the joins between its blocks, so the rock reads as
 * one mass rather than a wall, a lit upper edge, and between them the block's
 * own tone with a few short marks.
 */
function rockShade(cellAt, column, row, rock) {
  const id = cellAt(column, row),
    above = cellAt(column, row - 1),
    below = cellAt(column, row + 1),
    right = cellAt(column + 1, row);
  if (id !== below && hash2(id ^ below, 3) < 0.5) return rock.crack;
  if (id !== right && hash2(id ^ right, 3) < 0.5) return rock.soft;
  if (id !== above && hash2(id, 9) < 0.7) return rock.lit;
  if (hash2(column >> 2, row) < 0.035) return rock.soft;
  return rock.faces[Math.floor(hash2(id, 7) * rock.faces.length)];
}

/**
 * The colour of a pixel of riveted steel at world art pixel (`column`, `row`):
 * a dark seam between plates with a lit edge under it, a row of rivets along
 * the top and foot of each, and between them the plate's own tone, with a run
 * of rust down some.
 */
function plateShade(column, row, plates) {
  const course = Math.floor(row / PLATE_HEIGHT);
  const down = row - course * PLATE_HEIGHT;
  const along = column + (course & 1) * (PLATE_WIDTH / 2);
  const plate = Math.floor(along / PLATE_WIDTH);
  const into = along - plate * PLATE_WIDTH;
  if (down === 0 || into === 0) return plates.seam;
  if (down === 1) return plates.top;
  if (into % RIVET_SPACING === 3) {
    if (down === 3 || down === PLATE_HEIGHT - 3) return plates.rivet;
    if (down === 4 || down === PLATE_HEIGHT - 2) return plates.shadow;
  }
  const seed = hash2(plate, course + 40);
  if (seed < 0.3 && down > 4) {
    // Two art pixels wide, the second ending a little higher.
    const from = 6 + Math.floor(seed * 100);
    const length = 4 + Math.floor(hash2(plate + 9, course) * 9);
    if ((into === from && down < 5 + length) || (into === from + 1 && down < length)) return plates.rust;
  }
  return plates.faces[Math.floor(hash2(plate, course) * plates.faces.length)];
}

/**
 * The colour of a pixel of cut blocks or tiles at world art pixel (`column`,
 * `row`): mortar between them, a lit row under it and a shaded one over the
 * mortar below, and between them the block's own tone.
 */
function courseShade(column, row, courses) {
  const course = Math.floor(row / courses.height);
  const within = row - course * courses.height;
  const along = column - (course & 1) * (courses.width / 2);
  const block = Math.floor(along / courses.width);
  if (within === 0 || along === block * courses.width) return courses.mortar;
  if (within === 1) return courses.top;
  if (within === courses.height - 1) return courses.bottom;
  return courses.faces[Math.floor(hash2(block, course) * courses.faces.length)];
}

/**
 * The colour of a pixel of clay roof tiles at world art pixel (`column`,
 * `row`): a dark gap between columns and under each tile's rounded lower lip, a
 * lit roll down its middle, and between them the tile's own tone.
 */
function pantileShade(column, row, tile) {
  const across = Math.floor(column / PANTILE_WIDTH);
  const into = column - across * PANTILE_WIDTH;
  if (into === 0) return tile.gap;
  const lower = row + (into === 1 || into === PANTILE_WIDTH - 1 ? 1 : 0);
  const course = Math.floor(lower / PANTILE_HEIGHT);
  const within = lower - course * PANTILE_HEIGHT;
  if (within === 0) return tile.gap;
  if (within === PANTILE_HEIGHT - 1 || into === 1) return tile.lip;
  if (into === 4) return tile.roll;
  return tile.faces[Math.floor(hash2(across, course) * tile.faces.length)];
}

/**
 * The colour of a pixel of loose straw at world art pixel (`column`, `row`),
 * `fromFoot` rows above the foot of its block: upright strands in courses with
 * ragged ends, as on a thatched roof, over a thick cut edge.
 */
function strawShade(column, row, fromFoot, straw) {
  if (fromFoot < STRAW_FOOT) {
    if (fromFoot <= 0) return straw.foot;
    if (fromFoot === STRAW_FOOT - 1) return straw.shadow;
    const seed = hash2(column, 5);
    return seed < 0.3 ? straw.base : seed < 0.55 ? straw.shadow : straw.dark;
  }
  const lower = row + Math.floor(hash2(column >> 1, 0) * 3);
  const course = Math.floor(lower / STRAW_COURSE);
  if (lower - course * STRAW_COURSE === STRAW_COURSE - 1)
    return hash2(column >> 1, course + 71) < 0.8 ? straw.shadow : straw.dark;
  // Each column's strands start at a height of their own.
  const strand = Math.floor((row + hash2(column, 13) * 6) / 5);
  const seed = hash2(column * 7 + 1, strand);
  if (seed < 0.13) return straw.dark;
  if (seed > 0.95) return straw.bright;
  return seed > 0.8 ? straw.light : straw.base;
}

const rolledBales = new WeakMap();

/** The centre of a round block of straw, a rolled bale seen from its end, or null for any other shape. */
function rolledBale(body) {
  if (rolledBales.has(body)) return rolledBales.get(body);
  const { left, right, top, bottom } = body.bounds;
  const width = right - left,
    height = bottom - top;
  // A round shape is as wide as it is tall and fills π/4 of its box.
  const filled = Math.abs(ringArea(body.rings[0])) / (width * height);
  const round = body.rings.length === 1 && Math.abs(width - height) < width * 0.1 && Math.abs(filled - Math.PI / 4) < 0.05;
  const bale = round ? { x: (left + right) / 2, y: (top + bottom) / 2 } : null;
  rolledBales.set(body, bale);
  return bale;
}

/** The colour of a rolled bale at (x, y): a broken dark coil, with light and dark strands along its turns. */
function baleShade(x, y, bale, straw) {
  const dx = x - bale.x,
    dy = y - bale.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance < 3) return straw.foot;
  const angle = Math.atan2(dy, dx) / (2 * Math.PI) + 0.5;
  const along = distance / BALE_COIL + angle;
  const turn = Math.floor(along);
  const into = (along - turn) * BALE_COIL;
  // Outer turns are longer, so they break into more strands.
  const strand = Math.floor(angle * (6 + turn * 7));
  const seed = hash2(strand, turn + 3);
  if (into < 2) return seed < 0.2 ? straw.dark : straw.shadow;
  if (into < 4.2 && seed > 0.45) return straw.light;
  if (into >= 6 && into < 8 && hash2(strand + 40, turn) < 0.4) return straw.dark;
  return straw.base;
}

/**
 * The colour of a pixel of plaster at world art pixel (`column`, `row`) where
 * a patch, uneven at its edges, or a hairline crack marks it, or null where it
 * is plain.
 */
function plasterShade(column, row, plaster) {
  const down = Math.floor(row / PATCH_HEIGHT);
  const along = column + (down & 1) * (PATCH_WIDTH >> 1);
  const across = Math.floor(along / PATCH_WIDTH);
  const x = along - across * PATCH_WIDTH,
    y = row - down * PATCH_HEIGHT;
  const seed = hash2(across, down);
  if (seed < 0.45) {
    const w = 8 + hash2(across + 3, down) * 9,
      h = 3 + hash2(across, down + 9) * 5;
    const cx = w + 1 + hash2(across + 11, down) * (PATCH_WIDTH - 2 * w - 2),
      cy = h + 2 + hash2(across, down + 21) * (PATCH_HEIGHT - 2 * h - 4);
    const ragged = (hash2(column >> 1, row >> 1) - 0.5) * 0.35;
    if (((x - cx) / w) ** 2 + ((y - cy) / h) ** 2 < 1 + ragged) return plaster.faces[seed < 0.25 ? 0 : 1];
  } else if (seed > 0.86) {
    // A crack running down, a step aside every couple of rows.
    const at = 12 + Math.floor(hash2(across + 5, down) * 14) + Math.floor(y / 3) - (y > 12 ? Math.floor((y - 12) / 2) : 0);
    if (y > 3 && y < 21 && x === at) return plaster.crack;
  }
  return null;
}

/**
 * The colour of a timber frame at (x, y) in a wall with these `bounds`, or
 * null between its beams. Unlike the other patterns it is fitted to its block,
 * so every wall has a post at both ends and a rail along its top and foot.
 */
function timberShade(x, y, { left, right, top, bottom }, timber) {
  const bays = Math.max(1, Math.round((right - left) / TIMBER_BAY));
  const storeys = Math.max(1, Math.round((bottom - top) / TIMBER_STOREY));
  const bayWidth = (right - left) / bays;
  const storeyHeight = (bottom - top) / storeys;
  const bay = Math.min(bays - 1, Math.floor((x - left) / bayWidth));
  const storey = Math.min(storeys - 1, Math.floor((y - top) / storeyHeight));
  const tone = (fromLit) => (fromLit < ART_PIXEL ? timber.light : fromLit >= BEAM - ART_PIXEL ? timber.dark : timber.base);
  // The rails lie over the posts. The outermost beams stay within the wall,
  // and the others are centred on their line.
  for (const line of [storey, storey + 1]) {
    const from = beamFrom(line, storeys, top, bottom);
    if (y >= from && y < from + BEAM) return tone(y - from);
  }
  for (const line of [bay, bay + 1]) {
    const from = beamFrom(line, bays, left, right);
    // Lit from the right.
    if (x >= from && x < from + BEAM) return tone(from + BEAM - x - ART_PIXEL / 2);
  }
  // A brace leans inwards from the foot of each corner post.
  if (bays > 1 && (bay === 0 || bay === bays - 1)) {
    const inwards = bay === 0 ? x - left : right - x;
    const up = (top + (storey + 1) * storeyHeight - y) / storeyHeight;
    const off = inwards - BEAM - 1 - up * bayWidth * 0.2;
    if (Math.abs(off) < 3) return off < -1 ? timber.dark : off >= 1 ? timber.light : timber.base;
  }
  return null;
}

/** Where the beam on grid line `line` of `count` spaces between `from` and `to` starts. */
function beamFrom(line, count, from, to) {
  if (line === 0) return from;
  if (line === count) return to - BEAM;
  return Math.round((from + (line * (to - from)) / count) / ART_PIXEL) * ART_PIXEL - BEAM / 2;
}

/**
 * The colour of a wood-pattern pixel at world art pixel (`column`, `row`): a
 * dark seam between planks and at their butt joints, a lit row under the seam
 * above and a shaded one over the seam below, and between them the plank's own
 * tone with a broken grain line and the odd knot.
 */
function woodShade(column, row, wood) {
  const plank = Math.floor(row / PLANK_HEIGHT);
  const within = row - plank * PLANK_HEIGHT;
  const along = column + Math.floor(hash2(plank, 31) * PLANK_LENGTH);
  const board = Math.floor(along / PLANK_LENGTH);
  const into = along - board * PLANK_LENGTH;
  if (within === 0 || into === 0) return wood.seam;
  if (within === 1) return wood.top;
  if (within === PLANK_HEIGHT - 1) return wood.bottom;
  // A knot sits on some boards, away from their ends.
  if (hash2(board, plank + 5) < 0.3) {
    const knotColumn = 6 + Math.floor(hash2(plank, board + 11) * (PLANK_LENGTH - 12));
    const knotRow = 3 + Math.floor(hash2(board + 13, plank) * (PLANK_HEIGHT - 6));
    const dx = into - knotColumn;
    if (within === knotRow && (dx === 0 || dx === 1)) return wood.knot;
    // The grain parts around the knot rather than running through it.
    if (Math.abs(within - knotRow) === 1 && dx >= -1 && dx <= 2) return wood.grain;
    if (within === knotRow && dx >= -3 && dx <= 4) return wood.faces[0];
  }
  const grainRow = 2 + Math.floor(hash2(plank, board + 23) * (PLANK_HEIGHT - 4));
  if (within === grainRow && hash2(column >> 2, plank * 31 + board) < 0.55)
    return wood.grain;
  return wood.faces[Math.floor(hash2(board, plank + 3) * wood.faces.length)];
}

/** The column where bark furrow `index` runs at `row`: it wanders from side to side on its way down. */
function furrowAt(index, row) {
  const bend = row / BARK_BEND + hash2(index, 3) * 9;
  const from = Math.floor(bend), along = bend - from;
  const sway = hash2(index, from) * (1 - along) + hash2(index, from + 1) * along - 0.5;
  return index * BARK_RIDGE + Math.round(sway * BARK_SWAY);
}

/**
 * The colour of a bark-pattern pixel at world art pixel (`column`, `row`):
 * upright ridges between wandering furrows, lit down their left side and
 * shaded down their right, and split across here and there into long plates.
 */
function barkShade(column, row, bark) {
  let ridge = Math.floor(column / BARK_RIDGE) + 1;
  while (furrowAt(ridge, row) > column) ridge--;
  const into = column - furrowAt(ridge, row);
  if (into === 0) return bark.furrow;
  const down = row + Math.floor(hash2(ridge, 17) * BARK_PLATE);
  const plate = Math.floor(down / BARK_PLATE);
  const within = down - plate * BARK_PLATE;
  const split = within < 2 && hash2(ridge, plate + 41) < 0.7;
  if (split && within === 0) return bark.crack;
  if (into === 1 || split) return bark.lit;
  if (furrowAt(ridge + 1, row) - column === 1) return bark.shade;
  if (into === 3 && hash2(column, row >> 2) < 0.4) return bark.shade;
  return bark.faces[Math.floor(hash2(ridge, plate) * bark.faces.length)];
}

/**
 * The colour of a wall-face pixel `reach` columns in from the air, or null to
 * keep the fill. Ledges are seeded by world position, so chunks agree.
 */
function wallShade(colors, reach, lit, faceColumn, y, pixel) {
  const worldRow = Math.floor(y / pixel);
  if (!colors.brick && !colors.glass && !colors.columns && !colors.stone && !colors.plates && !colors.courses && !colors.wood && !colors.bark && !colors.pantile && !colors.straw && !colors.plaster) {
    const course = Math.floor(worldRow / LEDGE_ROWS);
    const group = Math.floor(faceColumn / 3) * 2 + (lit ? 1 : 0);
    if (hash2(course, group) > LEDGE_CHANCE) {
      const ledgeRow =
        course * LEDGE_ROWS +
        4 +
        Math.floor(hash2(course + 7919, group) * (LEDGE_ROWS - 8));
      const depth = 3 + Math.floor(hash2(course, group + 104729) * 4);
      if (reach <= depth + 1) {
        // A dark crack, with a sunlit lip above it or a shadow below it.
        if (worldRow === ledgeRow) return colors.crack;
        if (worldRow === ledgeRow - 1 && lit) return colors.glint;
        if (worldRow === ledgeRow + 1 && !lit) return colors.shadeDeep;
      }
    }
  }
  // The band's inner edge steps in and out every few rows, and its last
  // column is dithered, so it reads as light on rock rather than a stripe.
  const band = reach + (hash2(worldRow >> 2, faceColumn) < 0.35 ? 1 : 0);
  const dither = (worldRow + reach) % 2 === 0;
  if (lit) {
    if (reach === 2) return colors.glint;
    if (band <= 4) return colors.lit;
    if (band === 5 || (band === 6 && dither)) return colors.litSoft;
    return null;
  }
  if (band <= 3) return colors.shade;
  if (band <= 5 || dither) return colors.shadeDeep;
  return null;
}

// Pebbles hang below the floor above them, and repeat
// all the way down so a tall face is never left bare.
function drawPebbles(
  compiled,
  originX,
  originY,
  worldRight,
  worldBottom,
  pixel,
  column0,
  row0,
  width,
  kind,
  put,
) {
  for (
    let i = Math.floor((originX - 16) / 31);
    i <= Math.ceil((worldRight + 16) / 31);
    i++
  ) {
    const cx = i * 31 + Math.sin(i * 18) * 9;
    const rx = 2 + (((i % 3) + 3) % 3),
      ry = 1.5;
    if (cx + rx < originX || cx - rx > worldRight) continue;
    const cos = Math.cos(0.3),
      sin = Math.sin(0.3);
    for (const span of terrainColumnSpans(compiled, cx)) {
      const firstRepeat = Math.max(
        0,
        Math.floor((originY - span.top - 100) / DETAIL_REPEAT),
      );
      for (let repeat = firstRepeat; ; repeat++) {
        const cy =
          span.top +
          16 +
          (Math.sin(i * 23 + repeat * 1.7) + 1) * 34 +
          repeat * DETAIL_REPEAT;
        if (cy - ry > span.bottom || cy - ry > worldBottom) break;
        if (cy + ry > span.bottom - 2 || cy + ry < originY) continue;
        // Deeper repeats skip some pebbles and shift the rest sideways.
        if (repeat > 0 && hash2(i, repeat) < 0.4) continue;
        const px =
          cx + (repeat > 0 ? (hash2(i + 5, repeat) - 0.5) * 20 : 0);
        const colors = materialColors(
          (terrainBodyAt(compiled, px, cy) || span.topBody).material,
        );
        if (colors.glass || colors.columns || colors.stone || colors.rock || colors.plates || colors.courses || colors.wood || colors.bark || colors.sheet || colors.pantile || colors.straw || colors.plaster) continue;
        for (
          let column = Math.floor((px - rx) / pixel) - column0;
          column <= Math.ceil((px + rx) / pixel) - column0;
          column++
        ) {
          for (
            let row = Math.floor((cy - rx) / pixel) - row0;
            row <= Math.ceil((cy + rx) / pixel) - row0;
            row++
          ) {
            const dx = (column0 + column + 0.5) * pixel - px,
              dy = (row0 + row + 0.5) * pixel - cy;
            const u = dx * cos + dy * sin,
              v = dy * cos - dx * sin;
            if ((u / rx) ** 2 + (v / ry) ** 2 > 1) continue;
            if (column < 0 || column >= width || row < 0) continue;
            const what = kind[row * width + column];
            if (what === 1 || what === 2) put(column, row, colors.detail, 2);
          }
        }
      }
    }
  }
}

// At the top of a cliff the rim sticks one art pixel out past the face, and on
// grass and hay a few strands hang over it. Everything is decided from world
// geometry and world columns, so a lip split across two chunks still matches.
function drawCliffLips(
  spansAt,
  bodiesAt,
  width,
  height,
  pixel,
  column0,
  row0,
  rowAt,
  put,
) {
  for (let column = -1; column <= width; column++) {
    let above = -Infinity;
    for (const span of spansAt(column)) {
      const top = span.top,
        clearance = top - above;
      above = span.bottom;
      // The lip reaches four units above the floor and its strand at most
      // three pixels below the lip.
      if (clearance < LIP_DROP || rowAt(top - 4) >= height || rowAt(top + 4) + 3 <= 0) continue;
      const colors = materialColors(
        (bodyIn(bodiesAt(column), top + 0.01) || span.topBody).material,
      );
      if (colors.glass) continue;
      for (const direction of [-1, 1]) {
        const beside = spansAt(column + direction);
        // Not a cliff: the ground beside carries on as a slope, or is solid.
        if (joinedTop(beside, top) !== null) continue;
        if (
          [2, LIP_DROP / 2, LIP_DROP].some((drop) => solidIn(beside, top + drop))
        )
          continue;
        const lipColumn = column + direction;
        for (let row = rowAt(top - 4); row < rowAt(top + 4); row++) {
          const y = (row0 + row + 0.5) * pixel;
          if (solidIn(beside, y)) continue;
          put(
            lipColumn,
            row,
            y < top - 2 || y >= top + 2 ? colors.edge : colors.surface,
            3,
          );
        }
        if (!colors.vegetation) continue;
        // A short strand over the face, kept inside the rock so nothing hangs
        // out into open air past the lip.
        const worldColumn = column0 + column;
        const length = 1 + Math.floor(hash2(worldColumn + 31, direction) * 3);
        for (let step = 0; step < length; step++) {
          const row = rowAt(top + 4) + step;
          const y = (row0 + row + 0.5) * pixel;
          if (y >= span.bottom - pixel) break;
          put(
            column,
            row,
            step === length - 1 ? colors.edge : colors.vegetation,
            3,
          );
        }
      }
    }
  }
}

// Tufts of grass, or stray straws on hay, on every gentle, open floor of a
// material that has them, including cave floors, drawn with pixel lines.
function drawTufts(compiled, originX, worldRight, pixel, column0, row0, put) {
  for (
    let i = Math.floor((originX - 16) / 45);
    i <= Math.ceil((worldRight + 16) / 45);
    i++
  ) {
    const x = i * 45 + Math.sin(i * 9) * 8;
    if (x < originX - 8 || x > worldRight + 8) continue;
    let above = -Infinity;
    for (const span of terrainColumnSpans(compiled, x)) {
      const clearance = span.top - above;
      above = span.bottom;
      if (clearance < TUFT_CLEARANCE) continue;
      const colors = materialColors(
        (terrainBodyAt(compiled, x, span.top + 0.5) || span.topBody).material,
      );
      if (!colors.vegetation) continue;
      const before = joinedTop(terrainColumnSpans(compiled, x - 3), span.top);
      const after = joinedTop(terrainColumnSpans(compiled, x + 3), span.top);
      if (
        before === null ||
        after === null ||
        Math.abs(after - before) > TUFT_MAX_RISE
      )
        continue;
      const y = span.top;
      pixelLine(
        [
          [x - 4, y - 2],
          [x - 4, y - 8],
          [x, y - 4],
          [x + 2, y - 10],
        ],
        pixel,
        column0,
        row0,
        colors.vegetation,
        put,
      );
    }
  }
}

// Bresenham between art pixels, matching `pixelPath` from the drawing tools.
function pixelLine(points, pixel, column0, row0, color, put) {
  for (let segment = 1; segment < points.length; segment++) {
    let x0 = Math.round(points[segment - 1][0] / pixel),
      y0 = Math.round(points[segment - 1][1] / pixel);
    const x1 = Math.round(points[segment][0] / pixel),
      y1 = Math.round(points[segment][1] / pixel);
    const dx = Math.abs(x1 - x0),
      sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0),
      sy = y0 < y1 ? 1 : -1;
    let error = dx + dy;
    for (;;) {
      put(x0 - column0, y0 - row0, color, 3);
      if (x0 === x1 && y0 === y1) break;
      const twice = 2 * error;
      if (twice >= dy) {
        error += dy;
        x0 += sx;
      }
      if (twice <= dx) {
        error += dx;
        y0 += sy;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Chunk cache
// ---------------------------------------------------------------------------

// A body's identity for invalidation: its material and exact flattened edges.
function bodySignature(body) {
  let hash = 0x811c9dc5;
  const mix = (value) => {
    hash ^= value;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  };
  for (const char of body.material) mix(char.charCodeAt(0));
  mix(body.blockIndex);
  const edges = body.edges;
  for (let index = 0; index < body.edgeCount * 4; index++)
    mix(Math.round(edges[index] * 64) | 0);
  return `${hash}:${body.edgeCount}`;
}

/**
 * The world x ranges whose art may differ between two compiled terrains.
 * Fill details hang from the floor above them, so a change anywhere in a
 * column can move art far below it: whole columns are dirty, not just boxes.
 */
function changedColumns(before, after) {
  const signatures = (compiled) =>
    new Map(compiled.bodies.map((body) => [bodySignature(body), body]));
  const old = signatures(before),
    next = signatures(after);
  const ranges = [];
  for (const [signature, body] of old)
    if (!next.has(signature))
      ranges.push([body.bounds.left, body.bounds.right]);
  for (const [signature, body] of next)
    if (!old.has(signature)) ranges.push([body.bounds.left, body.bounds.right]);
  return ranges;
}

/**
 * The world x ranges where two daylight bakes differ, a texel wider on each
 * side for the blend between texels; everywhere when their grids differ.
 */
function daylightChanges(before, after) {
  if (before === after) return [];
  if (
    !before || !after || before.x !== after.x || before.y !== after.y || before.unit !== after.unit ||
    before.width !== after.width || before.height !== after.height
  )
    return [[-Infinity, Infinity]];
  const { x, unit, width, light } = after;
  const changed = new Uint8Array(width);
  for (let index = 0; index < light.length; index++)
    if (light[index] !== before.light[index]) changed[index % width] = 1;
  const ranges = [];
  for (let column = 0; column < width; column++)
    if (changed[column]) ranges.push([x + (column - 1) * unit, x + (column + 2) * unit]);
  return ranges;
}

/**
 * The shade a back wall is drawn in, as [red, green, blue] factors, where
 * `daylight` (0…1) of noon's daylight reaches it.
 * @param {number} daylight
 * @param {number[]} shade Reused across the pixels of a chunk.
 */
export function backWallShade(daylight, shade = [0, 0, 0]) {
  const t = Math.max(0, Math.min(1, (daylight - DAYLIGHT_FROM) / (DAYLIGHT_FULL - DAYLIGHT_FROM)));
  const blend = t * t * (3 - 2 * t);
  for (let i = 0; i < 3; i++) {
    const dark = BACK_WALL_SHADE[i];
    shade[i] = dark + (BACK_WALL_DAYLIGHT[i] - dark) * blend;
  }
  return shade;
}

/** Shades back-wall art from world (`originX`, `originY`), `columns` art pixels wide, by the daylight on it. */
function shadeBackWall(data, daylight, originX, originY, columns) {
  const shade = [0, 0, 0];
  for (let offset = 0, pixel = 0; offset < data.length; offset += 4, pixel++) {
    if (!data[offset + 3]) continue;
    const column = pixel % columns,
      row = (pixel - column) / columns;
    backWallShade(lightFieldBlend(daylight, originX + (column + 0.5) * ART_PIXEL, originY + (row + 0.5) * ART_PIXEL), shade);
    data[offset] *= shade[0];
    data[offset + 1] *= shade[1];
    data[offset + 2] *= shade[2];
  }
}

/**
 * The terrain's art over `columns` × `rows` art pixels from world (`originX`,
 * `originY`) on a canvas, or null where there is none; with `backWalls`,
 * shaded by `daylight`, the trail's daylightField. On the main thread and on
 * the painting worker alike, so both paint the same pixels.
 */
function blockImage(geometry, originX, originY, columns, rows, backWalls, daylight) {
  const raster = rasterizeTerrainChunk(geometry, originX, originY, columns, rows);
  if (!raster.opaque) return null;
  if (backWalls) shadeBackWall(raster.data, daylight, originX, originY, columns);
  const canvas = createCanvas(columns, rows);
  canvas.getContext("2d").putImageData(new ImageData(raster.data, columns, rows), 0, 0);
  return canvas;
}

/**
 * The painting worker's side of createChunkPainter: a function to give each
 * message, which returns the reply to post back, if any. The worker compiles
 * the terrain from the blocks it is sent, as the game does, and compiles it
 * again without the panes broken so far; that is exactly the terrain that
 * breaking them in place gives (see removeTerrainBodies). Each reply names the
 * worker's release, for the page to check (see createChunkPainter).
 */
export function chunkPainterThread() {
  let blocks = [],
    backWalls = false,
    daylight = null,
    geometry = null,
    version = 0;
  return (message) => {
    if (message.broken) {
      if (message.blocks) ({ blocks, backWalls } = message);
      if (message.daylight !== undefined) daylight = message.daylight;
      version = message.version;
      const broken = message.broken.length ? new Set(message.broken) : undefined;
      geometry = compileTerrain({ terrainBlocks: blocks, brokenBlocks: broken });
      return null;
    }
    // A request made before the terrain changed would be thrown away.
    if (message.version !== version) return null;
    const { key, column, row } = message;
    const canvas = blockImage(geometry, column * CHUNK_SIZE, row * CHUNK_SIZE, CHUNK_PIXELS, CHUNK_PIXELS, backWalls, daylight);
    return { release: VERSION, version, key, image: canvas?.transferToImageBitmap() ?? null };
  };
}

/**
 * Paints a renderer's chunks on a worker thread (js/terrain-worker.js), so
 * the frame that first needs one doesn't have to. `setTerrain` gives it the
 * trail to paint and the daylight back walls are shaded by, `paint` asks for
 * a chunk while fewer than PAINTS_IN_FLIGHT are being painted, and `take`
 * hands over the chunks painted since.
 *
 * The worker can run another release than the page: Safari fetches what a
 * worker imports past the service worker, and a hard refresh skips the service
 * worker for the page but not for its workers. Its chunks could then look
 * different from the page's own, so the painter is `lost` at the first one,
 * as it is when the worker can't load, and paints nothing more.
 */
function createChunkPainter(backWalls) {
  const worker = new Worker(new URL("./terrain-worker.js", import.meta.url), { type: "module" });
  let version = 0,
    source = null,
    sentDaylight = undefined;
  const painting = new Set();
  let painted = [],
    lost = false;
  const lose = () => {
    lost = true;
    worker.terminate();
  };
  worker.onerror = lose;
  worker.onmessage = ({ data }) => {
    if (data.release !== VERSION) {
      data.image?.close();
      return lose();
    }
    if (data.version !== version) return data.image?.close();
    painting.delete(data.key);
    painted.push(data);
  };
  return {
    lost: () => lost,
    /** A trail, or a ride's copy of one with panes broken, and its daylight. */
    setTerrain(trail, daylight) {
      version++;
      painting.clear();
      for (const { image } of painted) image?.close();
      painted = [];
      // The blocks go over once per trail, as copying them can take a while;
      // after that, only which panes are broken, which back walls never are.
      const from = trail.terrainSource || trail;
      const blocks = from === source ? undefined : backWalls ? trailBackWalls(from) : trailTerrainBlocks(from);
      source = from;
      const broken = backWalls ? [] : [...(trail.brokenBlocks?.keys() ?? [])];
      // The daylight too goes over only when it changes.
      const sent = daylight === sentDaylight ? undefined : daylight;
      sentDaylight = daylight;
      worker.postMessage({ version, backWalls, blocks, broken, daylight: sent });
    },
    painting: (key) => painting.has(key),
    paint(key, column, row) {
      if (painting.size >= PAINTS_IN_FLIGHT) return false;
      painting.add(key);
      worker.postMessage({ version, key, column, row });
      return true;
    },
    take() {
      const taken = painted;
      painted = [];
      return taken;
    },
  };
}

/**
 * Draws a trail's terrain blocks in cached chunks, or with `backWalls` its
 * back-layer blocks instead, shaded by the daylight on them and without the
 * start sign. With `still`, for scenes drawn once, it draws exactly the view
 * instead. With `worker`, the chunks around the view are painted ahead on a
 * worker thread; without, or once the worker is lost, one at a time on frames
 * that have every chunk in view ready. After an edit, back walls follow the
 * daylight a moment later, and `redraw` is called then, for a caller that
 * draws only when something changes.
 */
export function createTerrainRenderer({ backWalls = false, still = false, worker = false, redraw = null } = {}) {
  const geometryOf = backWalls ? backWallGeometry : terrainGeometry;
  let painter = null;
  let currentTrail = null;
  let currentGeometry = null;
  let chunks = new Map();
  // Back walls: the daylight they are shaded by, the terrain and back walls
  // it was baked for, and an edit waiting for the daylight to follow it.
  let daylight = null,
    litTerrain = null,
    litWalls = null,
    pending = null;

  // The sign follows the start, which the editor moves without touching the
  // terrain, so it is drawn live rather than baked in.
  let signKey = "",
    signAnchor = null;
  function startSign(trail) {
    if (!currentGeometry || backWalls) return null;
    const key = `${trail.start?.x}|${trail.start?.y}`;
    if (key !== signKey) {
      signKey = key;
      signAnchor = startSignAnchor(trail);
    }
    return signAnchor;
  }

  function chunk(column, row) {
    const key = column + "," + row;
    if (chunks.has(key)) {
      const cached = chunks.get(key);
      chunks.delete(key);
      chunks.set(key, cached);
      return cached;
    }
    const originX = column * CHUNK_SIZE,
      originY = row * CHUNK_SIZE;
    const built = currentGeometry
      ? blockImage(currentGeometry, originX, originY, CHUNK_PIXELS, CHUNK_PIXELS, backWalls, daylight)
      : null;
    remember(key, built);
    return built;
  }

  function remember(key, image) {
    chunks.set(key, image);
    if (chunks.size > CHUNK_LIMIT) forget(chunks.keys().next().value);
  }

  // Chunks from the worker are ImageBitmaps, whose memory close() gives back
  // at once rather than whenever they are collected.
  function forget(key) {
    chunks.get(key)?.close?.();
    chunks.delete(key);
  }

  // Draws every chunk overlapping the view. `ctx` must already map world units.
  // The compiled terrain is cached per trail and replaced whenever the trail is
  // invalidated, so an edit is noticed here without the caller doing anything,
  // and only the chunks in the columns it changed are drawn again. A ride's
  // copy of a trail counts as the trail itself, so a pane breaking or a
  // restart redraws only the glass. `time` (seconds, 0 to hold still) waves
  // the start pennant in the trail's `weather` (resolved by the caller, or
  // here).
  function draw(ctx, trail, viewX, viewY, width, height, time = 0, weather = null) {
    if ((trail?.terrainSource || trail) !== currentTrail) invalidate(trail);
    else refresh(trail);
    if (!currentGeometry) return;
    if (backWalls) followDaylight(trail);
    if (still) drawView(ctx, viewX, viewY, width, height);
    else drawChunks(ctx, viewX, viewY, width, height);
    const sign = startSign(trail);
    if (sign) drawStartSign(ctx, trail, sign, time, weather ?? resolveWeather(trail.weather));
  }

  // A thumbnail shows a small part of a few chunks, and drawing them whole
  // was most of what a menu scene cost. The same art grid, so the same pixels.
  function drawView(ctx, viewX, viewY, width, height) {
    const left = Math.floor(viewX / ART_PIXEL) * ART_PIXEL,
      top = Math.floor(viewY / ART_PIXEL) * ART_PIXEL;
    const columns = Math.floor((viewX + width - left) / ART_PIXEL) + 1,
      rows = Math.floor((viewY + height - top) / ART_PIXEL) + 1;
    const image = blockImage(currentGeometry, left, top, columns, rows, backWalls, daylight);
    if (image) ctx.drawImage(image, left, top, columns * ART_PIXEL, rows * ART_PIXEL);
  }

  function drawChunks(ctx, viewX, viewY, width, height) {
    for (const { key, image } of painter?.take() ?? []) {
      if (chunks.has(key)) image?.close();
      else remember(key, image);
    }
    if (painter?.lost()) {
      painter = null;
      worker = false;
    }
    const firstColumn = Math.floor(viewX / CHUNK_SIZE),
      lastColumn = Math.floor((viewX + width) / CHUNK_SIZE);
    const firstRow = Math.floor(viewY / CHUNK_SIZE),
      lastRow = Math.floor((viewY + height) / CHUNK_SIZE);
    let ready = true;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        ready &&= chunks.has(column + "," + row);
        const image = chunk(column, row);
        if (image)
          ctx.drawImage(
            image,
            column * CHUNK_SIZE,
            row * CHUNK_SIZE,
            CHUNK_SIZE,
            CHUNK_SIZE,
          );
      }
    }
    // A chunk in view that isn't ready is drawn there and then, as it must
    // be seen; the worker paints those around the view before they come into
    // it. Without one, when every chunk in view was ready, one more just
    // outside it, so the rider rarely comes on a chunk still to draw, and
    // never on several at once: drawing a few in one frame stalled it.
    if (painter)
      paintAhead(firstColumn - PAINT_AHEAD, lastColumn + PAINT_AHEAD, firstRow - PAINT_AHEAD, lastRow + PAINT_AHEAD);
    else if (ready) drawAhead(firstColumn - 1, lastColumn + 1, firstRow - 1, lastRow + 1);
  }

  /** Asks the worker for the missing chunks in these columns and rows, nearest the middle first. */
  function paintAhead(firstColumn, lastColumn, firstRow, lastRow) {
    const middleColumn = (firstColumn + lastColumn) / 2,
      middleRow = (firstRow + lastRow) / 2;
    const missing = [];
    for (let row = firstRow; row <= lastRow; row++)
      for (let column = firstColumn; column <= lastColumn; column++) {
        const key = column + "," + row;
        if (chunks.has(key) || painter.painting(key)) continue;
        missing.push({ key, column, row, distance: (column - middleColumn) ** 2 + (row - middleRow) ** 2 });
      }
    missing.sort((a, b) => a.distance - b.distance);
    for (const { key, column, row } of missing) if (!painter.paint(key, column, row)) return;
  }

  /** Draws the first missing chunk on the border of these columns and rows, if any. */
  function drawAhead(firstColumn, lastColumn, firstRow, lastRow) {
    for (let row = firstRow; row <= lastRow; row++)
      for (let column = firstColumn; column <= lastColumn; column++) {
        const border = row === firstRow || row === lastRow || column === firstColumn || column === lastColumn;
        if (border && !chunks.has(column + "," + row)) {
          chunk(column, row);
          return;
        }
      }
  }

  function refresh(trail) {
    const geometry = trail ? geometryOf(trail) : null;
    if (geometry === currentGeometry) return;
    if (!geometry || !currentGeometry) {
      invalidate(trail);
      return;
    }
    const previous = currentGeometry;
    currentGeometry = geometry;
    signKey = "";
    painter?.setTerrain(trail, daylight);
    // An edit rebuilt in place says where it changed; anything else is
    // compared body by body.
    invalidateColumns(geometry.update?.from === previous ? geometry.update.ranges : changedColumns(previous, geometry));
  }

  /** Forget the chunks covering any of the given world x ranges, with rim margin. */
  function invalidateColumns(ranges) {
    for (const key of [...chunks.keys()]) {
      const column = Number(key.slice(0, key.indexOf(",")));
      const left = column * CHUNK_SIZE - CHUNK_MARGIN,
        right = (column + 1) * CHUNK_SIZE + CHUNK_MARGIN;
      if (ranges.some(([from, to]) => to >= left && from <= right))
        forget(key);
    }
  }

  function invalidate(trail = null) {
    currentTrail = trail?.terrainSource || trail;
    currentGeometry = trail ? geometryOf(trail) : null;
    for (const key of [...chunks.keys()]) forget(key);
    signKey = "";
    clearTimeout(pending?.timer);
    pending = null;
    if (backWalls && currentGeometry) bakeDaylight(trail);
    // The menu and the ride each have two layers. Don't load a worker's
    // modules until that layer has terrain to paint.
    if (currentGeometry && worker) {
      painter ??= createChunkPainter(backWalls);
      painter.setTerrain(trail, daylight);
    }
  }

  // A ride's copy of a trail, with panes broken, is lit as the trail is.
  function bakeDaylight(trail) {
    const source = trail.terrainSource || trail;
    litTerrain = terrainGeometry(source);
    litWalls = backWallGeometry(source);
    daylight = daylightField(source);
  }

  // The daylight is baked again once an edit's terrain has been left alone for
  // DAYLIGHT_SETTLE, rather than on every step of a drag, and only the back
  // walls whose light changed are painted again.
  function followDaylight(trail) {
    const source = trail.terrainSource || trail;
    const terrain = terrainGeometry(source),
      walls = backWallGeometry(source);
    if (terrain === litTerrain && walls === litWalls) {
      clearTimeout(pending?.timer);
      pending = null;
      return;
    }
    if (pending?.terrain === terrain && pending.walls === walls) return;
    clearTimeout(pending?.timer);
    const timer = setTimeout(() => {
      pending = null;
      if (source !== currentTrail) return;
      const before = daylight;
      bakeDaylight(trail);
      painter?.setTerrain(trail, daylight);
      invalidateColumns(daylightChanges(before, daylight));
      redraw?.();
    }, DAYLIGHT_SETTLE);
    pending = { terrain, walls, timer };
  }

  return { draw, invalidate };
}
