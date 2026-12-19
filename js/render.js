// Scene rendering. Everything is drawn straight onto the screen canvas, scaled
// so one art pixel covers a whole number of device pixels. Art stays on its
// pixel grid, while the camera and moving sprites are placed to the nearest
// device pixel so scrolling and riding stay smooth.
import { RADIUS, TAU, clamp, lerp } from "./config.js";
import { bodyPose, riderMotion } from "./bike-lamps.js";
import { createRiderFlex, riderFlexAirborne, stepRiderFlex } from "./rider-flex.js";
import { ART_PIXEL, createCanvas, createDrawingTools } from "./drawing-tools.js";
import {
  createGameArt,
  fogAmount,
  fogColor,
  OVERHANGING_PROPS,
  PAINTED_PROPS,
  graffitiSprite,
  graffitiTurnedBounds,
  isPaintOnly,
  paintedBounds,
  paintedPropY,
  propAlignmentSlope,
  propGroundHeight,
  propGroundOffset,
  propPoint,
  propRotation,
  propSpan,
  propWallFit,
  sunLight,
  sunShadowOffset,
} from "./drawing.js";
import { fallLine, terrainAt, groundShadowSamples, terrainGeometry } from "./terrain.js";
import { FINISH_FLOWER_RADIUS } from "./finish.js";
import { finishHeight } from "./trail-schema.js";
import { waterColumns } from "./water.js";
import { drawFallOnRider, drawStream, drawWaterfall, drawWaterfallFoot, drawWaterfallMist, waterStreams, waterfalls } from "./waterfall.js";
import { riderJoints } from "./effects.js";
import { drawWeather } from "./weather-render.js";
import { createTerrainRenderer } from "./terrain-render.js";
import { rideFocus, riderCollisionPoints } from "./ride.js";
import { probeClearance } from "./debug-hud.js";
import { vehicleMetrics } from "./vehicle-physics.js";
import { appleShine } from "./apple.js";
import { spikeAngle } from "./spike.js";
import {
  createRiderTrails,
  hairRoot,
  hairRestDirection,
  freeHairRestDirection,
  hairBackSupport,
  accessoryRoot,
  accessoryRestDirection,
  freeAccessoryRoot,
  freeAccessoryRestDirection,
} from "./rider-hair.js";
import { lookParts, wetLookParts } from "./cosmetics.js";
import { reducedMotion } from "./state.js";
import { ambientFor, createLighting } from "./lighting.js";
import { frameAxles, lightsLevel } from "./wreck.js";
import { CRANE_LIGHTS, LAMP_HEAD } from "./city-props.js";
import { CAMERA_TALLY, HALFWAY_BEACON } from "./event-props.js";
import { SEARCHLIGHT, SEARCHLIGHT_BEAM } from "./prison-props.js";
import { drawNisse, nisseWiggle } from "./nisse.js";
import { TORCH_FLAME } from "./dungeon-props.js";
import { FARMHOUSE, FLAGPOLE, MILL, STALL, TURBINE, farmhouseWindowCentre } from "./countryside-props.js";
import { WATER_PROPS, FISH_RANGE, drawBubbles } from "./water-props.js";
import { FIRE, IVY, SQUIRREL_RANGE, TENT_DOOR_CENTRE } from "./forest-props.js";
import { HAZE_HALF, PALM_BOUNDS, TUMBLEWEED_RUN, VULTURE_ORBIT, vultureSwoop } from "./desert-props.js";
import { FLOCK_HALF } from "./flock-props.js";
import { resolveWeather } from "./weather.js";
import { CABLE_HALF, CABLE_TOP, HUT_CHIMNEY, HUT_WINDOW_CENTRE } from "./mountain-props.js";
import { CORGI_RANGE } from "./corgi-props.js";
import { RABBIT_RANGE } from "./rabbit-props.js";
import { CAT_RANGE } from "./cat-props.js";
import { BATHING_HUT_BOUNDS, BATHING_HUT_DEPTH, BUOY_LAMP, LOBSTER_POTS_BOUNDS, PARASOL_BOUNDS } from "./beach-props.js";
import { BIRD_BOUNDS } from "./bird-props.js";
import { AGAVE_BOUNDS, DEAD_TREE_BOUNDS, LIZARD_RANGE, PRICKLY_PEAR_BOUNDS, ROOT_DEPTH } from "./dry-props.js";
import { FARM_BOUNDS, FARM_RANGE } from "./farm-animal-props.js";
import { ROD_FLOAT_X, UPTURNED_BOAT_BOUNDS } from "./lake-props.js";
import { BULRUSH_BOUNDS, LYME_GRASS_BOUNDS } from "./shore-plants.js";
import { AERIAL_BOUNDS, BUS_STOP_BOUNDS, CAFE_BOUNDS, CHIMNEY_DEPTH, POSTER_CENTRE, TRAFFIC_BOUNDS, TRAFFIC_LAMPS } from "./street-props.js";
import { HATCH_CENTRE, HOT_DOG_CART_BOUNDS } from "./hot-dog-props.js";
import { BUTTERFLY_RANGE, FIREFLY_RANGE } from "./insect-props.js";
import { NEON_SIGNS } from "./neon-props.js";
import { POTS, POT_DEPTH } from "./pot-props.js";
import { CLOTHESLINE, WALL_LINE } from "./washing-props.js";
import { CYPRESSES, HANGING_FLOWERS, HANGING_FLOWERS_BOUNDS, WALL_TORCH } from "./garden-props.js";
import { BIRCH_TOP, DEER_RANGE } from "./woods-props.js";
import { BENT_TREE_BOUNDS, GOAT_RANGE } from "./alpine-props.js";
import { RUBBLE_BOUNDS, WINCH_BOUNDS, WINCH_REACH } from "./mine-props.js";
import { GOLD_REACH, SHAFT_REACH, shaftSpan } from "./cave-light-props.js";
import { BALL_RADIUS, BUNTING, CRAB_RANGE } from "./coast-props.js";
import { crackLines, glassPane } from "./glass.js";
import { createScenery, PASS_PROPS, STARTLE } from "./scenery.js";

const GLASS_CRACK_COLOR = "#f6fffde6";

/**
 * How far left the camera may look. Blocks can reach into negative x, and the
 * finish may be out there, so the camera follows the bike as far as the
 * terrain goes.
 */
const SCENERY_SHADOWS = {
  tree: { width: 16, alpha: 0.15, thickness: 3, lift: 36 },
  pine: { width: 14, alpha: 0.15, thickness: 3, lift: 38 },
  birch: { width: 10, alpha: 0.15, thickness: 3, lift: 34 },
  cypress: { width: 12, alpha: 0.15, thickness: 3, lift: 34 },
  "cypress-small": { width: 10, alpha: 0.15, thickness: 3, lift: 26 },
  column: { width: 14, alpha: 0.15, thickness: 3, lift: 40 },
  toadstools: { width: 16, alpha: 0.13, thickness: 3, lift: 8 },
  crystal: { width: 10, alpha: 0.14, thickness: 3, lift: 28 },
  boulder: { width: 24, alpha: 0.15, thickness: 3, lift: 24 },
  cactus: { width: 12, alpha: 0.15, thickness: 3, lift: 22 },
  "cactus-small": { width: 7, alpha: 0.15, thickness: 3, lift: 12 },
  palm: { width: 14, alpha: 0.15, thickness: 3, lift: 30 },
  "palm-small": { width: 10, alpha: 0.15, thickness: 3, lift: 16 },
  sapling: { width: 10, alpha: 0.15, thickness: 3, lift: 20 },
  "pine-small": { width: 9, alpha: 0.15, thickness: 3, lift: 22 },
  crates: { width: 26, alpha: 0.15, thickness: 3, lift: 24 },
  wheelbarrow: { width: 18, alpha: 0.13, thickness: 3, lift: 10 },
  scarecrow: { width: 8, alpha: 0.15, thickness: 3, lift: 30 },
  beehive: { width: 14, alpha: 0.14, thickness: 3, lift: 20 },
  cone: { width: 7, alpha: 0.14, thickness: 3, lift: 8 },
  chimney: { width: 28, alpha: 0.15, thickness: 3, lift: 24 },
  "chimney-small": { width: 16, alpha: 0.15, thickness: 3, lift: 18 },
  "roof-fan": { width: 12, alpha: 0.14, thickness: 3, lift: 18 },
  "air-conditioner": { width: 26, alpha: 0.15, thickness: 3, lift: 16 },
  "vent-pipes": { width: 26, alpha: 0.12, thickness: 3, lift: 14 },
  "satellite-dish": { width: 12, alpha: 0.12, thickness: 3, lift: 20 },
  "cafe-table": { width: 46, alpha: 0.14, thickness: 3, lift: 24 },
  "traffic-light": { width: 10, alpha: 0.14, thickness: 3, lift: 30 },
  "bus-stop": { width: 64, alpha: 0.12, thickness: 3, lift: 24 },
  "hot-dog-cart": { width: 50, alpha: 0.15, thickness: 3, lift: 24 },
  "pot-lemon": { width: 16, alpha: 0.15, thickness: 3, lift: 20 },
  "pot-box": { width: 15, alpha: 0.15, thickness: 3, lift: 16 },
  "pot-geranium": { width: 11, alpha: 0.14, thickness: 3, lift: 12 },
  dumpster: { width: 28, alpha: 0.15, thickness: 3, lift: 16 },
  lamp: { width: 6, alpha: 0.15, thickness: 3, lift: 40 },
  skull: { width: 12, alpha: 0.13, thickness: 3, lift: 6 },
  "car-wreck": { width: 54, alpha: 0.15, thickness: 3, lift: 16 },
  driftwood: { width: 28, alpha: 0.13, thickness: 3, lift: 6 },
  "fallen-log": { width: 48, alpha: 0.14, thickness: 3, lift: 10 },
  "log-pile": { width: 40, alpha: 0.15, thickness: 3, lift: 20 },
  shipwreck: { width: 96, alpha: 0.15, thickness: 3, lift: 30 },
  "water-tower": { width: 36, alpha: 0.15, thickness: 3, lift: 70 },
  windmill: { width: 24, alpha: 0.14, thickness: 3, lift: 60 },
  cairn: { width: 14, alpha: 0.13, thickness: 3, lift: 14 },
  "ski-lift": { width: 14, alpha: 0.14, thickness: 3, lift: 60 },
  "snow-pine-small": { width: 9, alpha: 0.15, thickness: 3, lift: 22 },
  "snow-rock": { width: 36, alpha: 0.15, thickness: 3, lift: 18 },
  "snow-crag": { width: 34, alpha: 0.15, thickness: 3, lift: 30 },
  rubble: { width: 56, alpha: 0.15, thickness: 3, lift: 18 },
  barrel: { width: 12, alpha: 0.15, thickness: 3, lift: 16 },
  barrels: { width: 46, alpha: 0.15, thickness: 3, lift: 20 },
  winch: { width: 34, alpha: 0.14, thickness: 3, lift: 40 },
  cow: { width: 36, alpha: 0.15, thickness: 3, lift: 22 },
  "cow-black": { width: 36, alpha: 0.15, thickness: 3, lift: 22 },
  "upturned-boat": { width: 52, alpha: 0.15, thickness: 3, lift: 22 },
  "bathing-hut": { width: 34, alpha: 0.15, thickness: 3, lift: 40 },
  "bathing-hut-blue": { width: 34, alpha: 0.15, thickness: 3, lift: 40 },
  "bathing-hut-yellow": { width: 34, alpha: 0.15, thickness: 3, lift: 40 },
  parasol: { width: 40, alpha: 0.15, thickness: 3, lift: 70 },
  "parasol-blue": { width: 40, alpha: 0.15, thickness: 3, lift: 70 },
  "parasol-yellow": { width: 40, alpha: 0.15, thickness: 3, lift: 70 },
  "lobster-pots": { width: 56, alpha: 0.15, thickness: 3, lift: 18 },
  scrub: { width: 30, alpha: 0.15, thickness: 3, lift: 16 },
  "scrub-dry": { width: 28, alpha: 0.15, thickness: 3, lift: 16 },
  "dead-tree": { width: 14, alpha: 0.15, thickness: 3, lift: 40 },
  agave: { width: 30, alpha: 0.15, thickness: 3, lift: 16 },
  "agave-bloom": { width: 30, alpha: 0.15, thickness: 3, lift: 20 },
  "prickly-pear": { width: 26, alpha: 0.15, thickness: 3, lift: 34 },
  "bent-tree": { width: 12, alpha: 0.14, thickness: 3, lift: 30 },
  "piste-pole": { width: 4, alpha: 0.13, thickness: 3, lift: 26 },
  "snow-pine": { width: 16, alpha: 0.15, thickness: 3, lift: 38 },
  hut: { width: 48, alpha: 0.15, thickness: 3, lift: 30 },
  snowman: { width: 16, alpha: 0.13, thickness: 3, lift: 20 },
  "tyre-wall": { width: 30, alpha: 0.15, thickness: 3, lift: 14 },
  "hay-bales": { width: 26, alpha: 0.14, thickness: 3, lift: 16 },
  "petrol-can": { width: 8, alpha: 0.14, thickness: 3, lift: 10 },
  pickaxe: { width: 8, alpha: 0.12, thickness: 3, lift: 6 },
  shovel: { width: 6, alpha: 0.12, thickness: 3, lift: 6 },
  bucket: { width: 8, alpha: 0.13, thickness: 3, lift: 6 },
  spectators: { width: 30, alpha: 0.12, thickness: 3, lift: 20 },
  "camera-tower": { width: 24, alpha: 0.14, thickness: 3, lift: 50 },
  "prison-fence": { width: 40, alpha: 0.1, thickness: 3, lift: 20 },
  watchtower: { width: 28, alpha: 0.15, thickness: 3, lift: 60 },
  "jail-cell": { width: 36, alpha: 0.15, thickness: 3, lift: 26 },
  "ball-and-chain": { width: 7, alpha: 0.14, thickness: 3, lift: 4 },
  torch: { width: 8, alpha: 0.12, thickness: 3, lift: 26 },
  skeleton: { width: 18, alpha: 0.12, thickness: 3, lift: 10 },
  tent: { width: 36, alpha: 0.14, thickness: 3, lift: 22 },
  flagpole: { width: 6, alpha: 0.12, thickness: 3, lift: 50 },
  "christiania-bike": { width: 28, alpha: 0.14, thickness: 3, lift: 10 },
  bench: { width: 30, alpha: 0.14, thickness: 3, lift: 12 },
  mill: { width: 36, alpha: 0.15, thickness: 3, lift: 40 },
  farmhouse: { width: 100, alpha: 0.15, thickness: 3, lift: 40 },
  mailbox: { width: 8, alpha: 0.13, thickness: 3, lift: 20 },
  stall: { width: 34, alpha: 0.14, thickness: 3, lift: 20 },
};
/** Seconds the scene takes to slow to a stop behind the results. */
const WIN_SETTLE = 0.7;
// Ground shadows: one colour, each sample with its own alpha.
const SHADOW_COLOR = "rgb(31,53,39)";
// How much a cloud over the sun fades shadows.
const CLOUD_SHADE = 0.6;
const GHOST_ALPHA = 0.38;
// Setting off from a standstill, the rider's toe presses the gear lever into
// first this fast.
const GEAR_TAP_SECONDS = 0.15;
// Pedalling the Pocket Classic: the driven wheel turns this many times for
// each turn of the cranks, which the rider keeps between a push on a stalled
// climb and a spin they could hold, in turns per second.
const CRANK_GEARING = 1.6,
  CRANK_TURNS_MIN = 0.6,
  CRANK_TURNS_MAX = 2.2;
// Coasting, the rider brings the cranks level to stand on, at this rate.
const CRANK_LEVEL_RATE = 8;
// World units around the hair root that the ghost's hair and cape can reach.
const GHOST_HAIR_REACH = 56;
// Where a front prop hides the rider, the hidden part shows as a silhouette.
const XRAY_COLOR = "#fff3be";
const SPARK_LIGHT = [255, 196, 110];
const XRAY_ALPHA = 0.25;
// World units around the bike and rider that the x-ray layer covers.
const XRAY_REACH = 70;
// How far each prop's art reaches above its anchor, for culling.
const PROP_RISE = {
  tree: 186,
  pine: 188,
  birch: -BIRCH_TOP + 4,
  cypress: CYPRESSES.cypress + 4,
  sapling: 80,
  "pine-small": 92,
  "cactus-small": 60,
  palm: -PALM_BOUNDS.palm[1] + 4,
  "palm-small": -PALM_BOUNDS["palm-small"][1] + 4,
  ladder: 102,
  scarecrow: 114,
  lamp: -LAMP_HEAD.y + 16,
  crane: -CRANE_LIGHTS[0][1] + 6,
  skull: 28,
  "car-wreck": 48,
  shipwreck: 112,
  "water-tower": 180,
  windmill: 196,
  "heat-haze": 56,
  cairn: 46,
  "ski-lift": -CABLE_TOP + 4,
  "snow-pine": 192,
  "snow-pine-small": 94,
  "bent-tree": -BENT_TREE_BOUNDS[1] + 4,
  winch: -WINCH_BOUNDS[1] + 4,
  heron: -BIRD_BOUNDS.heron[1] + 4,
  bulrushes: -BULRUSH_BOUNDS.bulrushes[1],
  "bulrushes-small": -BULRUSH_BOUNDS["bulrushes-small"][1],
  "lyme-grass": -LYME_GRASS_BOUNDS[1],
  "bathing-hut": -BATHING_HUT_BOUNDS[1] + 4,
  "bathing-hut-blue": -BATHING_HUT_BOUNDS[1] + 4,
  "bathing-hut-yellow": -BATHING_HUT_BOUNDS[1] + 4,
  parasol: -PARASOL_BOUNDS[1] + 12,
  "parasol-blue": -PARASOL_BOUNDS[1] + 12,
  "parasol-yellow": -PARASOL_BOUNDS[1] + 12,
  "dead-tree": -DEAD_TREE_BOUNDS[1] + 4,
  "agave-bloom": -AGAVE_BOUNDS["agave-bloom"][1] + 4,
  "prickly-pear": -PRICKLY_PEAR_BOUNDS[1] + 4,
  aerial: -AERIAL_BOUNDS[1] + 4,
  "traffic-light": -TRAFFIC_BOUNDS[1] + 4,
  "bus-stop": -BUS_STOP_BOUNDS[1] + 4,
  "hot-dog-cart": -HOT_DOG_CART_BOUNDS[1] + 4,
  "cafe-table": -CAFE_BOUNDS[1] + 4,
  hut: -HUT_CHIMNEY.y + 86,
  snowman: 80,
  "camera-tower": 154,
  "halfway-flag": 126,
  watchtower: -SEARCHLIGHT.y + 14,
  torch: -TORCH_FLAME.y + 36,
  flagpole: -FLAGPOLE.top + 8,
  fireplace: -FIRE.smoke + 90,
  ivy: IVY.max + 10,
  smoke: 96,
  mill: -(MILL.hub.y - MILL.sail) + 4,
  farmhouse: -FARMHOUSE.chimney.y + 86,
  stall: -STALL.sign.top + 4,
  "wind-turbine": -(TURBINE.hub.y - TURBINE.blade) + 4,
};
// How far each prop's art hangs below its anchor, for culling.
const PROP_HANG = {
  vines: 148,
  ivy: 4,
  roots: 28,
  moss: 32,
  "goblins-gold": GOLD_REACH,
  graffiti: 38,
  chimney: CHIMNEY_DEPTH,
  "chimney-small": CHIMNEY_DEPTH,
  "bathing-hut": BATHING_HUT_DEPTH,
  "bathing-hut-blue": BATHING_HUT_DEPTH,
  "bathing-hut-yellow": BATHING_HUT_DEPTH,
  // Planted on either side of a slope, or laid out down it.
  parasol: 48,
  "parasol-blue": 48,
  "parasol-yellow": 48,
  ...Object.fromEntries(Object.keys(POTS).map((type) => [type, POT_DEPTH])),
  bulrushes: 40,
  "bulrushes-small": 20,
  "lyme-grass": 30,
  cow: 40,
  "cow-black": 40,
  "dead-tree": ROOT_DEPTH,
  agave: ROOT_DEPTH,
  "agave-bloom": ROOT_DEPTH,
  "prickly-pear": ROOT_DEPTH,
  // Set into the rock below the surface when it has no y of its own.
  "gold-vein": 84,
  "tutorial-lean": 34,
  "tutorial-flip": 34,
  "tutorial-rotate": 34,
  "tutorial-restart": 34,
  "tutorial-ledge": 34,
  "tutorial-gas": 34,
  "tutorial-brake": 34,
  "tutorial-light": 34,
  "tutorial-lean-forward": 34,
  "tally-marks": 18,
};
// How far each prop's art reaches either side of its anchor, for culling.
const PROP_REACH = {
  ...Object.fromEntries(Object.keys(HANGING_FLOWERS).map((type) => [type, HANGING_FLOWERS_BOUNDS[2]])),
  "goblins-gold": GOLD_REACH,
  crane: 180,
  scaffolding: 120,
  "scaffolding-timber": 96,
  trestle: 100,
  minecart: 150,
  bats: 220,
  fish: FISH_RANGE + 120,
  frog: 70,
  dragonfly: 80,
  squirrel: SQUIRREL_RANGE + 40,
  corgi: CORGI_RANGE + 40,
  rabbit: RABBIT_RANGE + 40,
  cat: CAT_RANGE + 24,
  "bus-stop": -BUS_STOP_BOUNDS[0] + 4,
  "hot-dog-cart": -HOT_DOG_CART_BOUNDS[0] + 4,
  clothesline: CLOTHESLINE.half + 16,
  "clothesline-wall": WALL_LINE.reach + 16,
  butterflies: BUTTERFLY_RANGE.x,
  fireflies: FIREFLY_RANGE.x,
  deer: DEER_RANGE + 60,
  goat: GOAT_RANGE + 50,
  snowdrift: 84,
  "bent-tree": BENT_TREE_BOUNDS[2] + 4,
  rubble: RUBBLE_BOUNDS[2] + 4,
  "gold-vein": 84,
  winch: WINCH_REACH,
  cow: FARM_BOUNDS.cow[2] + 4,
  "cow-black": FARM_BOUNDS["cow-black"][2] + 4,
  sheep: FARM_RANGE + 50,
  lamb: FARM_RANGE + 30,
  lizard: LIZARD_RANGE + 44,
  bulrushes: BULRUSH_BOUNDS.bulrushes[2],
  "lyme-grass": LYME_GRASS_BOUNDS[2],
  "fishing-rod": ROD_FLOAT_X + 8,
  "upturned-boat": UPTURNED_BOAT_BOUNDS[2] + 4,
  "lobster-pots": LOBSTER_POTS_BOUNDS[2] + 4,
  parasol: -PARASOL_BOUNDS[0] + 4,
  "parasol-blue": -PARASOL_BOUNDS[0] + 4,
  "parasol-yellow": -PARASOL_BOUNDS[0] + 4,
  "fallen-log": 80,
  crab: CRAB_RANGE + 20,
  bunting: BUNTING.half + 10,
  shipwreck: 120,
  pennant: 40,
  tumbleweed: TUMBLEWEED_RUN + 30,
  vulture: VULTURE_ORBIT.x + 40,
  flock: FLOCK_HALF + 12,
  "heat-haze": HAZE_HALF + 10,
  "ski-lift": CABLE_HALF + 30,
  hut: 104,
  banner: 96,
  "course-tape": 76,
  fireplace: 84,
  smoke: 84,
  // Its leaves drift a long way downwind as they fall.
  tree: 300,
  // Their fronds stream out a long way in a gale.
  palm: Math.max(-PALM_BOUNDS.palm[0], PALM_BOUNDS.palm[2]) + 8,
  "palm-small": Math.max(-PALM_BOUNDS["palm-small"][0], PALM_BOUNDS["palm-small"][2]) + 8,
  mill: MILL.sail + 8,
  // Its chimney smoke blows well out past the gable downwind.
  farmhouse: 150,
  "wind-turbine": TURBINE.blade + 8,
};
// Heat haze shimmers the scene behind it, so it stays out of the x-ray mask,
// and it is left out with reduced motion and in the lighter graphics mode.
const HAZE_PROPS = new Set(["heat-haze"]);
// Reach either side for culling, and where to sample the darkness around the light.
const PROP_GLOWS = {
  lamp: { reach: 70, head: [0, LAMP_HEAD.y], darkOnly: true },
  buoy: { reach: 60, head: [0, BUOY_LAMP], darkOnly: true },
  "buoy-green": { reach: 60, head: [0, BUOY_LAMP], darkOnly: true },
  crane: { reach: 180, head: CRANE_LIGHTS[0], darkOnly: true },
  lantern: { reach: 100 },
  torch: { reach: 100, head: [TORCH_FLAME.x, TORCH_FLAME.y] },
  "wall-torch": { reach: 100, head: [0, WALL_TORCH.flame], wallMounted: true },
  fireplace: { reach: 100, head: [0, FIRE.y - 10] },
  tent: { reach: 60, head: TENT_DOOR_CENTRE, darkOnly: true },
  mushrooms: { reach: 40 },
  "traffic-light": { reach: 40, head: TRAFFIC_LAMPS.yellow },
  "bus-stop": { reach: 100, head: POSTER_CENTRE, darkOnly: true },
  "hot-dog-cart": { reach: 80, head: HATCH_CENTRE, darkOnly: true },
  ...Object.fromEntries(Object.keys(NEON_SIGNS).map((type) => [type, { reach: 60, head: [0, 0], wallMounted: true, darkOnly: true }])),
  fireflies: { reach: FIREFLY_RANGE.x, darkOnly: true },
  "glow-worms": { reach: 40 },
  "goblins-gold": { reach: GOLD_REACH },
  "light-shaft": { reach: -shaftSpan(SHAFT_REACH)[0] },
  "mine-lamp": { reach: 100 },
  hut: { reach: 60, head: HUT_WINDOW_CENTRE, darkOnly: true },
  farmhouse: { reach: 100, head: farmhouseWindowCentre(2), darkOnly: true },
  "wind-turbine": { reach: 20, head: [TURBINE.light.x, TURBINE.light.y], darkOnly: true },
  "camera-tower": { reach: 30, head: [CAMERA_TALLY.x, CAMERA_TALLY.y] },
  "halfway-flag": { reach: 30, head: [HALFWAY_BEACON.x, HALFWAY_BEACON.y] },
  watchtower: { reach: SEARCHLIGHT_BEAM.length + 20, head: [SEARCHLIGHT.x, SEARCHLIGHT.y], darkOnly: true },
};
// How far a hair strand may sink into a floor and still be lifted back onto it.
const HAIR_GROUND_ALLOWANCE = 8;
// Markers for missing apples out of view keep this far (world units) inside
// the view's edges, leaving room for their arrow and clear of the HUD at the
// top and the trail name at the bottom.
const APPLE_HINT_MARGIN = { side: 46, top: 76, bottom: 60 };
// An apple at least this far inside the view counts as in view.
const APPLE_HINT_VISIBLE = 12;
const APPLE_HINT_COLOR = "#fff3be";
const APPLE_HINT_OUTLINE = "#182321";

// Continue flies into the trail already drawn behind the menu. The live views
// share its chunks, workers and lighting bake; previews mustn't evict them.
const liveTerrain = createTerrainRenderer({ worker: true });
const liveBackWalls = createTerrainRenderer({ backWalls: true, worker: true });
const liveLighting = { current: null };

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ still?: boolean }} [options]  `still` for one-off previews.
 */
export function createRenderer(canvas, { still = false } = {}) {
  const ctx = canvas.getContext("2d");
  const { pixelRect, pixelPath, drawPixelText } = createDrawingTools(ctx);
  const gameArt = createGameArt(ctx);
  const terrainRenderer = still ? createTerrainRenderer({ still }) : liveTerrain;
  const backWallRenderer = still ? createTerrainRenderer({ backWalls: true, still }) : liveBackWalls;
  const lighting = createLighting(liveLighting, { still });
  // Whether the bike's lamps are on: lit lenses in the art, and their light.
  let headlights = true;
  const popups = [];
  let W = 380,
    H = 410,
    pixelScale = 1;
  /** Each rider's foot, by ride; see stepFoot. */
  const feet = new WeakMap();
  /** How each seated rider rises and sinks, by ride; see stepFlex. */
  const flexes = new WeakMap();
  /** The player's tyre dirt and wet clothes from the effects; the ghost stays clean and dry. */
  let wheelDirt = null,
    wheelSquish = null,
    riderWet = null;
  let hair = null,
    ghostHair = null,
    flipVisual = 1,
    trail = null,
    cameraX = 0,
    cameraY = 0,
    // The rider's place in the last frame (world units), for the menu's resume snapshot.
    riderFocus = { x: 0, y: 0 };
  let xrayMask = null,
    xrayRider = null,
    glowLayer = null,
    glowMask = null,
    ghostHairLayer = null;
  // What props react to this frame; see drawProp.
  let propScene = { time: 0, riderX: null, riderY: null, weather: resolveWeather(), landing: null };
  // The sun's place and strength for this frame (see sunLight), worked out
  // once in draw() for every shadow and the lighting.
  let frameSun = sunLight({ width: W });
  // The fog's colour this frame, and its gradient, kept while the fog and
  // colour are unchanged (see drawFog).
  let frameFogColor = "";
  let fogGradient = null,
    fogGradientKey = "";
  // The device pixel ratio the canvas was last sized for, and the media query
  // that fires when it changes (see resize).
  let lastPixelRatio = 0,
    pixelRatioQuery = null,
    pixelRatioChanged = null;
  // Touch screens get fewer rain drops and snowflakes (see drawRain).
  const coarsePointer =
    typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  // The last hard landing, { x, y, time, strength }, which shakes the snow off
  // nearby snowy pines.
  let landing = null;
  // Milliseconds of play the scene has animated for: props move on this clock,
  // not the wall clock, so it stops while the game is paused and nothing
  // carries on behind the pause screen (or jumps ahead after the menu).
  let sceneClock = 0;
  // Seconds the results have been up. Behind them the scene slows to a stop,
  // as it is still behind the pause screen, rather than freezing mid-burst.
  let wonFor = 0;
  let frameNow = 0;
  // The run the scene below belongs to (see startScene).
  let sceneRun = null;
  // How many seconds ago the finish flower began to open: null while locked,
  // or not yet seen unlocked, and Infinity for one found open. Whether this
  // run has shown it locked tells the two apart.
  let flowerOpened = null;
  let flowerLocked = false;
  // When the rider last came off, for the spectators to duck (scene clock, ms).
  let crashStart = null;
  // The interact key's label, shown over whatever it would act on.
  let interactLabel = "";
  // Until when (scene clock, ms) the missing apples are pointed out.
  let appleHintUntil = 0;

  // The canvas is laid out in CSS pixels, so a change of device pixel ratio
  // (a window dragged to another screen, the browser zoomed) changes nothing
  // the ResizeObserver sees. A media query for the current ratio fires once
  // when it changes; it is made again for the new ratio on each resize.
  function watchPixelRatio() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    pixelRatioQuery?.removeEventListener("change", onPixelRatioChange);
    pixelRatioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    pixelRatioQuery.addEventListener("change", onPixelRatioChange);
  }

  function onPixelRatioChange() {
    resize();
    pixelRatioChanged?.();
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    watchPixelRatio();
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratioChanged = dpr !== lastPixelRatio;
    lastPixelRatio = dpr;
    const worldScale = clamp(rect.width / 760, 1, 1.45);
    const targetWidth = Math.max(320, rect.width / worldScale);
    const targetHeight = Math.max(340, rect.height / worldScale);
    const deviceWidth = Math.round(rect.width * dpr),
      deviceHeight = Math.round(rect.height * dpr);
    pixelScale = Math.max(
      1,
      Math.min(
        Math.floor(deviceWidth / (targetWidth / ART_PIXEL)),
        Math.floor(deviceHeight / (targetHeight / ART_PIXEL)),
      ),
    );
    // Setting a size, even the same one, reallocates and clears the canvas.
    if (canvas.width !== deviceWidth || ratioChanged) canvas.width = deviceWidth;
    if (canvas.height !== deviceHeight || ratioChanged) canvas.height = deviceHeight;
    W = Math.ceil(deviceWidth / pixelScale) * ART_PIXEL;
    H = Math.ceil(deviceHeight / pixelScale) * ART_PIXEL;
    // The scratch layers only grow as they are used (see fitLayer); one left
    // over from a much larger view is given back.
    for (const layer of [xrayMask, xrayRider, glowLayer, glowMask, ghostHairLayer]) {
      if (!layer) continue;
      if (layer.canvas.width > deviceWidth * 2) layer.canvas.width = deviceWidth;
      if (layer.canvas.height > deviceHeight * 2) layer.canvas.height = deviceHeight;
    }
  }

  /**
   * A fixed view of `width` × `height` world units with `scale` device pixels
   * per art pixel, for canvases that are not laid out on the page.
   */
  function setViewport(width, height, scale) {
    pixelScale = Math.max(1, Math.round(scale));
    W = Math.ceil(width / ART_PIXEL) * ART_PIXEL;
    H = Math.ceil(height / ART_PIXEL) * ART_PIXEL;
    const deviceWidth = (W / ART_PIXEL) * pixelScale;
    const deviceHeight = (H / ART_PIXEL) * pixelScale;
    if (canvas.width !== deviceWidth) canvas.width = deviceWidth;
    if (canvas.height !== deviceHeight) canvas.height = deviceHeight;
  }

  function reset(nextTrail, facing, { figureOnly = false } = {}) {
    // A restart keeps the sorted props and their footings. They stand on the
    // terrain, though, so they are worked out again when the trail's terrain
    // has been compiled anew since (see invalidateTerrain).
    if (buckets && (trail !== nextTrail || buckets.geometry !== terrainGeometry(nextTrail))) buckets = null;
    trail = nextTrail;
    hair = null;
    ghostHair = null;
    flipVisual = facing;
    popups.length = 0;
    landing = null;
    appleHintUntil = 0;
    scenery.reset(trail);
    if (figureOnly) return;
    const { painted } = bucketProps();
    lighting.prepare(trail);
    // Clipping graffiti to the rock tests it pixel by pixel, which can take
    // several frames; a ride does it as it loads, not as each comes into view.
    if (!still) for (const prop of painted) graffitiSprite(trail, prop);
  }

  // The trail's props sorted once into the lists each pass walks, so a frame
  // doesn't sift every prop half a dozen times. Made again if the trail's
  // props are swapped out from under the renderer.
  let buckets = null;
  function bucketProps() {
    if (buckets && buckets.props === trail?.props) return buckets;
    const props = trail?.props ?? [];
    const layer = () => ({ all: [], wet: [], dry: [] });
    buckets = {
      props: trail?.props,
      geometry: terrainGeometry(trail),
      footings: new Map(),
      // Drawn props by layer, and by whether they are water props; squirrels
      // come last, so one climbs up the front of its tree's trunk. What hangs
      // over an edge is a layer of its own, between the terrain and the rider.
      layers: { back: layer(), front: layer(), overhang: layer() },
      shadowed: [],
      startled: [],
      corgis: [],
      balls: [],
      vultures: [],
      palms: [],
      passable: [],
      painted: [],
      glowing: [],
      interactive: [],
    };
    for (const squirrels of [false, true])
      for (const prop of props) {
        if ((prop.type === "squirrel") !== squirrels) continue;
        const drawn = buckets.layers[OVERHANGING_PROPS.has(prop.type) ? "overhang" : prop.layer];
        if (drawn && !isPaintOnly(prop.type)) {
          drawn.all.push(prop);
          (WATER_PROPS.has(prop.type) ? drawn.wet : drawn.dry).push(prop);
        }
      }
    for (const prop of props) {
      if (SCENERY_SHADOWS[prop.type]) buckets.shadowed.push(prop);
      if (STARTLE[prop.type]) buckets.startled.push(prop);
      if (prop.type === "corgi") buckets.corgis.push(prop);
      if (prop.type === "beach-ball") buckets.balls.push(prop);
      if (prop.type === "vulture") buckets.vultures.push(prop);
      if (prop.type === "palm") buckets.palms.push(prop);
      if (PASS_PROPS.has(prop.type)) buckets.passable.push(prop);
      if (PAINTED_PROPS.has(prop.type)) buckets.painted.push(prop);
      if (PROP_GLOWS[prop.type]) buckets.glowing.push(prop);
      if (scenery.canInteract(prop.type)) buckets.interactive.push(prop);
    }
    return buckets;
  }

  // Scenery stands on the original trail, not the ride's breakable copy.
  // Share its footing across frames and the foreground and glow masks.
  function propFooting(prop) {
    const { footings } = bucketProps();
    let footing = footings.get(prop);
    if (!footing) {
      footing = {
        y: propGroundHeight(trail, prop),
        slope: propAlignmentSlope(trail, prop),
        offset: propGroundOffset(trail, prop),
      };
      footings.set(prop, footing);
    }
    return footing;
  }

  // Where an interactive prop stands. Over a gap, where the prop isn't drawn,
  // it falls back to the trail's fall line, as terrainAt does.
  function propAnchor(prop) {
    return Number.isFinite(prop.y) ? prop.y : propFooting(prop).y ?? fallLine(trail);
  }

  /** A hard landing at x, y, `strength` 0…1, for the props to react to. */
  function land(x, y, strength = 1) {
    landing = { x, y, time: frameNow / 1000, strength: clamp(strength, 0, 1) };
    if (!reducedMotion) scenery.land(landing);
  }

  /** Points out the apples still missing for `seconds`, e.g. at a locked finish. */
  function pointToApples(seconds) {
    appleHintUntil = sceneClock + seconds * 1000;
  }

  /** Floating pixel text in world space, e.g. "+1 FLIP". */
  function popup(text, x, y, color = "#fff3be") {
    popups.push({ text, x, y, color, life: 1.2, max: 1.2 });
  }

  // `rise` is how far the art reaches above its anchor `y`.
  const inView = (x, margin, y = null, rise = margin) =>
    x >= cameraX - margin &&
    x <= cameraX + W + margin &&
    (y === null || (y + margin >= cameraY && y - rise <= cameraY + H));
  const scenery = createScenery({ bucketProps, propAnchor, inView });

  // One colour for every sample, each with its own alpha: a number is far
  // cheaper to set than a colour string is to build and parse. The rects are
  // snapped to the art grid as pixelRect would.
  function drawShadowBlob(samples, centerX, width, alpha, thickness) {
    // In a cloud's shade there is only soft light from the sky, so shadows fade.
    alpha *= 1 - CLOUD_SHADE * frameSun.clouded;
    ctx.fillStyle = SHADOW_COLOR;
    for (const sample of samples) {
      const along = (sample.x - centerX) / width;
      if (Math.abs(along) > 1) continue;
      const envelope = Math.sqrt(Math.max(0, 1 - along * along));
      const height = Math.max(2, thickness * envelope);
      ctx.globalAlpha = alpha * (0.45 + 0.55 * envelope);
      ctx.fillRect(
        Math.round((sample.x - 1) / 2) * 2,
        Math.round((sample.y - height + 1) / 2) * 2,
        2,
        Math.max(2, Math.round(height / 2) * 2),
      );
    }
    ctx.globalAlpha = 1;
  }


  function drawSceneryShadow(
    x,
    y,
    light,
    { width, alpha, thickness, lift = 0 },
  ) {
    const ground = terrainAt(trail, x, y);
    if (!ground.solid) return;
    const height = Math.max(0, ground.y - y) + lift;
    const offset = sunShadowOffset({
      bikeX: x - cameraX,
      bikeY: y - cameraY,
      sunX: light.x,
      sunY: light.y,
      height,
      strength: light.strength,
    });
    const center = x + offset;
    drawShadowBlob(
      groundShadowSamples(trail, x, y, width, 2, center).flat(),
      center,
      width,
      alpha,
      thickness,
    );
  }

  function drawSceneryShadows(ride, full) {
    if (!full) return;
    const light = frameSun;
    for (const prop of bucketProps().shadowed) {
      const spec = SCENERY_SHADOWS[prop.type];
      if (!inView(prop.x, 80)) continue;
      const { y } = propFooting(prop);
      if (y !== null) drawSceneryShadow(prop.x, y, light, spec);
    }
    for (const apple of ride.apples) {
      if (apple.taken || !inView(apple.x, 40)) continue;
      drawSceneryShadow(apple.x, apple.y, light, {
        width: 8,
        alpha: 0.18,
        thickness: 3,
      });
    }
  }

  /**
   * Starts the scene afresh for `run`, a new ride, or carries it on: the
   * animals that have fled, Coda, the beach balls, the flags passed, the
   * coins paid, the coconuts knocked down and the finish flower all belong to
   * a run, which a rewind keeps while it draws earlier copies of the ride.
   */
  function startScene(run) {
    if (sceneRun === run) return;
    sceneRun = run;
    scenery.startRun();
    flowerOpened = null;
    flowerLocked = false;
  }

  // The interact key in a small key cap over whatever it would act on.
  function drawInteractHint() {
    if (!interactLabel) return;
    const spot = scenery.nearestSpot();
    if (!spot || !inView(spot.x, 40, spot.y, spot.hint + 20)) return;
    const width = interactLabel.length * 8 - 2;
    const x = Math.round(spot.x / 2) * 2;
    const top = Math.round((spot.y - spot.hint) / 2) * 2;
    ctx.fillStyle = "#182321d9";
    ctx.fillRect(x - width / 2 - 4, top - 4, width + 8, 18);
    ctx.fillRect(x - 2, top + 14, 4, 2);
    drawPixelText(interactLabel, x, top, "#fff3be", { pixel: 2, align: "center" });
  }

  // Graffiti and gold veins, painted onto the rock just after the terrain is drawn.
  function drawWallPaint() {
    for (const prop of bucketProps().painted) {
      const [left, top, right, bottom] = propRotation(prop) ? graffitiTurnedBounds(prop.type) : paintedBounds(prop.type);
      const reach = Math.max(-left, right);
      if (!inView(prop.x, reach)) continue;
      const y = paintedPropY(trail, prop);
      if (y === null) continue;
      if (!inView(prop.x, reach, y + bottom + 2, bottom - top + 2)) continue;
      gameArt.drawWallPaint(trail, prop, propScene.time);
    }
  }

  // The glowing parts of props, drawn over the lit scene: the lighting pass
  // casts their light. Street lamps, bus stops, hot dog carts, neon signs, fireflies, buoys, crane lights
  // and house windows only once it is dark around them; lanterns, mine lamps, traffic lights, mushrooms,
  // glow-worms, goblin's gold and light shafts always.
  // Back-layer props sit behind the rider, the terrain and front props, so their glows are drawn
  // into a layer with those cut out of it first (see drawGlowsBehind).
  function drawPropGlows(ride, look, state, full) {
    const behind = [];
    for (const prop of bucketProps().glowing) {
      const rotation = propRotation(prop);
      const source = PROP_GLOWS[prop.type];
      const reach = source.reach + (rotation ? PROP_RISE[prop.type] ?? 90 : 0);
      if (!inView(prop.x, reach)) continue;
      const { y, offset } = propFooting(prop);
      if (y === null) continue;
      const fit = propWallFit(trail, prop);
      const [hx, hy] = source.head ?? [0, -10];
      const head = propPoint(prop, y, hx, hy + (source.wallMounted ? fit?.body ?? 0 : 0));
      const dark = lighting.isDark(trail, head.x, head.y);
      if (!dark && source.darkOnly) continue;
      const lit = scenery.passed(prop);
      if (prop.type === "halfway-flag" && !lit) continue;
      let [rise, hang] = propSpan(prop.type, fit) || [PROP_RISE[prop.type] ?? 90, 0];
      if (rotation) rise = hang = Math.max(rise, hang);
      if (!inView(prop.x, reach, y + hang + reach, rise + hang + reach * 2)) continue;
      const glow = [
        prop.type,
        prop.x,
        y,
        offset,
        prop.flip,
        propScene.time,
        { dark, trail, prop, fit, emissive: true, rotation, lit, rider: { x: propScene.riderX, y: propScene.riderY }, weather: propScene.weather, landing: propScene.landing, water: propScene.water, sky: prop.type === "light-shaft" ? ambientFor(trail).sky : undefined },
      ];
      if (prop.layer === "front") gameArt.drawPropGlow(...glow);
      else
        behind.push({
          glow,
          // The box the glow can reach, in world units: the one inView checked.
          left: prop.x - reach,
          right: prop.x + reach,
          top: y - rise - reach,
          bottom: y + hang + reach,
        });
    }
    if (behind.length) drawGlowsBehind(behind, ride, look, state, full);
  }

  // Draws back-layer glows into a scratch layer, cuts out everything in
  // front of them (the terrain, front props, the bike and rider), and lays
  // what is left over the scene. All of it is confined to the box the glows
  // can reach, as drawXray is, rather than the whole view.
  function drawGlowsBehind(glows, ride, look, state, full) {
    const area = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const item of glows) {
      area.left = Math.min(area.left, item.left);
      area.right = Math.max(area.right, item.right);
      area.top = Math.min(area.top, item.top);
      area.bottom = Math.max(area.bottom, item.bottom);
    }
    const box = layerBox(area);
    if (!box) return;
    const { x0, y0, width, height, transform } = box;
    glowLayer = placeLayer(glowLayer, box);
    glowMask = placeLayer(glowMask, box);
    for (const item of glows) glowLayer.art.drawPropGlow(...item.glow);
    // The world the box covers, on the art grid, for the terrain's chunks.
    const viewX = Math.floor((x0 - transform.e) / transform.a / ART_PIXEL) * ART_PIXEL,
      viewY = Math.floor((y0 - transform.f) / transform.d / ART_PIXEL) * ART_PIXEL;
    terrainRenderer.draw(
      glowMask.context,
      ride.trail,
      viewX,
      viewY,
      Math.ceil(width / transform.a) + ART_PIXEL,
      Math.ceil(height / transform.d) + ART_PIXEL,
      propScene.time,
      propScene.weather,
    );
    drawProps("front", full, glowMask.art, area);
    if (hair) hair.draw(glowMask.tools.pixelPath, currentHairRoot(ride, false, flipVisual, look), riderParts(look));
    glowMask.art.drawBike(bikeDrawing(ride, look, flipVisual, state));
    for (const part of ride.wreck.parts) glowMask.art.drawBikePart(part, look);
    if (ride.ragdoll) glowMask.art.drawRagdoll(ride.ragdoll, look, riderWet, riderGlimmer());
    const context = glowLayer.context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = "destination-out";
    context.drawImage(glowMask.canvas, 0, 0, width, height, 0, 0, width, height);
    context.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(glowLayer.canvas, 0, 0, width, height, x0, y0, width, height);
    ctx.restore();
  }

  // `area` limits drawing to props that can reach a world-space box
  // { left, top, right, bottom }, and `wet` to water props (true) or the
  // others (false); returns how many props were drawn. Squirrels come last, so
  // one climbs up the front of its tree's trunk.
  function drawProps(layer, full, art = gameArt, area = null, wet = null) {
    let drawn = 0;
    const drawnLayer = bucketProps().layers[layer];
    const props = wet === null ? drawnLayer.all : wet ? drawnLayer.wet : drawnLayer.dry;
    for (const prop of props) {
      const rotation = propRotation(prop);
      // A rotated prop can reach as far as its longest side in any direction.
      const reach = Math.max(
        PROP_REACH[prop.type] ?? 70,
        rotation ? Math.max(PROP_RISE[prop.type] ?? 90, PROP_HANG[prop.type] ?? 0) : 0,
      );
      // A beach ball is drawn wherever it has rolled to.
      const ball = scenery.ball(prop);
      if (ball) {
        if (!inView(ball.x, BALL_RADIUS, ball.y + BALL_RADIUS, BALL_RADIUS * 2) || (area && (ball.x < area.left - BALL_RADIUS || ball.x > area.right + BALL_RADIUS))) continue;
        art.drawProp(prop.type, Math.round(ball.x / 2) * 2, Math.round((ball.y + BALL_RADIUS) / 2) * 2, 1, 0, () => 0, "", null, false, { ...propScene, ball });
        drawn++;
        continue;
      }
      const swoop = scenery.swoop(prop);
      if (swoop) {
        const at = vultureSwoop(swoop.from, swoop.to, (frameNow - swoop.start) / 1000, swoop.duration, propScene.riderX);
        if (!inView(at.x, 40, at.y + 20, 50) || (area && (at.x < area.left - 40 || at.x > area.right + 40))) continue;
        art.drawProp(prop.type, at.x, at.y, 1, 0, () => 0, "", null, false, { ...propScene, swoop: at });
        drawn++;
        continue;
      }
      // A bird or duck flying off is in view wherever its perch is.
      const flying = scenery.flyingOff(prop);
      if (flying?.gone) continue;
      // Geese are only seen flying over.
      if (prop.type === "geese" && !flying) continue;
      if (
        !flying &&
        ((!full && (prop.type === "tree" || prop.type === "pine" || prop.type === "snow-pine" || prop.type === "palm")) ||
          (HAZE_PROPS.has(prop.type) && (reducedMotion || !full || area)) ||
          !inView(prop.x, reach) ||
          (area && (prop.x < area.left - reach || prop.x > area.right + reach)))
      )
        continue;
      const { y, slope, offset } = propFooting(prop);
      if (y === null) continue;
      const fit = propWallFit(trail, prop);
      const span = propSpan(prop.type, fit);
      let rise = span ? span[0] : PROP_RISE[prop.type] ?? 90;
      let hang = span ? span[1] : PROP_HANG[prop.type] ?? 0;
      if (rotation) rise = hang = Math.max(rise, hang, reach);
      if (!flying && !inView(prop.x, reach, y + hang, rise + hang)) continue;
      if (!flying && area && (y - rise > area.bottom || y + hang + 70 < area.top)) continue;
      const scene = scenery.sceneFor(prop);
      if (!scene) continue;
      art.drawProp(
        prop.type,
        prop.x,
        y,
        1,
        slope,
        offset,
        prop.text,
        fit,
        prop.flip,
        scene,
        rotation,
      );
      drawn++;
    }
    return drawn;
  }

  function scratchLayer(width, height) {
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    return {
      canvas,
      context,
      art: createGameArt(context),
      tools: createDrawingTools(context),
    };
  }

  function fitLayer(layer, width, height) {
    if (layer.canvas.width < width || layer.canvas.height < height) {
      layer.canvas.width = Math.max(layer.canvas.width, width);
      layer.canvas.height = Math.max(layer.canvas.height, height);
    }
    layer.context.setTransform(1, 0, 0, 1, 0, 0);
    layer.context.globalCompositeOperation = "source-over";
    layer.context.clearRect(0, 0, width, height);
  }

  // Clip the world-space mask to whole device pixels on the screen.
  function layerBox(area) {
    const transform = ctx.getTransform();
    const x0 = Math.max(0, Math.floor(transform.a * area.left + transform.e));
    const y0 = Math.max(0, Math.floor(transform.d * area.top + transform.f));
    const x1 = Math.min(canvas.width, Math.ceil(transform.a * area.right + transform.e));
    const y1 = Math.min(canvas.height, Math.ceil(transform.d * area.bottom + transform.f));
    if (x1 <= x0 || y1 <= y0) return null;
    return { x0, y0, width: x1 - x0, height: y1 - y0, transform };
  }

  function placeLayer(layer, { x0, y0, width, height, transform }) {
    layer ??= scratchLayer(width, height);
    fitLayer(layer, width, height);
    layer.context.setTransform(transform.a, 0, 0, transform.d, transform.e - x0, transform.f - y0);
    layer.context.imageSmoothingEnabled = false;
    return layer;
  }

  // Redraws the bike and rider into a scratch layer, keeps only the pixels a
  // front prop covers, and lays them over the scene as a flat silhouette.
  function drawXray(ride, look, state, full) {
    // Round the frame: a wheel that has come off may be rolling far away.
    const { rear, front } = frameAxles(ride);
    const points = [rear, front];
    if (ride.ragdoll) points.push(...ride.ragdoll.list);
    if (ride.ragdoll?.helmet) points.push(ride.ragdoll.helmet);
    const area = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const point of points) {
      area.left = Math.min(area.left, point.x - XRAY_REACH);
      area.right = Math.max(area.right, point.x + XRAY_REACH);
      area.top = Math.min(area.top, point.y - XRAY_REACH);
      area.bottom = Math.max(area.bottom, point.y + XRAY_REACH);
    }
    const box = layerBox(area);
    if (!box) return;
    const { x0, y0, width, height } = box;
    xrayMask = placeLayer(xrayMask, box);
    if (!drawProps("front", full, xrayMask.art, area)) return;

    xrayRider = placeLayer(xrayRider, box);
    if (hair)
      hair.draw(xrayRider.tools.pixelPath, currentHairRoot(ride, false, flipVisual, look), riderParts(look));
    xrayRider.art.drawBike(bikeDrawing(ride, look, flipVisual, state));
    if (ride.ragdoll) xrayRider.art.drawRagdoll(ride.ragdoll, look, riderWet, riderGlimmer());

    const context = xrayRider.context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = "destination-in";
    context.drawImage(
      xrayMask.canvas,
      0,
      0,
      width,
      height,
      0,
      0,
      width,
      height,
    );
    context.globalCompositeOperation = "source-in";
    context.fillStyle = XRAY_COLOR;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "source-over";

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = XRAY_ALPHA;
    ctx.drawImage(xrayRider.canvas, 0, 0, width, height, x0, y0, width, height);
    ctx.restore();
  }

  // Cracks belong to the ride, not the cached terrain, so they are drawn over it.
  function drawGlassCracks(rideTrail) {
    const cracks = rideTrail.glassCracks;
    if (!cracks?.length) return;
    for (const crack of cracks) {
      if (rideTrail.brokenBlocks.has(crack.blockId) || !inView(crack.x, 50, crack.y, 50)) continue;
      const pane = glassPane(rideTrail, crack.blockId);
      if (!pane) continue;
      for (const line of crackLines(crack, pane)) pixelPath(line, GLASS_CRACK_COLOR, 1, 2);
    }
  }

  // Tyre tracks pressed into soft ground, fading out: a groove along the
  // surface's top row, and the tread's knobs every third art pixel, deeper
  // and across both its rows. The knobs keep to world columns, so they stay
  // put as the camera moves.
  function drawTyreTracks(tracks) {
    for (const track of tracks) {
      ctx.globalAlpha = clamp(track.life / track.max, 0, 1);
      const left = Math.min(track.from, track.to),
        right = Math.max(track.from, track.to);
      for (let column = Math.ceil(left / 2); column * 2 < right; column++) {
        const x = column * 2,
          y = track.y + track.slope * (x + 1 - track.to);
        const knob = column % 3 === 0;
        pixelRect(x, y - 2, 2, 2, knob ? track.colors.tread : track.colors.groove, 2);
        if (knob) pixelRect(x, y, 2, 2, track.colors.groove, 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawSkidMarks(skidMarks) {
    for (const mark of skidMarks) {
      const length = mark.length * mark.direction;
      ctx.globalAlpha = clamp(mark.life / mark.max, 0, 1) * 0.42;
      pixelPath(
        [
          [mark.x - length, mark.y - mark.slope * length],
          [mark.x, mark.y],
        ],
        "#263b36",
        1,
        2,
      );
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(particles, splatter) {
    for (const p of particles) {
      if (Boolean(p.splatter) !== splatter) continue;
      ctx.globalAlpha = (p.alpha ?? 1) * clamp(p.life / p.max, 0, 1);
      // A particle that grows (smoke) swells round its centre by whole art
      // pixels, up to `grow` more by the end of its life.
      const grown = p.grow ? Math.round(((1 - p.life / p.max) * p.grow) / 2) * 2 : 0;
      const size = (p.size || 4) + grown;
      pixelRect(p.x - grown / 2, p.y - grown / 2, size, size, p.color, 2);
    }
    ctx.globalAlpha = 1;
  }

  function riderPose(ride, flip = flipVisual) {
    return {
      rear: ride.rear,
      front: ride.front,
      facing: ride.facing,
      flipVisual: flip,
      leanVisual: ride.leanVisual,
      ...riderMotionDrawn(ride),
    };
  }

  function currentHairRoot(ride, exact, flip = flipVisual, look = null) {
    if (ride.ragdoll) {
      const head = ride.ragdoll.points.head;
      return { x: head.x - ride.facing * 6, y: head.y, forward: { x: ride.facing, y: 0 } };
    }
    const shelled = look ? !lookParts(look).bareHead : false;
    return hairRoot(riderPose(ride, flip), exact, shelled);
  }

  function hairState(ride, flip, look) {
    const pose = riderPose(ride, flip);
    const shape = lookParts(look).accessory?.shape;
    return {
      // The outfit's accessory, which trails from the body rather than the head.
      accessory: shape
        ? ride.ragdoll
          ? {
              root: freeAccessoryRoot(ride.ragdoll.points.shoulder, ride.facing, shape),
              rest: freeAccessoryRestDirection(ride.facing, shape),
            }
          : { root: accessoryRoot(pose, shape, true), rest: accessoryRestDirection(pose, shape) }
        : null,
      root: currentHairRoot(ride, true, flip, look),
      rest: ride.ragdoll
        ? freeHairRestDirection(ride.facing)
        : hairRestDirection(pose),
      back: ride.ragdoll ? null : hairBackSupport(pose),
      // The floor under each strand, not the topmost surface: under an
      // overhang the topmost one is above the rider, and clamping to it drew
      // the hair as a pole up to the peak.
      groundAt: (x, y) => terrainAt(trail, x, y - HAIR_GROUND_ALLOWANCE),
    };
  }

  /**
   * Steps what trails behind the rider of `ride` (a ponytail, a braid, a cape); returns
   * it, or null for a look with neither.
   */
  function updateHair(current, ride, look, dt, flip = flipVisual) {
    const parts = lookParts(look);
    if (!parts.hair.tail && !parts.accessory) return null;
    const state = hairState(ride, flip, look);
    let next = current;
    if (
      !next ||
      next.lookKey !== parts.key ||
      Math.hypot(state.root.x - next.root.x, state.root.y - next.root.y) > 60
    )
      next = Object.assign(createRiderTrails(state, parts), { lookKey: parts.key });
    next.update(dt, state);
    return next;
  }

  /** Lets the rider's hair come to rest around a ride held still, for posed scenes. */
  function settleHair(ride, look, seconds = 1.5) {
    flipVisual = ride.facing;
    hair = updateHair(null, ride, look, 0);
    hair?.settle(seconds, hairState(ride, flipVisual, look));
  }

  /**
   * Steps the foot of the rider on `ride`: a tap on the gear lever as the bike
   * sets off from standing at the start, and the cranks a pedalled bike turns
   * (`crank`, in radians, 0 level with the near pedal forward). `kick` is how
   * far through kick-starting the engine the rider is, 0 to 1, or null.
   * Drawing only: nothing here feeds the simulation.
   */
  function stepFoot(ride, dt, kick = null) {
    const standing =
      !ride.started && !ride.ragdoll && ride.rear.grounded && ride.front.grounded;
    let foot = feet.get(ride);
    if (!foot) {
      foot = { standing, kick: null, tap: null, crank: 0 };
      feet.set(ride, foot);
    }
    // On the gas the cranks follow the driven wheel, which is the front one
    // facing left; off it the freewheel lets the wheel run on under still feet.
    const driven = ride.facing > 0 ? ride.rear : ride.front;
    if (ride.throttle > 0.05 && !ride.ragdoll) {
      const turns = clamp((ride.facing * driven.angularVelocity) / TAU / CRANK_GEARING, CRANK_TURNS_MIN, CRANK_TURNS_MAX);
      foot.crank = (foot.crank + turns * TAU * dt) % TAU;
    } else {
      const level = Math.round(foot.crank / Math.PI) * Math.PI;
      foot.crank += (level - foot.crank) * (1 - Math.exp(-CRANK_LEVEL_RATE * dt));
    }
    if (foot.standing && ride.started && !ride.ragdoll) foot.tap = 0;
    else if (foot.tap !== null) {
      foot.tap += dt / GEAR_TAP_SECONDS;
      if (foot.tap >= 1) foot.tap = null;
    }
    foot.standing = standing;
    foot.kick = standing ? kick : null;
  }

  /**
   * Steps how the seated rider on `ride` rises and sinks, by `dt` seconds (see
   * rider-flex.js), starting afresh when the ride is rewound. Drawing only:
   * nothing here feeds the simulation.
   */
  function stepFlex(ride, dt) {
    if (ride.ragdoll) {
      flexes.delete(ride);
      return;
    }
    const drop = bodyPose(ride.rear, ride.front, ride.facing).drop;
    const flex = flexes.get(ride);
    if (!flex || ride.steps < flex.steps) {
      flexes.set(ride, { ...createRiderFlex(drop), steps: ride.steps });
      return;
    }
    flex.steps = ride.steps;
    const airborne = !ride.rear.grounded && !ride.front.grounded;
    stepRiderFlex(flex, { drop, airborne }, dt, !reducedMotion);
  }

  /** What the seated rider follows on `ride` besides its lean, as drawn. */
  function riderMotionDrawn(ride) {
    const flex = flexes.get(ride);
    if (!flex) return riderMotion(ride);
    return { brakePressure: ride.brakePressure, airborne: riderFlexAirborne(flex), flex: flex.level };
  }

  /** The light sparks throw on what is round them, as one. */
  function sparkLights(particles) {
    let x = 0, y = 0, count = 0;
    for (const particle of particles) {
      if (!particle.spark || particle.life <= 0) continue;
      x += particle.x;
      y += particle.y;
      count++;
    }
    if (!count) return [];
    return [{ x: x / count, y: y / count, radius: 90, color: SPARK_LIGHT, strength: Math.min(0.9, count / 12), faint: true }];
  }

  function bikeGeometry(ride) {
    const { rear, front } = frameAxles(ride);
    return {
      mx: (rear.x + front.x) / 2,
      my: (rear.y + front.y) / 2,
      angle: Math.atan2(front.y - rear.y, front.x - rear.x),
      length: Math.hypot(front.x - rear.x, front.y - rear.y),
    };
  }

  function drawBike(ride, look, flip, state) {
    const geometry = bikeGeometry(ride);
    const { mx, my } = geometry;
    const ground = terrainAt(ride.trail, mx, my);
    if (ground.solid) {
      const light = frameSun;
      const heightAboveGround = Math.max(0, ground.y - my - RADIUS);
      const shadowAlpha = clamp(0.22 - heightAboveGround / 700, 0.035, 0.22);
      const shadowWidth = clamp(35 - heightAboveGround * 0.07, 13, 35);
      const offset = sunShadowOffset({
        bikeX: mx - cameraX,
        bikeY: my - cameraY,
        sunX: light.x,
        sunY: light.y,
        height: heightAboveGround,
        strength: light.strength,
      });
      const center = mx + offset;
      const samples = groundShadowSamples(
        ride.trail,
        mx,
        my,
        shadowWidth,
        2,
        center,
      ).flat();
      drawShadowBlob(samples, center, shadowWidth, shadowAlpha, 4);
      drawShadowBlob(
        samples,
        center + Math.sign(offset) * 3,
        shadowWidth * 0.7,
        shadowAlpha * 0.55,
        2,
      );
    }
    gameArt.drawBike(bikeDrawing(ride, look, flip, state, geometry));
  }

  /** The rider and the bike, as rounded parts, for the water a fall pours onto them. */
  function riderOutline(ride) {
    const { foot, knee, hip, shoulder, hand, head } = riderJoints(ride);
    const axles = frameAxles(ride);
    const lift = (point) => ({ x: point.x, y: point.y - 8 });
    const parts = [
      { a: head, b: head, r: 8 },
      { a: hip, b: shoulder, r: 6 },
      { a: shoulder, b: hand, r: 3 },
      { a: hip, b: knee, r: 4 },
      { a: knee, b: foot, r: 3 },
      { a: lift(axles.rear), b: lift(axles.front), r: 7 },
    ];
    for (const end of ["rear", "front"]) if (!ride.wreck.lost[end]) parts.push({ a: ride[end], b: ride[end], r: RADIUS });
    return parts;
  }

  /** What of the bike is where, for drawBike: the frame's axles, the wheels, and what has come off it. */
  function wreckDrawn(ride) {
    return { ...frameAxles(ride), wheels: { rear: ride.rear, front: ride.front }, lost: ride.wreck.lost };
  }

  function bikeDrawing(
    ride,
    look,
    flip,
    state,
    geometry = bikeGeometry(ride),
  ) {
    return {
      ...wreckDrawn(ride),
      ...geometry,
      flipVisual: flip,
      facing: ride.facing,
      ...riderMotionDrawn(ride),
      lights: headlights && lightsLevel(ride, reducedMotion) > 0.3,
      state,
      leanVisual: ride.leanVisual,
      look,
      dirt: wheelDirt,
      squish: wheelSquish,
      foot: feet.get(ride) ?? null,
      wet: riderWet,
      glimmer: riderGlimmer(),
    };
  }

  /** The moment of a glimmering cut (see drawBareHead): the scene's clock, held still with reduced motion. */
  function riderGlimmer() {
    return reducedMotion ? null : sceneClock / 1000;
  }

  /** The player's look as worn, wet where the effects say they are. */
  function riderParts(look) {
    return wetLookParts(lookParts(look), riderWet);
  }

  // The hair is many overlapping strokes, so drawing them straight at ghost
  // alpha stacks them up nearly opaque. Draw it solid off screen, then blend
  // the result once.
  function drawGhostHair(root, look, opacity) {
    const box = layerBox({
      left: root.x - GHOST_HAIR_REACH,
      right: root.x + GHOST_HAIR_REACH,
      top: root.y - GHOST_HAIR_REACH,
      bottom: root.y + GHOST_HAIR_REACH,
    });
    if (!box) return;
    const { x0, y0, width, height } = box;
    ghostHairLayer = placeLayer(ghostHairLayer, box);
    ghostHair.draw(ghostHairLayer.tools.pixelPath, root, lookParts(look));
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = opacity;
    ctx.drawImage(ghostHairLayer.canvas, 0, 0, width, height, x0, y0, width, height);
    ctx.restore();
  }

  function drawGhost(ghost, look, dt, opacity) {
    if (!ghost) {
      ghostHair = null;
      return;
    }
    // Simulated off screen too, so the hair has settled when the ghost
    // reappears; frozen with the ghost once it has finished.
    ghostHair = updateHair(ghostHair, ghost, look, ghost.status === "won" ? 0 : dt, ghost.facing);
    if (
      !inView(
        (ghost.rear.x + ghost.front.x) / 2,
        80,
        (ghost.rear.y + ghost.front.y) / 2,
      )
    )
      return;
    if (ghostHair) drawGhostHair(currentHairRoot(ghost, false, ghost.facing, look), look, opacity);
    ctx.globalAlpha = opacity;
    for (const part of ghost.wreck.parts) gameArt.drawBikePart(part, look);
    gameArt.drawBike({
      ...wreckDrawn(ghost),
      ...bikeGeometry(ghost),
      flipVisual: ghost.facing,
      facing: ghost.facing,
      ...riderMotionDrawn(ghost),
      state: ghost.ragdoll ? "ragdoll" : "running",
      leanVisual: ghost.leanVisual,
      look,
      foot: feet.get(ghost) ?? null,
      glimmer: riderGlimmer(),
    });
    if (ghost.ragdoll) gameArt.drawRagdoll(ghost.ragdoll, look, null, riderGlimmer());
    ctx.globalAlpha = 1;
  }

  // An arrow `length` long from (x, y) along (dx, dy), outlined so it reads
  // on any background.
  function drawHintArrow(x, y, dx, dy, length) {
    const tipX = x + dx * length,
      tipY = y + dy * length;
    const head = 7;
    const wing = (side) => [
      tipX - dx * head - dy * head * side,
      tipY - dy * head + dx * head * side,
    ];
    const lines = [[[x, y], [tipX, tipY]], [wing(1), [tipX, tipY]], [wing(-1), [tipX, tipY]]];
    for (const line of lines) pixelPath(line, APPLE_HINT_OUTLINE, 3, 2);
    for (const line of lines) pixelPath(line, APPLE_HINT_COLOR, 1, 2);
  }

  // Each missing apple in view gets an arrow bobbing over it; one out of view
  // is shown at the edge nearest it, with an arrow pointing its way.
  function drawAppleHints(ride) {
    const left = appleHintUntil - sceneClock;
    if (left <= 0) return;
    ctx.globalAlpha = clamp(left / 400, 0, 1);
    const bob = reducedMotion ? 0 : Math.round(Math.sin(sceneClock / 160) * 2) * 2;
    const { side, top, bottom } = APPLE_HINT_MARGIN;
    // Apples off the same stretch of edge share one marker.
    const markers = [];
    for (const apple of ride.apples) {
      if (apple.taken) continue;
      if (inView(apple.x, -APPLE_HINT_VISIBLE, apple.y, -APPLE_HINT_VISIBLE)) {
        drawHintArrow(apple.x, apple.y - 40 + bob, 0, 1, 18);
        continue;
      }
      const x = clamp(apple.x, cameraX + side, cameraX + W - side);
      const y = clamp(apple.y, cameraY + top, cameraY + H - bottom);
      if (markers.some((marker) => Math.abs(marker.x - x) < 34 && Math.abs(marker.y - y) < 34)) continue;
      markers.push({ x, y });
      const distance = Math.hypot(apple.x - x, apple.y - y);
      const dx = (apple.x - x) / distance,
        dy = (apple.y - y) / distance;
      ctx.fillStyle = "#182321d9";
      ctx.fillRect(Math.round(x / 2) * 2 - 15, Math.round(y / 2) * 2 - 15, 30, 30);
      gameArt.drawApple(x, y + 1);
      // The arrow points out from the marker, toward the apple.
      drawHintArrow(x + dx * (20 + bob / 2), y + dy * (20 + bob / 2), dx, dy, 10);
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups(dt) {
    for (const item of popups) {
      item.life -= dt;
      item.y -= dt * 30;
      ctx.globalAlpha = clamp((item.life / item.max) * 2, 0, 1);
      drawPixelText(item.text, item.x, item.y, item.color, {
        pixel: 2,
        align: "center",
      });
    }
    ctx.globalAlpha = 1;
    for (let index = popups.length - 1; index >= 0; index--)
      if (popups[index].life <= 0) popups.splice(index, 1);
  }

  /**
   * Fog over the level, drawn before the riders: a sheet over the backdrop,
   * terrain, and pickups that thickens with `fog`, so at full fog the trail
   * is hard to make out. It thins softly towards the rider, so a little more
   * can be seen close by. `drawWeather` then lays a lighter veil over everything,
   * the rider included.
   */
  function drawFog(fog, focus, facing) {
    const x = focus.x + facing * 25 * fog;
    // The gradient is built round the origin and moved to the rider, so it
    // is only made again when the fog or its colour changes.
    const key = `${fog}|${frameFogColor}`;
    if (key !== fogGradientKey) {
      const thickness = fog ** 1.3;
      const outer = 0.97 * fog ** 1.6;
      const inner = 0.3 * thickness;
      // At full fog the view closes in to about 5 m (WHEELBASE is ~1.45 m).
      const near = 40 + (1 - fog) * 260;
      const far = 170 + (1 - fog) ** 1.5 * 500;
      fogGradient = ctx.createRadialGradient(0, 0, near, 0, 0, far);
      for (let step = 0; step <= 4; step++) {
        const t = step / 4;
        const eased = t * t * (3 - 2 * t);
        fogGradient.addColorStop(t, withAlpha(frameFogColor, inner + (outer - inner) * eased));
      }
      fogGradientKey = key;
    }
    ctx.save();
    ctx.translate(x, focus.y);
    ctx.fillStyle = fogGradient;
    ctx.fillRect(cameraX - x, cameraY - focus.y, W, H);
    ctx.restore();
  }

  function withAlpha(hex, alpha) {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function drawPhysicsOverlay(vehicle, ride) {
    const { chassis } = vehicle;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1;
    for (const constraint of vehicle.dampedConstraints) {
      if (constraint.type !== "distance" && constraint.type !== "leg") continue;
      const limit =
        constraint.type === "leg"
          ? constraint.lower !== null || constraint.upper !== null
          : constraint.minLength !== null || constraint.maxLength !== null;
      ctx.strokeStyle = limit ? "#f0b45f" : "#83d1ce";
      ctx.beginPath();
      ctx.moveTo(constraint.a.x, constraint.a.y);
      ctx.lineTo(constraint.b.x, constraint.b.y);
      ctx.stroke();
    }
    for (const point of Object.values(chassis)) {
      ctx.fillStyle = "#fff3be";
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3, 0, TAU);
      ctx.fill();
    }
    for (const point of [vehicle.rear, vehicle.front]) {
      if (!point.contact) continue;
      ctx.strokeStyle = "#e65e56";
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(
        point.x + point.contact.nx * 24,
        point.y + point.contact.ny * 24,
      );
      ctx.stroke();
    }
    // The rider's crash probes: only the head ends a run on terrain, so it is
    // drawn red when it touches; the shoulder and hip go orange inside it.
    if (ride && !ride.ragdoll)
      for (const [name, probe] of Object.entries(riderCollisionPoints(ride))) {
        const clearance = probeClearance(ride.trail, probe);
        const touching = clearance !== null && clearance <= 0;
        ctx.strokeStyle = touching ? (name === "head" ? "#ff3b30" : "#ff9f2e") : "#7fd8ff";
        ctx.beginPath();
        ctx.arc(probe.x, probe.y, probe.radius, 0, TAU);
        ctx.stroke();
      }
    const center = vehicleMetrics(vehicle).center;
    ctx.strokeStyle = "#ff8952";
    ctx.beginPath();
    ctx.moveTo(center.x - 5, center.y);
    ctx.lineTo(center.x + 5, center.y);
    ctx.moveTo(center.x, center.y - 5);
    ctx.lineTo(center.x, center.y + 5);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Opens the finish flower once the last apple is taken. That is often far
   * from the finish, so it waits until the whole flower is in view, or the
   * rider is at it. A scene first drawn with every apple taken, such as a
   * share card, finds it open, and with reduced motion it opens at once. It
   * keeps real time, as the scene's own clock slows to a stop at the finish.
   */
  function stepFlower(ride, dt) {
    if (ride.collected < ride.apples.length) {
      flowerOpened = null;
      flowerLocked = true;
    } else if (flowerOpened !== null) flowerOpened += dt;
    else if (!flowerLocked || reducedMotion) flowerOpened = Infinity;
    else if (ride.status === "won" || inView(ride.flower.x, -FINISH_FLOWER_RADIUS, ride.flower.y)) flowerOpened = 0;
  }

  // The flower turns by the scene clock rather than the ride's, so it moves
  // in the menu's scenes too, where the ride never starts, and settles with
  // the rest of the scene at the finish.
  function drawGoal(ride) {
    if (!inView(trail.finish.x, 65)) return;
    const goalY = finishHeight(trail);
    if (inView(trail.finish.x, 65, goalY, 115))
      gameArt.drawFlag(trail.finish.x, goalY, flowerOpened, propScene.time);
  }

  // The shine is only decoration, so it follows the scene clock and is left
  // out with reduced motion.
  function drawApples(ride) {
    for (const apple of ride.apples) {
      if (apple.taken || !inView(apple.x, 30, apple.y)) continue;
      gameArt.drawApple(apple.x, apple.y, reducedMotion ? null : appleShine(apple, sceneClock / 1000));
    }
  }

  // The nisse's hat tip flops now and then, on the scene clock; held still
  // with reduced motion.
  function drawNisseInRide(ride) {
    const nisse = ride.nisse;
    if (!nisse || nisse.taken || !inView(nisse.x, 30, nisse.y - 12)) return;
    drawNisse({ pixelRect }, nisse.x, nisse.y, reducedMotion ? 0 : nisseWiggle(nisse, sceneClock / 1000));
  }

  function drawSpikes(ride) {
    for (const spike of ride.spikes) {
      if (!inView(spike.x, spike.radius + 10, spike.y)) continue;
      gameArt.drawSpike(
        spike.x,
        spike.y,
        spike.radius,
        // The spin is gameplay: the star kills where it is drawn.
        spikeAngle(spike, ride.spikeTime),
      );
    }
  }

  // Drawn over the bike and rider, so whatever is in the water looks wet;
  // terrain inside a body is left dry.
  function drawWater(ride, surface) {
    if (!ride.water?.length) return;
    const compiled = terrainGeometry(trail);
    for (const body of ride.water) {
      if (
        body.x > cameraX + W ||
        body.x + body.width < cameraX ||
        body.y > cameraY + H ||
        body.y + body.depth < cameraY - 4
      )
        continue;
      gameArt.drawWater(body, waterColumns(compiled, body, ART_PIXEL), surface, propScene.time);
    }
  }

  // The waterfalls in view, with room for the spray around them. They follow
  // the ride's own terrain, so breaking the glass that holds a pool in lets it out.
  function fallsInView(ride) {
    const room = 60;
    return waterfalls(terrainGeometry(ride.trail), ride.water).filter(({ left, right, top, bottom }) =>
      left - room < cameraX + W && right + room > cameraX && top < cameraY + H && bottom + room > cameraY);
  }

  function drawStreams(ride) {
    for (const stream of waterStreams(terrainGeometry(ride.trail), ride.water))
      if (stream.left < cameraX + W && stream.right > cameraX && stream.top < cameraY + H && stream.bottom > cameraY)
        drawStream(ctx, stream, propScene.time);
  }

  function drawFalls(falls, kind) {
    for (const fall of falls) if (fall.kind === kind) drawWaterfall(ctx, fall, propScene.time, cameraY - 2, cameraY + H + 2);
  }

  /**
   * @param {{
   *   ride: any, ghost: any, camera: any, effects: any, state: string,
   *   look?: import('./cosmetics.js').Look | null, ghostLook?: import('./cosmetics.js').Look | null,
   *   ghostOpacity?: number,
   *   full: boolean, dt: number, debug: boolean, kick?: number | null, run?: any
   * }} frame  `look` is the rider's, `ghostLook` the ghost's (the rider's by default);
   *   `ghostOpacity` how solid the ghost is, see-through as in a ride by default;
   *   `dt` is the seconds since the last frame, 0 for a still scene; `kick`
   *   is how far through kick-starting the engine the rider is, 0 to 1;
   *   `run` is the ride the scene belongs to (see startScene), `ride` itself
   *   unless a rewind draws an earlier copy of it
   */
  function draw({
    ride,
    ghost,
    camera,
    effects,
    look = null,
    ghostLook = null,
    ghostOpacity = GHOST_ALPHA,
    state,
    full,
    dt,
    debug,
    fireworks = null,
    kick = null,
    run = ride,
  }) {
    const paused = state === "paused";
    wonFor = state === "won" ? wonFor + dt : 0;
    const settle = state === "won" ? Math.max(0, 1 - wonFor / WIN_SETTLE) ** 2 : 1;
    const animationDt = paused ? 0 : dt * settle;
    // The weather clock steps with the physics, which stops at the finish;
    // keep it in step with the props while they slow down.
    if (state === "won") effects.weather.time += animationDt;
    sceneClock += animationDt * 1000;
    const now = sceneClock;
    // A ghost the player beat rides on to the finish at full speed while the
    // rest of the scene settles, and stops once it gets there.
    const ghostDt = paused || ghost?.status === "won" ? 0 : state === "won" ? dt : animationDt;
    // Posed scenes for the menu ("ready") hold the rider still, and the
    // rider's feet stop on the pedals at the finish, as the hair does.
    if (state !== "ready") {
      stepFoot(ride, ride.status === "won" ? 0 : animationDt, kick);
      stepFlex(ride, ride.status === "won" ? 0 : animationDt);
      if (ghost) {
        stepFoot(ghost, ghostDt);
        stepFlex(ghost, ghostDt);
      }
    }
    const focus = rideFocus(ride);
    // The ride is already interpolated for this frame, and nothing here feeds
    // back into the simulation, so replays are unaffected.
    if (!ride.ragdoll) crashStart = null;
    else crashStart ??= now;
    propScene = {
      time: reducedMotion ? 0 : now / 1000,
      riderX: focus.x,
      riderY: focus.y,
      weather: resolveWeather(trail.weather),
      water: effects.water,
      landing,
      // Where the rider came off, and how long ago, for the spectators.
      crash: ride.ragdoll ? { x: focus.x, y: focus.y, age: (now - crashStart) / 1000 } : null,
    };
    frameNow = now;
    // The water's surface rolls on and settles with the scene, and holds
    // still with reduced motion.
    effects.water.step(reducedMotion ? 0 : animationDt, propScene.weather);
    const settleWaves = floatOnWaves([ride, ghost], effects.water);
    startScene(run);
    scenery.step({ ride, run, focus, scene: propScene, now, dt: animationDt, cameraX, width: W, reducedMotion });
    camera.follow(focus, {
      facing: ride.facing,
      loose: Boolean(ride.ragdoll),
      width: W,
      height: H,
      // Held still while paused, so redrawing a paused scene doesn't move it.
      dt: animationDt,
      fallY: fallLine(trail),
    });
    const flipSmoothing = reducedMotion ? 1 : 1 - Math.exp(-18 * dt);
    flipVisual = lerp(flipVisual, ride.facing, flipSmoothing);
    if (Math.abs(flipVisual - ride.facing) < 0.002) flipVisual = ride.facing;
    const worldToDevice = pixelScale / ART_PIXEL;
    const view = camera.view();
    // Whole device pixels, so art on the world's pixel grid never straddles a pixel.
    cameraX = Math.round(view.x * worldToDevice) / worldToDevice;
    cameraY = Math.round(view.y * worldToDevice) / worldToDevice;
    riderFocus = { x: focus.x, y: focus.y };
    stepFlower(ride, paused ? 0 : dt);
    // Worked out once for everything this frame draws by the sun or in the fog.
    frameSun = sunLight({ width: W, cameraX, cameraY, weather: trail.weather, timeOfDay: trail.timeOfDay });
    const fog = fogAmount(trail.weather);
    if (fog) frameFogColor = fogColor(trail);

    ctx.setTransform(worldToDevice, 0, 0, worldToDevice, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const clouded = gameArt.drawBackground({
      width: W,
      height: H,
      palette: trail,
      cameraX,
      cameraY,
      full,
      smooth: true,
      sceneTime: propScene.time,
    });
    // A cloud over the sun takes its strength, so shadows fall straight down.
    frameSun = { ...frameSun, clouded, strength: frameSun.strength * (1 - clouded) };
    ctx.save();
    ctx.translate(-cameraX, -cameraY);
    effects.update(animationDt, ride.trail, reducedMotion);
    wheelDirt = effects.wheelDirt;
    wheelSquish = effects.tyreSquish;
    riderWet = effects.riderWet;
    // Fireworks go off in the sky behind the land and the buildings. They
    // keep the real clock, as the scene's own slows to a stop at the finish.
    if (fireworks?.active()) {
      fireworks.update(paused ? 0 : dt, { x: cameraX, y: cameraY, width: W, height: H });
      fireworks.draw(ctx);
    }
    // The sun catches each layer's glass as it is drawn, so whatever stands
    // in front of a window hides its glint.
    const glassView = { trail, ride, cameraX, cameraY, width: W, height: H, sun: frameSun };
    backWallRenderer.draw(ctx, trail, cameraX, cameraY, W, H);
    lighting.drawGlass(ctx, glassView, "back");
    drawProps("back", full);
    terrainRenderer.draw(ctx, ride.trail, cameraX, cameraY, W, H, propScene.time, propScene.weather);
    // Down the front of what holds the pool, but behind the rider, so a wide
    // curtain never hides them.
    const falls = fallsInView(ride);
    drawFalls(falls, "front");
    drawGlassCracks(ride.trail);
    lighting.drawGlass(ctx, glassView, "terrain");
    drawWallPaint();
    drawProps("overhang", full);
    drawTyreTracks(effects.tyreTracks);
    drawSkidMarks(effects.skidMarks);
    drawSceneryShadows(ride, full);
    drawParticles(effects.particles, true);
    drawGoal(ride);
    drawSpikes(ride);
    drawApples(ride);
    drawNisseInRide(ride);
    // The mist where falls land rises behind the rider, so it never clouds them.
    for (const fall of falls) drawWaterfallMist(ctx, fall, propScene.time);
    if (fog) drawFog(fog, focus, ride.facing);
    drawGhost(ghost, ghostLook ?? look, ghostDt, ghostOpacity);
    hair = updateHair(hair, ride, look, ride.status === "won" ? 0 : animationDt);
    if (hair) hair.draw(pixelPath, currentHairRoot(ride, false, flipVisual, look), riderParts(look));
    drawBike(ride, look, flipVisual, ride.ragdoll ? "ragdoll" : state);
    for (const part of ride.wreck.parts) gameArt.drawBikePart(part, look);
    if (debug) drawPhysicsOverlay(ride.vehicle, ride);
    if (ride.ragdoll) gameArt.drawRagdoll(ride.ragdoll, look, riderWet, riderGlimmer());
    if (falls.some((fall) => fall.kind === "front")) drawFallOnRider(ctx, falls, riderOutline(ride), propScene.time);
    // Water props in front are drawn before the water, so what is under the
    // surface looks wet.
    const wetProps = drawProps("front", full, gameArt, null, true);
    drawWater(ride, effects.water);
    drawStreams(ride);
    drawFalls(falls, "end");
    for (const fall of falls) drawWaterfallFoot(ctx, fall, propScene.time);
    // Over the water's tint, not under it: the air in a bubble catches the light.
    drawBubbles({ pixelRect }, effects.bubbles);
    const dryProps = drawProps("front", full, gameArt, null, false);
    if (wetProps || dryProps) drawXray(ride, look, ride.ragdoll ? "ragdoll" : state, full);
    drawParticles(effects.particles, false);
    // Light the scene, then the glowing parts of props on top.
    lighting.draw(ctx, {
      trail,
      ride,
      look,
      cameraX,
      cameraY,
      width: W,
      height: H,
      flash: effects.weather.flash,
      time: propScene.time,
      water: effects.water,
      flip: flipVisual,
      sun: frameSun,
      still: reducedMotion,
      lights: [...(fireworks?.lights() ?? []), ...sparkLights(effects.particles)],
    });
    drawPropGlows(ride, look, ride.ragdoll ? "ragdoll" : state, full);
    // Thrown off the bike, the rider can't interact, so there's no key to show.
    if (!ride.ragdoll) drawInteractHint();
    drawPopups(animationDt);
    drawAppleHints(ride);
    effects.prune();
    ctx.restore();
    drawWeather({
      ctx, pixelPath, trail, cameraX, cameraY, W, H, reducedMotion,
      light: coarsePointer || !full, fog, fogColor: frameFogColor,
      air: propScene.weather, water: propScene.water, weather: effects.weather,
    });
    settleWaves();
  }

  /**
   * Lifts and drops thrown riders, and a helmet or a wheel that has come off,
   * floating in water with its drawn waves, which the simulation's flat surface doesn't
   * have: moves their points for this frame's drawing, and returns what puts
   * them back exactly, as the ride must replay as it was simulated.
   */
  function floatOnWaves(rides, surface) {
    const moved = [];
    const lift = (points, by) => {
      if (!by) return;
      for (const point of points) {
        moved.push(point, point.y);
        point.y += by;
      }
    };
    for (const ride of rides) {
      if (!ride?.ragdoll) continue;
      const { ragdoll, vehicle } = ride;
      for (const wheel of vehicle.looseWheels) lift([wheel], surface.carry(wheel.x, wheel.y));
      const head = ragdoll.points.head;
      lift(ragdoll.list, surface.carry(head.x, head.y));
      const helmet = ragdoll.helmet;
      if (helmet) lift([helmet], surface.carry(helmet.x, helmet.y));
    }
    return () => {
      for (let index = 0; index < moved.length; index += 2) moved[index].y = moved[index + 1];
    };
  }

  /**
   * Only the bike and rider, standing still, for menu scenes with art of their
   * own: no trail, props, shadow, weather or lighting. `backdrop` paints first,
   * in world units, given the view (`x`, `y`, `width`, `height`); without one
   * the rest of the canvas stays transparent. `dark` turns the room's lights
   * off, leaving the bike's headlight and tail light to light it. `glimmer`
   * is the moment of a glimmering cut (see drawBareHead), or null to hold it still.
   * @param {{ ride: any, look?: import('./cosmetics.js').Look | null, view: { x: number, y: number },
   *   backdrop?: ((ctx: CanvasRenderingContext2D, view: { x: number, y: number, width: number, height: number }) => void) | null,
   *   dark?: boolean, glimmer?: number | null }} frame
   */
  function drawFigure({ ride, look = null, view, backdrop = null, dark = false, glimmer = null }) {
    const worldToDevice = pixelScale / ART_PIXEL;
    cameraX = Math.round(view.x * worldToDevice) / worldToDevice;
    cameraY = Math.round(view.y * worldToDevice) / worldToDevice;
    flipVisual = ride.facing;
    wheelDirt = null;
    wheelSquish = null;
    riderWet = null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(worldToDevice, 0, 0, worldToDevice, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.translate(-cameraX, -cameraY);
    backdrop?.(ctx, { x: cameraX, y: cameraY, width: W, height: H });
    hair = updateHair(hair, ride, look, 0);
    if (hair) hair.draw(pixelPath, currentHairRoot(ride, false, flipVisual, look), lookParts(look));
    const lit = headlights;
    // In the dark the bike's lights are on, whatever the setting.
    if (dark) headlights = true;
    gameArt.drawBike({ ...bikeDrawing(ride, look, flipVisual, "ready"), glimmer });
    headlights = lit;
    if (dark) lighting.drawDark(ctx, { ride, look, cameraX, cameraY, width: W, height: H, flip: flipVisual });
    ctx.restore();
  }

  return {
    resize,
    /**
     * Called after the canvas has been sized again for a new device pixel
     * ratio (see resize), so whatever was on it can be drawn again.
     * @param {(() => void) | null} listener
     */
    onPixelRatioChange(listener) {
      pixelRatioChanged = listener;
    },
    setViewport,
    settleHair,
    reset,
    land,
    takeWoofs: scenery.takeWoofs,
    takeBallKnock: scenery.takeBallKnock,
    /** Whether the scene behind the results has come to a stop. */
    settled: () => wonFor >= WIN_SETTLE,
    interact: scenery.interact,
    setInteractKey(label) {
      interactLabel = String(label || "");
    },
    draw,
    drawFigure,
    popup,
    pointToApples,
    setHeadlights(on) {
      headlights = Boolean(on);
      lighting.setHeadlights(on);
    },
    /**
     * Where the rider was in the last frame, in device pixels from the canvas's
     * top left, and the device pixels per world unit it was drawn at.
     */
    riderOnScreen: () => {
      const worldToDevice = pixelScale / ART_PIXEL;
      return { x: (riderFocus.x - cameraX) * worldToDevice, y: (riderFocus.y - cameraY) * worldToDevice, worldToDevice };
    },
    /**
     * What trails behind the rider and the ghost (their hair and capes), as
     * they are now, for another renderer to draw the same ride as it was left.
     */
    get trails() {
      return { rider: hair, ghost: ghostHair };
    },
    set trails(trails) {
      ({ rider: hair, ghost: ghostHair } = trails);
    },
    /** Where the beach balls are, as rolled about this ride: their centres. */
    beachBalls: scenery.beachBalls,
    /** The last frame's view: its top left in world units, and device pixels per world unit. */
    lastView: () => ({ x: cameraX, y: cameraY, worldToDevice: pixelScale / ART_PIXEL }),
    /** The scene's clock in milliseconds, which moves the clouds, props and animals. */
    get clock() {
      return sceneClock;
    },
    set clock(ms) {
      sceneClock = ms;
    },
    get width() {
      return W;
    },
    get height() {
      return H;
    },
  };
}
