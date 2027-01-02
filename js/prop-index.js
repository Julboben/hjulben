// @ts-check
// Static scenery grouped by rendering pass and by the reactions a ride can trigger.
import { OVERHANGING_PROPS, PAINTED_PROPS, isPaintOnly, propRotation } from "./prop-rules.js";
import { terrainGeometry } from "./terrain.js";
import { PASS_PROPS, STARTLE } from "./scenery.js";
import { RAIL_REACH } from "./prop-placement.js";
import { CRANE_LIGHTS, LAMP_HEAD } from "./city-props.js";
import { CAMERA_TALLY, HALFWAY_BEACON } from "./event-props.js";
import { SEARCHLIGHT, SEARCHLIGHT_BEAM } from "./prison-props.js";
import { TORCH_FLAME } from "./dungeon-props.js";
import { FARMHOUSE, FLAGPOLE, LOOKOUT, LOOKOUT_BOUNDS, MILL, STALL, TURBINE, farmhouseWindowCentre } from "./countryside-props.js";
import { WATER_PROPS, FISH_RANGE } from "./water-props.js";
import { FIRE, IVY, SQUIRREL_RANGE, TENT_DOOR_CENTRE } from "./forest-props.js";
import { HAZE_HALF, PALM_BOUNDS, TUMBLEWEED_RUN, VULTURE_ORBIT } from "./desert-props.js";
import { FLOCK_HALF } from "./flock-props.js";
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
import { BARREL_DEPTH, OAK_BARRELS } from "./barrel-props.js";
import { STATUE_DEPTH, STATUES } from "./statue-props.js";
import { DOORS, DOOR_DEPTH, NISSE_DOOR_HEART } from "./door-props.js";
import { CLOTHESLINE, WALL_LINE } from "./washing-props.js";
import { CYPRESSES, HANGING_FLOWERS, HANGING_FLOWERS_BOUNDS, PERGOLAS, PERGOLA_BOUNDS, WALL_TORCH } from "./garden-props.js";
import { BIRCH_TOP, DEER_RANGE } from "./woods-props.js";
import { BENT_TREE_BOUNDS, GOAT_RANGE, LEAFY_BENT_TREE_BOUNDS } from "./alpine-props.js";
import { RUBBLE_BOUNDS, WINCH_BOUNDS, WINCH_REACH } from "./mine-props.js";
import { CAGE_BOUNDS, CAGE_LIGHT, HOOK_LIGHT, TORN_TRACK, WINDING_TOWER_BOUNDS } from "./pit-props.js";
import { GOLD_REACH, SHAFT_REACH, shaftSpan } from "./cave-light-props.js";
import { BUNTING, CRAB_RANGE } from "./coast-props.js";
import { WINDOWS } from "./window-props.js";
import { FURNITURE } from "./furniture-props.js";
import { HARBOUR, HARBOUR_DEPTH, HOIST_BOUNDS, HOIST_HANG, HOIST_REACH } from "./harbour-props.js";
import { RAINBOW_BOUNDS } from "./rainbow-props.js";
import { SWAN_BOATS } from "./swan-props.js";
import { SHIP_LIGHTS, SHIP_PARTS, SHIPS } from "./ship-props.js";
import { CLOCKS } from "./clock-props.js";
import { FERRIS, GLOBE_LAMP, NIGHTLIFE, WALL_LAMP, metroLights } from "./nightlife-props.js";
import { LIGHTHOUSE_BEAM, LIGHTHOUSE_BOUNDS, LIGHTHOUSE_LAMP } from "./lighthouse-props.js";
import { FOUNTAIN, FOUNTAIN_BOUNDS } from "./square-props.js";
import { CLODS_BOUNDS } from "./earth-props.js";
import { GLAZED_LION_BOUNDS, PEACOCK_BOUNDS, SCREW_DEPTH, WATER_SCREW_BOUNDS } from "./palace-props.js";
import { CHARRED_TREE_BOUNDS, VENT, WHEEL_EYE } from "./volcano-props.js";

export const SCENERY_SHADOWS = {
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
  sheaves: { width: 26, alpha: 0.13, thickness: 3, lift: 14 },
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
  jars: { width: 26, alpha: 0.14, thickness: 3, lift: 10 },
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
  "cairn-bare": { width: 14, alpha: 0.13, thickness: 3, lift: 14 },
  "ski-lift": { width: 14, alpha: 0.14, thickness: 3, lift: 60 },
  "snow-pine-small": { width: 9, alpha: 0.15, thickness: 3, lift: 22 },
  "snow-rock": { width: 36, alpha: 0.15, thickness: 3, lift: 18 },
  "snow-crag": { width: 34, alpha: 0.15, thickness: 3, lift: 30 },
  rubble: { width: 56, alpha: 0.15, thickness: 3, lift: 18 },
  barrel: { width: 12, alpha: 0.15, thickness: 3, lift: 16 },
  "oak-barrel": { width: 12, alpha: 0.15, thickness: 3, lift: 16 },
  "oak-barrel-apples": { width: 12, alpha: 0.15, thickness: 3, lift: 16 },
  "oak-barrels": { width: 28, alpha: 0.15, thickness: 3, lift: 24 },
  barrels: { width: 46, alpha: 0.15, thickness: 3, lift: 20 },
  winch: { width: 34, alpha: 0.14, thickness: 3, lift: 40 },
  bollard: { width: 12, alpha: 0.15, thickness: 3, lift: 14 },
  chair: { width: 12, alpha: 0.13, thickness: 3, lift: 12 },
  table: { width: 30, alpha: 0.13, thickness: 3, lift: 12 },
  bed: { width: 38, alpha: 0.15, thickness: 3, lift: 10 },
  "wing-chair": { width: 20, alpha: 0.15, thickness: 3, lift: 16 },
  dresser: { width: 24, alpha: 0.15, thickness: 3, lift: 28 },
  "bornholm-clock": { width: 12, alpha: 0.15, thickness: 3, lift: 28 },
  "fish-rack": { width: 60, alpha: 0.12, thickness: 3, lift: 36 },
  anchor: { width: 48, alpha: 0.15, thickness: 3, lift: 20 },
  "statue-andersen": { width: 42, alpha: 0.15, thickness: 3, lift: 40 },
  "statue-lur-blowers": { width: 34, alpha: 0.15, thickness: 3, lift: 40 },
  lighthouse: { width: 48, alpha: 0.15, thickness: 3, lift: 40 },
  "globe-lamp": { width: 16, alpha: 0.15, thickness: 3, lift: 30 },
  "metro-train": { width: 130, alpha: 0.15, thickness: 3, lift: 40 },
  "metro-car": { width: 134, alpha: 0.15, thickness: 3, lift: 40 },
  "ferris-wheel": { width: 84, alpha: 0.12, thickness: 3, lift: 40 },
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
  "charred-tree": { width: 14, alpha: 0.15, thickness: 3, lift: 40 },
  agave: { width: 30, alpha: 0.15, thickness: 3, lift: 16 },
  "agave-bloom": { width: 30, alpha: 0.15, thickness: 3, lift: 20 },
  "prickly-pear": { width: 26, alpha: 0.15, thickness: 3, lift: 34 },
  "bent-tree": { width: 12, alpha: 0.14, thickness: 3, lift: 30 },
  "bent-tree-leafy": { width: 12, alpha: 0.15, thickness: 3, lift: 34 },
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
  bicycles: { width: 50, alpha: 0.12, thickness: 3, lift: 10 },
  fountain: { width: 60, alpha: 0.15, thickness: 3, lift: 16 },
  mill: { width: 36, alpha: 0.15, thickness: 3, lift: 40 },
  "lookout-tower": { width: 64, alpha: 0.13, thickness: 3, lift: 40 },
  farmhouse: { width: 100, alpha: 0.15, thickness: 3, lift: 40 },
  mailbox: { width: 8, alpha: 0.13, thickness: 3, lift: 20 },
  stall: { width: 34, alpha: 0.14, thickness: 3, lift: 20 },
};

// How far each prop's art reaches above its anchor, for culling.
export const PROP_RISE = {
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
  "cairn-bare": 42,
  "ski-lift": -CABLE_TOP + 4,
  "snow-pine": 192,
  "snow-pine-small": 94,
  "bent-tree": -BENT_TREE_BOUNDS[1] + 4,
  "bent-tree-leafy": -LEAFY_BENT_TREE_BOUNDS[1] + 4,
  winch: -WINCH_BOUNDS[1] + 4,
  heron: -BIRD_BOUNDS.heron[1] + 4,
  peacock: -PEACOCK_BOUNDS[1] + 4,
  "water-screw": -WATER_SCREW_BOUNDS[1] + 4,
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
  "charred-tree": -CHARRED_TREE_BOUNDS[1] + 4,
  "steam-vent": VENT.rise + 24,
  "wheel-eye": WHEEL_EYE.flames - WHEEL_EYE.hub,
  "agave-bloom": -AGAVE_BOUNDS["agave-bloom"][1] + 4,
  "prickly-pear": -PRICKLY_PEAR_BOUNDS[1] + 4,
  aerial: -AERIAL_BOUNDS[1] + 4,
  ...Object.fromEntries(Object.entries({ ...DOORS, ...OAK_BARRELS, ...HARBOUR, ...FURNITURE, ...STATUES }).map(([type, { bounds }]) => [type, -bounds[1] + 4])),
  "loft-hoist": -HOIST_BOUNDS[1] + 4,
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
  "lookout-tower": -LOOKOUT.ridge + 4,
  fountain: FOUNTAIN.jet - FOUNTAIN.rim + 12,
  lighthouse: -LIGHTHOUSE_BOUNDS[1] + 4,
  ...Object.fromEntries(Object.entries(NIGHTLIFE).map(([type, { bounds }]) => [type, -bounds[1] + 4])),
  rainbow: -RAINBOW_BOUNDS[1],
  ...Object.fromEntries(Object.entries({ ...WINDOWS, ...SWAN_BOATS, ...SHIP_PARTS, ...CLOCKS }).map(([type, { bounds }]) => [type, -bounds[1] + 4])),
};
// How far each prop's art hangs below its anchor, for culling.
export const PROP_HANG = {
  vines: 148,
  ivy: 4,
  roots: 28,
  moss: 32,
  "goblins-gold": GOLD_REACH,
  "floating-clods": CLODS_BOUNDS[3],
  graffiti: 38,
  "glazed-lion": GLAZED_LION_BOUNDS[3],
  "water-screw": SCREW_DEPTH,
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
  ...Object.fromEntries(Object.keys(DOORS).map((type) => [type, DOOR_DEPTH])),
  ...Object.fromEntries(Object.keys(OAK_BARRELS).map((type) => [type, BARREL_DEPTH])),
  ...Object.fromEntries(Object.keys(HARBOUR).map((type) => [type, HARBOUR_DEPTH])),
  ...Object.fromEntries(Object.keys(STATUES).map((type) => [type, STATUE_DEPTH])),
  "loft-hoist": HOIST_HANG,
  bulrushes: 40,
  "bulrushes-small": 20,
  "lyme-grass": 30,
  cow: 40,
  "cow-black": 40,
  "dead-tree": ROOT_DEPTH,
  "charred-tree": ROOT_DEPTH,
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
  fountain: FOUNTAIN_BOUNDS[3],
  lighthouse: LIGHTHOUSE_BOUNDS[3],
  ...Object.fromEntries(Object.entries(NIGHTLIFE).map(([type, { bounds }]) => [type, bounds[3]])),
  ...Object.fromEntries(Object.entries({ ...WINDOWS, ...SWAN_BOATS, ...SHIP_PARTS, ...CLOCKS }).map(([type, { bounds }]) => [type, bounds[3]])),
};
// How far each prop's art reaches either side of its anchor, for culling.
const PROP_REACH = {
  "swan-boat": 128,
  "swan-hull": 146,
  ...Object.fromEntries(Object.entries({ ...NEON_SIGNS, ...NIGHTLIFE, ...SHIPS, ...SHIP_PARTS }).map(([type, { bounds }]) => [type, Math.max(70, -bounds[0], bounds[2]) + 4])),
  ...Object.fromEntries(Object.keys(HANGING_FLOWERS).map((type) => [type, HANGING_FLOWERS_BOUNDS[2]])),
  "goblins-gold": GOLD_REACH,
  crane: 180,
  "lookout-tower": LOOKOUT_BOUNDS[2] + 4,
  scaffolding: 120,
  "scaffolding-timber": 96,
  trestle: 100,
  "trestle-heavy": 100,
  ...Object.fromEntries(Object.keys(PERGOLAS).map((type) => [type, PERGOLA_BOUNDS[2] + 4])),
  minecart: 150,
  "mine-track": RAIL_REACH + TORN_TRACK.reach + 4,
  "winding-tower": WINDING_TOWER_BOUNDS[2] + 4,
  "lift-cage": CAGE_BOUNDS[2] + 8,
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
  "bent-tree-leafy": LEAFY_BENT_TREE_BOUNDS[2] + 4,
  rubble: RUBBLE_BOUNDS[2] + 4,
  "gold-vein": 84,
  winch: WINCH_REACH,
  "loft-hoist": HOIST_REACH,
  "fish-rack": HARBOUR["fish-rack"].bounds[2] + 4,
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
  rainbow: RAINBOW_BOUNDS[2],
  "ski-lift": CABLE_HALF + 30,
  hut: 104,
  banner: 96,
  "course-tape": 76,
  fireplace: 84,
  smoke: 84,
  "steam-vent": VENT.drift + 30,
  "wheel-eye": WHEEL_EYE.flames,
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

// Reach either side for culling, and where to sample the darkness around the
// light. An `airborne` light hangs in the air, over whatever stands in it, and
// a `beam` reaches that far out to either side of its prop's own art.
export const PROP_GLOWS = {
  "swan-hull": { reach: 146, darkOnly: true },
  lamp: { reach: 70, head: [0, LAMP_HEAD.y], darkOnly: true },
  buoy: { reach: 60, head: [0, BUOY_LAMP], darkOnly: true },
  "buoy-green": { reach: 60, head: [0, BUOY_LAMP], darkOnly: true },
  crane: { reach: 180, head: CRANE_LIGHTS[0], darkOnly: true },
  lantern: { reach: 100 },
  "lantern-hook": { reach: 100, head: [HOOK_LIGHT.x, HOOK_LIGHT.y], wallMounted: true },
  "lift-cage": { reach: 100, head: [CAGE_LIGHT.x, CAGE_LIGHT.y], airborne: true },
  torch: { reach: 100, head: [TORCH_FLAME.x, TORCH_FLAME.y] },
  "wall-torch": { reach: 100, head: [0, WALL_TORCH.flame], wallMounted: true },
  fireplace: { reach: 100, head: [0, FIRE.y - 10] },
  "charred-tree": { reach: 60, head: [0, -40] },
  "wheel-eye": { reach: WHEEL_EYE.flames, head: [0, WHEEL_EYE.hub] },
  tent: { reach: 60, head: TENT_DOOR_CENTRE, darkOnly: true },
  "nisse-door": { reach: 30, head: [NISSE_DOOR_HEART.x, NISSE_DOOR_HEART.y] },
  mushrooms: { reach: 40 },
  "traffic-light": { reach: 40, head: TRAFFIC_LAMPS.yellow },
  "bus-stop": { reach: 100, head: POSTER_CENTRE, darkOnly: true },
  "hot-dog-cart": { reach: 80, head: HATCH_CENTRE, darkOnly: true },
  ...Object.fromEntries(Object.entries(NEON_SIGNS).map(([type, { bounds }]) => [type, { reach: Math.max(60, -bounds[0], bounds[2]), head: [0, 0], wallMounted: true, darkOnly: true }])),
  fireflies: { reach: FIREFLY_RANGE.x, darkOnly: true, airborne: true },
  "glow-worms": { reach: 40 },
  "goblins-gold": { reach: GOLD_REACH },
  "light-shaft": { reach: -shaftSpan(SHAFT_REACH)[0], airborne: true },
  "mine-lamp": { reach: 100 },
  hut: { reach: 60, head: HUT_WINDOW_CENTRE, darkOnly: true },
  lighthouse: { reach: LIGHTHOUSE_BEAM.length + LIGHTHOUSE_BEAM.step, head: [LIGHTHOUSE_LAMP.x, LIGHTHOUSE_LAMP.y], darkOnly: true, beam: LIGHTHOUSE_BEAM.length },
  farmhouse: { reach: 100, head: farmhouseWindowCentre(2), darkOnly: true },
  ...Object.fromEntries(Object.entries(SHIP_LIGHTS).map(([type, lights]) => {
    const { bounds: [left, , right] } = SHIPS[type] ?? SHIP_PARTS[type];
    return [type, { reach: Math.max(-left, right), head: lights[0], darkOnly: true }];
  })),
  "wall-lamp": { reach: 50, head: [0, WALL_LAMP.glass], wallMounted: true, darkOnly: true },
  "strip-light": { reach: 60 },
  "globe-lamp": { reach: 60, head: [GLOBE_LAMP.x, GLOBE_LAMP.y], darkOnly: true },
  "ferris-wheel": { reach: NIGHTLIFE["ferris-wheel"].bounds[2], head: [FERRIS.x, FERRIS.y], darkOnly: true },
  ...Object.fromEntries(["metro-train", "metro-car"].map((type) => [type, { reach: NIGHTLIFE[type].bounds[2], head: metroLights(type)[1], darkOnly: true }])),
  ...Object.fromEntries(Object.entries(WINDOWS).map(([type, { bounds, light }]) => [type, { reach: Math.max(bounds[2], 22), head: light, darkOnly: true }])),
  ...Object.fromEntries(Object.entries(CLOCKS).map(([type, { light, glow }]) => [type, { reach: glow, head: light, darkOnly: true }])),
  "wind-turbine": { reach: 20, head: [TURBINE.light.x, TURBINE.light.y], darkOnly: true },
  "camera-tower": { reach: 30, head: [CAMERA_TALLY.x, CAMERA_TALLY.y] },
  "halfway-flag": { reach: 30, head: [HALFWAY_BEACON.x, HALFWAY_BEACON.y] },
  watchtower: { reach: SEARCHLIGHT_BEAM.length + 20, head: [SEARCHLIGHT.x, SEARCHLIGHT.y], darkOnly: true, airborne: true },
};

export function indexProps(trail, canInteract) {
  const props = trail?.props ?? [];
  const layer = () => ({ all: [], wet: [], dry: [] });
  const buckets = {
    props: trail?.props,
    geometry: terrainGeometry(trail),
    footings: new Map(),
    // Which back props hide which glows, worked out when a trail first glows.
    glowStack: null,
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
    crumbling: [],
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
        // Even off-screen props need a reach test in every pass. A rotated
        // prop can reach as far as its longest side in any direction.
        const rotation = propRotation(prop);
        const reach = Math.max(
          PROP_REACH[prop.type] ?? 70,
          rotation ? Math.max(PROP_RISE[prop.type] ?? 90, PROP_HANG[prop.type] ?? 0) : 0,
        );
        const item = { prop, rotation, reach };
        drawn.all.push(item);
        (WATER_PROPS.has(prop.type) ? drawn.wet : drawn.dry).push(item);
      }
    }
  for (const prop of props) {
    if (SCENERY_SHADOWS[prop.type]) buckets.shadowed.push(prop);
    if (STARTLE[prop.type]) buckets.startled.push(prop);
    if (prop.type === "corgi") buckets.corgis.push(prop);
    if (prop.type === "beach-ball") buckets.balls.push(prop);
    if (prop.type === "vulture") buckets.vultures.push(prop);
    if (prop.type === "palm") buckets.palms.push(prop);
    if (prop.type === "falling-dirt") buckets.crumbling.push(prop);
    if (PASS_PROPS.has(prop.type)) buckets.passable.push(prop);
    if (PAINTED_PROPS.has(prop.type)) buckets.painted.push(prop);
    if (PROP_GLOWS[prop.type]) buckets.glowing.push(prop);
    if (canInteract(prop.type)) buckets.interactive.push(prop);
  }
  return buckets;
}

/**
 * The order the back props `items` are drawn in, and the ones that stand in
 * front of a glowing one, which their art would hide by day: a tree before a
 * lit window, or flowers on its sill. `boxOf` gives the box an item's art
 * keeps to, or null where it isn't drawn.
 */
export function stackGlows(items, boxOf) {
  const order = new Map(), covers = [], glows = [];
  for (const [index, item] of items.entries()) {
    order.set(item.prop, index);
    const box = boxOf(item);
    if (!box) continue;
    if (glows.some((glow) => glow.left < box.right && glow.right > box.left && glow.top < box.bottom && glow.bottom > box.top))
      covers.push({ item, order: index, ...box });
    const glow = PROP_GLOWS[item.prop.type];
    if (glow) glows.push({ ...box, left: box.left - (glow.beam ?? 0), right: box.right + (glow.beam ?? 0) });
  }
  return { order, covers };
}
