import {
  drawPalmTrunk,
  PALMS,
  drawCowSkull,
  WRECK_SINK,
  drawCarWreck,
  TOWER_BODY_BOTTOM,
  drawWaterTower,
  WINDMILL_BODY_BOTTOM,
  drawWindmillTower,
  palmFrondBounds,
  drawPalmFrond,
} from "./desert-props.js";
import { PLANT_SPRITES } from "./plant-props.js";
import { CHARRED_TREE_BOUNDS, drawCharredTree } from "./volcano-props.js";
import {
  drawCrates,
  drawSmallApple,
  drawLadder,
  drawWheelbarrow,
  SCARECROW_OX,
  SCARECROW_OY,
  SCARECROW_BODY_BOTTOM,
  drawScarecrow,
  drawBeehive,
  SHEAVES_BOUNDS,
  drawSheaves,
  TYRE,
  TYRE_SINK,
  drawTyre,
} from "./farm-props.js";
import {
  drawCone,
  drawBarrier,
  drawDumpster,
  LAMP_HEAD,
  LAMP_BODY_BOTTOM,
  drawLamp,
  CRANE_LIGHTS,
  CRANE_BODY_BOTTOM,
  drawCrane,
  GRAFFITI_BOUNDS,
  drawGraffiti,
  drawChristianiaBike,
  drawBench,
} from "./city-props.js";
import { GRAFFITI_PIECES } from "./graffiti-props.js";
import {
  chimneyBounds,
  drawChimney,
  ROOF_FAN_BOUNDS,
  drawRoofFan,
  AIR_CONDITIONER_BOUNDS,
  drawAirConditioner,
  CAFE_BOUNDS,
  drawCafeTable,
  VENT_PIPES_BOUNDS,
  drawVentPipes,
  AERIAL_BOUNDS,
  drawAerial,
  DISH_BOUNDS,
  drawDish,
  TRAFFIC_BOUNDS,
  drawTrafficLight,
  BUS_STOP_BOUNDS,
  drawBusStop,
} from "./street-props.js";
import {
  MOORING_BOUNDS,
  drawMooringPosts,
  FISHING_BOUNDS,
  drawFishingPart,
  UPTURNED_BOAT_BOUNDS,
  drawUpturnedBoat,
} from "./lake-props.js";
import {
  LOBSTER_POTS_BOUNDS,
  drawLobsterPots,
  BATHING_HUTS,
  BATHING_HUT_BOUNDS,
  drawBathingHut,
  PARASOLS,
  PARASOL_BOUNDS,
  drawParasol,
  BUOYS,
  BUOY_BOUNDS,
  drawBuoy,
} from "./beach-props.js";
import {
  DEAD_TREE_BOUNDS,
  drawDeadTree,
  PRICKLY_PEAR_BOUNDS,
  drawPricklyPear,
  SCRUBS,
  SCRUB_BOUNDS,
  drawScrub,
  AGAVE_BOUNDS,
  drawAgave,
  LIZARD_BOUNDS,
  drawLizard,
} from "./dry-props.js";
import { CACTUS_BOUNDS, drawCactus, SMALL_CACTUS_BOUNDS, drawSmallCactus } from "./cactus-props.js";
import { drawMinecart, TOOL_BOUNDS, drawTool } from "./cave-props.js";
import { DRIFTWOOD_BOUNDS, drawDriftwood, SHIPWRECK_BOUNDS, drawShipwreck } from "./coast-props.js";
import {
  FALLEN_LOG_BOUNDS,
  drawFallenLog,
  LOG_PILE_BOUNDS,
  drawLogPile,
  frondBounds,
  drawFrond,
  DEER_BOUNDS,
  drawDeer,
  drawDeerLegs,
  deerStance,
  deerPose,
  deerPhase,
  deerFlee,
} from "./woods-props.js";
import {
  SNOW_ROCK_BOUNDS,
  drawSnowRock,
  SNOW_CRAG_BOUNDS,
  drawSnowCrag,
  BENT_TREE_BOUNDS,
  drawBentTree,
  GOAT_BOUNDS,
  drawGoat,
  drawGoatLegs,
  goatStance,
  goatPose,
  goatPhase,
  goatFlee,
} from "./alpine-props.js";
import {
  BARREL_BOUNDS,
  drawBarrel,
  BARRELS_BOUNDS,
  drawBarrels,
  WINCH_BOUNDS,
  drawWinch,
  KIBBLE_BOUNDS,
  drawKibble,
  COLUMN_HEIGHT,
  COLUMN_HALF,
  drawRockColumn,
} from "./mine-props.js";
import { PYLON_TOP, PYLON_BODY_BOTTOM, drawPylon, HUT_BOUNDS, drawHut, drawBareCairn, drawCairn, drawSnowman } from "./mountain-props.js";
import {
  TYRE_WALL_BOUNDS,
  drawTyreWall,
  HAY_BALES_BOUNDS,
  drawHayBales,
  PIT_BOARD,
  PIT_BOARD_BOTTOM,
  drawPitBoard,
  drawPetrolCan,
  CAMERA_TOWER_BODY_BOTTOM,
  drawCameraTower,
  drawWarningTriangle,
  drawWarningBang,
  drawWarningSkull,
  drawArrowSign,
  TUTORIAL_BOUNDS,
  drawTutorialLean,
  drawTutorialFlip,
  drawTutorialRotate,
  drawTutorialRestart,
  drawTutorialLedge,
  drawTutorialGas,
  drawTutorialBrake,
  drawTutorialLight,
  drawTutorialLeanForward,
} from "./event-props.js";
import {
  TALLY_BOUNDS,
  drawTallyMarks,
  PRISON_FENCE_BOUNDS,
  drawPrisonFence,
  SEARCHLIGHT,
  WATCHTOWER_BODY_BOTTOM,
  drawWatchtower,
  drawCellBack,
  drawBallAndChain,
  drawTunnelMound,
  WANTED,
  drawWantedPoster,
} from "./prison-props.js";
import {
  WALL_TORCH_BOUNDS,
  drawWallTorch,
  PILLAR,
  PILLAR_SIDES,
  drawColumn,
  FLOWERS_HALF,
  HANGING_FLOWERS_BOUNDS,
  drawHangingFlowers,
  drawPergola,
  PERGOLA,
  PERGOLA_BOUNDS,
} from "./garden-props.js";
import { HOT_DOG_CART_BOUNDS, drawHotDogCartLights, drawHotDogCart } from "./hot-dog-props.js";
import { NEON_SIGNS, drawNeonSign, drawNeonTubes, drawNeonHalo } from "./neon-props.js";
import { DOORS } from "./door-props.js";
import { OAK_BARRELS } from "./barrel-props.js";
import { STATUES } from "./statue-props.js";
import { POTS } from "./pot-props.js";
import { WINDOWS } from "./window-props.js";
import { FURNITURE } from "./furniture-props.js";
import { drawHoist, drawHoistLoad, drawTimberRailing, HARBOUR, HOIST_BOUNDS, HOIST_LOAD_BOUNDS, TIMBER_RAILING_BOUNDS } from "./harbour-props.js";
import { drawRainbow, RAINBOW_BOUNDS } from "./rainbow-props.js";
import { SWAN_BOATS } from "./swan-props.js";
import { SHIP_PARTS, SHIP_PENNANT, SHIPS } from "./ship-props.js";
import { CLOCKS } from "./clock-props.js";
import { drawLighthouse, LIGHTHOUSE_BOUNDS } from "./lighthouse-props.js";
import { FERRIS_CABIN, NIGHTLIFE } from "./nightlife-props.js";
import { BICYCLES_BOUNDS, drawBicycles, drawFountain, drawRailing, FOUNTAIN_BOUNDS, RAILING_BOUNDS } from "./square-props.js";
import { TORCH_FLAME, TORCH_BODY_BOTTOM, drawTorchStand, drawSkeletonBody } from "./dungeon-props.js";
import { TENT, drawTent, drawFireplace } from "./forest-props.js";
import {
  MILL,
  drawMillTower,
  FARMHOUSE_BOUNDS,
  drawFarmhouse,
  STALL_BOUNDS,
  drawStall,
  TURBINE_BOUNDS,
  drawTurbineTower,
  WATER_WHEEL_BOUNDS,
  drawWaterWheel,
  LOOKOUT_BOUNDS,
  drawLookoutTower,
} from "./countryside-props.js";
import { CAGE_BOUNDS, HEADGEAR_BOUNDS, WINDING_TOWER_BOUNDS, drawHeadgear, drawLiftCage, drawWindingTower } from "./pit-props.js";
import { PEACOCK_BOUNDS, WATER_SCREW_BOUNDS, drawPeacock, drawWaterScrew } from "./palace-props.js";
import { createCanvas, ART_PIXEL, createDrawingTools } from "./drawing-tools.js";
import {
  BIRD_BOUNDS,
  drawGull,
  gullPose,
  drawPigeon,
  drawCrow,
  crowPose,
  drawHeron,
  heronPose,
  heronFlight,
} from "./bird-props.js";
import { birdFlight, washingExtent } from "./prop-placement.js";
import { FARM_BOUNDS, drawCow, drawSheep, drawLamb } from "./farm-animal-props.js";
import { AMBER_SHARD_BOUNDS, drawAmberShard, GOLD_REACH, drawGoblinsGold } from "./cave-light-props.js";
import {
  scaffoldLifts,
  SCAFFOLDS,
  scaffoldTop,
  drawScaffolding,
  drawScaffoldingTimber,
  TRESTLE_BAY,
  drawTrestle,
  drawHeavyTrestle,
  POSTS,
  POST_ALONE,
  drawPost,
} from "./scaffold-props.js";
import { washingLean, drawClothesline, drawWallLine } from "./washing-props.js";
import { MEADOW_BOUNDS, drawMeadowPlant, MEADOW_HALF } from "./meadow-props.js";

/** Sprites for several `types` of prop drawn by one function, `draw(tools, type, variant)`. */
const spritesFor = (types, boundsOf, draw) =>
  Object.fromEntries(types.map((type) => [type, { bounds: boundsOf(type), draw: (tools, variant = 0) => draw(tools, type, variant) }]));

/** The canopy sprite of a palm's trunk (an entry in PALMS), from the heart of its crown down. */
function palmTrunkSprite(palm) {
  return {
    bounds: [-palm.foot - 4, palm.crown.y - 4, palm.crown.x + palm.neck + 6, palm.bodyBottom],
    draw: (tools) => drawPalmTrunk(tools, palm),
  };
}

// Local bounds [left, top, right, bottom] of each canopy sprite, in world units.
const CANOPY_SPRITES = {
  ...PLANT_SPRITES,
  // Its variant is its shape (see cactusKind).
  cactus: { bounds: CACTUS_BOUNDS, draw: drawCactus },
  "cactus-small": { bounds: SMALL_CACTUS_BOUNDS, draw: drawSmallCactus },
  // The trunks; the fronds bend on their own (see palmFrondSprite).
  palm: palmTrunkSprite(PALMS.palm),
  "palm-small": palmTrunkSprite(PALMS["palm-small"]),
  crates: { bounds: [-50, -72, 50, 0], draw: drawCrates },
  apple: { bounds: [-4, -10, 4, 0], draw: drawSmallApple },
  ladder: { bounds: [-28, -100, 26, 0], draw: drawLadder },
  wheelbarrow: { bounds: [-34, -34, 30, 0], draw: drawWheelbarrow },
  scarecrow: {
    bounds: [SCARECROW_OX, SCARECROW_OY, -SCARECROW_OX, SCARECROW_BODY_BOTTOM],
    draw: drawScarecrow,
  },
  sheaves: { bounds: SHEAVES_BOUNDS, draw: drawSheaves },
  beehive: { bounds: [-28, -72, 28, 0], draw: drawBeehive },
  tyre: { bounds: [-34, TYRE.centre - TYRE.lug - 2, 34, TYRE_SINK], draw: drawTyre },
  cone: { bounds: [-10, -24, 10, 0], draw: drawCone },
  barrier: { bounds: [-40, -38, 40, 0], draw: drawBarrier },
  dumpster: { bounds: [-40, -72, 40, 0], draw: drawDumpster },
  lamp: { bounds: [-6, LAMP_HEAD.y - 14, 34, LAMP_BODY_BOTTOM], draw: drawLamp },
  crane: { bounds: [-72, CRANE_LIGHTS[0][1] - 4, 174, CRANE_BODY_BOTTOM], draw: drawCrane },
  graffiti: { bounds: GRAFFITI_BOUNDS, draw: drawGraffiti },
  ...GRAFFITI_PIECES,
  ...DOORS,
  ...OAK_BARRELS,
  ...HARBOUR,
  ...FURNITURE,
  ...STATUES,
  lighthouse: { bounds: LIGHTHOUSE_BOUNDS, draw: drawLighthouse },
  ...NIGHTLIFE,
  // Its variant is the colour of the cabin.
  "ferris-cabin": FERRIS_CABIN,
  rainbow: { bounds: RAINBOW_BOUNDS, draw: drawRainbow },
  chimney: { bounds: chimneyBounds("chimney"), draw: (tools) => drawChimney(tools, "chimney") },
  "chimney-small": { bounds: chimneyBounds("chimney-small"), draw: (tools) => drawChimney(tools, "chimney-small") },
  // The roof fan and the air conditioner have a variant for each frame of
  // their turn, the café table one for each of its parasol's flutter, from 1.
  "roof-fan": { bounds: ROOF_FAN_BOUNDS, draw: drawRoofFan },
  "air-conditioner": { bounds: AIR_CONDITIONER_BOUNDS, draw: drawAirConditioner },
  "cafe-table": { bounds: CAFE_BOUNDS, draw: (tools, variant) => drawCafeTable(tools, variant ? variant - 1 : null) },
  "vent-pipes": { bounds: VENT_PIPES_BOUNDS, draw: drawVentPipes },
  aerial: { bounds: AERIAL_BOUNDS, draw: drawAerial },
  "satellite-dish": { bounds: DISH_BOUNDS, draw: drawDish },
  "traffic-light": { bounds: TRAFFIC_BOUNDS, draw: drawTrafficLight },
  "bus-stop": { bounds: BUS_STOP_BOUNDS, draw: drawBusStop },
  "mooring-posts": { bounds: MOORING_BOUNDS, draw: drawMooringPosts },
  "fishing-rod": { bounds: FISHING_BOUNDS.rod, draw: (tools) => drawFishingPart(tools, "rod") },
  "fishing-stool": { bounds: FISHING_BOUNDS.stool, draw: (tools) => drawFishingPart(tools, "stool") },
  "fishing-bucket": { bounds: FISHING_BOUNDS.bucket, draw: (tools) => drawFishingPart(tools, "bucket") },
  "upturned-boat": { bounds: UPTURNED_BOAT_BOUNDS, draw: drawUpturnedBoat },
  "lobster-pots": { bounds: LOBSTER_POTS_BOUNDS, draw: drawLobsterPots },
  "dead-tree": { bounds: DEAD_TREE_BOUNDS, draw: drawDeadTree },
  "charred-tree": { bounds: CHARRED_TREE_BOUNDS, draw: drawCharredTree },
  "prickly-pear": { bounds: PRICKLY_PEAR_BOUNDS, draw: drawPricklyPear },
  ...spritesFor(Object.keys(BATHING_HUTS), () => BATHING_HUT_BOUNDS, drawBathingHut),
  // A parasol has a variant for each frame of its hem's flutter, from 1, and a
  // buoy one for each step it leans.
  ...spritesFor(Object.keys(PARASOLS), () => PARASOL_BOUNDS, (tools, type, variant) => drawParasol(tools, type, variant ? variant - 1 : null)),
  ...spritesFor(Object.keys(BUOYS), () => BUOY_BOUNDS, drawBuoy),
  ...spritesFor(SCRUBS, () => SCRUB_BOUNDS, drawScrub),
  ...spritesFor(Object.keys(AGAVE_BOUNDS), (type) => AGAVE_BOUNDS[type], drawAgave),
  minecart: { bounds: [-26, -38, 26, 0], draw: drawMinecart },
  pickaxe: { bounds: TOOL_BOUNDS.pickaxe, draw: (tools) => drawTool(tools, "pickaxe") },
  shovel: { bounds: TOOL_BOUNDS.shovel, draw: (tools) => drawTool(tools, "shovel") },
  bucket: { bounds: TOOL_BOUNDS.bucket, draw: (tools) => drawTool(tools, "bucket") },
  skull: { bounds: [-22, -26, 22, 0], draw: drawCowSkull },
  "car-wreck": { bounds: [-70, -44, 70, WRECK_SINK], draw: drawCarWreck },
  driftwood: { bounds: DRIFTWOOD_BOUNDS, draw: drawDriftwood },
  "fallen-log": { bounds: FALLEN_LOG_BOUNDS, draw: drawFallenLog },
  "log-pile": { bounds: LOG_PILE_BOUNDS, draw: drawLogPile },
  "snow-rock": { bounds: SNOW_ROCK_BOUNDS, draw: drawSnowRock },
  "snow-crag": { bounds: SNOW_CRAG_BOUNDS, draw: drawSnowCrag },
  barrel: { bounds: BARREL_BOUNDS, draw: drawBarrel },
  barrels: { bounds: BARRELS_BOUNDS, draw: drawBarrels },
  winch: { bounds: WINCH_BOUNDS, draw: drawWinch },
  "lift-cage": { bounds: CAGE_BOUNDS, draw: drawLiftCage },
  "winding-tower": { bounds: WINDING_TOWER_BOUNDS, draw: drawWindingTower },
  headgear: { bounds: HEADGEAR_BOUNDS, draw: drawHeadgear },
  kibble: { bounds: KIBBLE_BOUNDS, draw: drawKibble },
  "bent-tree": { bounds: BENT_TREE_BOUNDS, draw: drawBentTree },
  shipwreck: { bounds: SHIPWRECK_BOUNDS, draw: drawShipwreck },
  "water-tower": { bounds: [-38, -178, 40, TOWER_BODY_BOTTOM], draw: drawWaterTower },
  windmill: { bounds: [-62, -172, 24, WINDMILL_BODY_BOTTOM], draw: drawWindmillTower },
  "ski-lift": { bounds: [-28, PYLON_TOP, 28, PYLON_BODY_BOTTOM], draw: drawPylon },
  hut: { bounds: HUT_BOUNDS, draw: drawHut },
  cairn: { bounds: [-16, -44, 16, 0], draw: drawCairn },
  "cairn-bare": { bounds: [-16, -40, 16, 0], draw: drawBareCairn },
  snowman: { bounds: [-28, -78, 28, 0], draw: drawSnowman },
  "tyre-wall": { bounds: TYRE_WALL_BOUNDS, draw: drawTyreWall },
  "hay-bales": { bounds: HAY_BALES_BOUNDS, draw: drawHayBales },
  "pit-board": { bounds: [PIT_BOARD.left, PIT_BOARD.top, PIT_BOARD.left + PIT_BOARD.width, PIT_BOARD_BOTTOM + 4], draw: drawPitBoard },
  "petrol-can": { bounds: [-12, -36, 12, 0], draw: drawPetrolCan },
  "camera-tower": { bounds: [-30, -152, 30, CAMERA_TOWER_BODY_BOTTOM], draw: drawCameraTower },
  "warning-triangle": { bounds: [-18, -58, 18, -22], draw: drawWarningTriangle },
  "warning-bang": { bounds: [-16, -56, 16, -24], draw: drawWarningBang },
  "warning-skull": { bounds: [-16, -56, 16, -24], draw: drawWarningSkull },
  "arrow-sign": { bounds: [-24, -48, 24, -24], draw: drawArrowSign },
  "tutorial-lean": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialLean },
  "tutorial-flip": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialFlip },
  "tutorial-rotate": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialRotate },
  "tutorial-restart": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialRestart },
  "tutorial-ledge": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialLedge },
  "tutorial-gas": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialGas },
  "tutorial-brake": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialBrake },
  "tutorial-light": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialLight },
  "tutorial-lean-forward": { bounds: TUTORIAL_BOUNDS, draw: drawTutorialLeanForward },
  "tally-marks": { bounds: TALLY_BOUNDS, draw: drawTallyMarks },
  "prison-fence": { bounds: PRISON_FENCE_BOUNDS, draw: drawPrisonFence },
  watchtower: { bounds: [-36, SEARCHLIGHT.y + 4, 36, WATCHTOWER_BODY_BOTTOM], draw: drawWatchtower },
  "jail-cell": { bounds: [-42, -86, 42, 0], draw: drawCellBack },
  "ball-and-chain": { bounds: [-22, -14, 20, 0], draw: drawBallAndChain },
  "escape-tunnel": { bounds: [-28, -26, 28, 0], draw: drawTunnelMound },
  "wall-torch": { bounds: WALL_TORCH_BOUNDS, draw: drawWallTorch },
  // Its variant is its lights: 0 the cart with them off, 1 only what is lit.
  "hot-dog-cart": { bounds: HOT_DOG_CART_BOUNDS, draw: (tools, lit) => (lit ? drawHotDogCartLights : drawHotDogCart)(tools) },
  // A sign's is which part: 0 the sign switched off, 1 its lit tubes, 2 the glow round them.
  ...Object.fromEntries(Object.entries(NEON_SIGNS).map(([type, { bounds }]) => [type, { bounds, draw: (tools, part) => [drawNeonSign, drawNeonTubes, drawNeonHalo][part](tools, type) }])),
  ...POTS,
  ...WINDOWS,
  ...SWAN_BOATS,
  // A ship's variant is its view (see SHIP_VIEW), and a pennant's the frame of its flutter.
  ...SHIPS,
  ...SHIP_PARTS,
  "ship-pennant": SHIP_PENNANT,
  ...CLOCKS,
  railing: { bounds: RAILING_BOUNDS, draw: drawRailing },
  "timber-railing": { bounds: TIMBER_RAILING_BOUNDS, draw: drawTimberRailing },
  "loft-hoist": { bounds: HOIST_BOUNDS, draw: drawHoist },
  "hoist-load": { bounds: HOIST_LOAD_BOUNDS, draw: drawHoistLoad },
  // Its variant is how the bicycles stand.
  bicycles: { bounds: BICYCLES_BOUNDS, draw: drawBicycles },
  fountain: { bounds: FOUNTAIN_BOUNDS, draw: drawFountain },
  torch: { bounds: [-12, TORCH_FLAME.y - 2, 12, TORCH_BODY_BOTTOM], draw: drawTorchStand },
  skeleton: { bounds: [-22, -26, 30, 0], draw: drawSkeletonBody },
  tent: { bounds: [-TENT.half - 4, TENT.apex - 6, TENT.half + 4, 0], draw: drawTent },
  "christiania-bike": { bounds: [-34, -44, 42, 0], draw: drawChristianiaBike },
  bench: { bounds: [-38, -44, 38, 0], draw: drawBench },
  fireplace: { bounds: [-22, -12, 22, 0], draw: drawFireplace },
  mill: { bounds: [-48, -174, 48, MILL.bodyBottom], draw: drawMillTower },
  // Its variant is the wash: 0 limewashed white, 1 yellow ochre.
  farmhouse: { bounds: FARMHOUSE_BOUNDS, draw: drawFarmhouse },
  stall: { bounds: STALL_BOUNDS, draw: drawStall },
  "wind-turbine": { bounds: TURBINE_BOUNDS, draw: drawTurbineTower },
  // Its variant is which frame of its turn it is in.
  "water-wheel": { bounds: WATER_WHEEL_BOUNDS, draw: drawWaterWheel },
  "water-screw": { bounds: WATER_SCREW_BOUNDS, draw: drawWaterScrew },
  "lookout-tower": { bounds: LOOKOUT_BOUNDS, draw: drawLookoutTower },
  "wanted-poster": { bounds: [WANTED.left, WANTED.top, WANTED.left + WANTED.width, WANTED.top + WANTED.height], draw: drawWantedPoster },
};
const canopySprites = new Map();

/**
 * Art drawn once into a sprite on the art grid: `draw(tools)` paints it in
 * local units within `[left, top, right, bottom]`.
 */
function paintSprite([left, top, right, bottom], draw) {
  const canvas = createCanvas(
    (right - left) / ART_PIXEL,
    (bottom - top) / ART_PIXEL,
  );
  const context = canvas.getContext("2d");
  context.setTransform(
    1 / ART_PIXEL,
    0,
    0,
    1 / ART_PIXEL,
    -left / ART_PIXEL,
    -top / ART_PIXEL,
  );
  draw(createDrawingTools(context));
  return {
    canvas,
    left,
    top,
    width: right - left,
    height: bottom - top,
  };
}

/**
 * A canopy's cached sprite; `variant` is how far a crown that bends is bent, or
 * which frame of its turn a fan is in, or whether a window is lit, and `kind` which shape of crown it is
 * (see crownKind).
 */
export function canopySprite(type, variant = 0, kind = 0) {
  const key = `${type}:${variant}:${kind}`;
  if (canopySprites.has(key)) return canopySprites.get(key);
  const { bounds, draw } = CANOPY_SPRITES[type];
  const sprite = paintSprite(bounds, (tools) => draw(tools, variant, kind));
  canopySprites.set(key, sprite);
  return sprite;
}

const palmFrondSprites = new Map();

/**
 * The cached sprite of frond `index` of a palm of prop `type`, pushed `sway`
 * at its tip (see palmFrondSway): each frond moves on its own, so each is
 * cached apart, one for each art pixel of push it has been drawn at.
 */
export function palmFrondSprite(type, index, sway) {
  const key = `${type}:${index}:${sway}`;
  if (palmFrondSprites.has(key)) return palmFrondSprites.get(key);
  const palm = PALMS[type];
  const sprite = paintSprite(palmFrondBounds(palm, index, sway), (tools) => drawPalmFrond(tools, palm, index, sway));
  palmFrondSprites.set(key, sprite);
  return sprite;
}

const frondSprites = new Map();

/**
 * The cached sprite of frond `index` of a fern of `size`, bent over by `lean`
 * (snapped by frondLean): like a palm's, each frond moves on its own.
 */
export function frondSprite(index, size, lean) {
  const key = `${index}:${size}:${lean}`;
  if (frondSprites.has(key)) return frondSprites.get(key);
  const sprite = paintSprite(frondBounds(index, size, lean), (tools) => drawFrond(tools, index, size, lean));
  frondSprites.set(key, sprite);
  return sprite;
}

// The deer and the goat: standing, their legs are drawn live, down to the
// ground. See woods-props.js and alpine-props.js.
export const HOOFED_PROPS = {
  deer: { bounds: DEER_BOUNDS, draw: drawDeer, legs: drawDeerLegs, stance: deerStance, pose: deerPose, phase: deerPhase, flee: deerFlee },
  goat: { bounds: GOAT_BOUNDS, draw: drawGoat, legs: drawGoatLegs, stance: goatStance, pose: goatPose, phase: goatPhase, flee: goatFlee },
};

// The birds that stand about and fly off: what each does on the ground, and
// the way it flies (see bird-props.js).
export const BIRDS = {
  gull: { bounds: BIRD_BOUNDS.gull, draw: drawGull, pose: gullPose, flight: birdFlight },
  pigeon: { bounds: BIRD_BOUNDS.pigeon, draw: drawPigeon, pose: null, flight: birdFlight },
  crow: { bounds: BIRD_BOUNDS.crow, draw: drawCrow, pose: crowPose, flight: birdFlight },
  heron: { bounds: BIRD_BOUNDS.heron, draw: drawHeron, pose: heronPose, flight: heronFlight },
};

// The animals drawn from a sprite for each pose.
const POSED_PROPS = {
  ...HOOFED_PROPS,
  ...BIRDS,
  cow: { bounds: FARM_BOUNDS.cow, draw: (tools, pose) => drawCow(tools, "cow", pose) },
  "cow-black": { bounds: FARM_BOUNDS["cow-black"], draw: (tools, pose) => drawCow(tools, "cow-black", pose) },
  sheep: { bounds: FARM_BOUNDS.sheep, draw: drawSheep },
  lamb: { bounds: FARM_BOUNDS.lamb, draw: drawLamb },
  lizard: { bounds: LIZARD_BOUNDS, draw: drawLizard },
  peacock: { bounds: PEACOCK_BOUNDS, draw: drawPeacock },
};
const posedSprites = new Map();

/** The cached sprite of one of POSED_PROPS in `pose`. */
export function posedSprite(type, pose) {
  const key = `${type}:${pose}`;
  const { bounds, draw } = POSED_PROPS[type];
  if (!posedSprites.has(key)) posedSprites.set(key, paintSprite(bounds, (tools) => draw(tools, pose)));
  return posedSprites.get(key);
}

const rockSprites = new Map();

/** Cached art made of the rock it stands on, one sprite for each `key` in each set of `colors`. */
export function rockSprite(key, colors, bounds, draw) {
  const id = `${key}:${colors.base}`;
  if (!rockSprites.has(id)) rockSprites.set(id, paintSprite(bounds, (tools) => draw(tools, colors)));
  return rockSprites.get(id);
}

const amberSprites = new Map();

/** The cached sprite of one shard of a cluster of amber crystals. */
export function amberSprite(kind, index) {
  const key = `${kind}:${index}`;
  if (!amberSprites.has(key)) amberSprites.set(key, paintSprite(AMBER_SHARD_BOUNDS, (tools) => drawAmberShard(tools, kind, index)));
  return amberSprites.get(key);
}

const fittedSprites = new WeakMap();
// Kinds of prop can share a fit, as they do out in the open in the editor's prop picker.
function fittedSprite(type, fit, paint) {
  if (!fittedSprites.has(fit)) fittedSprites.set(fit, new Map());
  const sprites = fittedSprites.get(fit);
  if (!sprites.has(type)) sprites.set(type, paint());
  return sprites.get(type);
}

const unfittedScaffolds = new Map();
/** A scaffold's fit out in the open, for drawing it with nothing around it. */
export function unfittedScaffold(type) {
  if (!unfittedScaffolds.has(type)) unfittedScaffolds.set(type, { lifts: scaffoldLifts(type, [], null) });
  return unfittedScaffolds.get(type);
}
// A trestle bay with nothing around it, under a gentle ramp.
export const UNFITTED_TRESTLE = { posts: [{ floor: 0, roof: -112 }, { floor: 0, roof: -156 }] };

// A post with nothing to hold up, and a pergola on level ground.
export const UNFITTED_POST = { floor: 0, roof: -POST_ALONE };
export const UNFITTED_PERGOLA = { grounds: PERGOLA.posts.map(() => 0) };

/** A scaffold's sprite, from its lifts in its `fit` (see propWallFit) down to the ground, cached for as long as they stay put. */
export function scaffoldSprite(type, fit, groundOffset, seed) {
  return fittedSprite(type, fit, () => {
    const { posts } = SCAFFOLDS[type];
    const evenly = (value) => Math.ceil(value / ART_PIXEL) * ART_PIXEL;
    const bottom = evenly(Math.max(0, ...posts.map((x) => groundOffset(x + 2)))) + 4;
    const bounds = [posts[0] - 28, scaffoldTop(type, fit.lifts) - 16, posts.at(-1) + 28, bottom];
    const draw = type === "scaffolding" ? drawScaffolding : drawScaffoldingTimber;
    return paintSprite(bounds, (tools) => draw(tools, fit.lifts, groundOffset, seed));
  });
}

/** A trestle's sprite, between the floors and roofs in its `fit`, cached for as long as they stay put. */
export function trestleSprite(type, fit) {
  return fittedSprite(type, fit, () => {
    const posts = fit.posts.filter(Boolean);
    const evenly = (value) => Math.ceil(value / ART_PIXEL) * ART_PIXEL;
    const top = -evenly(Math.max(0, ...posts.map((post) => -(post.roof ?? 0)))) - 8;
    const bottom = evenly(Math.max(0, ...posts.map((post) => post.floor))) + 8;
    const draw = type === "trestle-heavy" ? drawHeavyTrestle : drawTrestle;
    return paintSprite([-12, top, TRESTLE_BAY + 12, bottom], (tools) => draw(tools, fit.posts));
  });
}

/** A post's sprite, between the floor and the roof in its `fit`, cached for as long as they stay put. */
export function postSprite(type, fit) {
  return fittedSprite(type, fit, () => {
    const evenly = (value) => Math.ceil(value / ART_PIXEL) * ART_PIXEL;
    const bounds = [-POSTS[type], -evenly(Math.max(-fit.roof, 48 - fit.floor)) - 2, POSTS[type], evenly(fit.floor) + 2];
    return paintSprite(bounds, (tools) => drawPost(tools, type, fit));
  });
}

/** A pergola's sprite, its posts down to the grounds in its `fit`, cached for as long as they stay put. */
export function pergolaSprite(type, fit, seed) {
  return fittedSprite(type, fit, () => {
    const bottom = Math.ceil(Math.max(0, ...fit.grounds) / ART_PIXEL) * ART_PIXEL + 2;
    const [left, top, right] = PERGOLA_BOUNDS;
    return paintSprite([left, top, right, bottom], (tools) => drawPergola(tools, type, fit.grounds, seed));
  });
}

const columnSprites = new WeakMap();

/** A rock column's sprite, from the roof in its `fit` (see propWallFit) down to the ground, cached for as long as they stay put. */
export function columnSprite(fit, groundOffset, phase) {
  if (columnSprites.has(fit)) return columnSprites.get(fit);
  const found = fit.roofs.filter((roof) => roof !== null);
  const level = found.length ? found.reduce((sum, roof) => sum + roof, 0) / found.length : -COLUMN_HEIGHT;
  // At least a stub, however low the roof.
  const roof = (x) => Math.min(-24, fit.roofs[Math.max(0, Math.min(fit.roofs.length - 1, Math.floor((x + COLUMN_HALF) / 2)))] ?? level);
  const xs = fit.roofs.map((_, i) => i * 2 - COLUMN_HALF + 1);
  const evenly = (value) => Math.ceil(value / ART_PIXEL) * ART_PIXEL;
  const top = -evenly(Math.max(...xs.map((x) => -roof(x)))) - 8;
  const bottom = evenly(Math.max(...xs.map(groundOffset))) + 8;
  const sprite = paintSprite([-COLUMN_HALF, top, COLUMN_HALF, bottom], (tools) => drawRockColumn(tools, fit.colors, roof, groundOffset, phase));
  columnSprites.set(fit, sprite);
  return sprite;
}

/** A sandstone column's sprite, from the roof in its `fit` (see propWallFit) down to the ground, cached for as long as they stay put. */
export function pillarSprite(fit, groundOffset, x) {
  if (columnSprites.has(fit)) return columnSprites.get(fit);
  const found = fit.roofs.filter((roof) => roof !== null);
  const top = Math.min(-PILLAR.least, found.length ? Math.round(Math.max(...found) / ART_PIXEL) * ART_PIXEL : -PILLAR.alone);
  const roofAt = (local) => fit.roofs[Math.floor((local - PILLAR_SIDES[0]) / ART_PIXEL)] ?? top;
  const grounds = fit.roofs.map((_, i) => groundOffset(PILLAR_SIDES[0] + i * ART_PIXEL + 1));
  const evenly = (value) => Math.ceil(value / ART_PIXEL) * ART_PIXEL;
  const bounds = [PILLAR_SIDES[0], -evenly(-Math.min(top, ...found)) - 4, PILLAR_SIDES[1], Math.max(0, evenly(Math.max(...grounds))) + 4];
  const sprite = paintSprite(bounds, (tools) => drawColumn(tools, top, roofAt, groundOffset, x));
  columnSprites.set(fit, sprite);
  return sprite;
}

const washingSprites = new WeakMap();

/** A clothesline in its `fit`, in `frame` of its blowing about (null while it hangs still): one sprite kept for each, for as long as it hangs there. */
export function washingSprite(type, fit, x, frame, wind, downwind) {
  if (!washingSprites.has(fit)) washingSprites.set(fit, new Map());
  const sprites = washingSprites.get(fit);
  const lean = frame === null ? 0 : washingLean(wind, downwind);
  const key = frame === null ? "still" : `${frame}:${wind}:${lean}`;
  if (!sprites.has(key))
    sprites.set(key, paintSprite(washingExtent(type, fit), (tools) =>
      type === "clothesline"
        ? drawClothesline(tools, fit.grounds, x, frame, wind, lean)
        : drawWallLine(tools, fit.left, fit.right, x, frame, wind, lean)));
  return sprites.get(key);
}

const meadowSprites = new WeakMap();

/** Heather or alpine flowers on the ground in their `fit`, cached for as long as it stays put. */
export function meadowSprite(type, fit, x) {
  if (!meadowSprites.has(fit))
    meadowSprites.set(fit, paintSprite(MEADOW_BOUNDS, (tools) =>
      drawMeadowPlant(tools, type, x, (local) => fit.grounds[Math.round((local + MEADOW_HALF) / ART_PIXEL)])));
  return meadowSprites.get(fit);
}

const flowerSprites = new WeakMap();

/**
 * The sprite of hanging flowers along the edge in their `fit` (see
 * propWallFit) with the tips of their strands blown `sway` art pixels, one
 * cached for each for as long as the edge stays put.
 */
export function flowersSprite(type, fit, x, sway) {
  if (!flowerSprites.has(fit)) flowerSprites.set(fit, new Map());
  const sprites = flowerSprites.get(fit);
  if (!sprites.has(sway)) {
    const at = (values) => (local) => values[Math.round((local + FLOWERS_HALF + 4) / ART_PIXEL)] ?? null;
    const edgeAt = at(fit.edges), roomAt = at(fit.rooms);
    sprites.set(sway, paintSprite(HANGING_FLOWERS_BOUNDS, (tools) => drawHangingFlowers(tools, type, x, edgeAt, (local) => roomAt(local) ?? 0, sway)));
  }
  return sprites.get(sway);
}

const goldSprites = new WeakMap();

/** Goblin's gold along the surface in its `fit` (see propWallFit), cached for as long as it stays put. */
export function goldSprite(fit, seed) {
  if (goldSprites.has(fit)) return goldSprites.get(fit);
  const sprite = paintSprite([-GOLD_REACH, -GOLD_REACH, GOLD_REACH, GOLD_REACH], (tools) => drawGoblinsGold(tools, fit.surface, seed));
  goldSprites.set(fit, sprite);
  return sprite;
}
