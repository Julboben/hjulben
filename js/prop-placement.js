// @ts-check
import { WATER_WHEEL, WATER_WHEEL_BOUNDS } from "./countryside-props.js";
import { HOT_DOG_CART_WHEELS } from "./hot-dog-props.js";
import { CHRISTIANIA_WHEELS, BENCH_ENDS } from "./city-props.js";
import { BICYCLES_ENDS } from "./square-props.js";
import {
  terrainAt,
  terrainSurfacesAt,
  terrainGeometry,
  backWallGeometry,
  terrainCollisionsAt,
  terrainRaycastAt,
} from "./terrain.js";
import { propRotation, WALL_PROPS, ROCK_FITTED_PROPS, CEILING_PROPS, LOOSE_STONES, WALL_TILES } from "./prop-rules.js";
import { stoneColors } from "./stone-props.js";
import { canFlip } from "./trail-schema.js";
import {
  WATER_PROPS,
  waterPropBody,
  SURFACE_PROPS,
  fishSwimY,
  FISH_HALF,
  FISH_RANGE,
  FISH_CLEARANCE,
  reedHeight,
  seaweedHeight,
  fishSwim,
  DRAGONFLY_RANGE,
  REED_MAX,
} from "./water-props.js";
import {
  VULTURE_HEIGHT,
  TUMBLEWEED_STEP,
  TUMBLEWEED_RUN,
  TUMBLEWEED_STEP_UP,
  TUMBLEWEED_RADIUS,
  VULTURE_ORBIT,
} from "./desert-props.js";
import { backWallPaint, onBackWall } from "./painted-props.js";
import { GEESE_HEIGHT, GEESE_SPAN } from "./flock-props.js";
import { SCAFFOLDS, SCAFFOLD_REACH, scaffoldLifts, TRESTLE_BAY, TRESTLES, POSTS, POST_ALONE, POST_REACH, scaffoldTop } from "./scaffold-props.js";
import { IVY, SQUIRREL_STEP, SQUIRREL_RANGE, SQUIRREL_STEP_UP, SQUIRREL_LENGTH } from "./forest-props.js";
import { goldSurface, shaftRays, shaftSlant, SHAFT_REACH } from "./cave-light-props.js";
import { terrainMaterials } from "./materials.js";
import {
  FLOWERS_HALF,
  FLOWERS_SLOPE,
  WALL_TORCH,
  PILLAR_SIDES,
  PILLAR,
  HANGING_FLOWERS,
  HANGING_FLOWERS_BOUNDS,
  PERGOLA,
  PERGOLAS,
  PERGOLA_BOUNDS,
  WALL_TORCH_BOUNDS,
} from "./garden-props.js";
import { ART_PIXEL } from "./drawing-tools.js";
import { CHIMNEYS } from "./street-props.js";
import { terrainBodySpans, terrainSolidAt } from "./terrain-runtime.js";
import { DIRT_FALL } from "./earth-props.js";
import { GLOW_WORM_XS, BEAM_HALF, LANTERN_TOP, WORM_SILK } from "./cave-props.js";
import { CAGE, CAGE_BOUNDS, HOOK, LANTERN_HOOK_BOUNDS, TORN_TRACK, TOWER_REACH, WINDING_TOWER_BOUNDS } from "./pit-props.js";
import { NIGHTLIFE, STRIP_LIGHT, WALL_LAMP } from "./nightlife-props.js";
import { ROOF_SPANS, roofColumns } from "./roof-line.js";
import {
  longStalactiteXs,
  dripstoneKind,
  MINE_LAMP_HEIGHT,
  COLUMN_HALF,
  COLUMN_REACH,
  MINE_LAMP_BOUNDS,
  LONG_STALACTITE_REACH,
} from "./mine-props.js";
import { NEON_SIGNS, NEON_HEIGHT } from "./neon-props.js";
import { SHIPS } from "./ship-props.js";
import { CLOTHESLINE, WALL_LINE, washingBounds } from "./washing-props.js";
import { MEADOW_PLANTS, MEADOW_HALF, MEADOW_BOUNDS } from "./meadow-props.js";
import { BAR_XS, BARS, PORTCULLIS, CHAINS_HANG, GIBBET_HANG } from "./dungeon-props.js";
import { waterBodies } from "./water.js";
import {
  MOORING_POSTS,
  MOORING_DEPTH,
  ROD_FLOAT_X,
  ROD_TIP,
  ROD_REACH,
  MOORING_BOUNDS,
  FISHING_BOUNDS,
} from "./lake-props.js";
import { CORGI_STEP, CORGI_RANGE, CORGI_STEP_UP, corgiGround, CORGI_BOUNDS } from "./corgi-props.js";
import {
  RABBIT_STEP,
  RABBIT_RANGE,
  RABBIT_STEP_UP,
  rabbitIdle,
  rabbitPhase,
  RABBIT_HEIGHT,
  RABBIT_BOUND_HEIGHT,
} from "./rabbit-props.js";
import { FURNITURE } from "./furniture-props.js";
import { CAT_STEP, CAT_RANGE, CAT_STEP_UP, catIdle, catPhase, CAT_HEIGHT } from "./cat-props.js";
import { DEER_STEP, DEER_RANGE, DEER_STEP_UP, DEER_HEIGHT, DEER_BOUND_HEIGHT } from "./woods-props.js";
import { FARM_STEP, FARM_RANGE, FARM_STEP_UP, FARM_BOUNDS } from "./farm-animal-props.js";
import { LIZARD_RANGE, LIZARD_STEP_UP, LIZARD_BOUNDS } from "./dry-props.js";
import { GOAT_STEP, GOAT_RANGE, GOAT_STEP_UP, GOAT_HEIGHT, GOAT_LEAP_HEIGHT } from "./alpine-props.js";
import { CRAB_STEP, CRAB_RANGE, CRAB_STEP_UP, crabIdle, crabPhase, CRAB_HEIGHT } from "./coast-props.js";
import { windSign, resolveWeather } from "./weather.js";
import { BUOY_BOUNDS, BUOYS } from "./beach-props.js";
import { ICICLE_REACH } from "./mountain-props.js";
import { WEB_HANG, COBWEB_HANG, SPIDER_DROP, COCOON_HANG } from "./spider-props.js";

const GROUND_ALIGNED_PROP_SPANS = {
  ...Object.fromEntries(Object.entries(FURNITURE).map(([type, { feet }]) => [type, feet])),
  bush: [-28, 28],
  fence: [-33, 33],
  rock: [-16, 18],
  boulder: [-22, 22],
  crates: [-40, 40],
  wheelbarrow: [-8, 20],
  beehive: [-16, 16],
  tyre: [-26, 26],
  cone: [-8, 8],
  barrier: [-32, 32],
  dumpster: [-26, 26],
  "roof-fan": [-10, 10],
  "air-conditioner": [-20, 20],
  "vent-pipes": [-18, 32],
  "satellite-dish": [-8, 8],
  "cafe-table": [-40, 40],
  "bus-stop": [-84, 62],
  "hot-dog-cart": HOT_DOG_CART_WHEELS,
  skull: [-14, 14],
  "car-wreck": [-48, 48],
  driftwood: [-30, 30],
  "fallen-log": [-48, 48],
  "log-pile": [-40, 40],
  "snow-rock": [-28, 28],
  "snow-crag": [-28, 28],
  rubble: [-56, 60],
  scrub: [-24, 24],
  "scrub-dry": [-24, 24],
  "upturned-boat": [-35, 33],
  "lobster-pots": [-48, 66],
  barrel: [-12, 12],
  barrels: [-44, 48],
  winch: [-48, 14],
  shipwreck: [-90, 90],
  "tyre-wall": [-44, 44],
  "hay-bales": [-34, 34],
  "petrol-can": [-10, 10],
  bucket: [-6, 6],
  "prison-fence": [-44, 44],
  "ball-and-chain": [-18, 18],
  "escape-tunnel": [-20, 20],
  skeleton: [-14, 22],
  tent: [-30, 30],
  "christiania-bike": CHRISTIANIA_WHEELS,
  bench: [BENCH_ENDS[0], BENCH_ENDS[1] + 4],
  bicycles: BICYCLES_ENDS,
  fireplace: [-18, 18],
};

/**
 * The surface a prop is resting on, at an x.
 *
 * The search runs from `referenceY` downwards and takes the highest solid
 * surface at or below it. That is what makes a prop follow the ground it stands
 * on rather than a surface above it: a fence on a hillside follows the hillside,
 * not an island floating over it, and a prop on a cave floor follows that
 * floor rather than the ceiling.
 */
function surfaceAt(trail, x, referenceY) {
  const surface = terrainAt(trail, x, referenceY);
  return surface?.solid ? surface.y : null;
}

/**
 * The height a prop stands at: its own y when it has one, otherwise the surface
 * directly beneath it.
 */
export function propGroundHeight(trail, prop) {
  if (Number.isFinite(prop.y)) return prop.y;
  return surfaceAt(trail, prop.x, null);
}

// A light and the artwork it comes from must agree on both the anchor and
// the adjustment that fits it to a wall, ceiling or water surface.
export function propPlacement(trail, prop) {
  const y = propGroundHeight(trail, prop);
  return { y, fit: y === null ? null : propWallFit(trail, prop) };
}

/**
 * Whether a prop is planted on the terrain or deliberately floating.
 *
 * A prop the author dragged onto a surface is planted and follows the slope
 * under it. A prop left in mid-air keeps a trail base, which is what makes a
 * floating prop read as floating.
 */
function isPlanted(trail, prop) {
  if (!Number.isFinite(prop.y)) return true;
  const below = surfaceAt(trail, prop.x, prop.y);
  if (below === null) return false;
  return Math.abs(below - prop.y) <= PLANTED_TOLERANCE;
}

// How close the ground has to be to a hand-placed prop for it to count as
// resting on it rather than floating. Generous, because a prop is placed by
// hand and usually sits a few units off the surface it is meant to be on, and
// because the alternative is a whole hillside of scenery that has silently
// stopped following the ground.
const PLANTED_TOLERANCE = 24;

/**
 * How far above a prop the search for its ground may reach.
 *
 * A prop's footprint can straddle a slope, so its uphill end sits higher than
 * the prop's own anchor. Searching strictly downwards would find nothing there
 * and the prop would read as flat, so the search starts a little above the prop
 * and walks down to the surface it stands on.
 */
const PROP_SLOPE_WINDOW = 90;

/**
 * The ground under one end of a prop standing at `standing`. Where the rock
 * there is solid at the prop's own height, it is that rock's top, uphill of
 * the prop, but no further than PROP_SLOPE_WINDOW above it; where it is open,
 * the first top below, as far down. A ledge over the prop's floor is passed
 * over, because there is air between it and the prop: one end finding the
 * ledge while the other found the floor would tip the prop steeply. Null
 * when neither is in reach.
 */
function propEndGround(trail, x, standing) {
  // Overlapping blocks each cross in and out, so the rock is solid wherever
  // the count of blocks entered is above 0.
  let depth = 0;
  let top = null;
  for (const surface of terrainSurfacesAt(trail, x)) {
    if (surface.entering) {
      if (depth++ === 0) top = surface.y;
      if (top > standing) return top <= standing + PROP_SLOPE_WINDOW ? top : null;
    } else if (--depth === 0 && surface.y >= standing) {
      return top >= standing - PROP_SLOPE_WINDOW ? top : null;
    }
  }
  return null;
}

function propSlope(trail, prop, standing) {
  let [left, right] = GROUND_ALIGNED_PROP_SPANS[prop.type];
  // A mirrored prop stands on the mirror image of its footprint.
  if (prop.flip) [left, right] = [-right, -left];
  const a = propEndGround(trail, prop.x + left, standing);
  const b = propEndGround(trail, prop.x + right, standing);
  if (a === null || b === null) return null;
  return (b - a) / (right - left);
}

export function propAlignmentSlope(trail, prop) {
  // A rotated prop is posed by hand, so its rotation replaces the slope.
  if (!GROUND_ALIGNED_PROP_SPANS[prop.type] || propRotation(prop)) return 0;
  const standing = propGroundHeight(trail, prop);
  if (standing === null) return 0;
  if (!isPlanted(trail, prop)) return 0;
  const slope = propSlope(trail, prop, standing);
  return slope === null ? 0 : slope;
}

export function propDrawAngle(type, slope = 0) {
  return GROUND_ALIGNED_PROP_SPANS[type] && Number.isFinite(slope)
    ? Math.atan(slope)
    : 0;
}

/**
 * Where a point of a prop's art, given in its local coordinates (x to the
 * right, y down from the anchor at `y`), lands in the world once the prop is
 * flipped and rotated.
 */
export function propPoint(prop, y, localX, localY) {
  const lx = prop.flip && canFlip(prop.type) ? -localX : localX;
  const angle = propRotation(prop);
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: prop.x + lx * c - localY * s, y: y + lx * s + localY * c };
}
// Longest vines can hang, in world units.
export const VINE_MAX = 140;
const wallFits = new WeakMap();

/**
 * Which side a wall prop's rock is on (-1 left, 1 right, 0 none found) and,
 * for vines, how far they can hang before reaching the ground below.
 * Cached per prop until it moves or the terrain changes.
 */
export function propWallFit(trail, prop) {
  if (WATER_PROPS.has(prop.type) || prop.type === "water-wheel") return waterFit(trail, prop);
  if (prop.type === "squirrel") return squirrelFit(trail, prop);
  if (prop.type === "corgi") return corgiFit(trail, prop);
  if (prop.type === "rabbit") return rabbitFit(trail, prop);
  if (prop.type === "cat") return catFit(trail, prop);
  if (prop.type === "deer") return deerFit(trail, prop);
  if (prop.type === "goat") return goatFit(trail, prop);
  if (prop.type === "crab") return crabFit(trail, prop);
  if (prop.type === "sheep" || prop.type === "lamb") return sheepFit(trail, prop);
  if (prop.type === "lizard") return lizardFit(trail, prop);
  if (prop.type === "fishing-rod") return fishingFit(trail, prop);
  if (prop.type === "tumbleweed") return tumbleweedFit(trail, prop);
  // A vulture with no y of its own circles high over the ground.
  if (prop.type === "vulture") return { centre: Number.isFinite(prop.y) ? 0 : -VULTURE_HEIGHT };
  // So do geese, along a line.
  if (prop.type === "gold-vein") return { paint: prop.layer === "front" ? null : backWallPaint(trail, prop) };
  if (WALL_TILES.has(prop.type)) return { paint: onBackWall(trail, prop) ? backWallPaint(trail, prop) : null };
  if (prop.type === "geese") return { centre: Number.isFinite(prop.y) ? 0 : -GEESE_HEIGHT };
  if (!WALL_PROPS.has(prop.type) && !ROCK_FITTED_PROPS.has(prop.type)) return null;
  const geometry = terrainGeometry(trail);
  const backWalls = backWallGeometry(trail);
  // A scaffold measures across its row, so it fits again when a copy of it moves.
  const row = prop.type in SCAFFOLDS ? trail.props.filter((other) => other.type === prop.type).map((other) => `${other.x},${other.y}`).join(" ") : "";
  const cached = wallFits.get(prop);
  if (cached && cached.x === prop.x && cached.y === prop.y && cached.type === prop.type
    && cached.geometry === geometry && cached.backWalls === backWalls && cached.row === row && cached.rotation === prop.rotation) return cached.fit;
  if (ROCK_FITTED_PROPS.has(prop.type)) {
    const fit = rockFit(trail, prop);
    wallFits.set(prop, { x: prop.x, y: prop.y, type: prop.type, geometry, backWalls, row, rotation: prop.rotation, fit });
    return fit;
  }

  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  const solidAt = (px, py) => terrainCollisionsAt(trail, px, py, 1).length > 0;
  // Vines sit on a cliff's top corner, so look a little below it for the
  // face; ivy grows up from the foot of one, so look a little above.
  const sampleY = y + (prop.type === "vines" ? 12 : prop.type === "ivy" ? -12 : 0);
  let side = 0;
  for (const reach of [4, 8, 14, 22]) {
    const left = solidAt(prop.x - reach, sampleY);
    const right = solidAt(prop.x + reach, sampleY);
    if (left !== right) {
      side = left ? -1 : 1;
      break;
    }
  }
  let drop = 0;
  if (prop.type === "vines") {
    // Measured just out in the air, beside the face.
    const airX = prop.x - side * 6;
    for (let d = 8; d <= VINE_MAX; d += 4) {
      if (solidAt(airX, y + d)) break;
      drop = d;
    }
  }
  // How far the face is from the anchor, so wall props sit on it wherever you click.
  let face = 0;
  if (side) {
    if (solidAt(prop.x, sampleY)) {
      // Clicked inside the rock: step out to the surface.
      for (let d = 2; d <= 22 && solidAt(prop.x - side * d, sampleY); d += 2) face = -side * d;
    } else {
      // Clicked in the air: step in until the rock starts.
      for (let d = 2; d <= 22; d += 2) {
        if (solidAt(prop.x + side * d, sampleY)) { face = side * (d - 2); break; }
      }
    }
  }
  // How far ivy can climb: up the face, while there is rock behind it and
  // open air in front.
  let rise = 0;
  if (prop.type === "ivy" && side) {
    const rockX = prop.x + face + side * 4, airX = prop.x + face - side * 4;
    for (let d = 4; d <= IVY.max; d += 4) {
      if (!solidAt(rockX, y - d) || solidAt(airX, y - d)) break;
      rise = d;
    }
  }
  const fit = { side, drop, face, rise };
  // Moss lies along the surface whichever way it faces: a wall, a slope, a
  // top or the underside of an overhang.
  if (prop.type === "moss") Object.assign(fit, mossSurface(solidAt, prop.x, y));
  // Goblin's gold follows the surface round its bends.
  if (prop.type === "goblins-gold")
    fit.surface = goldSurface((dx, dy) => solidAt(prop.x + dx, y + dy), mossSurface(solidAt, prop.x, y));
  if (prop.type === "roots" && side) fit.faces = rootFaces(solidAt, prop, y, face, side);
  wallFits.set(prop, { x: prop.x, y: prop.y, type: prop.type, geometry, backWalls, row, rotation: prop.rotation, fit });
  return fit;
}

/** The rows roots grow from, 2 apart, the one at their anchor, and how far the rock may step in or out from one to the next. */
const ROOT_ROWS = { top: -10, count: 11, anchor: 5, step: 10 };
/** Which of a fit's `faces` is at a height beside the roots' anchor. */
export const rootRow = (y) => Math.round((y - ROOT_ROWS.top) / ART_PIXEL);

/**
 * How far out the rock reaches on each row of a clump of roots, from the face
 * beside its anchor and in the roots' own frame, where +x is out of the rock and
 * the rows turn with the prop. It is null past where the face ends.
 * @returns {(number | null)[]}
 */
function rootFaces(solidAt, prop, y, face, side) {
  const turn = propRotation(prop), cos = Math.cos(turn), sin = Math.sin(turn);
  const solid = (row, out) => {
    const across = face - side * out, down = ROOT_ROWS.top + row * ART_PIXEL + 1;
    return solidAt(prop.x + across * cos - down * sin, y + across * sin + down * cos);
  };
  /** @type {(number | null)[]} */
  const faces = Array(ROOT_ROWS.count).fill(null);
  // Followed up and down from the anchor, so a ledge or a floor nearby is not taken for the face.
  for (const way of [-1, 1]) {
    let out = 0;
    for (let row = ROOT_ROWS.anchor; row >= 0 && row < ROOT_ROWS.count; row += way) {
      const from = out;
      while (solid(row, out + 1) && out - from < ROOT_ROWS.step) out += ART_PIXEL;
      while (!solid(row, out - 1) && from - out < ROOT_ROWS.step) out -= ART_PIXEL;
      if (Math.abs(out - from) >= ROOT_ROWS.step) break;
      faces[row] = out;
    }
  }
  return faces;
}

/**
 * Which way the surface near (x, y) faces and where it is, for moss and goblin's gold:
 * `normal`, a unit vector from the rock out into the air, found from which
 * points of a ring around the anchor are open air, trying wider rings until
 * one has both rock and air; and `at`, the point on the surface along that
 * normal, as an offset from the anchor. Straight up from the anchor with no
 * rock near it.
 * @param {(x: number, y: number) => boolean} solidAt
 */
export function mossSurface(solidAt, x, y) {
  for (const radius of [6, 10, 16, 24]) {
    let sx = 0, sy = 0, air = 0;
    const steps = 24;
    for (let k = 0; k < steps; k++) {
      const angle = (k / steps) * Math.PI * 2;
      if (solidAt(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)) continue;
      air++;
      sx += Math.cos(angle);
      sy += Math.sin(angle);
    }
    const length = Math.hypot(sx, sy);
    if (!air || air === steps || length < 0.01) continue;
    const normal = [sx / length, sy / length];
    // Step along the normal to the surface: out of the rock, or back to it.
    const inside = solidAt(x, y);
    let reach = 0;
    for (let d = 2; d <= 32; d += 2) {
      const solid = solidAt(x + (inside ? 1 : -1) * normal[0] * d, y + (inside ? 1 : -1) * normal[1] * d);
      if (solid !== inside) {
        reach = (inside ? 1 : -1) * (d - 1);
        break;
      }
    }
    return { normal, at: [normal[0] * reach, normal[1] * reach] };
  }
  return { normal: [0, -1], at: [0, 0] };
}

// How far above its anchor a ceiling prop looks for the roof.
export const CEILING_REACH = 160;
// How far the roof over a prop that follows it, such as a clump of hanging
// roots, may rise or fall from its middle.
export const ROOF_STEP = 36;
// A lantern placed with no y hangs this far below the roof of the first cave.
const LANTERN_DROP = 44;
// How tall support beams may get, and how far a mine cart's rails may run
// either side before they end in a buffer stop.
export const BEAM_REACH = 220;
export const RAIL_REACH = 120;
export const BEAM_HEIGHT = 96;
export const BEAM_PACKING = 40;

/** Ceiling-prop colours taken from the rock they grow out of. */
export function rockColors(material) {
  const m = terrainMaterials[material] || terrainMaterials.concrete;
  return { dark: m.layers[m.layers.length - 1], base: m.fill, light: m.layers[0] };
}

/**
 * The roof above a point: the nearest ceiling at or just below `y` within
 * CEILING_REACH, or, for a prop with no y of its own, the roof of the first cave
 * under the surface. Returns its offset from `y`, the free drop from it to the
 * floor below (null when nothing is below), and its material.
 */
function roofAbove(trail, x, y, explicit, reach = CEILING_REACH) {
  const surfaces = terrainSurfacesAt(trail, x);
  let index = -1;
  surfaces.forEach((surface, i) => {
    if (!surface.entering && surface.y <= y + 12 && surface.y >= y - reach) index = i;
  });
  if (index < 0 && !explicit)
    index = surfaces.findIndex(
      (surface, i) => !surface.entering && surface.y > y && surfaces[i + 1]?.entering,
    );
  if (index < 0) return null;
  const roof = surfaces[index];
  const floor = surfaces[index + 1];
  return {
    ceiling: roof.y - y,
    drop: floor ? floor.y - roof.y : null,
    material: roof.material,
  };
}

/**
 * The edge hanging flowers at (x, y) hang over, one entry for every art pixel
 * either side of x: `edges`, its height there relative to y, or null past its
 * end, and `rooms`, how far it is from the edge down to the next ground. Off
 * the terrain, as on a ledge in a back wall, the edge is level.
 */
function edgeFit(trail, x, y) {
  const edges = [], rooms = [];
  for (let local = -FLOWERS_HALF - 4; local <= FLOWERS_HALF + 4; local += ART_PIXEL) {
    const tops = terrainSurfacesAt(trail, x + local + 1).filter((surface) => surface.entering).map((surface) => surface.y - y);
    const edge = tops.filter((top) => Math.abs(top) <= FLOWERS_SLOPE).sort((a, b) => Math.abs(a) - Math.abs(b))[0] ?? null;
    edges.push(edge);
    rooms.push(Math.min(Infinity, ...tops.filter((top) => top > (edge ?? 0))) - (edge ?? 0));
  }
  return { edges: edges.every((edge) => edge === null) ? edges.map(() => 0) : edges, rooms };
}

/**
 * Where a scaffold's lifts go (see scaffoldLifts): measured across its row,
 * the copies of it standing side by side on the same ground a frame apart,
 * so all of them line up. Its lifts rest on the level terrain planks across
 * the row; with none, it rises to the top of the back wall behind its
 * uprights, if it stands against one.
 */
function scaffoldFit(trail, prop, y) {
  const { posts } = SCAFFOLDS[prop.type];
  const width = posts.at(-1) - posts[0];
  const xs = trail.props
    .filter((other) => other.type === prop.type && Math.abs((propGroundHeight(trail, other) ?? y) - y) <= 24)
    .map((other) => other.x)
    .sort((a, b) => a - b);
  let first = prop.x, last = prop.x;
  for (let i = xs.indexOf(prop.x); i > 0 && first - xs[i - 1] <= width + 8; i--) first = xs[i - 1];
  for (let i = xs.indexOf(prop.x); i >= 0 && i < xs.length - 1 && xs[i + 1] - last <= width + 8; i++) last = xs[i + 1];
  // Level planks: tops of terrain at least a few samples wide, well above the feet.
  const seen = new Map();
  for (let x = first + posts[0]; x <= last + posts.at(-1); x += 8)
    for (const surface of terrainSurfacesAt(trail, x)) {
      const height = Math.round((y - surface.y) / 2) * 2;
      if (surface.entering && Math.abs(surface.slope) < 0.08 && height >= 40 && height <= SCAFFOLD_REACH)
        seen.set(height, (seen.get(height) ?? 0) + 1);
    }
  const planks = [...seen].filter(([, count]) => count >= 3).map(([height]) => height);
  // The back wall behind its uprights, from its feet up as far as it goes.
  const backWalls = backWallGeometry(trail);
  let wall = null;
  if (backWalls)
    for (const local of posts) {
      let height = 8;
      while (height < SCAFFOLD_REACH && terrainSolidAt(backWalls, prop.x + local, y - height)) height += 4;
      if (height > 8) wall = Math.max(wall ?? 0, height - 4);
    }
  return { lifts: scaffoldLifts(prop.type, planks, wall) };
}

/**
 * Where a post at world x stands and what it holds up: the ground nearest
 * height y that has something built over it, and the underside of that, as
 * offsets from y; null where there is no such ground within reach. So a post
 * can be placed anywhere under a ramp, or on top of it with no y.
 */
function postFit(trail, x, y) {
  const surfaces = terrainSurfacesAt(trail, x).sort((a, b) => a.y - b.y);
  const covered = surfaces
    .map((surface, i) => ({ floor: surface, roof: surfaces[i - 1] }))
    .filter(({ floor, roof }) => floor.entering && roof && !roof.entering && floor.y - roof.y <= POST_REACH)
    .sort((a, b) => Math.abs(a.floor.y - y) - Math.abs(b.floor.y - y))[0];
  return covered ? { floor: covered.floor.y - y, roof: covered.roof.y - y } : null;
}

function rockFit(trail, prop) {
  const explicit = Number.isFinite(prop.y);
  const y = explicit ? prop.y : terrainAt(trail, prop.x).y;
  if (CEILING_PROPS.has(prop.type)) {
    const roof = roofAbove(trail, prop.x, y, explicit);
    const fit = {
      ceiling: roof ? roof.ceiling : null,
      drop: roof ? roof.drop : null,
      colors: rockColors(roof?.material),
      body: 0,
    };
    // Most of them follow the roof, each part on the rock right above it:
    // offsets from the middle's, or null where the roof ends or steps away.
    // With no roof found they hang level from the anchor.
    const along = prop.type === "glow-worms" ? GLOW_WORM_XS
      : prop.type === "long-stalactites" ? longStalactiteXs(dripstoneKind(prop.x))
      : prop.type in ROOF_SPANS ? roofColumns(prop.type) : null;
    if (along) {
      const over = along.map((local) => roof && roofAbove(trail, prop.x + local + 1, y + roof.ceiling + ROOF_STEP, true, ROOF_STEP * 2));
      fit.roofs = over.map((part) => (!roof ? 0 : part && part.ceiling <= 0 ? part.ceiling + ROOF_STEP : null));
      // Dirt falls on the ground under each part of it, which may slope too.
      if (prop.type === "falling-dirt")
        fit.floors = over.map((part) => (part?.drop == null ? null : part.ceiling + ROOF_STEP + part.drop));
    }
    // A strip light is one straight tube: it stays level under a roof that only
    // just slopes, and hangs level on rods where it is placed well below the roof.
    if (prop.type === "strip-light" && roof && fit.roofs) {
      const roofs = fit.roofs.filter((over) => over !== null);
      if (-roof.ceiling > STRIP_LIGHT.flush) {
        fit.roofs = null;
        fit.rods = Math.ceil(-roof.ceiling / ART_PIXEL) * ART_PIXEL;
        fit.ceiling = 0;
      } else if (Math.max(...roofs) - Math.min(...roofs) <= 6) fit.roofs = fit.roofs.map(() => Math.max(...roofs));
    }
    // A light shaft slants, so it is followed down to whatever it lands on.
    if (prop.type === "light-shaft") {
      const top = y + (fit.ceiling ?? 0) + 2;
      fit.slant = shaftSlant(propRotation(prop));
      const fall = (x, slant) => {
        const floor = terrainRaycastAt(trail, x, top, x + slant * SHAFT_REACH, top + SHAFT_REACH);
        return floor ? floor.y - top : SHAFT_REACH;
      };
      fit.drop = fall(prop.x, fit.slant);
      fit.falls = shaftRays(fit.slant).map((ray) => fall(prop.x + ray.x, ray.slant));
    }
    // A lantern with no y hangs a little below the roof of the cave under it.
    if (prop.type === "lantern" && roof && roof.ceiling > 0)
      fit.body = roof.ceiling + Math.min(LANTERN_DROP, Math.max(24, (roof.drop ?? 0) - 24));
    return fit;
  }
  if (prop.type in SCAFFOLDS) return scaffoldFit(trail, prop, y);
  if (TRESTLES.has(prop.type)) return { posts: [0, TRESTLE_BAY].map((local) => postFit(trail, prop.x + local, y)) };
  if (prop.type in POSTS) return postFit(trail, prop.x, y) ?? { floor: 0, roof: -POST_ALONE };
  if (prop.type in PERGOLAS) return { grounds: PERGOLA.posts.map(propGroundOffset(trail, prop)) };
  if (prop.type === "beams") {
    const roofs = [];
    for (let local = -BEAM_HALF; local < BEAM_HALF; local += 2) {
      const roof = roofAbove(trail, prop.x + local + 1, y - 8, true, BEAM_REACH);
      roofs.push(roof ? roof.ceiling - 8 : null);
    }
    return { roofs };
  }
  if (prop.type === "mine-lamp") return { body: explicit ? 0 : -MINE_LAMP_HEIGHT };
  if (prop.type === "lantern-hook") return { body: explicit ? 0 : -HOOK.height };
  // The cage's rope comes through the roof over it, and the tower's rope and the shaft's timbers run down to whatever closes it.
  if (prop.type === "lift-cage") {
    const roof = roofAbove(trail, prop.x, y + CAGE.ring, true, CAGE.reach);
    const floor = terrainAt(trail, prop.x, y);
    return {
      roof: CAGE.ring + (roof ? Math.min(0, roof.ceiling) : -CAGE.rope),
      // Rails guide it where it has a roof and a floor to run between.
      guides: roof && floor.solid && floor.y - y < CAGE.reach ? Math.max(0, floor.y - y) : null,
    };
  }
  if (prop.type === "winding-tower") {
    const floor = terrainAt(trail, prop.x, y - 8);
    return { floor: floor.solid && floor.y - y < TOWER_REACH ? Math.max(0, floor.y - y) : 0 };
  }
  if (prop.type === "wall-lamp") return { body: explicit ? 0 : -WALL_LAMP.height };
  if (prop.type === "wall-torch") return { body: explicit ? 0 : -WALL_TORCH.height };
  // Clods are bits of whatever they hover under.
  if (prop.type === "floating-clods") return { colors: rockColors(roofAbove(trail, prop.x, y, explicit)?.material ?? "dirt") };
  const { material } = terrainAt(trail, prop.x, y - 8);
  if (LOOSE_STONES.has(prop.type)) return { colors: stoneColors(material) };
  const colors = rockColors(material);
  if (prop.type === "stalagmites" || prop.type === "rubble") return { colors };
  if (prop.type === "rock-column") {
    const roofs = [];
    for (let local = -COLUMN_HALF; local < COLUMN_HALF; local += 2) {
      const roof = roofAbove(trail, prop.x + local + 1, y - 8, true, COLUMN_REACH);
      roofs.push(roof ? roof.ceiling - 8 : null);
    }
    return { roofs, colors };
  }
  if (prop.type === "column") {
    const roofs = [];
    for (let local = PILLAR_SIDES[0]; local < PILLAR_SIDES[1]; local += 2) {
      const roof = roofAbove(trail, prop.x + local + 1, y - 8, true, PILLAR.reach);
      roofs.push(roof ? roof.ceiling - 8 : null);
    }
    return { roofs };
  }
  if (NEON_SIGNS[prop.type]) return { body: explicit ? 0 : -NEON_HEIGHT };
  if (prop.type === "clothesline-wall") return wallLineFit(trail, prop.x, y, explicit);
  if (prop.type === "clothesline") return { grounds: [-CLOTHESLINE.half, CLOTHESLINE.half].map(propGroundOffset(trail, prop)) };
  if (MEADOW_PLANTS.includes(prop.type)) {
    const groundAt = propGroundOffset(trail, prop);
    return { grounds: Array.from({ length: MEADOW_HALF + 1 }, (_, i) => groundAt(i * ART_PIXEL - MEADOW_HALF + 1)) };
  }
  if (prop.type in HANGING_FLOWERS) return edgeFit(trail, prop.x, y);
  if (prop.type === "dungeon-bars") {
    // The roof over each bar, from just above the floor.
    const roofs = BAR_XS.map((local) => {
      const roof = roofAbove(trail, prop.x + local + 1, y - 8, true, BARS.reach);
      return roof ? roof.ceiling - 8 : null;
    });
    return { roofs };
  }
  // Mine cart and bare track: follow the floor out each way until a wall, a
  // drop or the end of the track.
  const solid = (px, py) => terrainCollisionsAt(trail, px, py, 1).length > 0;
  const run = (dir) => {
    let floorY = y;
    for (let d = 2; d <= RAIL_REACH; d += 2) {
      const px = prop.x + dir * d;
      if (solid(px, floorY - 10)) return { reach: Math.max(0, d - 4), wall: true };
      const floor = terrainAt(trail, px, floorY - 16);
      if (!floor.solid || Math.abs(floor.y - floorY) > 12) return { reach: d - 2, wall: false };
      floorY = floor.y;
    }
    return { reach: RAIL_REACH, wall: false };
  };
  const left = run(-1);
  const right = run(1);
  return { left: left.reach, right: right.reach, leftWall: left.wall, rightWall: right.wall };
}

const waterFits = new WeakMap();

/**
 * Where a water prop sits in the body it belongs to, as offsets from its
 * anchor: `surface` for floating props, `swim` and the open water `left` and
 * `right` of it for a fish, and the `bed` it grows from, how tall it grows and
 * the `floor` under it for seaweed and reeds. Cached per prop until it, the
 * terrain or the water changes.
 */
function waterFit(trail, prop) {
  const geometry = terrainGeometry(trail);
  const bodies = waterBodies(trail);
  const water = bodies.map((b) => `${b.x},${b.y},${b.width},${b.depth}`).join(";");
  const cached = waterFits.get(prop);
  if (cached && cached.x === prop.x && cached.y === prop.y && cached.type === prop.type && cached.layer === prop.layer
    && cached.geometry === geometry && cached.water === water) return cached.fit;
  const fit = fitInWater(trail, prop, bodies);
  waterFits.set(prop, { x: prop.x, y: prop.y, type: prop.type, layer: prop.layer, geometry, water, fit });
  return fit;
}

/**
 * Where a water wheel's hub is from its anchor, and the surface of the water
 * it turns in from its hub (null with none): its own y is its hub, which the
 * highest surface within reach of its paddles turns; with none, it stands in
 * the water at its x with its lowest paddles dipped in, or on the ground.
 */
function wheelInWater(prop, bodies, y, explicit) {
  const { rim, reach, dip } = WATER_WHEEL;
  const under = bodies.filter((body) => prop.x >= body.x && prop.x <= body.x + body.width
    && (explicit ? body.y >= y - rim && body.y <= y + reach : body.y <= y && y <= body.y + body.depth + reach));
  const body = under.sort((a, b) => a.y - b.y)[0] ?? null;
  const hub = explicit ? 0 : (body ? body.y + dip : y) - reach - y;
  return { hub, surface: body ? body.y - (y + hub) : null };
}

// Seaweed and reeds follow the bed this far either side of their stem.
export const BED_HALF = 14;

function fitInWater(trail, prop, bodies) {
  const explicit = Number.isFinite(prop.y);
  const y = explicit ? prop.y : terrainAt(trail, prop.x).y;
  if (prop.type === "water-wheel") return wheelInWater(prop, bodies, y, explicit);
  const body = waterPropBody(bodies, prop.type, prop.x, y);
  if (prop.type === "mooring-posts") {
    // How deep the water is at each post.
    const depths = MOORING_POSTS.xs.map((local) => {
      if (!body) return 0;
      const bed = terrainAt(trail, prop.x + local + MOORING_POSTS.width / 2, body.y);
      return Math.min(MOORING_DEPTH, bed.solid ? Math.max(0, bed.y - body.y) : body.depth);
    });
    return { surface: body ? body.y - y : null, depths };
  }
  // In front of the rider a ship is only its hull, over the ground they cross.
  if (SHIPS[prop.type]) return { surface: body ? body.y - y : null, hullOnly: prop.layer === "front" };
  if (SURFACE_PROPS.has(prop.type)) return { surface: body ? body.y - y : null };
  if (prop.type === "fish") {
    if (!body) return { swim: 0, left: 0, right: 0 };
    const swimY = fishSwimY(body, y, explicit);
    const open = (px) =>
      px >= body.x + FISH_HALF &&
      px <= body.x + body.width - FISH_HALF &&
      !terrainCollisionsAt(trail, px, swimY, FISH_HALF).length;
    const run = (dir) => {
      let reach = 0;
      for (let d = 4; d <= FISH_RANGE && open(prop.x + dir * d); d += 4) reach = d;
      return reach;
    };
    // How far it can dive from its depth: to just above the bed or the
    // bottom of the body.
    const floor = terrainAt(trail, prop.x, swimY);
    const bottom = Math.min(body.y + body.depth, floor.solid ? floor.y : Infinity);
    return { swim: swimY - y, left: run(-1), right: run(1), down: Math.max(0, bottom - FISH_CLEARANCE - swimY) };
  }
  const tall = prop.type === "reeds" ? reedHeight : seaweedHeight;
  if (!body) return { bed: 0, height: tall(null), floor: null, rise: null };
  // Placed anywhere in the water, it grows from the bed below.
  const bottom = body.y + body.depth;
  let bedY = y;
  if (explicit) {
    const floor = terrainAt(trail, prop.x, y);
    bedY = floor.solid && floor.y >= y && floor.y <= bottom + BED_HALF ? floor.y : Math.max(y, bottom);
  }
  const floor = [];
  for (let local = -BED_HALF; local <= BED_HALF; local += 2) {
    const ground = terrainAt(trail, prop.x + local, bedY - BED_HALF);
    floor.push(ground.solid && Math.abs(ground.y - bedY) <= BED_HALF ? ground.y - bedY : 0);
  }
  // `rise` is how far the surface is above the bed, for bubbles.
  return { bed: bedY - y, height: tall(bedY - body.y), floor, rise: bedY - body.y };
}

/**
 * The ground an animal can walk along from (x, y) in `dir` (1 right, -1 left):
 * its y every `step` units, relative to y and starting with 0, up to a wall, a
 * drop (any step bigger than `stepUp`) or `range`.
 */
function traceGround(trail, x, y, dir, step, range, stepUp) {
  const path = [0];
  let groundY = y;
  for (let d = step; d <= range; d += step) {
    const ground = terrainAt(trail, x + dir * d, groundY - stepUp);
    if (!ground.solid || Math.abs(ground.y - groundY) > stepUp) break;
    groundY = ground.y;
    path.push(groundY - y);
  }
  return path;
}

const walkFits = new WeakMap();

/**
 * The ground an animal can walk along `left` and `right` of its anchor, one
 * offset every `step` up to `range`, a wall or a drop (see traceGround), and
 * the `material` it stands on at its anchor. Cached per prop until it or the
 * terrain changes.
 */
function walkFit(trail, prop, step, range, stepUp) {
  const geometry = terrainGeometry(trail);
  const cached = walkFits.get(prop);
  if (cached && cached.x === prop.x && cached.y === prop.y && cached.geometry === geometry) return cached.fit;
  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  const trace = (dir) => traceGround(trail, prop.x, y, dir, step, range, stepUp);
  const fit = { left: trace(-1), right: trace(1), material: terrainAt(trail, prop.x, y - stepUp).material };
  walkFits.set(prop, { x: prop.x, y: prop.y, geometry, fit });
  return fit;
}

/** The ground Coda the corgi can trot along (see corgi-props.js). */
const corgiFit = (trail, prop) => walkFit(trail, prop, CORGI_STEP, CORGI_RANGE, CORGI_STEP_UP);
/** The ground a rabbit can hop along (see rabbit-props.js). */
const rabbitFit = (trail, prop) => walkFit(trail, prop, RABBIT_STEP, RABBIT_RANGE, RABBIT_STEP_UP);
/** The ground a cat can walk along (see cat-props.js). */
const catFit = (trail, prop) => walkFit(trail, prop, CAT_STEP, CAT_RANGE, CAT_STEP_UP);
/** The ground a deer can bound along (see woods-props.js). */
const deerFit = (trail, prop) => walkFit(trail, prop, DEER_STEP, DEER_RANGE, DEER_STEP_UP);
/** The ground a sheep or a lamb can trot along (see farm-animal-props.js). */
const sheepFit = (trail, prop) => walkFit(trail, prop, FARM_STEP, FARM_RANGE, FARM_STEP_UP);
/** The ground a lizard can dart along (see dry-props.js). */
const lizardFit = (trail, prop) => walkFit(trail, prop, FARM_STEP, LIZARD_RANGE, LIZARD_STEP_UP);

/**
 * The water a fishing rod's float lies on, as the offset of its `surface` from
 * the prop's anchor, or null with no open water under the tip of the rod.
 */
function fishingFit(trail, prop) {
  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  const x = prop.x + (prop.flip ? -1 : 1) * (ROD_FLOAT_X + 1);
  const under = terrainAt(trail, x, y + ROD_TIP.y);
  const top = under.solid ? under.y : Infinity;
  const body = waterBodies(trail).find((water) =>
    x >= water.x && x <= water.x + water.width && water.y > y + ROD_TIP.y / 2 && water.y < y + ROD_REACH && water.y < top);
  return { surface: body ? body.y - y : null };
}

/** The ground a goat can leap along (see alpine-props.js). */
const goatFit = (trail, prop) => walkFit(trail, prop, GOAT_STEP, GOAT_RANGE, GOAT_STEP_UP);

/**
 * Where a rabbit has hopped to at `time`, for startling it: its world `x` and
 * `y`, and its offset `from` its anchor, where its flight starts.
 */
export function rabbitPropAt(trail, prop, time) {
  const fit = propWallFit(trail, prop);
  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  const at = rabbitIdle(time, rabbitPhase(prop.x), fit, prop.flip ? -1 : 1);
  return { x: prop.x + at.dx, y: y + at.dy, from: at.dx };
}

/** Where a cat has strolled to at `time`, for startling it: as rabbitPropAt. */
export function catPropAt(trail, prop, time) {
  const fit = propWallFit(trail, prop);
  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  const { dx } = catIdle(time, catPhase(prop.x), fit, prop.flip ? -1 : 1);
  return { x: prop.x + dx, y: y + corgiGround(fit, dx), from: dx };
}

/** The ground a crab can scuttle along (see coast-props.js). */
const crabFit = (trail, prop) => walkFit(trail, prop, CRAB_STEP, CRAB_RANGE, CRAB_STEP_UP);

/**
 * Where a crab has scuttled to at `time`, for startling it: its world `x` and
 * `y`, and its offset `from` its anchor, where it digs in.
 */
export function crabPropAt(trail, prop, time) {
  const fit = propWallFit(trail, prop);
  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  const at = crabIdle(time, crabPhase(prop.x), fit);
  return { x: prop.x + at.dx, y: y + at.dy, from: at.dx };
}

// Trees a squirrel hides in, with how far above the base the leaves start to
// cover the trunk; it climbs on until it is out of sight above that line.
export const SQUIRREL_TREES = { tree: -90, pine: -28, "snow-pine": -28, birch: -104, sapling: -46, "pine-small": -16, "snow-pine-small": -16 };
const squirrelFits = new WeakMap();

/**
 * Where a startled squirrel can go, as offsets from its anchor: the ground it
 * can run along `left` and `right` of it (one offset every SQUIRREL_STEP, up
 * to a wall, a drop or SQUIRREL_RANGE), and the nearest `tree` along that
 * ground, with its trunk `dx` and the `leaves` line that hides it, or null.
 * Cached per squirrel until it, the terrain or a tree changes.
 */
function squirrelFit(trail, prop) {
  const geometry = terrainGeometry(trail);
  const trees = (trail.props || []).filter((other) => other.type in SQUIRREL_TREES);
  const key = trees.map((tree) => `${tree.type},${tree.x},${tree.y}`).join(";");
  const cached = squirrelFits.get(prop);
  if (cached && cached.x === prop.x && cached.y === prop.y
    && cached.geometry === geometry && cached.key === key) return cached.fit;
  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  const trace = (dir) => traceGround(trail, prop.x, y, dir, SQUIRREL_STEP, SQUIRREL_RANGE, SQUIRREL_STEP_UP);
  const left = trace(-1);
  const right = trace(1);
  let tree = null;
  for (const other of trees) {
    const dx = other.x - prop.x;
    const path = dx < 0 ? left : right;
    const step = Math.round(Math.abs(dx) / SQUIRREL_STEP);
    if (step >= path.length || (tree && Math.abs(dx) >= Math.abs(tree.dx))) continue;
    // Only a tree standing on the ground it runs along.
    const base = (Number.isFinite(other.y) ? other.y : terrainAt(trail, other.x).y) - y;
    if (Math.abs(base - path[step]) > SQUIRREL_STEP_UP) continue;
    tree = { dx, leaves: base + SQUIRREL_TREES[other.type] };
  }
  const fit = { left, right, tree };
  squirrelFits.set(prop, { x: prop.x, y: prop.y, geometry, key, fit });
  return fit;
}

const tumbleweedFits = new WeakMap();

/**
 * The ground a tumbleweed rolls over, as offsets from its anchor every
 * TUMBLEWEED_STEP units downwind (the way the trail's wind blows), up to a
 * wall, a drop or TUMBLEWEED_RUN. Cached per prop until it, the wind's
 * direction or the terrain changes.
 */
function tumbleweedFit(trail, prop) {
  const geometry = terrainGeometry(trail);
  const downwind = windSign(resolveWeather(trail.weather));
  const cached = tumbleweedFits.get(prop);
  if (cached && cached.x === prop.x && cached.y === prop.y
    && cached.downwind === downwind && cached.geometry === geometry) return cached.fit;
  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  const path = traceGround(trail, prop.x, y, downwind, TUMBLEWEED_STEP, TUMBLEWEED_RUN, TUMBLEWEED_STEP_UP);
  const fit = { path };
  tumbleweedFits.set(prop, { x: prop.x, y: prop.y, downwind, geometry, fit });
  return fit;
}

/**
 * Where a water prop is at `time`, for startling it: a fish where it has swum
 * to (with its `swim` offset), anything else where it floats or stands.
 */
export function waterPropAt(trail, prop, time) {
  const fit = propWallFit(trail, prop);
  const y = Number.isFinite(prop.y) ? prop.y : terrainAt(trail, prop.x).y;
  if (prop.type === "fish") {
    const swim = fishSwim(prop.x, fit, time, Boolean(prop.flip));
    return { x: prop.x + swim.dx, y: y + (fit?.swim ?? 0) + swim.dy, swim };
  }
  return { x: prop.x, y: y + (fit?.surface ?? 0) };
}

/**
 * How far a cave or water prop's art reaches above and below its anchor, once
 * fitted: [rise, hang], or null for other props.
 */
export function propSpan(type, fit) {
  if (SURFACE_PROPS.has(type)) {
    const surface = fit?.surface ?? 0;
    if (SHIPS[type]) return [Math.max(0, -surface) - SHIPS[type].bounds[1] + 4, Math.max(0, surface) + SHIPS[type].bounds[3] + 4];
    // A duck flies off, a frog leaps and dragonflies hover over the water.
    const above = { duck: 120, frog: 44, boat: 30, "mooring-posts": -MOORING_BOUNDS[1] + 4, buoy: -BUOY_BOUNDS[1] + 12, "buoy-green": -BUOY_BOUNDS[1] + 12, dragonfly: DRAGONFLY_RANGE.high + 12 }[type] ?? 12;
    const below = type === "mooring-posts" ? Math.max(...(fit?.depths ?? [0])) + 8 : BUOYS[type] ? BUOY_BOUNDS[3] + 8 : 6;
    return [Math.max(0, -surface) + above, Math.max(0, surface) + below];
  }
  if (type === "water-wheel") {
    const hub = fit?.hub ?? 0;
    return [Math.max(0, -hub - WATER_WHEEL_BOUNDS[1]), Math.max(0, hub + WATER_WHEEL_BOUNDS[3])];
  }
  if (type === "bubbles") {
    const bed = fit?.bed ?? 0;
    return [Math.max(0, (fit?.rise ?? 40) + 8 - bed), Math.max(0, bed) + 4];
  }
  if (type === "fish") {
    const swim = fit?.swim ?? 0;
    return [Math.max(0, -swim) + 12, Math.max(0, swim) + 12];
  }
  if (WATER_PROPS.has(type)) {
    const bed = fit?.bed ?? 0;
    return [Math.max(0, (fit?.height ?? REED_MAX) + 16 - bed), Math.max(0, bed) + 4];
  }
  if (type === "squirrel") {
    const ground = [...(fit?.left ?? [0]), ...(fit?.right ?? [0])];
    const top = Math.min(...ground, (fit?.tree?.leaves ?? 0) - SQUIRREL_LENGTH);
    return [Math.max(0, -top) + 32, Math.max(0, ...ground) + 4];
  }
  if (type === "corgi") {
    const ground = [...(fit?.left ?? [0]), ...(fit?.right ?? [0])];
    return [Math.max(0, -Math.min(...ground)) - CORGI_BOUNDS[1] + 8, Math.max(0, ...ground) + 4];
  }
  if (type === "rabbit") {
    const ground = [...(fit?.left ?? [0]), ...(fit?.right ?? [0])];
    // Room for it sat up, as tall as it gets, at the top of a bound.
    const top = RABBIT_HEIGHT + RABBIT_BOUND_HEIGHT + 4;
    return [Math.max(0, -Math.min(...ground)) + top, Math.max(0, ...ground) + 4];
  }
  if (type === "cat") {
    const ground = [...(fit?.left ?? [0]), ...(fit?.right ?? [0])];
    return [Math.max(0, -Math.min(...ground)) + CAT_HEIGHT + 4, Math.max(0, ...ground) + 4];
  }
  if (type === "deer" || type === "goat") {
    const ground = [...(fit?.left ?? [0]), ...(fit?.right ?? [0])];
    const top = (type === "deer" ? DEER_HEIGHT + DEER_BOUND_HEIGHT : GOAT_HEIGHT + GOAT_LEAP_HEIGHT) + 4;
    return [Math.max(0, -Math.min(...ground)) + top, Math.max(0, ...ground) + 4];
  }
  if (type === "sheep" || type === "lamb" || type === "lizard") {
    const ground = [...(fit?.left ?? [0]), ...(fit?.right ?? [0])];
    const top = type === "lizard" ? -LIZARD_BOUNDS[1] : -FARM_BOUNDS[type][1] + 12;
    return [Math.max(0, -Math.min(...ground)) + top, Math.max(0, ...ground) + 4];
  }
  if (type === "fishing-rod") return [-FISHING_BOUNDS.rod[1] + 4, Math.max(0, fit?.surface ?? 0) + 12];
  if (type === "crab") {
    const ground = [...(fit?.left ?? [0]), ...(fit?.right ?? [0])];
    // Room for it tumbling through the air, bowled over.
    return [Math.max(0, -Math.min(...ground)) + CRAB_HEIGHT * 3, Math.max(0, ...ground) + 4];
  }
  if (type === "tumbleweed") {
    const path = fit?.path ?? [0];
    return [Math.max(0, -Math.min(...path)) + TUMBLEWEED_RADIUS * 2 + 12, Math.max(0, ...path) + 4];
  }
  if (type === "vulture") {
    const centre = fit?.centre ?? 0;
    return [Math.max(0, -centre) + VULTURE_ORBIT.y + 16, Math.max(0, centre + VULTURE_ORBIT.y + 12)];
  }
  if (type === "geese") {
    const centre = fit?.centre ?? 0;
    return [Math.max(0, -centre) + GEESE_SPAN.side, Math.max(0, centre + GEESE_SPAN.side)];
  }
  if (type === "beams") return [BEAM_REACH + 12, 4];
  if (type in SCAFFOLDS) return [(fit?.lifts ? -scaffoldTop(type, fit.lifts) : SCAFFOLD_REACH) + 16, 8];
  if (TRESTLES.has(type)) {
    const posts = (fit?.posts ?? []).filter(Boolean);
    return [Math.max(0, ...posts.map((post) => -(post.roof ?? 0))) + 8, Math.max(0, ...posts.map((post) => post.floor)) + 8];
  }
  if (type in POSTS) return [Math.max(48 - (fit?.floor ?? 0), -(fit?.roof ?? -POST_ALONE)) + 8, Math.max(0, fit?.floor ?? 0) + 8];
  if (type in PERGOLAS) return [-PERGOLA_BOUNDS[1], Math.max(0, ...(fit?.grounds ?? [])) + 4];
  if (type === "dungeon-bars") {
    const roofs = (fit?.roofs ?? []).filter((roof) => roof !== null);
    return [Math.max(BARS.height + 8, ...roofs.map((roof) => -roof)) + 4, 4];
  }
  if (type === "minecart") return [52, 4];
  if (type === "mine-track") return [32, TORN_TRACK.drop + 4];
  if (type === "lift-cage") return [-(fit?.roof ?? CAGE.ring - CAGE.rope) + 4, Math.max(CAGE_BOUNDS[3], fit?.guides ?? 0)];
  if (type === "winding-tower") return [-WINDING_TOWER_BOUNDS[1], Math.max(WINDING_TOWER_BOUNDS[3], fit?.floor ?? 0)];
  if (type === "lantern-hook") return [-LANTERN_HOOK_BOUNDS[1] - (fit?.body ?? 0), LANTERN_HOOK_BOUNDS[3]];
  if (type === "rock-column") return [COLUMN_REACH + 12, 8];
  if (type === "column") return [PILLAR.reach + 12, 8];
  if (type in HANGING_FLOWERS) return [-HANGING_FLOWERS_BOUNDS[1], HANGING_FLOWERS_BOUNDS[3]];
  if (type === "wall-lamp") return [-NIGHTLIFE[type].bounds[1] - (fit?.body ?? 0), NIGHTLIFE[type].bounds[3]];
  if (type === "wall-torch") return [36 - WALL_TORCH.flame - (fit?.body ?? 0), WALL_TORCH_BOUNDS[3]];
  if (type === "mine-lamp") return [-MINE_LAMP_BOUNDS[1] - (fit?.body ?? 0), MINE_LAMP_BOUNDS[3]];
  if (NEON_SIGNS[type]) return [-NEON_SIGNS[type].bounds[1] - (fit?.body ?? 0), NEON_SIGNS[type].bounds[3]];
  if (type === "clothesline" || type === "clothesline-wall") {
    const [, top, , bottom] = washingExtent(type, fit);
    return [-top - (fit?.body ?? 0), Math.max(0, bottom)];
  }
  if (MEADOW_PLANTS.includes(type)) return [-MEADOW_BOUNDS[1], MEADOW_BOUNDS[3]];
  if (!CEILING_PROPS.has(type)) return null;
  const ceiling = fit?.ceiling ?? 0;
  if (type === "lantern") {
    const body = fit?.body ?? 0;
    return [Math.max(-ceiling, -body - LANTERN_TOP) + 4, Math.max(0, body) + 4];
  }
  const below = {
    "hanging-roots": ROOF_STEP + 72,
    stalactites: ROOF_STEP + 36,
    "long-stalactites": ROOF_STEP + LONG_STALACTITE_REACH,
    "glow-worms": ROOF_STEP + WORM_SILK + 12,
    "light-shaft": (fit?.drop ?? SHAFT_REACH) + 4,
    drip: (fit?.drop ?? 200) + 8,
    "falling-dirt": Math.max(fit?.drop ?? 0, ...(fit?.floors ?? [0]).map((floor) => floor ?? DIRT_FALL)) + 8,
    bats: 120,
    // Icicles, and the meltwater dripping off them to the floor.
    icicles: Math.max(fit?.drop ?? ICICLE_REACH + 200, ROOF_STEP + ICICLE_REACH) + 8,
    spiderweb: WEB_HANG + 8,
    cobweb: ROOF_STEP + COBWEB_HANG + 4,
    spider: SPIDER_DROP + 16,
    cocoon: COCOON_HANG + 4,
    portcullis: PORTCULLIS.max + 8,
    "hanging-chains": ROOF_STEP + CHAINS_HANG + 4,
    gibbet: GIBBET_HANG + 12,
    "strip-light": ROOF_STEP + STRIP_LIGHT.depth + 4,
  }[type];
  const above = type === "bats" ? 120 : type in ROOF_SPANS || type === "glow-worms" || type === "long-stalactites" ? ROOF_STEP + 4 : 4;
  return [Math.max(0, -ceiling) + above, Math.max(0, ceiling + below)];
}

/**
 * The walls a line hangs between, as offsets from its anchor: on each side the
 * nearest rock or back wall, or only rock where the line already hangs in front
 * of a back wall. With no wall within reach on a side it ends in the air there.
 */
function wallLineFit(trail, x, groundY, explicit) {
  const body = explicit ? 0 : -WALL_LINE.height;
  const y = groundY + body;
  const backWalls = backWallGeometry(trail);
  const behind = backWalls && !terrainSolidAt(backWalls, x, y) ? backWalls : null;
  const walled = (px) => terrainCollisionsAt(trail, px, y, 1).length > 0 || Boolean(behind && terrainSolidAt(behind, px, y));
  const reach = (side) => {
    if (walled(x)) return WALL_LINE.loose;
    for (let out = ART_PIXEL; out <= WALL_LINE.reach; out += ART_PIXEL) if (walled(x + side * out)) return out;
    return WALL_LINE.loose;
  };
  return { left: -reach(-1), right: reach(1), body };
}

/** The bounds of a clothesline's washing in its `fit` (see propWallFit), level with its anchor for one between walls. */
export const washingExtent = (type, fit) =>
  type === "clothesline"
    ? washingBounds(-CLOTHESLINE.half, CLOTHESLINE.half, fit?.grounds ?? [0, 0], CLOTHESLINE.height)
    : washingBounds(fit?.left ?? -WALL_LINE.reach, fit?.right ?? WALL_LINE.reach, [0, 0]);

export function propGroundOffset(trail, prop) {
  // A rotated prop is posed by hand: its trunks and posts no longer reach for
  // the ground, which they would find along the wrong axis.
  if (propRotation(prop)) return () => 0;
  const standing = propGroundHeight(trail, prop);
  if (standing === null) return () => 0;
  const originY = Number.isFinite(prop.y) ? prop.y : standing;
  // A floating prop keeps a trail base, unless it is a chimney or a sign's frame
  // on the roof of a house in the back wall. A frame held up level over a steep
  // roof reaches down for it with all of its posts. A planted prop follows the
  // ground across its whole width, uphill of its anchor too, but not onto a
  // ledge or balcony over it.
  if (!isPlanted(trail, prop)) {
    const frame = prop.type === "sign-frame";
    const roof = CHIMNEYS[prop.type] || frame ? backRoofOffset(trail, prop, standing) : null;
    return roof ?? (() => (frame ? NIGHTLIFE[prop.type].bounds[3] : 0));
  }
  return (localX) => {
    const y = propEndGround(trail, prop.x + localX, standing) ?? surfaceAt(trail, prop.x + localX, standing);
    return y === null ? 0 : y - originY;
  };
}

/**
 * How the back-wall roof a prop stands on runs under it, or null when there is
 * none at its height. It follows the top of that one block, as a taller house
 * may stand behind it.
 */
function backRoofOffset(trail, prop, standing) {
  const walls = backWallGeometry(trail);
  if (!walls) return null;
  const topsAt = (x) => terrainBodySpans(walls, x).map(({ top, topBody }) => ({ top, body: topBody, away: Math.abs(top - standing) }));
  const nearest = (tops) => tops.reduce((best, top) => (!best || top.away <= best.away ? top : best), null);
  const roof = nearest(topsAt(prop.x));
  if (!roof || roof.away > PLANTED_TOLERANCE) return null;
  return (localX) => {
    const under = nearest(topsAt(prop.x + localX).filter(({ body }) => body === roof.body));
    return under ? under.top - standing : 0;
  };
}

/**
 * How far a startled bird has flown from its perch `age` seconds after
 * taking off, away from the rider (`dir`, ±1): a steep take-off that
 * flattens out.
 */
export const birdFlight = (age, dir) => ({ x: dir * (50 * age + 90 * age * age), y: -(80 * age + 40 * age * age) });

/**
 * How far a startled duck has flown from where it sat `age` seconds after
 * taking off, away from the rider (`dir`, ±1): a run across the water, then
 * up and away.
 */
export const duckFlight = (age, dir) => ({ x: dir * (40 * age + 70 * age * age), y: -(30 * age + 50 * age * age) });
