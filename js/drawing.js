import { terrainGeometry, terrainSurfacesAt } from "./terrain.js";
import {
  ART_PIXEL,
  createCanvas,
  createDrawingTools,
  quantizeToPalette,
  mixHex,
  parseColor,
  prepareLayer,
} from "./drawing-tools.js";
import { resolveWeather, windSign } from "./weather.js";
import {
  BIRCH_BOUNDS,
  TOADSTOOLS_BOUNDS,
  DEER_BOUNDS,
  FALLEN_LOG_BOUNDS,
  LOG_PILE_BOUNDS,
  drawBirchFoot,
  fernSize,
  FERN_FRONDS,
  frondLean,
  FERN_STIFFNESS,
  drawToadstools,
  toadstoolKind,
} from "./woods-props.js";
import {
  CYPRESSES,
  cypressBounds,
  HANGING_FLOWERS,
  HANGING_FLOWERS_BOUNDS,
  PILLAR_SIDES,
  PILLAR,
  ROSETTE_BOUNDS,
  WALL_TORCH,
  WALL_TORCH_BOUNDS,
  drawCypressFoot,
  FLOWERS_HANG,
  FLOWERS_SWAY_MAX,
} from "./garden-props.js";
import {
  PALM_BOUNDS,
  TUMBLEWEED_RUN,
  TUMBLEWEED_RADIUS,
  ROTOR,
  HAZE_HALF,
  HAZE_RISE,
  VULTURE_ORBIT,
  VULTURE_HEIGHT,
  WRECK_SINK,
  hazeShift,
  hazeStreaks,
  HAZE,
  PALMS,
  drawPalmFoot,
  palmFrondSway,
  drawCoconuts,
  coconutFall,
  drawCoconut,
  tumbleweedRoll,
  drawTumbleweed,
  TOWER_PLATFORM,
  TOWER_LEGS,
  TOWER_LADDER,
  WINDMILL_FEET,
  WINDMILL_BODY_BOTTOM,
  drawWindmillRotor,
  windmillAngle,
  drawVultureStanding,
  drawVultureLanding,
  drawVultureSoaring,
  vultureOrbit,
  drawVultureBanking,
} from "./desert-props.js";
import {
  AMBER_EXTENTS,
  GOLD_REACH,
  shaftSpan,
  SHAFT_REACH,
  AMBER_SHARD_BOUNDS,
  amberKind,
  amberShardXs,
  drawGoldGlints,
  drawLightShaft,
} from "./cave-light-props.js";
import {
  TYRE,
  TYRE_SINK,
  drawFarmRects,
  SCARECROW_STRAW,
  strawSway,
  SCARECROW_OX,
  SCARECROW_OY,
  SCARECROW_BODY_BOTTOM,
  FARM_WOOD,
  SCARECROW_EYES,
  SCARECROW_FACES,
  BEES,
} from "./farm-props.js";
import {
  LAMP_HEAD,
  CRANE_LIGHTS,
  GRAFFITI_BOUNDS,
  LAMP_BODY_BOTTOM,
  STEEL,
  CRANE_FOOTING,
  CRANE_BODY_BOTTOM,
  drawCraneLoad,
  loadSway,
  drawBirdFlying,
  drawBirdPerched,
  LAMP_LIGHT,
  drawLampGlass,
} from "./city-props.js";
import { TRESTLE_BAY, SCAFFOLDS, scaffoldTop, drawScaffoldBucket } from "./scaffold-props.js";
import {
  FLOCK_HALF,
  GEESE_HEIGHT,
  GEESE_SPAN,
  FLOCK,
  flockBird,
  geeseFlight,
  geeseFormation,
  drawGoose,
} from "./flock-props.js";
import { CORGI_BOUNDS, corgiGround, corgiStart, corgiPose, corgiPhase, drawCorgi } from "./corgi-props.js";
import {
  GOAT_BOUNDS,
  SNOW_ROCK_BOUNDS,
  SNOW_CRAG_BOUNDS,
  SNOWDRIFTS,
  BENT_TREE_BOUNDS,
  PISTE_POLE_BOUNDS,
  drawSnowdrift,
  snowdriftCrest,
  spindrift,
  drawBentTreeFoot,
  drawPistePole,
} from "./alpine-props.js";
import { RABBIT_BOUNDS, rabbitFlee, rabbitIdle, rabbitPhase, drawRabbit } from "./rabbit-props.js";
import { GRAFFITI_PIECES } from "./graffiti-props.js";
import {
  chimneyBounds,
  ROOF_FAN_BOUNDS,
  AIR_CONDITIONER_BOUNDS,
  VENT_PIPES_BOUNDS,
  AERIAL_BOUNDS,
  DISH_BOUNDS,
  CAFE_BOUNDS,
  TRAFFIC_BOUNDS,
  BUS_STOP_BOUNDS,
  CHIMNEYS,
  CHIMNEY_DEPTH,
  parasolFrame,
  drawChimneyLead,
  roofFanFrame,
  airConditionerFrame,
  drawAerialFoot,
  drawTrafficFoot,
  drawTrafficLamps,
  trafficLit,
  drawPoster,
} from "./street-props.js";
import { CAT_BOUNDS, catFlee, catIdle, catPhase, drawCat } from "./cat-props.js";
import { BIRD_BOUNDS, wingbeat, pigeonIdle, birdPhase } from "./bird-props.js";
import {
  FARM_BOUNDS,
  FARM_ANIMALS,
  farmPhase,
  sheepFlee,
  farmPose,
  isLevel,
  tailSwings,
  lambSkip,
  farmStance,
  drawFarmLegs,
} from "./farm-animal-props.js";
import {
  AGAVE_BOUNDS,
  SCRUBS,
  SCRUB_BOUNDS,
  DEAD_TREE_BOUNDS,
  PRICKLY_PEAR_BOUNDS,
  LIZARD_BOUNDS,
  ROOT_DEPTH,
  lizardFlee,
  lizardPose,
  lizardPhase,
} from "./dry-props.js";
import { BULRUSH_BOUNDS, LYME_GRASS_BOUNDS, BULRUSHES, drawLymeGrass, drawBulrushes } from "./shore-plants.js";
import {
  MOORING_BOUNDS,
  FISHING_BOUNDS,
  ROD_FLOAT_X,
  UPTURNED_BOAT_BOUNDS,
  MOORING_DEPTH,
  ROD_REACH,
  FISHING_PARTS,
  drawFishingLine,
  ROD_TIP,
  floatDip,
} from "./lake-props.js";
import {
  SURFACE_REACH,
  DRAGONFLY_RANGE,
  FISH_RANGE,
  SEAWEED_MAX,
  REED_MAX,
  SURFACE_PROPS,
  drawLily,
  drawFrogPad,
  frogLeap,
  drawFrog,
  waterPropNoise,
  drawBoat,
  dragonflyAt,
  drawDragonfly,
  drawDuckFlying,
  drawDuckFloating,
  fishDart,
  FISH_DART,
  drawFish,
  fishSwim,
  drawBubbles,
  risingBubbles,
  reedHeight,
  seaweedHeight,
  drawReeds,
  drawSeaweed,
  WATER_PROPS,
} from "./water-props.js";
import {
  LOBSTER_POTS_BOUNDS,
  BATHING_HUTS,
  BATHING_HUT_BOUNDS,
  PARASOLS,
  PARASOL_BOUNDS,
  BUOYS,
  BUOY_BOUNDS,
  BATHING_HUT_DEPTH,
  buoyTilt,
  PARASOL_FOOT,
  drawTowel,
  buoyLit,
  drawBuoyLamp,
} from "./beach-props.js";
import {
  IVY,
  TENT,
  FIRE,
  tentFlapSway,
  treeSway,
  TREE_SWAY_MAX,
  fallingLeaves,
  grassLean,
  drawFlowers,
  FLOWER_STIFFNESS,
  squirrelDash,
  SQUIRREL_RANGE,
  drawSquirrelRunning,
  drawSquirrelSitting,
  drawTentRopes,
  drawTentFlaps,
  drawGrass,
  drawMoss,
  mossCushions,
  ivyLayout,
  drawIvy,
  ivyRustle,
  FIRE_TONGUES,
  TENT_DOOR_CENTRE,
  drawTentDoorGlow,
} from "./forest-props.js";
import {
  CEILING_REACH,
  ROOF_STEP,
  RAIL_REACH,
  BEAM_REACH,
  propSpan,
  washingExtent,
  VINE_MAX,
  duckFlight,
  BED_HALF,
  propDrawAngle,
  birdFlight,
  rockColors,
  BEAM_HEIGHT,
  BEAM_PACKING,
  propAlignmentSlope,
} from "./prop-placement.js";
import {
  BEAM_HALF,
  TOOL_BOUNDS,
  WORM_SILK,
  BAT_ROOSTS,
  drawBatHanging,
  drawBatFlying,
  LANTERN_TOP,
  drawLantern,
  drawHangingRoots,
  drawStalactites,
  drawGlowWormSilk,
  GLOW_WORM_XS,
  drawDrip,
  drawMushrooms,
  drawRails,
  CART_WHEELS,
  RAIL_TOP,
  drawBeams,
  LANTERN_LIGHT,
  LANTERN_CENTRE,
  lanternSway,
  drawLanternGlass,
  mushroomCaps,
  WATER,
  drawMushroomSpots,
  drawGlowWormLights,
} from "./cave-props.js";
import {
  SHELLS_BOUNDS,
  DRIFTWOOD_BOUNDS,
  CRAB_RANGE,
  CRAB_HEIGHT,
  BUNTING,
  SHIPWRECK_BOUNDS,
  PAIL_BOUNDS,
  PENNANT,
  DECOR_BOUNDS,
  BALL_RADIUS,
  crabFlee,
  crabIdle,
  crabPhase,
  drawCrabDig,
  drawCrab,
  crabColors,
  drawShells,
  shellsLayout,
  drawPail,
  pailColors,
  drawPennant,
  pennantCloth,
  drawShellDecor,
  decorLayout,
  drawBeachBall,
  drawBunting,
  buntingSwing,
} from "./coast-props.js";
import {
  STALAGMITE_BOUNDS,
  COLUMN_HALF,
  COLUMN_REACH,
  RUBBLE_BOUNDS,
  VEIN_BOUNDS,
  MINE_LAMP_BOUNDS,
  MINE_LAMP_HEIGHT,
  BARREL_BOUNDS,
  BARRELS_BOUNDS,
  WINCH_BOUNDS,
  WINCH_REACH,
  LONG_STALACTITE_REACH,
  dripstoneKind,
  longStalactiteXs,
  longStalactiteLength,
  LONG_STALACTITE_BOUNDS,
  drawLongStalactite,
  STALAGMITE_XS,
  drawStalagmite,
  drawRubble,
  drawMineLamp,
  WINCH_ROPE,
  drawWinchRope,
  drawGlint,
  drawMineLampBulb,
} from "./mine-props.js";
import {
  CABLE_HALF,
  PYLON_TOP,
  CABLE_TOP,
  HUT_CHIMNEY,
  pineSnowFall,
  pineSnowPuffs,
  SNOW,
  SMOKE,
  drawSmallPineDrift,
  drawCairnFoot,
  PYLON_NUMBER,
  drawPylonFooting,
  drawCable,
  liftChair,
  drawChair,
  pineShake,
  pineSway,
  drawPineDrift,
  drawHutFoundation,
  chimneySmoke,
  drawSnowmanDrift,
  drawSnowmanFace,
  SNOWMAN_EYE_HEIGHT,
  drawIcicles,
  ICE,
  HUT_LIGHT,
  HUT_WINDOW,
  drawHutWindowGlass,
} from "./mountain-props.js";
import {
  TAPE_STAKES,
  BANNER_TOP,
  PIT_BOARD,
  HALFWAY_CLOTH,
  HALFWAY_BEACON,
  HALFWAY_BOARD,
  TUTORIAL_BOUNDS,
  drawCourseTape,
  bannerStyle,
  drawBanner,
  bannerLayout,
  bannerRuns,
  bannerRipple,
  BANNER_BOTTOM,
  drawBannerCloth,
  spectatorMood,
  SPECTATORS,
  spectatorHop,
  PERSON_EYES,
  drawPerson,
  PIT_BOARD_BOTTOM,
  pitBoardText,
  marshalFlag,
  drawMarshal,
  crashMood,
  CAMERA_TOWER_LEGS,
  CAMERA_TOWER_BODY_BOTTOM,
  CAMERA_EYE,
  drawCameraCrew,
  cameraTallyOn,
  drawCameraRail,
  drawSignPost,
  drawHalfwayFlag,
  splitText,
  halfwayTextColor,
  halfwayFlash,
  HALFWAY_LIGHT,
  CAMERA_TALLY,
} from "./event-props.js";
import {
  TALLY_BOUNDS,
  PRISON_FENCE_BOUNDS,
  SEARCHLIGHT,
  WANTED,
  searchlightAim,
  WATCHTOWER_LEGS,
  WATCHTOWER_BODY_BOTTOM,
  drawWatchtowerGuard,
  WATCHTOWER_EYES,
  drawSearchlight,
  PRISONER_SKINS,
  cellPrisoner,
  CELL_EYES,
  CELL_BUNK,
  drawPrisoner,
  drawCellBars,
  drawPrisonerHands,
  tunnelPeek,
  TUNNEL_DEPTH,
  drawPrisonerBust,
  drawTunnelLip,
  WANTED_POST_TOP,
  searchlightBeam,
  SEARCHLIGHT_LIGHT,
} from "./prison-props.js";
import {
  BARS,
  PORTCULLIS,
  TORCH_FLAME,
  CHAINS_HANG,
  GIBBET_HANG,
  hangingSwing,
  drawPortcullis,
  portcullisDrop,
  drawHangingChains,
  drawGibbetChain,
  drawGibbetCage,
  barLayout,
  BAR_XS,
  drawDungeonBars,
  drawTorchFeet,
  drawSkeletonSkull,
  SKELETON_EYES,
  skeletonJaw,
  TORCH_TONGUES,
} from "./dungeon-props.js";
import { HOT_DOG_CART_BOUNDS, HATCH_CENTRE } from "./hot-dog-props.js";
import { NEON_SIGNS, NEON_HEIGHT } from "./neon-props.js";
import { POTS, POT_DEPTH, jarsLayout } from "./pot-props.js";
import { SHOP_AWNINGS, WINDOWS, windowLit } from "./window-props.js";
import { CLOCKS, drawClockHands } from "./clock-props.js";
import { BICYCLES_BOUNDS, bicyclesRow, drawFountainWater, FOUNTAIN, FOUNTAIN_BOUNDS, RAILING_BOUNDS } from "./square-props.js";
import { MEADOW_PLANTS, MEADOW_BOUNDS } from "./meadow-props.js";
import { CLOTHESLINE, WALL_LINE, washingFrame } from "./washing-props.js";
import {
  BUTTERFLY_RANGE,
  FIREFLY_RANGE,
  insectsOut,
  BUTTERFLIES,
  butterflyAt,
  drawButterfly,
  FIREFLIES,
  fireflyAt,
  FIREFLY_LIGHT,
} from "./insect-props.js";
import {
  FLAGPOLE,
  MILL,
  FARMHOUSE,
  STALL_BOUNDS,
  TURBINE,
  drawMillBase,
  drawMillSails,
  millAngle,
  drawFarmhouseBase,
  drawMailbox,
  mailboxFlagLift,
  drawStallLegs,
  stallSignLines,
  STALL,
  stallCoin,
  drawStallCoin,
  drawTurbineFoot,
  turbineAngle,
  drawTurbineBlades,
  drawFlagpole,
  farmhouseLitWindows,
  farmhouseWindowCentre,
  drawFarmhouseWindowGlass,
  WATER_WHEEL_BOUNDS,
  waterWheelFrame,
  drawWaterWheelSpray,
  LOOKOUT_BOUNDS,
  drawLookoutFoot,
} from "./countryside-props.js";
import {
  WEB_HANG,
  COBWEB_HANG,
  SPIDER_DROP,
  COCOON_HANG,
  webSize,
  webState,
  drawSpiderweb,
  drawSpider,
  drawCobweb,
  danglingSpider,
  drawDanglingSpider,
  drawCocoon,
  cocoonMotion,
} from "./spider-props.js";
import {
  unfittedScaffold,
  UNFITTED_TRESTLE,
  canopySprite,
  flowersSprite,
  frondSprite,
  palmFrondSprite,
  amberSprite,
  scaffoldSprite,
  trestleSprite,
  BIRDS,
  posedSprite,
  HOOFED_PROPS,
  rockSprite,
  columnSprite,
  pillarSprite,
  washingSprite,
  meadowSprite,
  goldSprite,
} from "./prop-sprites.js";
import {
  signBoard,
  OVERHANGING_PROPS,
  PAINTED_PROPS,
  WALL_PROPS,
  isStartSign,
  canRotate,
  isPaintOnly,
  CEILING_PROPS,
} from "./prop-rules.js";
import { paintedBounds, graffitiSprite } from "./painted-props.js";
import { APPLE_SPRITE } from "./apple.js";
import { TAU } from "./config.js";
import { FINISH_FLOWER_LIFT } from "./finish.js";
import { spikePoints, SPIKE_CORE, SPIKE_TIP } from "./spike.js";
import { WATER_COLORS, surfaceGlint } from "./water.js";
import {
  timeOfDayPalette,
  sunLight,
  fogAmount,
  fogColor,
  SUN_CLIMB_LIMIT,
  SUN_LIGHTEN,
  glareStrength,
  CLOUD_DRIFT,
  LOW_SUN_DROP,
  BACKDROPS,
  backdropColors,
  BACKDROP_SINK_LIMIT,
} from "./scene-palette.js";
import { cloudSky, CLOUD_CELL, drawCloudGlow } from "./clouds.js";
import { backdropLayers } from "./backdrop-layers.js";
import { canFlip } from "./trail-schema.js";
import {
  TREE_CANOPY_BOTTOM,
  TREE_LEAF_CROWN,
  PINE_CANOPY_BOTTOM,
  SAPLING_CANOPY_BOTTOM,
  SMALL_PINE_CANOPY_BOTTOM,
  SMALL_CACTUS_BOTTOM,
  cactusStemColor,
  CACTUS_BODY_BOTTOM,
} from "./plant-props.js";
import { FLAME, drawFire, fireFrame } from "./fire.js";
import { createBikeArt } from "./bike-art.js";

// Prop light timing, shared by the prop art and the lighting pass so the
// glass and the light it casts change together. `time` 0 keeps them steady.
const lightNoise = (x, n) => {
  const s = Math.sin(n * 127.1 + x * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** A lantern's slow, stepped flicker, 0.88…1. */
export function lanternFlicker(x, time) {
  return time ? [1, 0.92, 0.97, 0.88][Math.floor(time * 6 + lightNoise(x, 3) * 4) % 4] : 1;
}
/** Glowing mushrooms' gentle pulse, 0.7…1. */
export function mushroomPulse(x, time) {
  return time ? 0.85 + (0.15 * Math.round(Math.sin(time * 1.6 + x) * 2)) / 2 : 1;
}
/** Whether a crane's warning light is lit; they blink out of step. */
export function craneLightOn(index, time) {
  return !time || (time * 0.8 + index * 0.37) % 1 <= 0.55;
}

// How far a lantern's light reaches across the rock, in bands of brightness.
const LANTERN_REACH = 136;
const LANTERN_BANDS = [
  [40, 0.42],
  [70, 0.3],
  [102, 0.18],
  [LANTERN_REACH, 0.08],
];
const lanternLights = new WeakMap();

/**
 * The patch of rock a lantern lights up: warm rings around it, kept to solid
 * terrain so the cave wall glows and the open air does not. Cached per prop
 * until it moves or the terrain changes.
 */
function lanternLightSprite(trail, prop, centreX, centreY) {
  const geometry = terrainGeometry(trail);
  const cached = lanternLights.get(prop);
  if (cached && cached.x === centreX && cached.y === centreY && cached.geometry === geometry)
    return cached.sprite;
  const size = (LANTERN_REACH * 2) / ART_PIXEL;
  const canvas = createCanvas(size, size);
  const context = canvas.getContext("2d");
  const image = context.createImageData(size, size);
  const left = Math.round(centreX / ART_PIXEL) * ART_PIXEL - LANTERN_REACH;
  const top = Math.round(centreY / ART_PIXEL) * ART_PIXEL - LANTERN_REACH;
  const [r, g, b] = [0xff, 0xe3, 0x9a];
  for (let column = 0; column < size; column++) {
    const wx = left + column * ART_PIXEL + 1;
    const surfaces = terrainSurfacesAt(trail, wx);
    const spans = [];
    for (let i = 0; i < surfaces.length; i++)
      if (surfaces[i].entering) spans.push([surfaces[i].y, surfaces[i + 1]?.y ?? Infinity]);
    for (let row = 0; row < size; row++) {
      const wy = top + row * ART_PIXEL + 1;
      if (!spans.some(([from, to]) => wy >= from && wy <= to)) continue;
      // A checkerboard nudge dithers the edge between bands.
      const distance =
        Math.hypot(wx - centreX, wy - centreY) + ((column + row) % 2 ? 3 : -3);
      const band = LANTERN_BANDS.find(([radius]) => distance < radius);
      if (!band) continue;
      const at = (row * size + column) * 4;
      image.data[at] = r;
      image.data[at + 1] = g;
      image.data[at + 2] = b;
      image.data[at + 3] = Math.round(band[1] * 255);
    }
  }
  context.putImageData(image, 0, 0);
  const sprite = { canvas, left, top, size: LANTERN_REACH * 2 };
  lanternLights.set(prop, { x: centreX, y: centreY, geometry, sprite });
  return sprite;
}

// Start pennant: dark wooden pole with a yellow, red-bordered flag flying out
// `downwind` (-1 left, 1 right). (x, y) is the ground point under the pole;
// `groundOffset(localX)` gives the ground height relative to y, so the pole's
// base follows the slope. Like the other flags it droops in still air and
// ripples faster and harder in a stronger `wind` (0…1) while `time` runs.
export function drawStartPennant(ctx, x, y, groundOffset = () => 0, time = 0, wind = 0.25, downwind = -1) {
  const { pixelRect } = createDrawingTools(ctx);
  const ax = Math.round(x / ART_PIXEL) * ART_PIXEL;
  const ay = Math.round(y / ART_PIXEL) * ART_PIXEL;
  const rect = (px, py, w, h, color) =>
    pixelRect(ax + px, ay + py, w, h, color, ART_PIXEL);

  // Pole: shaded left, lit right; each column reaches down to the ground.
  for (const [px, color] of [
    [-2, "#4d3f2f"],
    [0, "#66543f"],
    [2, "#856d4f"],
  ]) {
    const bottom = groundOffset(px + 1);
    if (bottom > -100) rect(px, -100, 2, bottom + 100, color);
  }

  // Pennant with a red border, lit along the top and shaded along the bottom,
  // drawn a column at a time out from the pole so each column can drop.
  const TOP = -94,
    MID = -78,
    HALF = 16,
    LENGTH = 40;
  const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
  const strength = Math.max(0, Math.min(1, wind));
  const phase = (ax * 0.013) % 1;
  for (let px = 4; px < 4 + LENGTH; px += 2) {
    const cell = (px - 4) / 2;
    const droop = snap(cell * 1.4 * (1 - strength) ** 2);
    const ripple = time
      ? snap(Math.sin(time * (2.5 + strength * 6) - cell * 0.5 + phase * Math.PI * 2) * Math.min(cell, 6) * (0.15 + strength * 0.5))
      : 0;
    // Mirrored about the pole's middle when it flies left.
    const left = downwind < 0 ? -px : px;
    for (let py = TOP; py < MID + HALF; py += 2) {
      const d = Math.abs(py + 1 - MID);
      const outer = Math.round((LENGTH * (1 - d / HALF)) / 2) * 2;
      if (px - 4 >= outer) continue;
      const inner = d < 10 ? Math.round((28 * (1 - d / 10)) / 2) * 2 : 0;
      const yellow = px >= 8 && px - 8 < inner;
      const color = yellow
        ? py < MID - 4 ? "#ffe39a" : "#f6cf5a"
        : py < MID ? "#d63b2c" : "#a8322a";
      rect(left, py + droop + ripple, 2, 2, color);
    }
  }

  // Shadow the pennant casts on the pole's lit edge.
  if (downwind > 0) rect(2, -62, 2, 4, "#66543f");
}

const APPLE_COLORS = {
  R: "#ed774e",
  D: "#c9573a",
  H: "#ffc295",
  S: "#617144",
  L: "#567a4e",
};

// The fruit's colours under the shine's bright leading edge and its softer
// trail; the stem and leaf don't shine.
const APPLE_SHINE = {
  lead: { R: "#ffd9b8", D: "#f7a07a", H: "#fff1df" },
  trail: { R: "#f9a27a", D: "#e2734f", H: "#ffdcbd" },
};

// Where the prisoner peeking out of the escape tunnel looks from.
const TUNNEL_EYES = { x: 0, y: -22 };

// How far the rider must be to one side before a watching prop (the
// scarecrow, the snowman) turns to follow.
const WATCH_TURN = 60;
// How far the rider must be above or below a watching prop's eyes before it
// looks up or down, and how steeply: a rider far off to the side is looked at
// sideways, even from the top of a tower.
const WATCH_TILT = 70;
const WATCH_STEEP = 0.6;

// What a prop can react to: the time in seconds for its animation, the
// rider's position, the trail's weather (resolved, see weather.js) for the
// wind, and the last hard landing ({ x, y, time, strength }). Without them,
// props stand still in the default breeze and the scarecrow and snowman look
// ahead.
/** How far insects at a local x are lifted to clear ground that rises under them. */
const groundRise = (groundOffset, localX) => Math.min(0, Math.max(-40, Math.round(groundOffset(localX) / ART_PIXEL) * ART_PIXEL));
const NO_SCENE = { time: 0, clock: 12, riderX: null, riderY: null, weather: resolveWeather(), landing: null };

/**
 * The wind on a prop: how hard it blows (`wind`, 0…1) and which way in the
 * prop's own frame (`downwind`, -1 or 1), so a mirrored prop still blows the
 * same way as the rest of the world.
 */
function propWind(scene, mirrored = false) {
  const weather = scene.weather ?? NO_SCENE.weather;
  return { wind: weather.wind, downwind: windSign(weather) * (mirrored ? -1 : 1) };
}

/**
 * Where a prop at (x, y) looks to watch the rider: { x, y }, each -1, 0 or 1,
 * in its own frame, so a mirrored prop still looks the right way. `eye` is
 * where it looks from, in that frame (a spectator's own place in the group,
 * the head on top of a tower). With no rider it looks straight out.
 * @param {any} scene
 * @param {number} x
 * @param {number} y
 * @param {boolean} [mirrored]
 * @param {{ x: number, y: number }} [eye]
 */
export function riderGaze(scene, x, y, mirrored = false, eye = { x: 0, y: 0 }) {
  if (!Number.isFinite(scene.riderX)) return { x: 0, y: 0 };
  const dx = (scene.riderX - x) * (mirrored ? -1 : 1) - eye.x;
  const dy = Number.isFinite(scene.riderY) && Number.isFinite(y) ? scene.riderY - (y + eye.y) : 0;
  const side = dx < -WATCH_TURN ? -1 : dx > WATCH_TURN ? 1 : 0;
  const steep = Math.abs(dy) > Math.max(WATCH_TILT, Math.abs(dx) * WATCH_STEEP);
  return { x: side, y: steep ? Math.sign(dy) : 0 };
}

// Generous local bounds [left, top, right] of each prop, in world units; the
// bottom follows the ground under it.
const PROP_EXTENTS = {
  // Room for the crown bending in the wind (TREE_SWAY_MAX), and for its
  // leaves drifting downwind, either way, as they fall.
  tree: [-300, -184, 300],
  pine: [-52, -186, 52],
  birch: BIRCH_BOUNDS.slice(0, 3),
  ...Object.fromEntries(Object.entries(CYPRESSES).map(([type, height]) => [type, cypressBounds(height).slice(0, 3)])),
  ...Object.fromEntries(Object.keys(HANGING_FLOWERS).map((type) => [type, HANGING_FLOWERS_BOUNDS.slice(0, 3)])),
  column: [PILLAR_SIDES[0], -PILLAR.reach - 12, PILLAR_SIDES[1]],
  rosette: ROSETTE_BOUNDS.slice(0, 3),
  // Room for the fronds bent over by the wind or the rider.
  fern: [-66, -56, 66],
  toadstools: TOADSTOOLS_BOUNDS,
  bush: [-36, -44, 36],
  fence: [-42, -38, 42],
  rock: [-18, -20, 20],
  boulder: [-24, -42, 24],
  // Room for the stems bent over by the wind or the rider.
  flowers: [-28, -22, 28],
  stump: [-12, -18, 12],
  cactus: [-32, -104, 32],
  "cactus-small": [-14, -58, 14],
  // Room for the fronds streaming out in a gale, and for the coconuts hard
  // landings knock down.
  palm: PALM_BOUNDS.palm,
  "palm-small": PALM_BOUNDS["palm-small"],
  sapling: [-32, -78, 32],
  "pine-small": [-28, -90, 28],
  "snow-pine-small": [-30, -92, 30],
  pebbles: [-14, -12, 14],
  crystal: [-16, -42, 16],
  "amber-crystal": AMBER_EXTENTS,
  // The pennant flies downwind, either way.
  start: [-48, -102, 48],
  // Room for the strands swinging from the lip.
  vines: [-48, -10, 48],
  roots: [-32, -16, 32],
  // Moss lies along whatever surface it finds, so any way round.
  moss: [-32, -32, 32],
  "goblins-gold": [-GOLD_REACH, -GOLD_REACH, GOLD_REACH],
  crates: [-50, -72, 50],
  apple: [-6, -12, 6],
  ladder: [-28, -100, 26],
  wheelbarrow: [-34, -36, 30],
  // Room for its straw blowing out from the cuffs.
  scarecrow: [-36, -112, 36],
  beehive: [-32, -80, 32],
  tyre: [-36, TYRE.centre - TYRE.lug - 4, 36],
  cone: [-12, -26, 12],
  barrier: [-42, -40, 42],
  dumpster: [-42, -74, 42],
  lamp: [-8, LAMP_HEAD.y - 16, 36],
  crane: [-74, CRANE_LIGHTS[0][1] - 6, 176],
  // Fitted to where they stand; these are their usual sizes, for the editor.
  scaffolding: [-112, -332, 116],
  "scaffolding-timber": [-92, -240, 92],
  trestle: [-10, -200, TRESTLE_BAY + 10],
  bird: [-12, -20, 12],
  flock: [-FLOCK_HALF, -20, FLOCK_HALF],
  // Shown in the editor flying left, the way they cross a rider riding right.
  geese: [-24, -GEESE_HEIGHT - GEESE_SPAN.side, GEESE_SPAN.back],
  squirrel: [-16, -32, 14],
  corgi: [CORGI_BOUNDS[0] - 2, CORGI_BOUNDS[1] - 4, CORGI_BOUNDS[2] + 2],
  deer: DEER_BOUNDS.slice(0, 3),
  goat: GOAT_BOUNDS.slice(0, 3),
  rabbit: [RABBIT_BOUNDS[0] - 2, RABBIT_BOUNDS[1] - 4, RABBIT_BOUNDS[2] + 2],
  graffiti: [GRAFFITI_BOUNDS[0], GRAFFITI_BOUNDS[1], GRAFFITI_BOUNDS[2]],
  ...Object.fromEntries(Object.entries(GRAFFITI_PIECES).map(([type, { bounds }]) => [type, bounds.slice(0, 3)])),
  chimney: chimneyBounds("chimney").slice(0, 3),
  "chimney-small": chimneyBounds("chimney-small").slice(0, 3),
  "roof-fan": ROOF_FAN_BOUNDS.slice(0, 3),
  "air-conditioner": AIR_CONDITIONER_BOUNDS.slice(0, 3),
  "vent-pipes": VENT_PIPES_BOUNDS.slice(0, 3),
  aerial: AERIAL_BOUNDS.slice(0, 3),
  "satellite-dish": DISH_BOUNDS.slice(0, 3),
  "cafe-table": CAFE_BOUNDS.slice(0, 3),
  "traffic-light": TRAFFIC_BOUNDS.slice(0, 3),
  "bus-stop": BUS_STOP_BOUNDS.slice(0, 3),
  cat: CAT_BOUNDS.slice(0, 3),
  ...Object.fromEntries(Object.entries({ ...BIRD_BOUNDS, ...FARM_BOUNDS, ...AGAVE_BOUNDS }).map(([type, bounds]) => [type, bounds.slice(0, 3)])),
  ...BULRUSH_BOUNDS,
  "lyme-grass": LYME_GRASS_BOUNDS,
  "mooring-posts": [MOORING_BOUNDS[0], MOORING_BOUNDS[1] - SURFACE_REACH, MOORING_BOUNDS[2]],
  "fishing-rod": [FISHING_BOUNDS.stool[0], FISHING_BOUNDS.rod[1], ROD_FLOAT_X + 6],
  "upturned-boat": UPTURNED_BOAT_BOUNDS.slice(0, 3),
  "lobster-pots": LOBSTER_POTS_BOUNDS.slice(0, 3),
  ...Object.fromEntries(Object.keys(BATHING_HUTS).map((type) => [type, BATHING_HUT_BOUNDS.slice(0, 3)])),
  // Room for the towel, laid out past the canopy.
  ...Object.fromEntries(Object.keys(PARASOLS).map((type) => [type, [PARASOL_BOUNDS[0], PARASOL_BOUNDS[1] - 8, 64]])),
  ...Object.fromEntries(Object.keys(BUOYS).map((type) => [type, [BUOY_BOUNDS[0], BUOY_BOUNDS[1] - SURFACE_REACH, BUOY_BOUNDS[2]]])),
  ...Object.fromEntries(SCRUBS.map((type) => [type, SCRUB_BOUNDS.slice(0, 3)])),
  "dead-tree": DEAD_TREE_BOUNDS.slice(0, 3),
  "prickly-pear": PRICKLY_PEAR_BOUNDS.slice(0, 3),
  lizard: LIZARD_BOUNDS.slice(0, 3),
  ivy: [-24, -IVY.max - 10, 24],
  "hanging-roots": [-16, -CEILING_REACH - 4, 16],
  stalactites: [-20, -CEILING_REACH - 4, 20],
  "long-stalactites": [-48, -CEILING_REACH - ROOF_STEP - 4, 48],
  "glow-worms": [-32, -CEILING_REACH - ROOF_STEP - 4, 34],
  "light-shaft": [shaftSpan(SHAFT_REACH)[0], -CEILING_REACH - 4, shaftSpan(SHAFT_REACH)[1]],
  drip: [-10, -CEILING_REACH - 4, 10],
  // Room for it swinging on its chain.
  lantern: [-24, -CEILING_REACH - 4, 24],
  bats: [-16, -CEILING_REACH - 4, 18],
  mushrooms: [-20, -34, 20],
  minecart: [-RAIL_REACH - 4, -52, RAIL_REACH + 4],
  beams: [-BEAM_HALF - 2, -BEAM_REACH - 12, BEAM_HALF + 2],
  pickaxe: TOOL_BOUNDS.pickaxe.slice(0, 3),
  shovel: TOOL_BOUNDS.shovel.slice(0, 3),
  bucket: TOOL_BOUNDS.bucket.slice(0, 3),
  lily: [-18, -SURFACE_REACH - 12, 22],
  duck: [-14, -SURFACE_REACH - 20, 16],
  // A frog leaps out either way, and its splash spreads.
  frog: [-60, -SURFACE_REACH - 44, 60],
  boat: [-36, -SURFACE_REACH - 30, 50],
  dragonfly: [-DRAGONFLY_RANGE.x - 12, -SURFACE_REACH - DRAGONFLY_RANGE.high - 12, DRAGONFLY_RANGE.x + 12],
  bubbles: [-8, -SURFACE_REACH - 40, 10],
  fish: [-FISH_RANGE - 14, -SURFACE_REACH, FISH_RANGE + 14],
  seaweed: [-16, -SEAWEED_MAX - 16, 16],
  reeds: [-24, -REED_MAX - 20, 28],
  skull: [-22, -26, 22],
  // It rolls downwind, either way.
  tumbleweed: [-TUMBLEWEED_RUN - 16, -TUMBLEWEED_RADIUS * 2 - 12, TUMBLEWEED_RUN + 16],
  "car-wreck": [-70, -46, 70],
  shells: [SHELLS_BOUNDS[0], SHELLS_BOUNDS[1] - 2, SHELLS_BOUNDS[2]],
  driftwood: [DRIFTWOOD_BOUNDS[0], DRIFTWOOD_BOUNDS[1], DRIFTWOOD_BOUNDS[2]],
  "fallen-log": FALLEN_LOG_BOUNDS.slice(0, 3),
  "log-pile": LOG_PILE_BOUNDS.slice(0, 3),
  "snow-rock": SNOW_ROCK_BOUNDS.slice(0, 3),
  "snow-crag": SNOW_CRAG_BOUNDS.slice(0, 3),
  stalagmites: [-52, STALAGMITE_BOUNDS[1] - 4, 50],
  "rock-column": [-COLUMN_HALF, -COLUMN_REACH - 12, COLUMN_HALF],
  rubble: RUBBLE_BOUNDS.slice(0, 3),
  "gold-vein": VEIN_BOUNDS.slice(0, 3),
  "mine-lamp": [MINE_LAMP_BOUNDS[0], MINE_LAMP_BOUNDS[1] - MINE_LAMP_HEIGHT, MINE_LAMP_BOUNDS[2]],
  barrel: BARREL_BOUNDS.slice(0, 3),
  barrels: BARRELS_BOUNDS.slice(0, 3),
  winch: [WINCH_BOUNDS[0], WINCH_BOUNDS[1], WINCH_REACH],
  // Room for the snow streaming off the crest, whichever way the wind blows.
  snowdrift: [-SNOWDRIFTS.snowdrift.width / 2, -SNOWDRIFTS.snowdrift.height - 12, SNOWDRIFTS.snowdrift.width / 2],
  "snowdrift-small": [-SNOWDRIFTS["snowdrift-small"].width / 2, -SNOWDRIFTS["snowdrift-small"].height - 10, SNOWDRIFTS["snowdrift-small"].width / 2],
  "bent-tree": [-28, BENT_TREE_BOUNDS[1], BENT_TREE_BOUNDS[2]],
  "piste-pole": PISTE_POLE_BOUNDS,
  // It scuttles and is bowled about either side of its anchor.
  crab: [-CRAB_RANGE - 14, -CRAB_HEIGHT * 3, CRAB_RANGE + 14],
  // The flags swing out a little past the poles in a gale.
  bunting: [-BUNTING.half - 6, -BUNTING.pole - 6, BUNTING.half + 6],
  shipwreck: [SHIPWRECK_BOUNDS[0], SHIPWRECK_BOUNDS[1], SHIPWRECK_BOUNDS[2]],
  pail: [PAIL_BOUNDS[0], PAIL_BOUNDS[1], PAIL_BOUNDS[2]],
  // The flag flies out either way, downwind.
  pennant: [-PENNANT.columns * 2 - 4, PENNANT.top - 4, PENNANT.columns * 2 + 4],
  "shell-decor": [DECOR_BOUNDS[0], DECOR_BOUNDS[1], DECOR_BOUNDS[2]],
  // Where it rests before the wheels push it anywhere.
  "beach-ball": [-BALL_RADIUS, -BALL_RADIUS * 2, BALL_RADIUS],
  "water-tower": [-38, -178, 42],
  windmill: [-62, ROTOR.y - ROTOR.radius - 4, ROTOR.radius + 4],
  "heat-haze": [-HAZE_HALF - 4, -HAZE_RISE - 8, HAZE_HALF + 4],
  vulture: [-VULTURE_ORBIT.x - 30, -VULTURE_HEIGHT - VULTURE_ORBIT.y - 16, VULTURE_ORBIT.x + 30],
  cairn: [-16, -44, 16],
  // The rope and the chair on it reach well out either side of the tower.
  // The rope runs out either side and climbs above the tower to the right.
  "ski-lift": [-CABLE_HALF - 24, Math.min(PYLON_TOP, CABLE_TOP) - 4, CABLE_HALF + 24],
  icicles: [-22, -CEILING_REACH - 4, 22],
  spiderweb: [-36, -CEILING_REACH - 4, 36],
  cobweb: [-40, -CEILING_REACH - 4, 40],
  spider: [-14, -CEILING_REACH - 4, 14],
  cocoon: [-12, -CEILING_REACH - 4, 12],
  // Room for the snow a hard landing knocks off, and the cloud it raises.
  "snow-pine": [-70, -192, 70],
  // Room for the chimney smoke rising and blowing downwind, either way.
  hut: [-100, HUT_CHIMNEY.y - 86, 100],
  snowman: [-28, -78, 28],
  "tyre-wall": [-48, -34, 48],
  "hay-bales": [-38, -42, 38],
  // The tape's loose end blows out past either stake.
  "course-tape": [TAPE_STAKES[0] - 26, -40, TAPE_STAKES[1] + 26],
  // Wide enough for the longest banner text, posts and all.
  banner: [-92, BANNER_TOP - 6, 92],
  spectators: [-36, -72, 36],
  "pit-board": [PIT_BOARD.left - 2, PIT_BOARD.top - 2, PIT_BOARD.left + PIT_BOARD.width + 2],
  "petrol-can": [-12, -36, 12],
  "marshal-start": [-36, -88, 44],
  "marshal-finish": [-36, -88, 44],
  "camera-tower": [-30, -152, 30],
  "warning-triangle": [-18, -60, 18],
  "warning-bang": [-16, -58, 16],
  "warning-skull": [-16, -58, 16],
  "arrow-sign": [-24, -50, 24],
  // The cloth flies downwind, either side of the pole.
  "halfway-flag": [-HALFWAY_CLOTH.x - HALFWAY_CLOTH.columns * 2 - 2, HALFWAY_BEACON.y - 8, HALFWAY_BOARD.left + HALFWAY_BOARD.width + 2],
  "tutorial-lean": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tutorial-flip": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tutorial-rotate": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tutorial-restart": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tutorial-ledge": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tutorial-gas": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tutorial-brake": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tutorial-light": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tutorial-lean-forward": [TUTORIAL_BOUNDS[0], TUTORIAL_BOUNDS[1], TUTORIAL_BOUNDS[2]],
  "tally-marks": [TALLY_BOUNDS[0], TALLY_BOUNDS[1], TALLY_BOUNDS[2]],
  "prison-fence": [PRISON_FENCE_BOUNDS[0], PRISON_FENCE_BOUNDS[1], PRISON_FENCE_BOUNDS[2]],
  // Room for the searchlight turning on the roof.
  watchtower: [-38, SEARCHLIGHT.y - 14, 38],
  "jail-cell": [-42, -86, 42],
  "ball-and-chain": [-22, -14, 20],
  // The prisoner's head pokes up out of the hole.
  "escape-tunnel": [-28, -34, 28],
  "wanted-poster": [WANTED.left - 2, WANTED.top - 2, WANTED.left + WANTED.width + 2],
  "dungeon-bars": [-BARS.half - 2, -BARS.reach - 12, BARS.half + 2],
  portcullis: [-PORTCULLIS.half - 2, -CEILING_REACH - 4, PORTCULLIS.half + 2],
  "hanging-chains": [-26, -CEILING_REACH - 4, 26],
  gibbet: [-40, -CEILING_REACH - 4, 40],
  // Room for the sparks rising off the flame.
  torch: [-12, TORCH_FLAME.y - 36, 12],
  "wall-torch": [-12, WALL_TORCH.flame - WALL_TORCH.height - 36, 12],
  "hot-dog-cart": HOT_DOG_CART_BOUNDS.slice(0, 3),
  ...Object.fromEntries(Object.entries(NEON_SIGNS).map(([type, { bounds: [left, top, right] }]) => [type, [left, top - NEON_HEIGHT, right]])),
  ...Object.fromEntries(Object.entries(POTS).map(([type, { bounds }]) => [type, bounds.slice(0, 3)])),
  ...Object.fromEntries(Object.entries({ ...WINDOWS, ...CLOCKS }).map(([type, { bounds }]) => [type, bounds.slice(0, 3)])),
  ...Object.fromEntries(MEADOW_PLANTS.map((type) => [type, MEADOW_BOUNDS.slice(0, 3)])),
  // Room for posts on a slope, and for the furthest walls it can hang between.
  clothesline: [-CLOTHESLINE.half - 12, -CLOTHESLINE.height - 60, CLOTHESLINE.half + 12],
  "clothesline-wall": [-WALL_LINE.reach - 12, -WALL_LINE.height - 8, WALL_LINE.reach + 12],
  butterflies: [-BUTTERFLY_RANGE.x, -BUTTERFLY_RANGE.y, BUTTERFLY_RANGE.x],
  fireflies: [-FIREFLY_RANGE.x, -FIREFLY_RANGE.y, FIREFLY_RANGE.x],
  skeleton: [-24, -38, 32],
  // Guy ropes out to the pegs either side.
  tent: [-TENT.peg - 4, TENT.apex - 6, TENT.peg + 4],
  // Room for the blades bent flat as the rider brushes through.
  grass: [-44, -30, 44],
  // The flag flies out downwind, either way.
  flagpole: [-44, FLAGPOLE.top - 8, 44],
  "christiania-bike": [-34, -44, 42],
  railing: RAILING_BOUNDS.slice(0, 3),
  bicycles: BICYCLES_BOUNDS.slice(0, 3),
  // The jet stands well over the bowl.
  fountain: [FOUNTAIN_BOUNDS[0], FOUNTAIN.rim - FOUNTAIN.jet - 12, FOUNTAIN_BOUNDS[2]],
  bench: [-38, -44, 38],
  // Room for the smoke rising and blowing downwind, either way.
  fireplace: [-80, FIRE.smoke - 90, 80],
  smoke: [-80, -96, 80],
  // The sails sweep round the hub, above and either side of the tower.
  mill: [-MILL.sail - 4, MILL.hub.y - MILL.sail - 4, MILL.sail + 4],
  // Room for the chimney smoke rising and blowing downwind, either way.
  farmhouse: [-150, FARMHOUSE.chimney.y - 86, 150],
  // Room for the flag swung out to the right.
  mailbox: [-14, -58, 26],
  stall: [STALL_BOUNDS[0], STALL_BOUNDS[1], STALL_BOUNDS[2]],
  // The blades sweep round the hub, above and either side of the tower.
  "wind-turbine": [-TURBINE.blade - 4, TURBINE.hub.y - TURBINE.blade - 4, TURBINE.blade + 4],
  "water-wheel": WATER_WHEEL_BOUNDS.slice(0, 3),
  "lookout-tower": LOOKOUT_BOUNDS.slice(0, 3),
};
// How far below its anchor each ceiling prop's art can reach.
const CEILING_HANG = {
  "hanging-roots": 72,
  stalactites: 36,
  "long-stalactites": ROOF_STEP + LONG_STALACTITE_REACH,
  "glow-worms": ROOF_STEP + WORM_SILK + 8,
  "light-shaft": SHAFT_REACH,
  drip: 260,
  lantern: 4,
  bats: 20,
  icicles: 260,
  spiderweb: WEB_HANG,
  cobweb: COBWEB_HANG,
  spider: SPIDER_DROP + 12,
  cocoon: COCOON_HANG,
  portcullis: PORTCULLIS.max,
  "hanging-chains": CHAINS_HANG,
  gibbet: GIBBET_HANG,
};
// How far below its anchor each water prop's art can reach, once moved onto
// the surface, to its depth or down to the bed.
// The rings a frog's splash leaves on the water.
const WATER_RING = "#d9ffff";
const WATER_HANG = { lily: 32, duck: 32, fish: SURFACE_REACH, seaweed: 200, reeds: 200, frog: 32, boat: 32, "mooring-posts": MOORING_DEPTH, buoy: 48, "buoy-green": 48, dragonfly: 32, bubbles: 200 };

function propBounds(type, angle, groundOffset, text, flip = false, fit = null) {
  let [left, top, right] = PROP_EXTENTS[type] || [-64, -190, 64];
  // Props that fit themselves to where they stand are as big as their fit.
  if (type in SCAFFOLDS) {
    const { posts } = SCAFFOLDS[type];
    [left, top, right] = [posts[0] - 28, scaffoldTop(type, (fit ?? unfittedScaffold(type)).lifts) - 16, posts.at(-1) + 28];
  }
  if (type === "trestle") {
    const span = propSpan(type, fit ?? UNFITTED_TRESTLE);
    [left, top, right] = [-12, -span[0], TRESTLE_BAY + 12];
  }
  // A water wheel turns round its hub, which may stand well above its anchor.
  if (type === "water-wheel") top = (fit?.hub ?? 0) + WATER_WHEEL_BOUNDS[1];
  if (flip) [left, right] = [-right, -left];
  if (type === "bush") {
    // Bound the intact, rotated sprite—not terrain-shifted columns.
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    const corners = [
      [left, top],
      [right, top],
      [left, 0],
      [right, 0],
    ];

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const [px, py] of corners) {
      const rx = px * c - py * s;
      const ry = px * s + py * c;

      minX = Math.min(minX, rx);
      minY = Math.min(minY, ry);
      maxX = Math.max(maxX, rx);
      maxY = Math.max(maxY, ry);
    }

    return [minX - 4, minY - 4, maxX + 4, maxY + 4];
  }
  if (type === "sign") {
    const { inner, height } = signBoard(text);
    const half = inner / 2 + 4;
    [left, top, right] = [-half, -22 - height, half];
  }
  let bottom = Math.max(
    0,
    groundOffset(left),
    groundOffset(0),
    groundOffset(right),
  );
  // A trestle's posts may stand well below its anchor, under the ramp it is on.
  if (type === "trestle") bottom = Math.max(bottom, propSpan(type, fit ?? UNFITTED_TRESTLE)[1]);
  if (type === "tyre") bottom = Math.max(bottom, TYRE_SINK);
  if (type === "car-wreck") bottom = Math.max(bottom, WRECK_SINK);
  if (type === "driftwood") bottom = Math.max(bottom, DRIFTWOOD_BOUNDS[3]);
  if (type === "fallen-log") bottom = Math.max(bottom, FALLEN_LOG_BOUNDS[3]);
  if (type === "log-pile") bottom = Math.max(bottom, LOG_PILE_BOUNDS[3]);
  if (type === "snow-rock") bottom = Math.max(bottom, SNOW_ROCK_BOUNDS[3]);
  if (type === "snow-crag") bottom = Math.max(bottom, SNOW_CRAG_BOUNDS[3]);
  if (type === "shipwreck") bottom = Math.max(bottom, SHIPWRECK_BOUNDS[3]);
  if (type === "rubble") bottom = Math.max(bottom, RUBBLE_BOUNDS[3]);
  if (CHIMNEYS[type]) bottom = Math.max(bottom, CHIMNEY_DEPTH);
  if (BATHING_HUTS[type]) bottom = Math.max(bottom, BATHING_HUT_DEPTH);
  if (AGAVE_BOUNDS[type] || type === "dead-tree" || type === "prickly-pear") bottom = Math.max(bottom, ROOT_DEPTH);
  if (type === "fishing-rod") bottom = Math.max(bottom, ROD_REACH + 8);
  if (type === "winch") bottom = Math.max(bottom, WINCH_BOUNDS[3]);
  if (type === "water-wheel") bottom = Math.max(bottom, (fit?.hub ?? 0) + WATER_WHEEL_BOUNDS[3]);
  if (OVERHANGING_PROPS.has(type)) bottom = Math.max(bottom, HANGING_FLOWERS_BOUNDS[3]);
  if (type === "wall-torch") bottom = Math.max(bottom, WALL_TORCH_BOUNDS[3]);
  if (NEON_SIGNS[type]) bottom = Math.max(bottom, NEON_SIGNS[type].bounds[3]);
  if (type === "clothesline-wall") bottom = Math.max(bottom, washingExtent(type, null)[3]);
  if (MEADOW_PLANTS.includes(type)) bottom = Math.max(bottom, MEADOW_BOUNDS[3]);
  if (POTS[type]) bottom = Math.max(bottom, POT_DEPTH);
  if (type === "fountain") bottom = Math.max(bottom, FOUNTAIN_BOUNDS[3]);
  if (CLOCKS[type]) bottom = Math.max(bottom, CLOCKS[type].bounds[3]);
  if (type === "mine-lamp") bottom = Math.max(bottom, MINE_LAMP_BOUNDS[3]);
  if (type === "vulture") bottom = Math.max(bottom, VULTURE_ORBIT.y + 12);
  if (type === "geese") bottom = Math.max(bottom, GEESE_SPAN.side);
  if (PAINTED_PROPS.has(type)) bottom = Math.max(bottom, paintedBounds(type)[3]);
  if (type === "amber-crystal") bottom = Math.max(bottom, AMBER_SHARD_BOUNDS[3]);
  if (CEILING_HANG[type]) bottom = Math.max(bottom, CEILING_HANG[type]);
  if (WATER_HANG[type]) bottom = Math.max(bottom, WATER_HANG[type]);
  // Wall props reach below their anchor, so faded ones need a taller box.
  if (WALL_PROPS.has(type))
    bottom = Math.max(bottom, type === "vines" ? VINE_MAX + 8 : type === "goblins-gold" ? GOLD_REACH : 28);
  if (angle) {
    const reach = Math.max(-left, -top, right, bottom);
    [left, top, right, bottom] = [-reach, -reach, reach, reach];
  }
  return [left - 4, top - 4, right + 4, bottom + 4];
}

const BACKGROUND_STRIP_WIDTH = 512;
const BACKGROUND_STRIP_TOP = 120;
const BACKGROUND_STRIP_HEIGHT = 400;
const BACKGROUND_STRIP_LIMIT = 64;

export function createGameArt(ctx) {
  const tools = createDrawingTools(ctx);
  const { pixelRect, pixelPath, drawPixelDisc, drawPixelText } = tools;
  const spikeSprites = new Map();
  const flowerSprites = new Map();
  const backgroundStrips = new Map();
  let propLayer = null;

  /** The apple at (x, y); `shine` is the diagonal its shine is on (see appleShine), or null. */
  function drawApple(x, y, shine = null) {
    const left = Math.round(x / ART_PIXEL) * ART_PIXEL - 11;
    const top = Math.round(y / ART_PIXEL) * ART_PIXEL - 12;
    for (let row = 0; row < APPLE_SPRITE.length; row++) {
      const line = APPLE_SPRITE[row];
      for (let column = 0; column < line.length; column++) {
        const key = line[column];
        const diagonal = column + row;
        const glint = shine === null ? null
          : diagonal === shine ? APPLE_SHINE.lead
          : diagonal === shine - 1 ? APPLE_SHINE.trail
          : null;
        const color = glint?.[key] ?? APPLE_COLORS[key];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(
          left + column * ART_PIXEL - 1,
          top + row * ART_PIXEL,
          ART_PIXEL,
          ART_PIXEL,
        );
      }
    }
  }

  const FLOWER_COLORS = {
    open: {
      edge: "#b9c4af",
      rim: "#d4dbc6",
      shade: "#e8ecd9",
      petal: "#fffdf4",
      halo: "#fbf0ce",
      ring: "#d9953a",
      core: "#f4c64e",
      glint: "#fff0a8",
    },
    locked: {
      edge: "#758477",
      rim: "#97a596",
      shade: "#b9c4af",
      petal: "#d9dccb",
      halo: "#e8dcb0",
      ring: "#9c8452",
      core: "#c9b27a",
      glint: "#e8dcb0",
    },
  };

  // The petals turn, but rotating a pixel sprite breaks up its edges. So each
  // step of the turn is drawn straight onto the pixel grid instead: every art
  // pixel is tested against the turned petals, and the outline is added
  // afterwards as a ring one pixel wide round whatever they cover, so the
  // flower's edge stays whole at every angle. The light stays put, from the
  // upper right, while the petals turn under it. The petals repeat every
  // eighth of a turn, so that is all that needs drawing.
  const FLOWER_REACH = 22;
  const FLOWER_STEPS = 24;
  // Petal layers: distance out from the centre, half-length, half-width.
  const FLOWER_SHADE = [9.5, 6.5, 2.6];
  const FLOWER_FACE = [10, 5, 2];
  // The last apple opens the flower: it draws its petals in, throws them out
  // in colour, a little too far, and settles. Each step is how far out the
  // petals are, 1 as they rest, and whether they have their colour yet.
  const FLOWER_OPENING_STEP = 0.06;
  const FLOWER_OPENING = [
    [0.85, false],
    [0.7, false],
    [0.85, true],
    [1.1, true],
    [1.2, true],
    [1.1, true],
    [0.95, true],
  ];
  // The pollen thrown off as they open, from this step on: how far out it is.
  const FLOWER_POLLEN_FROM = 3;
  const FLOWER_POLLEN = [20, 26, 30, 34, 36, 38, 38];
  function flowerFrame(locked, step, spread) {
    const key = `${locked ? "locked" : "open"}:${step}:${spread}`;
    if (flowerSprites.has(key)) return flowerSprites.get(key);
    const cells = (FLOWER_REACH * 2) / ART_PIXEL;
    const turn = (step / FLOWER_STEPS) * (TAU / 8);
    const axes = Array.from({ length: 8 }, (_, i) => {
      const angle = turn + (i * TAU) / 8;
      return [Math.cos(angle), Math.sin(angle)];
    });
    const wide = Math.min(1, 0.6 + 0.4 * spread);
    const spreadOut = ([distance, along, across]) => [distance * spread, along * spread, across * wide];
    const faces = spreadOut(FLOWER_FACE), shades = spreadOut(FLOWER_SHADE);
    const covers = ([distance, along, across], px, py) =>
      axes.some(([ux, uy]) => {
        const dx = px - ux * distance, dy = py - uy * distance;
        const u = (dx * ux + dy * uy) / along, v = (dy * ux - dx * uy) / across;
        return u * u + v * v <= 1;
      });
    // Each pixel takes the layer covering at least half of it (four samples).
    const layer = (column, row) => {
      let face = 0, shade = 0;
      for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        const px = (column + sx) * ART_PIXEL - FLOWER_REACH;
        const py = (row + sy) * ART_PIXEL - FLOWER_REACH;
        if (covers(faces, px, py)) face++;
        else if (covers(shades, px, py)) shade++;
      }
      return face >= 2 ? 2 : face + shade >= 2 ? 1 : 0;
    };
    const grid = [];
    for (let row = 0; row < cells; row++)
      for (let column = 0; column < cells; column++) grid.push(layer(column, row));
    const filled = (column, row) =>
      column >= 0 && row >= 0 && column < cells && row < cells && grid[row * cells + column] > 0;
    const c = FLOWER_COLORS[locked ? "locked" : "open"];
    const canvas = createCanvas(cells, cells);
    const context = canvas.getContext("2d");
    for (let row = 0; row < cells; row++)
      for (let column = 0; column < cells; column++) {
        const value = grid[row * cells + column];
        let color = value === 2 ? c.petal : value === 1 ? c.shade : null;
        if (!color) {
          // Side neighbours only, so the outline doesn't bridge the gaps
          // between petals.
          const touching =
            filled(column - 1, row) || filled(column + 1, row) ||
            filled(column, row - 1) || filled(column, row + 1);
          if (!touching) continue;
          // Edges facing the light are softer than those in shadow.
          color = filled(column - 1, row + 1) && !filled(column + 1, row - 1) ? c.rim : c.edge;
        }
        context.fillStyle = color;
        context.fillRect(column, row, 1, 1);
      }
    const frame = { canvas, reach: FLOWER_REACH };
    flowerSprites.set(key, frame);
    return frame;
  }

  // Sparkles twinkling round an open flower: where on the ring, and when.
  const FLOWER_SPARKLES = [
    [-0.7, 0],
    [1.4, 0.35],
    [2.9, 0.7],
  ];

  // `seconds` is the scene's clock, so the flower stops when paused; 0 holds
  // it still, as with reduced motion. `opened` is how many seconds ago the
  // flower began to open, Infinity for one that has long been open and null
  // for one still locked.
  function drawFlag(x, y, opened, seconds) {
    const cx = Math.round(x / ART_PIXEL) * ART_PIXEL;
    const cy = Math.round((y - FINISH_FLOWER_LIFT) / ART_PIXEL) * ART_PIXEL;
    const openingStep = opened === null ? -1 : Math.floor(opened / FLOWER_OPENING_STEP);
    const [spread, colored] = FLOWER_OPENING[openingStep] ?? [1, opened !== null];
    const c = FLOWER_COLORS[colored ? "open" : "locked"];

    if (colored) {
      // A halo that breathes slowly, brighter towards the middle.
      const alpha = ctx.globalAlpha;
      const grown = Math.min(1, spread);
      const breath = seconds ? 0.5 + 0.5 * Math.sin(seconds * 2.2) : 0.5;
      ctx.globalAlpha = alpha * 0.28;
      drawPixelDisc(cx, cy, 26 * grown, c.halo, ART_PIXEL);
      ctx.globalAlpha = alpha * (0.2 + 0.15 * breath);
      drawPixelDisc(cx, cy, 20 * grown, c.halo, ART_PIXEL);
      ctx.globalAlpha = alpha;
    }

    const turn = (seconds * (colored ? 1.6 : 0.35)) % (TAU / 8);
    const step = Math.floor((turn / (TAU / 8)) * FLOWER_STEPS) % FLOWER_STEPS;
    const frame = flowerFrame(!colored, step, spread);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      frame.canvas,
      cx - frame.reach,
      cy - frame.reach,
      frame.reach * 2,
      frame.reach * 2,
    );
    ctx.restore();

    // Centre stays unrotated, so its highlight always faces the sun.
    drawPixelDisc(cx, cy, 7, c.ring, ART_PIXEL);
    drawPixelDisc(cx, cy, 5, c.core, ART_PIXEL);
    pixelRect(cx - 4, cy + 2, 2, 2, c.ring, 2);
    pixelRect(cx, cy - 4, 4, 2, c.glint, 2);
    pixelRect(cx + 2, cy - 2, 2, 2, c.glint, 2);

    const puff = openingStep - FLOWER_POLLEN_FROM;
    if (puff in FLOWER_POLLEN) {
      for (let i = 0; i < 8; i++) {
        // Every other grain flies less far, and is gone sooner.
        const short = i % 2 === 1;
        if (short && puff > 4) continue;
        const angle = ((i + 0.5) * TAU) / 8, far = FLOWER_POLLEN[puff] - (short ? 4 : 0);
        const ux = Math.cos(angle), uy = Math.sin(angle);
        pixelRect(cx + ux * far, cy + uy * far, 2, 2, puff < 4 ? c.glint : c.halo, 2);
        if (puff < 2) pixelRect(cx + ux * (far - 2), cy + uy * (far - 2), 2, 2, c.core, 2);
      }
    }

    // Once open, sparkles twinkle in and out round it; none with reduced motion.
    if (openingStep >= FLOWER_OPENING.length && seconds) {
      for (const [angle, offset] of FLOWER_SPARKLES) {
        const phase = (seconds * 0.8 + offset) % 1;
        if (phase > 0.4) continue;
        const size = phase < 0.1 || phase > 0.3 ? 1 : 2;
        const sx = Math.round((cx + Math.cos(angle) * 23) / 2) * 2;
        const sy = Math.round((cy + Math.sin(angle) * 23) / 2) * 2;
        pixelRect(sx, sy, 2, 2, c.glint, 2);
        if (size > 1)
          for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]])
            pixelRect(sx + dx, sy + dy, 2, 2, c.halo, 2);
      }
    }
  }

  function starPath(context, points, outer, inner) {
    context.beginPath();
    for (let index = 0; index < points * 2; index++) {
      const angle = (index * Math.PI) / points;
      const radius = index % 2 ? inner : outer;
      if (index)
        context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      else context.moveTo(radius, 0);
    }
    context.closePath();
  }

  // The rotating star is rendered once per radius, snapped to its palette, and
  // then rotated with nearest-neighbour sampling so it stays pixel-sharp.
  function spikeSprite(radius) {
    const key = radius.toFixed(2);
    if (spikeSprites.has(key)) return spikeSprites.get(key);
    const reach = Math.ceil((radius + 4) / ART_PIXEL) * ART_PIXEL;
    const size = (reach / ART_PIXEL) * 2;
    const canvas = createCanvas(size, size);
    const context = canvas.getContext("2d");
    context.setTransform(
      1 / ART_PIXEL,
      0,
      0,
      1 / ART_PIXEL,
      size / 2,
      size / 2,
    );
    const points = spikePoints(radius);
    const core = radius * SPIKE_CORE;
    starPath(context, points, radius + SPIKE_TIP, core);
    context.fillStyle = "#263b36";
    context.fill();
    starPath(context, points, radius - 0.5, core * 0.9);
    context.fillStyle = "#b9c4af";
    context.fill();
    const tools = createDrawingTools(context);
    for (let index = 0; index < points; index++) {
      const spoke = (index * TAU) / points;
      tools.pixelPath(
        [
          [Math.cos(spoke) * core * 0.7, Math.sin(spoke) * core * 0.7],
          [Math.cos(spoke) * (radius - 4), Math.sin(spoke) * (radius - 4)],
        ],
        "#e8ecd9",
        1,
        ART_PIXEL,
      );
    }
    quantizeToPalette(context, size, size, ["#263b36", "#b9c4af", "#e8ecd9"]);
    const sprite = { canvas, reach };
    spikeSprites.set(key, sprite);
    return sprite;
  }

  function drawSpike(x, y, radius = 18, angle = 0) {
    const core = radius * SPIKE_CORE;
    const cx = Math.round(x / ART_PIXEL) * ART_PIXEL,
      cy = Math.round(y / ART_PIXEL) * ART_PIXEL;
    const sprite = spikeSprite(radius);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.drawImage(
      sprite.canvas,
      -sprite.reach,
      -sprite.reach,
      sprite.reach * 2,
      sprite.reach * 2,
    );
    ctx.restore();
    drawPixelDisc(cx, cy, core + 1.5, "#263b36", ART_PIXEL);
    drawPixelDisc(cx, cy, core - 0.5, "#c7442f", ART_PIXEL);
    drawPixelDisc(
      cx - core * 0.15,
      cy - core * 0.15,
      core * 0.65,
      "#ed7050",
      ART_PIXEL,
    );
    pixelRect(
      cx - core * 0.55,
      cy - core * 0.6,
      Math.max(2, core * 0.35),
      Math.max(2, core * 0.25),
      "#ffc295",
      2,
    );
    pixelRect(cx - 2, cy - 2, 4, 4, "#263b36", 2);
    pixelRect(
      cx + Math.cos(angle) * core * 0.45 - 1,
      cy + Math.sin(angle) * core * 0.45 - 1,
      2,
      2,
      "#7c2b24",
      2,
    );
  }

  /**
   * A body of water from its open columns (see `waterColumns`): see-through
   * blue, darker deeper down, under a thin light line where it meets the air
   * with glints drifting along it, and foam against the banks. `surface` is
   * the ride's water surface (see `createWaterSurface`), which moves the line
   * and adds foam where it is windblown or churned up; without it the water
   * lies flat. `time` moves the glints.
   */
  function drawWater(body, columns, surface = null, time = 0) {
    ctx.save();
    const top = Math.round(body.y / ART_PIXEL) * ART_PIXEL;
    const open = columns.map(({ segments }) => Math.abs(segments[0][0] - body.y) < 0.5);
    // Whether the column `away` from `index` is open surface right next to it.
    const surfaceAt = (index, away) => open[index + away] && columns[index + away].x === columns[index].x + away * ART_PIXEL;
    columns.forEach(({ x, segments }, index) => {
      for (const [segmentTop, bottom] of segments) {
        const atSurface = segmentTop === segments[0][0] && open[index];
        const sample = atSurface && surface ? surface.sample(x, body.y) : null;
        const y0 = atSurface ? top + (sample?.offset ?? 0) : Math.round(segmentTop / ART_PIXEL) * ART_PIXEL;
        const y1 = Math.round(bottom / ART_PIXEL) * ART_PIXEL;
        if (y1 <= y0) continue;
        ctx.fillStyle = WATER_COLORS.body;
        ctx.fillRect(x, y0, ART_PIXEL, y1 - y0);
        // The deeper water rises and falls with the waves over it.
        const deep = Math.max(y0, top + (sample?.offset ?? 0) + 18);
        if (y1 > deep) {
          ctx.fillStyle = WATER_COLORS.deep;
          ctx.fillRect(x, deep, ART_PIXEL, y1 - deep);
        }
        if (!atSurface) continue;
        const bank = !surfaceAt(index, -1) || !surfaceAt(index, 1)
          || (surfaceAt(index, -1) && !surfaceAt(index - 1, -1))
          || (surfaceAt(index, 1) && !surfaceAt(index + 1, 1));
        const foam = bank || sample?.foam || surfaceGlint(x, time);
        ctx.fillStyle = foam ? WATER_COLORS.foam : WATER_COLORS.shine;
        ctx.fillRect(x, y0, ART_PIXEL, ART_PIXEL);
      }
    });
    ctx.restore();
  }

  // Parallax layers are static in their own scroll space, so each is cached as
  // 512-unit strips that are blitted at the layer's scroll offset.
  function backgroundStrip(layer, index) {
    const key = `${layer.key}|${index}`;
    if (backgroundStrips.has(key)) {
      const strip = backgroundStrips.get(key);
      backgroundStrips.delete(key);
      backgroundStrips.set(key, strip);
      return strip;
    }
    const canvas = createCanvas(
      BACKGROUND_STRIP_WIDTH / ART_PIXEL,
      BACKGROUND_STRIP_HEIGHT / ART_PIXEL,
    );
    const context = canvas.getContext("2d");
    const left = index * BACKGROUND_STRIP_WIDTH;
    context.setTransform(
      1 / ART_PIXEL,
      0,
      0,
      1 / ART_PIXEL,
      -left / ART_PIXEL,
      -BACKGROUND_STRIP_TOP / ART_PIXEL,
    );
    const tools = createDrawingTools(context);
    const bottom = BACKGROUND_STRIP_TOP + BACKGROUND_STRIP_HEIGHT;
    const step = layer.step || 8;
    for (
      let worldX = left - step;
      worldX < left + BACKGROUND_STRIP_WIDTH;
      worldX += step
    ) {
      const y = Math.round(layer.shape(worldX) / 4) * 4;
      // Reset every column: `column` hooks paint windows in other colours.
      context.fillStyle = layer.color;
      context.fillRect(worldX, y, step, bottom - y);
      layer.column?.(context, worldX, y, step);
    }
    layer.decorate?.(tools, left, left + BACKGROUND_STRIP_WIDTH);
    backgroundStrips.set(key, canvas);
    if (backgroundStrips.size > BACKGROUND_STRIP_LIMIT)
      backgroundStrips.delete(backgroundStrips.keys().next().value);
    return canvas;
  }

  /**
   * `smooth` is for contexts that map world units to many device pixels: shapes
   * keep their pixel grid but are placed at their exact scroll position.
   * Returns how much of the sun the clouds hide, 0…1.
   */
  function drawBackground({
    width,
    height,
    palette,
    cameraX = 0,
    cameraY = 0,
    full = true,
    smooth = false,
    // Seconds on the scene's clock, for the clouds drifting in the wind.
    sceneTime = 0,
  }) {
    // Offsets land on whole device pixels so pixel rows never blend at their seams.
    const deviceScale = smooth ? ctx.getTransform().a : 1 / ART_PIXEL;
    const snap = (value) => Math.round(value * deviceScale) / deviceScale;
    // Draws pixel-snapped art around (x, y), then shifts it by the snapping error.
    const placed = (x, y, grid, draw) => {
      if (!smooth) {
        draw(x, y);
        return;
      }
      const gx = Math.round(x / grid) * grid,
        gy = Math.round(y / grid) * grid;
      ctx.save();
      ctx.translate(snap(x - gx), snap(y - gy));
      draw(gx, gy);
      ctx.restore();
    };
    const weather = palette.weather || {};
    const rain = Math.max(0, Math.min(1, Number(weather.rain) || 0));
    const lightning = Math.max(0, Math.min(1, Number(weather.lightning) || 0));
    const cloudiness = Math.max(0, Math.min(1, weather.clouds ?? 0.35));
    const time = timeOfDayPalette(palette);
    const light = sunLight({
      width,
      cameraX,
      cameraY,
      weather,
      timeOfDay: palette.timeOfDay,
    });
    const storminess = Math.max(rain, lightning);
    const fog = fogAmount(weather);
    let sunCover = 0;
    // Fog washes over everything drawn so far, so each layer further back
    // ends up behind more of it.
    const fogWash = (amount) => {
      if (!fog) return;
      ctx.save();
      ctx.globalAlpha = fog * amount;
      ctx.fillStyle = fogColor(palette);
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    };

    // Sky: one colour, or a banded gradient on the 4-unit grid.
    if (time.skyTop === time.sky) {
      ctx.fillStyle = time.sky;
      ctx.fillRect(0, 0, width, height);
    } else {
      const bands = 10;
      const horizon = height * 0.75;
      for (let i = 0; i < bands; i++) {
        const top = Math.round(((i * horizon) / bands) / 4) * 4;
        const bottom =
          i === bands - 1
            ? height
            : Math.round((((i + 1) * horizon) / bands) / 4) * 4;
        ctx.fillStyle = mixHex(time.skyTop, time.sky, i / (bands - 1));
        ctx.fillRect(0, top, width, bottom - top);
      }
    }

    // Fixed stars, fading in after sunset; the hills drawn later cover the
    // low ones.
    if (time.stars > 0) {
      ctx.save();
      ctx.globalAlpha = (1 - cloudiness * 0.7) * time.stars;
      const span = width + 200;
      const rise = Math.max(cameraY, -SUN_CLIMB_LIMIT) * 0.04;
      for (let i = 0; i < 70; i++) {
        const a = Math.sin(i * 91.7) * 43758.5453,
          b = Math.sin(i * 47.3 + 3) * 24634.6345;
        const wrapped =
          (((a - Math.floor(a)) * span - cameraX * 0.01) % span + span) % span;
        const sx = wrapped - 100;
        const sy = (b - Math.floor(b)) * height * 0.6 - rise;
        pixelRect(sx, sy, 2, 2, i % 4 ? "#c9d2e8" : "#fffbe8", 2);
      }
      ctx.restore();
    }

    if (light.sunshine > 0) {
      ctx.save();
      // Round midnight the moon is up; in the hours either side it fades in
      // as the sun goes down, or out as it comes up.
      if (time.moon >= 0.5) {
        ctx.globalAlpha = 0.95 * (1 - cloudiness * 0.4) * time.moon;
        placed(light.x, light.y, 4, (x, y) => {
          drawPixelDisc(x, y, 22, time.sun, 4);
          drawPixelDisc(x - 8, y - 4, 6, time.crater, 4);
          drawPixelDisc(x + 6, y + 8, 4, time.crater, 4);
        });
      } else {
        ctx.globalAlpha = light.strength * (1 - time.moon);
        // A sun strong enough to glare is a step lighter.
        const color = mixHex(time.sun, "#ffffff", SUN_LIGHTEN * glareStrength(palette));
        placed(light.x, light.y, 4, (x, y) => drawPixelDisc(x, y, light.radius, color, 4));
      }
      ctx.restore();
    }
    if (cloudiness > 0) {
      // The clouds drift downwind, so the view moves through them upwind.
      const drift = resolveWeather(weather);
      const stormy = storminess > 0.15;
      const overcast = Math.max(0, (cloudiness - 0.8) / 0.2);
      // A closing overcast shuts out the sunset's colours, greying the cloud.
      const tinted = stormy ? time.stormCloud : mixHex(time.cloud, time.stormCloud, overcast * 0.5);
      const [r, g, b] = parseColor(tinted);
      const grey = Math.round(r * 0.3 + g * 0.59 + b * 0.11)
        .toString(16)
        .padStart(2, "0");
      const cloudColor = mixHex(tinted, `#${grey}${grey}${grey}`, overcast * 0.6);
      const sky = cloudSky({
        width,
        height,
        cameraX,
        cameraY,
        drift: windSign(drift) * drift.wind * CLOUD_DRIFT * sceneTime,
        cover: cloudiness,
        colors: {
          cloud: cloudColor,
          storm: time.stormCloud,
          sky: time.sky,
          skyTop: time.skyTop,
          sun: time.sun,
          stormy,
          // A low sun tints the clouds and lights them from below.
          warmth: Math.max(0, Math.min(1, time.sunDrop / LOW_SUN_DROP)) * (1 - time.moon),
          night: time.moon > 0.5,
        },
        sun: light,
      });
      sunCover = sky.sunCover;
      // The sun or moon shows through the clouds in front of it. The glow
      // fades with the sun setting; the moon's is smaller and fainter.
      const glow =
        light.sunshine > 0
          ? mixHex(mixHex(cloudColor, "#ffffff", 0.4), time.sun, (0.45 - time.moon * 0.25) * light.sunshine)
          : null;
      const glowAt = { x: snap(light.x), y: snap(light.y), radius: light.radius * (1 - time.moon * 0.3) };
      for (const layer of sky.layers) {
        const x = snap(-layer.offsetX),
          y = snap(-layer.offsetY);
        ctx.drawImage(layer.canvas, x, y, layer.canvas.width * CLOUD_CELL, layer.canvas.height * CLOUD_CELL);
        // Through a thick overcast or rain the light is only a faint smudge.
        if (glow) drawCloudGlow(ctx, layer.canvas, x, y, glowAt, glow, Math.max(0.2, 1 - overcast * 0.55 - storminess * 0.35));
      }
    }

    if (full) {
      const theme = BACKDROPS.includes(palette.backdrop)
        ? palette.backdrop
        : "hills";
      const layers = backdropLayers(theme, backdropColors(palette, time));
      for (const layer of layers) {
        fogWash(0.45);
        const offsetX = snap(cameraX * layer.parallax);
        const offsetY = snap(Math.min(cameraY, BACKDROP_SINK_LIMIT) * layer.parallax);
        const first = Math.floor(offsetX / BACKGROUND_STRIP_WIDTH);
        const last = Math.floor((offsetX + width) / BACKGROUND_STRIP_WIDTH);
        const stripTop = BACKGROUND_STRIP_TOP - offsetY;
        const below = stripTop + BACKGROUND_STRIP_HEIGHT;
        if (stripTop < height && below > 0)
          for (let index = first; index <= last; index++) {
            ctx.drawImage(
              backgroundStrip(layer, index),
              index * BACKGROUND_STRIP_WIDTH - offsetX,
              stripTop,
              BACKGROUND_STRIP_WIDTH,
              BACKGROUND_STRIP_HEIGHT,
            );
          }
        if (below < height) {
          ctx.fillStyle = layer.color;
          ctx.fillRect(0, below, width, height - below);
        }
      }
      fogWash(0.45);
    } else fogWash(0.5);
    if (storminess > 0) {
      ctx.fillStyle = `rgba(38, 55, 62, ${storminess * 0.2})`;
      ctx.fillRect(0, 0, width, height);
    }
    return sunCover;
  }

  /**
   * Colour-grades everything already drawn in the box, for the time of day.
   * Rain softens it so the two never stack too dark. Returns true when bright
   * gameplay objects (apples, the finish) should be drawn again on top.
   */
  function drawTimeTint(palette, x, y, width, height) {
    const time = timeOfDayPalette(palette);
    if (!time.tint) return false;
    const rain = Math.max(
      0,
      Math.min(1, Number(palette.weather?.rain) || 0),
    );
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 1 - rain * 0.35;
    ctx.fillStyle = time.tint;
    ctx.fillRect(x, y, width, height);
    ctx.restore();
    return time.glow;
  }

  function rectDownTo(x, top, width, color, pixel, groundOffset) {
    for (let column = 0; column < width; column += pixel) {
      const bottom = groundOffset(x + column + pixel / 2);
      if (bottom <= top) continue;
      pixelRect(x + column, top, pixel, bottom - top, color, pixel);
    }
  }

  function rectAboveGround(x, y, width, height, color, pixel, groundOffset) {
    for (let column = 0; column < width; column += pixel) {
      const bottom = Math.min(y + height, groundOffset(x + column + pixel / 2));
      if (bottom <= y) continue;
      pixelRect(x + column, y, pixel, bottom - y, color, pixel);
    }
  }

  const LEAF = { stem: "#3d6452", dark: "#477158", mid: "#568061", light: "#618b66" };
  const BARK = { dark: "#4d3f2f", base: "#66543f", light: "#856d4f", tip: "#aa8a60" };

  // A fixed 0…1 value per prop and index, so wall props never flicker.
  const propNoise = (x, n) => {
    const s = Math.sin(n * 127.1 + x * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Where a watchtower at (x, y) points its searchlight, in its own frame:
  // locked on to the rider at (riderX, riderY) once close, sweeping otherwise.
  function searchlightAimAt(time, x, y, riderX, riderY) {
    const dx = Number.isFinite(riderX) ? riderX - x - SEARCHLIGHT.x : null;
    const dy = Number.isFinite(riderY) ? riderY - (y + SEARCHLIGHT.y) : null;
    return searchlightAim(time, propNoise(x, 22), dx, dy);
  }

  // Hanging from a cliff's top corner. `wall.drop` is the free fall below.
  // `swing` (radians, see hangingSwing) swings the strands from the lip,
  // a little out of step with each other.
  function drawVines(x, wall, swing = 0) {
    const length = Math.max(24, Math.min(VINE_MAX, wall?.drop || 56));
    const lean = (wall?.side || 0) * 2;
    // Leafy clump over the lip.
    pixelRect(-10, -4, 20, 4, LEAF.dark, 2);
    pixelRect(-6, -6, 12, 2, LEAF.mid, 2);
    pixelRect(0, -6, 4, 2, LEAF.light, 2);
    [-6, 0, 6].forEach((offset, index) => {
      const reach = Math.round((length * (0.55 + propNoise(x, index) * 0.45)) / 2) * 2;
      const out = Math.sin(swing * (1 - index * 0.15));
      const sway = (py) => Math.round(Math.sin((py + index * 9) * 0.12) * 1.2) * 2 + Math.round((out * py) / 2) * 2;
      const stemX = offset + lean;
      for (let py = 0; py < reach; py += 2) {
        const sx = stemX + sway(py);
        pixelRect(sx, py, 2, 2, LEAF.stem, 2);
        if ((py / 2 + index) % 4 === 0) {
          const side = Math.floor(py / 8) % 2 ? -2 : 2;
          pixelRect(sx + side, py, 2, 2, side > 0 ? LEAF.light : LEAF.dark, 2);
          pixelRect(sx + side, py + 2, 2, 2, LEAF.mid, 2);
        }
      }
      const tipX = stemX + sway(reach);
      pixelRect(tipX - 2, reach, 6, 2, LEAF.mid, 2);
      pixelRect(tipX, reach + 2, 2, 2, LEAF.dark, 2);
    });
  }

  // Drawn growing toward +x; the caller mirrors it for faces the other way.
  function drawRoots(x) {
    pixelRect(-2, -10, 6, 22, BARK.dark, 2);
    const roots = [
      { y: -8, reach: 16 + propNoise(x, 1) * 8, droop: -4 },
      { y: 0, reach: 22 + propNoise(x, 2) * 8, droop: 6 },
      { y: 8, reach: 12 + propNoise(x, 3) * 6, droop: 14 },
    ];
    for (const root of roots) {
      const points = [
        [0, root.y],
        [root.reach * 0.4, root.y - 2],
        [root.reach * 0.75, root.y + root.droop * 0.4],
        [root.reach, root.y + root.droop],
      ];
      pixelPath(points, BARK.base, 2, 2);
      pixelPath(points.slice(0, 3).map(([px, py]) => [px, py - 2]), BARK.light, 1, 2);
      const [tx, ty] = points[3];
      pixelPath([[tx, ty], [tx + 2, ty + 6]], BARK.tip, 1, 2);
    }
  }

  // A colony roosting on the roof, or scattering once startled
  // (`scene.flight`): each bat flutters off on its own path, away from the rider.
  function drawBats(x, scene) {
    const tools = { pixelRect };
    const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
    const flight = scene.flight;
    BAT_ROOSTS.forEach(([bx, by], index) => {
      if (!flight) {
        // Now and then one stretches a wing.
        const time = scene.time || 0;
        const stretch = time > 0 && (time + propNoise(x, index + 5) * 11) % 6 < 0.5;
        drawBatHanging(tools, bx, by, stretch);
        return;
      }
      const age = flight.age;
      const speed = 60 + propNoise(x, index + 8) * 50;
      const climb = [-1.1, 0.5, -0.2][index % 3] * 50;
      const dx = flight.dir * (speed * age + 50 * age * age) * (index === 1 ? 0.8 : 1);
      // A short drop off the roof, then a jinking flight.
      const dy = 10 * Math.min(age, 0.2) / 0.2 + climb * age + Math.sin(age * 11 + index * 2) * 6;
      ctx.save();
      ctx.translate(snap(bx + 2 + dx), snap(by + 8 + dy));
      ctx.scale(flight.dir, 1);
      drawBatFlying(tools, Math.floor(age * 16 + index) % 2 === 0);
      ctx.restore();
    });
  }

  // A water prop at (x, y) where its fit puts it (see waterFit): lily pads and
  // ducks riding the ripples on the surface (`scene.water`, the ride's water
  // surface; flat without it), a fish swimming to and fro and darting
  // off once startled (`scene.flight`), and seaweed and reeds swaying on the bed.
  function drawWaterProp(type, x, y, fit, mirrored, groundOffset, scene) {
    const tools = { pixelRect };
    const time = scene.time || 0;
    const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
    const worldX = (local) => x + (mirrored ? -local : local);
    if (SURFACE_PROPS.has(type)) {
      const afloat = Number.isFinite(fit?.surface);
      ctx.translate(0, afloat ? snap(fit.surface) : 0);
      const wave = (local) => (afloat && scene.water ? scene.water.offset(worldX(local), y + fit.surface) : 0);
      if (type === "lily") {
        // Just clear of the surface line, so the pads lie on the water.
        ctx.translate(0, -2);
        drawLily(tools, wave);
        return;
      }
      if (type === "frog") {
        // On its own pad, riding the ripples; startled, it leaps away from
        // the rider into the water, leaving rings and its empty pad.
        const lift = snap(wave(0));
        ctx.translate(0, -2);
        drawFrogPad(tools, lift);
        const flight = scene.flight;
        if (flight) {
          const dir = flight.dir * (mirrored ? -1 : 1);
          const leap = frogLeap(flight.age, dir);
          if (leap.flying) {
            ctx.translate(leap.dx, lift - 2 + leap.dy);
            ctx.scale(dir, 1);
            drawFrog(tools, false, true);
          } else if (leap.rings < 1.2) {
            const base = ctx.globalAlpha;
            ctx.globalAlpha = base * (1 - leap.rings / 1.2);
            for (const spread of [4 + leap.rings * 22, 2 + leap.rings * 12]) {
              const r = snap(spread);
              pixelRect(leap.dx - r, 2, 4, 2, WATER_RING, 2);
              pixelRect(leap.dx + r - 2, 2, 4, 2, WATER_RING, 2);
            }
            ctx.globalAlpha = base;
          }
          return;
        }
        ctx.translate(0, lift - 2);
        // Now and then it blinks.
        drawFrog(tools, time > 0 && (time + waterPropNoise(x, 6) * 5) % 4 < 0.15);
        return;
      }
      if (type === "boat") {
        // Moored, bobbing with the ripples, low in the water.
        ctx.translate(0, snap(wave(0)) + 2);
        drawBoat({ pixelRect, pixelPath });
        return;
      }
      if (type === "mooring-posts") {
        // Driven into the bed, so they stay put as the water moves.
        const depths = fit?.depths ?? [0, 0];
        drawToGround(canopySprite(type), (local) => (local < 0 ? depths[0] : depths[1]) + 8);
        return;
      }
      if (BUOYS[type]) {
        const { wind } = propWind(scene);
        ctx.translate(0, snap(wave(0)));
        drawCanopy(type, buoyTilt(time, wind, propNoise(x, 96)));
        return;
      }
      if (type === "dragonfly") {
        // A pair hovering and darting over the water, on warm days only:
        // never in rain, snow or a gale.
        const weather = scene.weather;
        if (weather?.rain > 0.1 || weather?.snow > 0.1 || weather?.wind > 0.7) return;
        for (const index of [0, 1]) {
          const fly = dragonflyAt(time, waterPropNoise(x, 8), index);
          ctx.save();
          ctx.translate(fly.x, fly.y - 4);
          ctx.scale(fly.dir, 1);
          drawDragonfly(tools, time > 0 && Math.floor(time * 24 + index) % 2 === 0);
          ctx.restore();
        }
        return;
      }
      const flight = scene.flight;
      if (flight) {
        const age = flight.age;
        const dir = flight.dir * (mirrored ? -1 : 1);
        const at = duckFlight(age, dir);
        ctx.translate(snap(at.x), snap(wave(0) + at.y));
        ctx.scale(dir, 1);
        drawDuckFlying(tools, Math.floor(age * 10) % 2 === 0);
        return;
      }
      // Sitting low, with the foam at its waterline. Now and then it dabbles.
      ctx.translate(0, wave(2) + 2);
      drawDuckFloating(tools, time > 0 && (time + waterPropNoise(x, 4) * 9) % 7 < 0.9);
      return;
    }
    if (type === "fish") {
      // Swims in world directions, whichever way it was placed facing.
      if (mirrored) ctx.scale(-1, 1);
      ctx.translate(0, snap(fit?.swim ?? 0));
      const flight = scene.flight;
      if (flight) {
        const age = flight.age;
        const dart = fishDart(fit, flight.from || { dx: 0, dy: 0 }, flight.dir, age);
        ctx.globalAlpha *= Math.max(0, 1 - age / FISH_DART);
        ctx.translate(snap(dart.dx), snap(dart.dy));
        ctx.scale(flight.dir, 1);
        drawFish(tools, Math.floor(age * 20) % 2 === 0);
        return;
      }
      const swim = fishSwim(x, fit, time, mirrored);
      ctx.translate(snap(swim.dx), swim.dy);
      ctx.scale(swim.dir, 1);
      drawFish(tools, time > 0 && Math.floor(time * 5 + waterPropNoise(x, 5) * 5) % 2 === 0);
      return;
    }
    ctx.translate(0, snap(fit?.bed ?? 0));
    if (type === "bubbles") {
      // Now and then a string of bubbles rises from the bed and pops.
      drawBubbles(tools, risingBubbles(time, fit?.rise ?? null, waterPropNoise(x, 9)));
      return;
    }
    const floor = fit?.floor;
    const ground = floor
      ? (local) => {
          const world = mirrored ? -local : local;
          return floor[Math.max(0, Math.min(floor.length - 1, Math.round((world + BED_HALF) / 2)))];
        }
      : groundOffset;
    const height = fit?.height ?? (type === "reeds" ? reedHeight(null) : seaweedHeight(null));
    if (type === "reeds") {
      const { wind, downwind } = propWind(scene, mirrored);
      drawReeds(tools, height, time, x, ground, wind, downwind);
    }
    else drawSeaweed(tools, height, time, x, ground);
  }

  // Heat haze: in play (time > 0) the rows of the scene already drawn behind
  // it are nudged one art pixel to and fro, strongest near the ground, under
  // faint rising glare and a mirage of sky lying on the ground. Standing still
  // (in the editor) only the glare and mirage show.
  function drawHeatHaze(x, scene, groundOffset) {
    const time = scene.time || 0;
    const phase = propNoise(x, 9);
    const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
    const base = snap(groundOffset(0));
    const rows = HAZE_RISE / ART_PIXEL;
    const transform = ctx.getTransform();
    if (time > 0 && !transform.b && !transform.c && ctx.canvas) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (let row = 0; row < rows; row++) {
        const shift = hazeShift(row, time, phase);
        if (!shift) continue;
        // The shimmer narrows as it rises.
        const half = snap(HAZE_HALF * (1 - (row / rows) * 0.45));
        const ends = [-half, half].map((local) => Math.round(transform.a * local + transform.e));
        const top = Math.round(transform.d * (base - (row + 1) * ART_PIXEL) + transform.f);
        const height = Math.round(transform.d * ART_PIXEL);
        const left = Math.max(0, Math.min(...ends));
        const width = Math.min(ctx.canvas.width, Math.max(...ends)) - left;
        if (width <= 0 || height <= 0 || top < 0 || top + height > ctx.canvas.height) continue;
        const nudge = Math.round(shift * Math.abs(transform.a) * ART_PIXEL);
        ctx.drawImage(ctx.canvas, left, top, width, height, left + nudge, top, width, height);
      }
      ctx.restore();
    }
    const alpha = ctx.globalAlpha;
    for (const streak of hazeStreaks(time, phase)) {
      if (streak.alpha <= 0.01) continue;
      ctx.globalAlpha = alpha * streak.alpha;
      pixelRect(streak.x - streak.width / 2, base + streak.y, streak.width, 2, HAZE.glare, 2);
    }
    // The mirage: patches of pale sky lying on the ground, fading at the ends.
    for (let sx = -HAZE_HALF + 16; sx < HAZE_HALF - 16; sx += 8) {
      const edge = 1 - Math.abs(sx + 4) / (HAZE_HALF - 12);
      const flicker = 0.6 + 0.4 * Math.sin(time * 2.4 + sx * 0.13 + phase * 6);
      ctx.globalAlpha = alpha * Math.max(0, edge) * flicker * 0.4;
      const ground = snap(groundOffset(sx + 4));
      pixelRect(sx, ground - 2, 8, 2, HAZE.mirage, 2);
      if (edge > 0.5) pixelRect(sx + 2, ground - 4, 4, 2, HAZE.mirage, 2);
    }
    ctx.globalAlpha = alpha;
  }

  // Framed board lit from the right, growing upward from `bottom`. `x` must be
  // even; the board and every line centre on x + 1, the middle of the post.
  function drawBoard(x, bottom, text) {
    const { lines, inner, height } = signBoard(text);
    const top = bottom - height;
    const left = x + 1 - inner / 2;
    const outer = inner + 4;
    pixelRect(left - 2, top, outer, height, "#856d4f", 2);
    pixelRect(left - 2, top, outer, 2, "#aa8a60", 2);
    pixelRect(left + inner, top, 2, height, "#aa8a60", 2);
    pixelRect(left - 2, top, 2, height, "#66543f", 2);
    pixelRect(left - 2, bottom - 2, outer, 2, "#66543f", 2);
    pixelRect(left, top + 2, inner, height - 4, "#f4e9d1", 2);
    lines.forEach((line, index) =>
      drawPixelText(line, x + 1, top + 6 + index * 12, "#365345"),
    );
  }

  // The snow a shake knocks off a snowy pine: clumps falling and breaking
  // up, powder bursting off the bough tips, and a cloud where it lands.
  function drawPineSnowFall(shake, x, groundOffset) {
    const base = ctx.globalAlpha;
    for (const flake of pineSnowFall(shake, (n) => propNoise(x, n), groundOffset)) {
      ctx.globalAlpha = base * flake.alpha;
      pixelRect(flake.x, flake.y, flake.size, flake.size, flake.color, 2);
    }
    const puffs = pineSnowPuffs(shake);
    for (const puff of puffs.tips) {
      ctx.globalAlpha = base * puff.alpha;
      drawPixelDisc(puff.x, puff.y, puff.radius, SNOW.light, 2);
    }
    for (const puff of puffs.ground) {
      ctx.globalAlpha = base * puff.alpha;
      drawPixelDisc(puff.x, groundOffset(puff.x) + puff.y, puff.radius, SNOW.light, 2);
    }
    ctx.globalAlpha = base;
  }

  /**
   * How long a lantern's chain is, from the roof (`fit` as from propWallFit)
   * down to its ring, and how far it has swung (see hangingSwing). One with
   * no roof over it stands on its anchor instead.
   */
  function lanternHang(fit, scene, x, y) {
    if (!Number.isFinite(fit?.ceiling)) return { chain: 0, swing: 0 };
    const roof = Math.round(fit.ceiling / 2) * 2;
    const chain = Math.max(0, Math.round((fit.body || 0) / 2) * 2 + LANTERN_TOP - roof);
    const swing = hangingSwing(scene.time || 0, propWind(scene, false).wind, scene.landing, x, y + roof, propNoise(x, 58));
    return { chain, swing };
  }

  /** How far a tent's door flaps at x blow, for drawTentFlaps (see tentFlapSway). */
  function tentFlaps(scene, x) {
    const { wind, downwind } = propWind(scene);
    const phase = propNoise(x, 57);
    return (side) => tentFlapSway(scene.time || 0, wind, downwind, phase, side);
  }

  /**
   * How far the wind bends the top of a tree or bush at x (see treeSway),
   * scaled by `scale`: bushes stir half as much as trees.
   */
  function windSwayOf(scene, x, scale = 1) {
    const { wind, downwind } = propWind(scene);
    return scale * treeSway(scene.time || 0, wind, downwind, x, propNoise(x, 50));
  }

  /**
   * A crown bent by the wind, `top` world units at its top (see treeSway):
   * drawn from a sprite whose clumps were bent as it was drawn (see
   * bentTools in plant-props.js), one cached for each whole unit of bend.
   */
  function drawSwayingCanopy(type, top) {
    drawCanopy(type, Math.max(-TREE_SWAY_MAX, Math.min(TREE_SWAY_MAX, Math.round(top))));
  }

  function drawCanopy(type, variant = 0) {
    drawSprite(canopySprite(type, variant));
  }

  /** Draws a sprite with every column moved up or down to the ground under it, in strips wherever the ground is level. */
  function drawAlongGround(sprite, groundOffset) {
    ctx.imageSmoothingEnabled = false;
    const { canvas, left, top, width, height } = sprite;
    const groundAt = (x) => Math.round(groundOffset(x + ART_PIXEL / 2) / ART_PIXEL) * ART_PIXEL;
    for (let x = left; x < left + width; ) {
      const ground = groundAt(x);
      let end = x + ART_PIXEL;
      while (end < left + width && groundAt(end) === ground) end += ART_PIXEL;
      ctx.drawImage(canvas, (x - left) / ART_PIXEL, 0, (end - x) / ART_PIXEL, height / ART_PIXEL, x, top + ground, end - x, height);
      x = end;
    }
  }

  /** Draws a sprite cut off along the ground, in strips wherever the ground is level. */
  function drawToGround(sprite, groundOffset) {
    ctx.imageSmoothingEnabled = false;
    const { canvas, left, top, width } = sprite;
    const groundAt = (x) => Math.round(groundOffset(x + ART_PIXEL / 2) / ART_PIXEL) * ART_PIXEL;
    for (let x = left; x < left + width; ) {
      const ground = groundAt(x);
      let end = x + ART_PIXEL;
      while (end < left + width && groundAt(end) === ground) end += ART_PIXEL;
      const height = Math.min(sprite.height, ground - top);
      if (height > 0)
        ctx.drawImage(canvas, (x - left) / ART_PIXEL, 0, (end - x) / ART_PIXEL, height / ART_PIXEL, x, top, end - x, height);
      x = end;
    }
  }

  function drawSprite(sprite) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      sprite.canvas,
      sprite.left,
      sprite.top,
      sprite.width,
      sprite.height,
    );
  }

  // A translucent prop is drawn opaque into a scratch layer on the same device
  // pixel grid and then blended once, so overlapping shapes inside it do not
  // stack up into darker, more solid patches.
  function drawPropLayer(
    type,
    x,
    y,
    alpha,
    slope,
    groundOffset,
    text,
    wall,
    flip,
    scene,
    rotation,
  ) {
    const transform = ctx.getTransform();
    if (transform.b || transform.c) return false;
    const [left, top, right, bottom] = propBounds(
      type,
      propDrawAngle(type, slope) + rotation,
      groundOffset,
      text,
      flip,
      wall,
    );
    const anchorX = Math.round(x / 2) * 2,
      anchorY = Math.round(y / 2) * 2;
    const deviceX = (value) => transform.a * (anchorX + value) + transform.e;
    const deviceY = (value) => transform.d * (anchorY + value) + transform.f;
    const x0 = Math.max(0, Math.floor(Math.min(deviceX(left), deviceX(right))));
    const y0 = Math.max(0, Math.floor(Math.min(deviceY(top), deviceY(bottom))));
    const x1 = Math.min(
      ctx.canvas.width,
      Math.ceil(Math.max(deviceX(left), deviceX(right))),
    );
    const y1 = Math.min(
      ctx.canvas.height,
      Math.ceil(Math.max(deviceY(top), deviceY(bottom))),
    );
    if (x1 <= x0 || y1 <= y0) return true;
    const width = x1 - x0,
      height = y1 - y0;
    if (!propLayer) {
      const canvas = createCanvas(width, height);
      const context = canvas.getContext("2d");
      propLayer = { canvas, context, art: createGameArt(context) };
    }
    const { canvas, art } = propLayer;
    prepareLayer(propLayer, ctx.canvas, { width, height, transform, x0, y0 });
    art.drawProp(type, x, y, 1, slope, groundOffset, text, wall, flip, scene, rotation);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(canvas, 0, 0, width, height, x0, y0, width, height);
    ctx.restore();
    return true;
  }

  // Puffs of smoke from chimneySmoke, each shaded at its lower left, faded
  // by `alpha`: the hut's chimney, a fireplace and the smoke prop.
  function drawSmokePuffs(puffs, alpha = 1) {
    const base = ctx.globalAlpha;
    for (const puff of puffs) {
      ctx.globalAlpha = base * puff.alpha * alpha;
      drawPixelDisc(puff.x - 2, puff.y + 2, puff.radius, SMOKE.shade, 2);
      drawPixelDisc(puff.x, puff.y, Math.max(2, puff.radius - 2), SMOKE.light, 2);
    }
    ctx.globalAlpha = base;
  }

  function drawProp(
    type,
    x,
    y,
    alpha = 1,
    slope = 0,
    groundOffset = () => 0,
    text = "",
    wall = null,
    flip = false,
    scene = NO_SCENE,
    rotation = 0,
  ) {
    if (isStartSign(type, text)) type = "start";
    const mirrored = Boolean(flip) && canFlip(type);
    if (!canRotate(type) || !Number.isFinite(rotation)) rotation = 0;
    if (
      alpha < 1 &&
      drawPropLayer(
        type,
        x,
        y,
        alpha,
        slope,
        groundOffset,
        text,
        wall,
        mirrored,
        scene,
        rotation,
      )
    )
      return;
    ctx.save();
    ctx.translate(Math.round(x / 2) * 2, Math.round(y / 2) * 2);
    // Rotate before mirroring, so a turn is clockwise either way round.
    ctx.rotate(propDrawAngle(type, slope) + rotation);
    if (mirrored) {
      // Mirror around the anchor. Ground lookups still use world positions,
      // so trunks and posts keep following the slope.
      ctx.scale(-1, 1);
      const worldGround = groundOffset;
      groundOffset = (localX) => worldGround(-localX);
    }
    ctx.globalAlpha = alpha;
    if (type === "tree") {
      // Mature deciduous tree: approximately 124 units wide
      // and 180 units tall, centered over the ground anchor.
      // The trunk stays upright; its base follows the terrain. The crown
      // bends in the wind over it.
      drawSwayingCanopy(type, windSwayOf(scene, x));

      // Main trunk with a shaded side and a narrow sunlit edge.
      const trunkTop = TREE_CANOPY_BOTTOM;
      rectDownTo(-8, trunkTop, 10, "#66543f", 2, groundOffset);
      rectDownTo(2, trunkTop, 4, "#856d4f", 2, groundOffset);
      rectDownTo(6, trunkTop, 2, "#aa8a60", 2, groundOffset);

      // Exposed bark details below the crown.
      rectAboveGround(
        -4,
        trunkTop,
        2,
        -54 - trunkTop,
        "#856d4f",
        2,
        groundOffset,
      );
      rectAboveGround(2, -44, 2, 10, "#66543f", 2, groundOffset);
      rectAboveGround(-4, -26, 2, 8, "#856d4f", 2, groundOffset);

      // Leaves let go as gusts pass and flutter down to the ground, where
      // they rest a moment before fading. None in snow.
      if (!(scene.weather?.snow > 0.2)) {
        const { wind, downwind } = propWind(scene);
        const base = ctx.globalAlpha;
        for (const leaf of fallingLeaves(scene.time || 0, wind, downwind, x, TREE_LEAF_CROWN, groundOffset)) {
          ctx.globalAlpha = base * leaf.alpha;
          // Drawn a little larger than life, so it reads as a leaf: flat, a
          // small lens with a bump; edge on, a short upright sliver.
          if (leaf.flat) {
            pixelRect(leaf.x - 2, leaf.y, 6, 2, leaf.color, 2);
            pixelRect(leaf.x, leaf.y - 2, 2, 2, leaf.color, 2);
          } else pixelRect(leaf.x, leaf.y - 2, 2, 4, leaf.color, 2);
        }
        ctx.globalAlpha = base;
      }
    } else if (type === "pine") {
      // Local x = 0 is the shared trunk / canopy center.
      // Overall size: 92 units wide, 182 units tall.
      // Keep the tree upright; only its base follows the terrain. Its boughs
      // bend in the wind, tier by tier.
      drawSwayingCanopy(type, windSwayOf(scene, x));

      // Trunk: centered, with shaded bark and a narrow lit edge.
      const trunkTop = PINE_CANOPY_BOTTOM;
      rectDownTo(-6, trunkTop, 8, "#66543f", 2, groundOffset);
      rectDownTo(2, trunkTop, 2, "#856d4f", 2, groundOffset);
      rectDownTo(4, trunkTop, 2, "#aa8a60", 2, groundOffset);

      // Subtle bark marks on the exposed lower trunk.
      rectAboveGround(-4, -22, 2, 8, "#856d4f", 2, groundOffset);
      rectAboveGround(0, -12, 2, 6, "#856d4f", 2, groundOffset);
    } else if (type === "birch") {
      drawSwayingCanopy(type, windSwayOf(scene, x));
      drawBirchFoot({ pixelRect }, groundOffset);
    } else if (CYPRESSES[type]) {
      // Stiffer than a broad crown: it bends half as far.
      drawCypressFoot({ pixelRect }, groundOffset);
      drawSwayingCanopy(type, windSwayOf(scene, x, 0.5));
    } else if (OVERHANGING_PROPS.has(type)) {
      // Swaying in the wind and swinging after a hard landing nearby, like vines.
      if (wall) {
        const { wind, downwind } = propWind(scene);
        const swing = downwind * wind * 0.12 + hangingSwing(scene.time || 0, wind, scene.landing, x, y, propNoise(x, 59));
        const sway = Math.round((Math.sin(swing) * FLOWERS_HANG) / ART_PIXEL);
        drawSprite(flowersSprite(type, wall, x, Math.max(-FLOWERS_SWAY_MAX, Math.min(FLOWERS_SWAY_MAX, sway))));
      }
    } else if (type === "fern") {
      // Its fronds sway like the grass, if stiffer, and part as the rider
      // brushes through.
      const known = Number.isFinite(scene.riderX) && Number.isFinite(scene.riderY);
      const phase = propNoise(x, 70);
      const size = fernSize(x);
      const ground = Math.round(groundOffset(0) / ART_PIXEL) * ART_PIXEL;
      const { wind, downwind } = propWind(scene);
      ctx.translate(0, ground);
      FERN_FRONDS.forEach((middle, index) => {
        const lean = grassLean(
          scene.time || 0, wind, downwind, phase, middle * size,
          known ? scene.riderX - x - middle * size : null,
          known ? scene.riderY - (y + ground) : null,
        );
        drawSprite(frondSprite(index, size, frondLean(FERN_STIFFNESS * lean)));
      });
    } else if (type === "toadstools") {
      drawToadstools({ pixelRect }, toadstoolKind(x), groundOffset);
    } else if (type === "sapling" || type === "pine-small" || type === "snow-pine-small") {
      // Young trees: cached crown bent by the wind, thin trunk whose base
      // follows the slope.
      drawSwayingCanopy(type, windSwayOf(scene, x));
      const trunkTop =
        type === "sapling"
          ? SAPLING_CANOPY_BOTTOM
          : SMALL_PINE_CANOPY_BOTTOM;
      rectDownTo(-4, trunkTop, 4, "#66543f", 2, groundOffset);
      rectDownTo(0, trunkTop, 2, "#856d4f", 2, groundOffset);
      rectDownTo(2, trunkTop, 2, "#aa8a60", 2, groundOffset);
      if (type === "snow-pine-small") drawSmallPineDrift({ pixelRect }, groundOffset);
    } else if (type === "cactus-small") {
      drawCanopy(type);
      // Lower stem continues the same ribs down to the ground.
      for (let x = -6; x < 6; x += 2) {
        const index = (x + 6) / 2;
        const groove = index > 0 && index < 5 && index % 3 === 0;
        rectDownTo(
          x,
          SMALL_CACTUS_BOTTOM,
          2,
          cactusStemColor((x + 7) / 12, groove),
          2,
          groundOffset,
        );
      }
      // One pebble at its foot.
      rectDownTo(-12, groundOffset(-11) - 4, 4, "#7f8d83", 2, groundOffset);
      pixelRect(-10, groundOffset(-11) - 4, 2, 2, "#aeb5a7", 2);
    } else if (type === "pebbles") {
      // Three small stones, each seated on the ground under it, lit from the right.
      const stones = [
        { x: -10, w: 6, h: 4 },
        { x: -2, w: 8, h: 6 },
        { x: 8, w: 4, h: 2 },
      ];
      for (const s of stones) {
        const ground = Math.round(groundOffset(s.x + s.w / 2) / 2) * 2;
        const top = ground - s.h;
        pixelRect(s.x, top, s.w, s.h, "#7f8d83", 2);
        if (s.h > 2) pixelRect(s.x, top + 2, 2, s.h - 2, "#697872", 2);
        pixelRect(s.x + 2, top, s.w - 2, 2, "#aeb5a7", 2);
      }
    } else if (type === "bush") {
      // The cached shrub, its clumps stirring in the wind, half as much as a
      // tree's. drawProp() already applies the ground-alignment rotation.
      drawSwayingCanopy("bush", windSwayOf(scene, x, 0.5));
    } else if (type === "fence") {
      // A post-and-rail fence, 80 wide and 36 tall (about 1.3 m).
      // Rails sit behind the posts; existing slope rotation is preserved.

      // Upper rail.
      pixelRect(-40, -28, 80, 4, "#856d4f", 2);
      pixelRect(-40, -28, 80, 2, "#aa8a60", 2);
      pixelRect(-40, -24, 80, 2, "#66543f", 2);

      // Lower rail.
      pixelRect(-40, -14, 80, 4, "#856d4f", 2);
      pixelRect(-40, -14, 80, 2, "#aa8a60", 2);
      pixelRect(-40, -10, 80, 2, "#66543f", 2);

      // Balanced posts, centered at x = -33 and +33.
      for (const postX of [-36, 30]) {
        pixelRect(postX, -32, 6, 32, "#856d4f", 2);

        // Stepped post cap.
        pixelRect(postX, -34, 6, 2, "#aa8a60", 2);
        pixelRect(postX + 2, -36, 2, 2, "#aa8a60", 2);

        // Lit edge and shaded side.
        pixelRect(postX, -32, 2, 30, "#aa8a60", 2);
        pixelRect(postX + 4, -32, 2, 32, "#66543f", 2);

        // Small fasteners where the rails meet each post.
        pixelRect(postX + 2, -26, 2, 2, "#66543f", 2);
        pixelRect(postX + 2, -12, 2, 2, "#66543f", 2);
      }

      // Sparse wood grain.
      pixelRect(-24, -26, 10, 2, "#66543f", 2);
      pixelRect(10, -26, 6, 2, "#66543f", 2);
      pixelRect(-14, -12, 8, 2, "#66543f", 2);
      pixelRect(20, -12, 4, 2, "#66543f", 2);
    } else if (type === "rock") {
      // Uneven silhouette, keeping the original footprint.
      pixelRect(-16, -6, 34, 6, "#697872", 2);
      pixelRect(-12, -12, 28, 8, "#697872", 2);
      pixelRect(-8, -16, 20, 8, "#7f8d83", 2);
      pixelRect(-4, -18, 10, 4, "#aeb5a7", 2);

      // Lit upper face and a darker right-hand fracture.
      pixelRect(-8, -14, 16, 4, "#8b978c", 2);
      pixelRect(-12, -10, 12, 4, "#7f8d83", 2);
      pixelRect(8, -12, 4, 8, "#697872", 2);
      pixelRect(12, -8, 4, 6, "#697872", 2);

      // Small angular highlight and a crack.
      pixelRect(-4, -16, 8, 2, "#aeb5a7", 2);
      pixelRect(2, -8, 2, 4, "#697872", 2);
      pixelRect(4, -4, 4, 2, "#697872", 2);
    } else if (type === "boulder") {
      // Asymmetric stone mass, within the original 44 × 40 bounds.
      pixelRect(-22, -10, 44, 10, "#697872", 2);
      pixelRect(-20, -18, 40, 12, "#697872", 2);
      pixelRect(-16, -28, 34, 18, "#7f8d83", 2);
      pixelRect(-10, -36, 24, 20, "#8b978c", 2);
      pixelRect(-2, -40, 8, 6, "#a2ab9e", 2);

      // Broad illuminated top plane.
      pixelRect(-8, -34, 20, 6, "#a2ab9e", 2);
      pixelRect(-12, -28, 18, 6, "#8b978c", 2);
      pixelRect(-2, -38, 8, 4, "#aeb5a7", 2);

      // Stepped shadow plane on the right.
      pixelRect(10, -30, 4, 10, "#7f8d83", 2);
      pixelRect(8, -20, 10, 8, "#697872", 2);
      pixelRect(4, -12, 16, 8, "#697872", 2);

      // Short fracture and a chipped lower face.
      pixelPath(
        [
          [-4, -24],
          [0, -20],
          [-2, -14],
        ],
        "#697872",
        1,
        2,
      );
      pixelRect(-14, -10, 8, 4, "#8b978c", 2);
      pixelRect(-10, -10, 4, 2, "#a2ab9e", 2);
    } else if (type === "flowers") {
      // Swaying like the grass, if stiffer, and pushed aside as the rider
      // brushes through.
      const known = Number.isFinite(scene.riderX) && Number.isFinite(scene.riderY);
      const phase = propNoise(x, 56);
      const { wind, downwind } = propWind(scene);
      drawFlowers({ pixelRect }, groundOffset, (stem) => {
        const ground = groundOffset(stem.x + 1);
        return FLOWER_STIFFNESS * grassLean(
          scene.time || 0, wind, downwind, phase, stem.x,
          known ? scene.riderX - x - stem.x : null,
          known ? scene.riderY - (y + ground) : null,
        );
      });
    } else if (type === "stump") {
      // Flared base, still following the terrain column by column.
      rectDownTo(-10, -8, 20, "#66543f", 2, groundOffset);
      rectDownTo(-8, -14, 16, "#806244", 2, groundOffset);
      rectDownTo(4, -12, 4, "#856d4f", 2, groundOffset);

      // Bark ridges remain clipped to the local ground.
      rectAboveGround(-6, -12, 2, 10, "#66543f", 2, groundOffset);
      rectAboveGround(0, -10, 2, 8, "#66543f", 2, groundOffset);
      rectAboveGround(6, -10, 2, 8, "#aa8a60", 2, groundOffset);

      // Cut surface: stepped rim and a compact growth ring.
      rectAboveGround(-8, -16, 16, 4, "#c39664", 2, groundOffset);
      rectAboveGround(-10, -14, 20, 2, "#aa8a60", 2, groundOffset);
      rectAboveGround(-4, -16, 8, 2, "#76573d", 2, groundOffset);
      rectAboveGround(-2, -16, 4, 2, "#c39664", 2, groundOffset);
    } else if (type === "cactus") {
      // Saguaro: about 60 units wide and 100 tall, centred on the anchor.
      // The body is cached; the base follows the terrain column by column.
      drawCanopy(type);

      // Lower trunk continues the same ribs down to the ground.
      for (let x = -10; x < 10; x += 2) {
        const index = (x + 10) / 2;
        const groove = index > 0 && index < 9 && index % 3 === 0;
        rectDownTo(
          x,
          CACTUS_BODY_BOTTOM,
          2,
          cactusStemColor((x + 11) / 20, groove),
          2,
          groundOffset,
        );
      }

      // A couple of desert pebbles seated on the local ground.
      rectDownTo(-18, groundOffset(-16) - 4, 4, "#7f8d83", 2, groundOffset);
      pixelRect(-18, groundOffset(-16) - 4, 2, 2, "#aeb5a7", 2);
      rectDownTo(12, groundOffset(13) - 2, 4, "#697872", 2, groundOffset);
    } else if (type === "palm" || type === "palm-small") {
      // Coconut palms, the big one about 210 tall and the young one about
      // 85: the trunk cached and its foot following the ground, and each
      // frond stirring in the wind on its own.
      const palm = PALMS[type];
      drawCanopy(type);
      drawPalmFoot({ pixelRect }, palm, groundOffset);
      const { wind, downwind } = propWind(scene);
      const phase = propNoise(x, 63);
      palm.fronds.forEach((_, index) =>
        drawSprite(palmFrondSprite(type, index, palmFrondSway(palm, scene.time || 0, wind, downwind, phase, index))),
      );
      // The big palm's coconuts knocked down this ride (scene.coconuts,
      // { time, dir } in the order they fell; see scenery.js) fall and roll
      // off, and lie where they stop.
      if (type === "palm") {
        const knocked = scene.coconuts ?? [];
        drawCoconuts({ pixelRect }, knocked.length);
        knocked.forEach(({ time, dir }, index) => {
          const nut = coconutFall(index, (scene.time || 0) - time, dir, groundOffset);
          drawCoconut({ pixelRect }, nut.x, nut.y, nut.turn);
        });
      }
    } else if (type === "amber-crystal") {
      // Each shard grows from the ground under it.
      const kind = amberKind(x);
      amberShardXs(kind).forEach((local, index) => {
        const ground = Math.round(groundOffset(local) / ART_PIXEL) * ART_PIXEL;
        ctx.translate(local, ground);
        drawSprite(amberSprite(kind, index));
        ctx.translate(-local, -ground);
      });
    } else if (type === "crystal") {
      // Solid shards painted in horizontal bands.
      // Ground clipping keeps their bases seated on uneven terrain.
      const shard = (center, top, halfWidth, lean) => {
        const bottom = Math.round(groundOffset(center) / 2) * 2;
        const height = bottom - top;
        if (height <= 0) return;

        for (let py = top; py < bottom; py += 2) {
          const t = (py - top) / height;

          // Pointed tip, broad shoulder, then a narrower buried base.
          const profile = t < 0.4 ? t / 0.4 : 1 - ((t - 0.4) / 0.6) * 0.35;

          const half = Math.max(2, Math.round((halfWidth * profile) / 2) * 2);
          const axis = center + Math.round((lean * (1 - t)) / 2) * 2;

          rectAboveGround(axis - half, py, half, 2, "#568f98", 2, groundOffset);
          rectAboveGround(axis, py, half, 2, "#83d1ce", 2, groundOffset);

          // A narrow bright facet below the tip.
          if (t > 0.1 && t < 0.8) {
            rectAboveGround(axis, py, 2, 2, "#d9ffff", 2, groundOffset);
          }
        }
      };

      // Side shards behind the taller central crystal.
      shard(-8, -26, 6, -2);
      shard(8, -24, 6, 2);
      shard(0, -40, 8, 0);
    } else if (
      type === "crates" ||
      type === "apple" ||
      type === "ladder" ||
      type === "wheelbarrow" ||
      type === "tyre" ||
      type === "christiania-bike" ||
      type === "bench"
    ) {
      drawCanopy(type);
    } else if (type === "scarecrow") {
      drawCanopy(type);
      // Its straw stirs in the wind, each wisp out of step with the rest.
      const { wind, downwind } = propWind(scene, mirrored);
      const phase = propNoise(x, 62);
      drawFarmRects(
        { pixelRect },
        SCARECROW_STRAW.map(([sx, ...rest], index) => [sx + Math.round(strawSway(scene.time || 0, wind, downwind, phase + index * 0.37) / 2) * 2, ...rest]),
        SCARECROW_OX,
        SCARECROW_OY,
      );
      // The post below the body follows the ground, like a tree trunk.
      rectDownTo(-2, SCARECROW_BODY_BOTTOM, 2, FARM_WOOD.base, 2, groundOffset);
      rectDownTo(0, SCARECROW_BODY_BOTTOM, 2, FARM_WOOD.light, 2, groundOffset);
      // The head watches the rider go by, its eyes glancing up or down at
      // them too. Only the face moves, so the head's light and shade stay put.
      const gaze = riderGaze(scene, x, y, mirrored, SCARECROW_EYES);
      const face = gaze.x < 0 ? "left" : gaze.x > 0 ? "right" : "front";
      SCARECROW_FACES[face].forEach(([fx, fy], index) =>
        // The first two are the eyes; the mouth stays put.
        pixelRect(
          fx + SCARECROW_OX,
          fy + SCARECROW_OY + (index < 2 ? gaze.y * 2 : 0),
          2,
          2,
          FARM_WOOD.dark,
          2,
        ),
      );
    } else if (type === "beehive") {
      drawCanopy(type);
      const time = scene.time || 0;
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      BEES.forEach(([bx, by], index) => {
        const left = bx + snap(Math.sin(time * 3 + index * 2.1) * 4);
        const top = by + snap(Math.cos(time * 4.3 + index * 1.3) * 2);
        pixelRect(left, top + 2, 4, 2, "#f4c64e", 2);
        pixelRect(left + 2, top + 2, 2, 2, FARM_WOOD.dark, 2);
        pixelRect(left, top, 2, 2, "#fffdf4", 2);
      });
    } else if (
      type === "cone" ||
      type === "barrier" ||
      type === "dumpster" ||
      type === "graffiti"
    ) {
      drawCanopy(type);
    } else if (type === "lamp") {
      drawCanopy(type);
      // The plinth's foot follows the ground.
      rectDownTo(-4, LAMP_BODY_BOTTOM, 2, "#3a403d", 2, groundOffset);
      rectDownTo(-2, LAMP_BODY_BOTTOM, 4, "#4a524d", 2, groundOffset);
      rectDownTo(2, LAMP_BODY_BOTTOM, 2, STEEL.base, 2, groundOffset);
    } else if (type === "crane") {
      drawCanopy(type);
      // Concrete footing, following the ground.
      const f = CRANE_FOOTING;
      rectDownTo(-16, CRANE_BODY_BOTTOM, 4, f.dark, 2, groundOffset);
      rectDownTo(-12, CRANE_BODY_BOTTOM, 28, f.base, 2, groundOffset);
      rectAboveGround(-12, CRANE_BODY_BOTTOM, 28, 2, f.light, 2, groundOffset);
      // The load swings on its cable in the wind.
      const { wind, downwind } = propWind(scene, mirrored);
      drawCraneLoad({ pixelRect, pixelPath }, loadSway(scene.time || 0, wind, downwind, propNoise(x, 61)));
    } else if (type in SCAFFOLDS) {
      // Unfitted, as in the editor's prop picker, it stands out in the open.
      const fit = wall ?? unfittedScaffold(type);
      drawSprite(scaffoldSprite(type, fit, groundOffset, propNoise(x, 63)));
      if (type === "scaffolding-timber") {
        // The bucket swings on the hoist's rope in the wind.
        const { wind, downwind } = propWind(scene, mirrored);
        drawScaffoldBucket({ pixelRect, pixelPath }, fit.lifts, loadSway(scene.time || 0, wind, downwind, propNoise(x, 62)));
      }
    } else if (type === "trestle") {
      drawSprite(trestleSprite(wall ?? UNFITTED_TRESTLE));
    } else if (type === "bird") {
      const tools = { pixelRect };
      const flight = scene.flight;
      if (flight) {
        const age = flight.age;
        const dir = flight.dir * (mirrored ? -1 : 1);
        const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
        const at = birdFlight(age, dir);
        ctx.translate(snap(at.x), snap(at.y));
        ctx.scale(dir, 1);
        drawBirdFlying(tools, Math.floor(age * 14) % 2 === 0);
      } else {
        // Now and then it pecks at the ground.
        const time = scene.time || 0;
        const peck = time > 0 && (time + propNoise(x, 1) * 7) % 3 < 0.3;
        drawBirdPerched(tools, peck);
      }
    } else if (BIRDS[type]) {
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      const bird = BIRDS[type];
      const flight = scene.flight;
      if (flight) {
        const dir = flight.dir * (mirrored ? -1 : 1);
        const at = bird.flight(flight.age, dir);
        // A pigeon flies up from where it had strutted to.
        const from = (flight.from ?? 0) * (mirrored ? -1 : 1);
        ctx.translate(snap(from + at.x), snap(at.y));
        ctx.scale(dir, 1);
        drawSprite(posedSprite(type, wingbeat(type, flight.age)));
      } else if (type === "pigeon") {
        const at = pigeonIdle(scene.time || 0, birdPhase(x));
        ctx.translate(at.dx, snap(groundOffset(at.dx) - groundOffset(0)));
        ctx.scale(at.dir, 1);
        drawSprite(posedSprite(type, at.pose));
      } else drawSprite(posedSprite(type, bird.pose(scene.time || 0, birdPhase(x))));
    } else if (FARM_ANIMALS.includes(type)) {
      // Grazes where it was placed and watches a rider nearby. A sheep or a
      // lamb, startled, trots off in world directions, whichever way it faced.
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      const flight = scene.flight;
      const time = scene.time || 0;
      const phase = farmPhase(x);
      const at = flight ? sheepFlee(wall, flight.dir, flight.age) : null;
      if (at?.hidden) {
        ctx.restore();
        return;
      }
      let groundAt = groundOffset;
      if (at) {
        if (mirrored) ctx.scale(-1, 1);
        ctx.globalAlpha *= at.alpha;
        const dx = snap(at.dx);
        ctx.translate(dx, 0);
        ctx.scale(at.dir, 1);
        groundAt = (local) => corgiGround(wall, dx + local * at.dir);
      }
      if (at && at.pose !== "up") {
        ctx.translate(0, snap(groundAt(0)));
        drawSprite(posedSprite(type, at.pose));
      } else {
        const known = Number.isFinite(scene.riderX) && Number.isFinite(scene.riderY);
        let pose = at || type === "lamb" ? "up" : farmPose(time, phase, isLevel(groundAt), known ? scene.riderX - x : null, known ? scene.riderY - y : null);
        const lying = pose === "lie";
        if ((type === "cow" || type === "cow-black") && tailSwings(time, phase)) pose += "-swing";
        const sprite = posedSprite(type, pose);
        if (lying) {
          ctx.translate(0, snap(groundAt(0)));
          drawSprite(sprite);
        } else {
          // Standing, each hoof is on the ground under it, but a skipping lamb's.
          if (type === "lamb" && !at) ctx.translate(0, -lambSkip(time, phase));
          const stance = farmStance(type, groundAt);
          drawFarmLegs({ pixelRect }, type, groundAt, stance, true);
          ctx.translate(0, stance);
          drawSprite(sprite);
          ctx.translate(0, -stance);
          drawFarmLegs({ pixelRect }, type, groundAt, stance, false);
        }
      }
    } else if (type === "lizard") {
      // Basks where it was placed; startled, it darts off in world directions.
      const flight = scene.flight;
      const at = flight
        ? lizardFlee(wall, flight.dir, flight.age)
        : { dx: 0, dir: mirrored ? -1 : 1, pose: lizardPose(scene.time || 0, lizardPhase(x)), alpha: 1, hidden: false };
      if (at.hidden) {
        ctx.restore();
        return;
      }
      if (mirrored) ctx.scale(-1, 1);
      ctx.globalAlpha *= at.alpha;
      const dx = Math.round(at.dx / ART_PIXEL) * ART_PIXEL;
      // It lies along the ground under it, its belly close to it.
      const behind = corgiGround(wall, dx - 12);
      const ahead = corgiGround(wall, dx + 12);
      ctx.translate(dx, Math.round((behind + ahead) / 2 / ART_PIXEL) * ART_PIXEL);
      ctx.rotate(Math.atan2(ahead - behind, 24));
      ctx.scale(at.dir, 1);
      drawSprite(posedSprite(type, at.pose));
    } else if (BULRUSHES.includes(type) || type === "lyme-grass") {
      // Bent by the wind and out of the rider's way, as grass is.
      const side = mirrored ? -1 : 1;
      const known = Number.isFinite(scene.riderX) && Number.isFinite(scene.riderY);
      const phase = propNoise(x, 97);
      const { wind, downwind } = propWind(scene, mirrored);
      const leanAt = (local) => grassLean(
        scene.time || 0, wind, downwind, phase, local,
        known ? (scene.riderX - x) * side - local : null,
        known ? scene.riderY - (y + groundOffset(local)) : null,
      );
      if (type === "lyme-grass") drawLymeGrass({ pixelRect }, x, groundOffset, leanAt);
      else drawBulrushes({ pixelRect }, type, groundOffset, leanAt);
    } else if (type === "fishing-rod") {
      // Each part stands on the ground under it, and the line falls from the
      // tip of the rod to the water, where the float rides the ripples.
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      const time = scene.time || 0;
      for (const { part, x: local } of FISHING_PARTS) {
        ctx.save();
        ctx.translate(0, snap(groundOffset(local)));
        drawCanopy(part === "rod" ? type : `fishing-${part}`);
        ctx.restore();
      }
      const level = wall?.surface ?? null;
      const ripple = level === null || !scene.water ? 0 : scene.water.offset(x + (mirrored ? -ROD_FLOAT_X : ROD_FLOAT_X), y + level);
      drawFishingLine({ pixelRect }, ROD_TIP.y + snap(groundOffset(22)), level === null ? null : level + ripple + floatDip(time, propNoise(x, 98)));
    } else if (type === "railing") {
      drawAlongGround(canopySprite(type), groundOffset);
    } else if (type === "bicycles") {
      drawCanopy(type, bicyclesRow(x));
    } else if (type === "fountain") {
      drawToGround(canopySprite(type), (local) => groundOffset(local) + FOUNTAIN_BOUNDS[3]);
      drawFountainWater({ pixelRect }, scene.time || 0, propNoise(x, 104));
    } else if (SHOP_AWNINGS.has(type)) {
      const { wind, downwind } = propWind(scene);
      const frame = parasolFrame(scene.time || 0, wind, downwind, propNoise(x, 105));
      drawToGround(canopySprite(type, frame === null ? 0 : frame + 2), (local) => groundOffset(local) + ART_PIXEL);
    } else if (CLOCKS[type]) {
      drawToGround(canopySprite(type), (local) => groundOffset(local) + CLOCKS[type].bounds[3]);
      drawClockHands({ pixelRect }, type, scene.clock ?? NO_SCENE.clock, false);
    } else if (type === "jars") {
      drawToGround(canopySprite(type, jarsLayout(x)), (local) => groundOffset(local) + ART_PIXEL);
    } else if (BATHING_HUTS[type] || POTS[type] || WINDOWS[type] || AGAVE_BOUNDS[type] || type === "dead-tree" || type === "prickly-pear") {
      drawToGround(canopySprite(type), (local) => groundOffset(local) + ART_PIXEL);
    } else if (PARASOLS[type]) {
      const { wind, downwind } = propWind(scene);
      const frame = parasolFrame(scene.time || 0, wind, downwind, propNoise(x, 99));
      const foot = Math.round(groundOffset(PARASOL_FOOT) / ART_PIXEL) * ART_PIXEL;
      ctx.translate(0, foot);
      drawCanopy(type, frame === null ? 0 : frame + 1);
      ctx.translate(0, -foot);
      drawTowel({ pixelRect }, groundOffset);
    } else if (type === "flock") {
      // Sparrows peck about on the ground, each on the slope where it stands,
      // and go up one by one, nearest the rider first, once startled.
      const tools = { pixelRect };
      for (let i = 0; i < FLOCK.length; i++) {
        const bird = flockBird(i, scene.time || 0, scene.flight);
        ctx.save();
        if (bird.flying) {
          ctx.translate(bird.x, bird.y);
          ctx.scale(bird.face, 1);
          drawBirdFlying(tools, bird.up);
        } else {
          ctx.translate(bird.x, Math.round(groundOffset(bird.x) / 2) * 2 - bird.hop);
          ctx.scale(bird.face, 1);
          drawBirdPerched(tools, bird.peck);
        }
        ctx.restore();
      }
    } else if (type === "geese") {
      // In flight the V is drawn from where its leader set off (see
      // scenery.js); otherwise, as in the editor, it hangs over its anchor,
      // flying left.
      const flight = scene.flight;
      const dir = flight ? flight.dir : -1;
      const age = flight ? flight.age : 0;
      const at = flight ? geeseFlight(age, dir) : { x: 0, y: 0 };
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      const from = flight?.from ?? { x: 0, y: wall?.centre ?? 0 };
      ctx.translate(snap(from.x + at.x), snap(from.y + at.y));
      // The leader last, in front of the rest.
      const birds = geeseFormation(age, dir);
      for (let i = birds.length - 1; i >= 0; i--) {
        ctx.save();
        ctx.translate(birds[i].x, birds[i].y);
        ctx.scale(dir, 1);
        drawGoose({ pixelRect }, birds[i].frame);
        ctx.restore();
      }
    } else if (type === "squirrel") {
      const tools = { pixelRect };
      const flight = scene.flight;
      if (flight) {
        // Runs and climbs in world directions, whichever way it was facing.
        if (mirrored) ctx.scale(-1, 1);
        const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
        const age = flight.age;
        const dash = squirrelDash(wall, flight.dir, age);
        if (dash.hidden) {
          ctx.restore();
          return;
        }
        const stretch = Math.floor(age * 12) % 2 === 0;
        ctx.globalAlpha *= dash.alpha;
        if (dash.climbing) {
          // Gone from sight where the leaves start to cover the trunk.
          ctx.beginPath();
          ctx.rect(-SQUIRREL_RANGE - 40, snap(wall.tree.leaves), (SQUIRREL_RANGE + 40) * 2, 1000);
          ctx.clip();
          ctx.translate(snap(dash.dx) + dash.dir * 6, snap(dash.dy));
          ctx.scale(dash.dir, 1);
          ctx.rotate(-Math.PI / 2);
        } else {
          // A bounding run, a little hop each stride.
          ctx.translate(snap(dash.dx), snap(dash.dy) - (stretch ? 2 : 0));
          ctx.scale(dash.dir, 1);
        }
        drawSquirrelRunning(tools, stretch);
      } else {
        // Now and then it nibbles a nut.
        const time = scene.time || 0;
        drawSquirrelSitting(tools, time > 0 && (time + propNoise(x, 2) * 9) % 5 < 1.2);
      }
    } else if (type === "skull" || type === "car-wreck" || type === "driftwood" || type === "shipwreck" || type === "fallen-log" || type === "log-pile" || type === "snow-rock" || type === "snow-crag" || type === "barrel" || type === "barrels" || type === "vent-pipes" || type === "satellite-dish" || type === "bus-stop" || type === "hot-dog-cart" || type === "upturned-boat" || type === "lobster-pots" || SCRUBS.includes(type)) {
      drawCanopy(type);
    } else if (CHIMNEYS[type]) {
      drawToGround(canopySprite(type), groundOffset);
      drawChimneyLead({ pixelRect }, type, groundOffset);
    } else if (type === "roof-fan") {
      drawCanopy(type, roofFanFrame(scene.time || 0, propWind(scene).wind, propNoise(x, 88)));
    } else if (type === "air-conditioner") {
      drawCanopy(type, airConditionerFrame(scene.time || 0, propNoise(x, 88)));
    } else if (type === "cafe-table") {
      const { wind, downwind } = propWind(scene);
      const frame = parasolFrame(scene.time || 0, wind, downwind, propNoise(x, 88));
      drawCanopy(type, frame === null ? 0 : frame + 1);
    } else if (type === "aerial") {
      drawAerialFoot({ pixelRect }, groundOffset);
      drawCanopy(type);
    } else if (type === "traffic-light") {
      drawTrafficFoot({ pixelRect }, groundOffset);
      drawCanopy(type);
      drawTrafficLamps({ pixelRect }, trafficLit(scene.time || 0, propNoise(x, 89)));
    } else if (type === "cat") {
      // Strolls about, and runs off once startled, in world directions,
      // whichever way it was placed facing.
      if (mirrored) ctx.scale(-1, 1);
      const flight = scene.flight;
      const at = flight
        ? catFlee(wall, flight.from ?? 0, flight.dir, flight.age)
        : { ...catIdle(scene.time || 0, catPhase(x), wall, mirrored ? -1 : 1), alpha: 1, hidden: false };
      if (at.hidden) {
        ctx.restore();
        return;
      }
      ctx.globalAlpha *= at.alpha;
      const dx = Math.round(at.dx / ART_PIXEL) * ART_PIXEL;
      ctx.translate(dx, 0);
      ctx.scale(at.dir, 1);
      drawCat({ pixelRect }, at.pose, (lx) => corgiGround(wall, dx + lx * at.dir));
    } else if (type === "tumbleweed") {
      // Blown along downwind, turning the way it rolls.
      const { wind, downwind } = propWind(scene, mirrored);
      const roll = tumbleweedRoll(wall?.path, scene.time || 0, propNoise(x, 6), wind);
      if (roll.alpha > 0) {
        ctx.globalAlpha *= roll.alpha;
        const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
        ctx.translate(snap(roll.distance * downwind), snap(roll.dy - roll.lift) - TUMBLEWEED_RADIUS);
        drawTumbleweed({ pixelPath, pixelRect }, roll.angle * downwind);
      }
    } else if (type === "corgi") {
      // Coda trots about in world directions, whichever way he was placed
      // facing; scenery.js steps his state (scene.corgi) each frame.
      if (mirrored) ctx.scale(-1, 1);
      const state = scene.corgi ?? corgiStart(mirrored ? -1 : 1);
      const pose = corgiPose(state, wall, corgiPhase(x));
      ctx.translate(pose.dx, 0);
      ctx.scale(pose.dir, 1);
      drawCorgi({ pixelRect }, pose, (lx) => corgiGround(wall, pose.dx + lx * pose.dir));
    } else if (type === "rabbit") {
      // Hops about, and bounds off once startled, in world directions,
      // whichever way it was placed facing. On snow it is a white hare.
      if (mirrored) ctx.scale(-1, 1);
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      const flight = scene.flight;
      const hop = flight
        ? rabbitFlee(wall, flight.from ?? 0, flight.dir, flight.age)
        : { ...rabbitIdle(scene.time || 0, rabbitPhase(x), wall, mirrored ? -1 : 1), alpha: 1, hidden: false };
      if (hop.hidden) {
        ctx.restore();
        return;
      }
      ctx.globalAlpha *= hop.alpha;
      ctx.translate(snap(hop.dx), snap(hop.dy));
      ctx.scale(hop.dir, 1);
      drawRabbit({ pixelRect }, hop.pose, wall?.material === "snow");
    } else if (type === "deer" || type === "goat") {
      // Stands where it was placed and looks at a rider nearby; startled, it
      // bounds off in world directions, whichever way it was facing.
      if (mirrored) ctx.scale(-1, 1);
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      const animal = HOOFED_PROPS[type];
      const flight = scene.flight;
      const facing = mirrored ? -1 : 1;
      const known = Number.isFinite(scene.riderX) && Number.isFinite(scene.riderY);
      const at = flight
        ? animal.flee(wall, flight.dir, flight.age)
        : {
            dx: 0, dy: 0, dir: facing, alpha: 1, hidden: false,
            pose: animal.pose(scene.time || 0, animal.phase(x), known ? (scene.riderX - x) * facing : null, known ? scene.riderY - y : null),
          };
      if (at.hidden) {
        ctx.restore();
        return;
      }
      ctx.globalAlpha *= at.alpha;
      const sprite = posedSprite(type, at.pose);
      ctx.translate(snap(at.dx), 0);
      ctx.scale(at.dir, 1);
      if (at.pose === "gather" || at.pose === "bound") {
        ctx.translate(0, snap(at.dy));
        drawSprite(sprite);
      } else {
        // Standing, each hoof is on the ground under it.
        const groundAt = (lx) => corgiGround(wall, at.dx + lx * at.dir);
        const stance = animal.stance(groundAt);
        animal.legs({ pixelRect }, groundAt, stance, true);
        ctx.translate(0, stance);
        drawSprite(sprite);
        ctx.translate(0, -stance);
        animal.legs({ pixelRect }, groundAt, stance, false);
      }
    } else if (type === "snowdrift" || type === "snowdrift-small") {
      // It lies the way the wind blows, with snow streaming off its crest.
      const { wind, downwind } = propWind(scene);
      ctx.scale(downwind, 1);
      const along = (localX) => groundOffset(localX * downwind);
      drawSnowdrift({ pixelRect }, type, along);
      const crest = snowdriftCrest(type);
      const top = Math.round(along(crest) / ART_PIXEL) * ART_PIXEL - SNOWDRIFTS[type].height;
      for (const streak of spindrift(type, scene.time || 0, wind, propNoise(x, 74)))
        pixelRect(Math.round(crest / ART_PIXEL) * ART_PIXEL + streak.x, top + streak.y, streak.length, 2, SNOW.light, 2);
    } else if (type === "bent-tree") {
      drawCanopy(type);
      drawBentTreeFoot({ pixelRect }, groundOffset);
    } else if (type === "piste-pole") {
      drawPistePole({ pixelRect }, groundOffset);
    } else if (type === "crab") {
      // Scuttles about; startled, it digs in, unless a wheel bowls it over
      // first (scene.flight.knocked), when it tumbles onto its back.
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      const flight = scene.flight;
      const crab = flight
        ? crabFlee(wall, flight.from ?? 0, flight.dir, flight.age, flight.knocked ?? null)
        : { ...crabIdle(scene.time || 0, crabPhase(x), wall), sink: 0, angle: 0, digging: false, hidden: false };
      if (crab.hidden) {
        ctx.restore();
        return;
      }
      ctx.translate(snap(crab.dx), snap(crab.dy));
      if (crab.digging) drawCrabDig({ pixelRect }, scene.time || 0);
      // It turns about its middle as it tumbles.
      if (crab.angle) {
        ctx.translate(0, -CRAB_HEIGHT / 2);
        ctx.rotate(crab.angle);
        ctx.translate(0, CRAB_HEIGHT / 2);
      }
      drawCrab({ pixelRect }, crab.pose, crabColors(x), crab.sink);
    } else if (type === "shells") {
      drawShells({ pixelRect }, shellsLayout(x), groundOffset);
    } else if (type === "pail") {
      drawPail({ pixelRect }, pailColors(x));
    } else if (type === "pennant") {
      // Flies downwind, like the flagpole's flag.
      const { wind, downwind } = propWind(scene, mirrored);
      drawPennant({ pixelRect }, groundOffset, pennantCloth(x), scene.time || 0, wind, propNoise(x, 65), downwind);
    } else if (type === "shell-decor") {
      drawShellDecor({ pixelRect }, decorLayout(x));
    } else if (type === "beach-ball") {
      // scenery.js rolls it about and render.js draws it where it is (scene.ball).
      drawBeachBall({ pixelRect }, scene.ball?.turn ?? 0, scene.ball?.squash ?? 0);
    } else if (type === "bunting") {
      // Each flag flutters in its own time and leans downwind.
      const { wind, downwind } = propWind(scene, mirrored);
      const phase = propNoise(x, 64);
      drawBunting({ pixelRect, pixelPath }, groundOffset, (index) => buntingSwing(scene.time || 0, wind, downwind, phase, index));
    } else if (type === "water-tower") {
      drawCanopy(type);
      // Legs and ladder run down from the platform to the ground.
      const top = TOWER_PLATFORM + 4;
      for (const [lx, width, shaded] of TOWER_LEGS) {
        if (shaded) {
          rectDownTo(lx, top, width, width > 2 ? FARM_WOOD.base : FARM_WOOD.dark, 2, groundOffset);
          rectDownTo(lx, top, 2, FARM_WOOD.dark, 2, groundOffset);
        } else {
          rectDownTo(lx, top, width, FARM_WOOD.light, 2, groundOffset);
          rectDownTo(lx + width - 2, top, 2, FARM_WOOD.tip, 2, groundOffset);
        }
        if (width > 2) {
          const foot = Math.round(groundOffset(lx + width / 2) / 2) * 2;
          pixelRect(lx - 2, foot - 2, width + 4, 2, "#697872", 2);
          pixelRect(lx + width, foot - 2, 2, 2, "#8b978c", 2);
        }
      }
      const { left, right, top: ladderTop, step } = TOWER_LADDER;
      rectDownTo(left, ladderTop, 2, FARM_WOOD.base, 2, groundOffset);
      rectDownTo(right - 2, ladderTop, 2, FARM_WOOD.light, 2, groundOffset);
      for (let ry = ladderTop + 4; ry < 0; ry += step)
        rectAboveGround(left + 2, ry, right - left - 4, 2, FARM_WOOD.tip, 2, groundOffset);
    } else if (type === "windmill") {
      drawCanopy(type);
      // Feet on concrete footings that follow the ground.
      for (const fx of WINDMILL_FEET) {
        rectDownTo(fx, WINDMILL_BODY_BOTTOM, 2, STEEL.dark, 2, groundOffset);
        rectDownTo(fx + 2, WINDMILL_BODY_BOTTOM, 2, STEEL.base, 2, groundOffset);
        const foot = Math.round(groundOffset(fx + 2) / 2) * 2;
        pixelRect(fx - 4, foot - 4, 12, 4, "#8b978c", 2);
        pixelRect(fx - 4, foot - 4, 12, 2, "#aeb5a7", 2);
        pixelRect(fx - 4, foot - 2, 2, 2, "#697872", 2);
      }
      // The rotor turns with the wind.
      ctx.translate(ROTOR.x, ROTOR.y);
      drawWindmillRotor(
        { pixelRect, pixelPath },
        windmillAngle(scene.time || 0, propWind(scene, mirrored).wind, propNoise(x, 3)),
      );
    } else if (type === "heat-haze") {
      drawHeatHaze(x, scene, groundOffset);
    } else if (type === "cairn") {
      drawCanopy(type);
      drawCairnFoot({ pixelRect }, groundOffset);
    } else if (type === "ski-lift") {
      drawCanopy(type);
      // The tower number reads the right way round on a flipped pylon too.
      ctx.save();
      if (mirrored) ctx.scale(-1, 1);
      drawPixelText(PYLON_NUMBER.text, mirrored ? -PYLON_NUMBER.x : PYLON_NUMBER.x, PYLON_NUMBER.y, PYLON_NUMBER.color);
      ctx.restore();
      drawPylonFooting({ pixelRect }, groundOffset);
      drawCable({ pixelRect });
      // One chair rides the rope, fading in and out where the rope does.
      const { wind, downwind } = propWind(scene, mirrored);
      const chair = liftChair(scene.time || 0, propNoise(x, 11), wind, downwind);
      if (chair.alpha > 0) {
        ctx.save();
        ctx.globalAlpha *= chair.alpha;
        ctx.translate(chair.x, chair.y);
        drawChair({ pixelRect, pixelPath }, chair.swing);
        ctx.restore();
      }
    } else if (type === "snow-pine") {
      // A hard landing nearby (scene.landing) shakes the crown and knocks
      // its snow down; the trunk stays put.
      const shake = pineShake(scene.landing, x, y, scene.time || 0);
      ctx.save();
      if (shake) ctx.translate(pineSway(shake), 0);
      drawSwayingCanopy(type, windSwayOf(scene, x));
      ctx.restore();
      const trunkTop = PINE_CANOPY_BOTTOM;
      rectDownTo(-6, trunkTop, 8, "#66543f", 2, groundOffset);
      rectDownTo(2, trunkTop, 2, "#856d4f", 2, groundOffset);
      rectDownTo(4, trunkTop, 2, "#aa8a60", 2, groundOffset);
      rectAboveGround(-4, -22, 2, 8, "#856d4f", 2, groundOffset);
      drawPineDrift({ pixelRect }, groundOffset);
      if (shake) drawPineSnowFall(shake, x, groundOffset);
    } else if (type === "hut") {
      drawCanopy(type);
      drawHutFoundation({ pixelRect }, groundOffset);
      // Chimney smoke, blown downwind.
      const { wind, downwind } = propWind(scene, mirrored);
      drawSmokePuffs(chimneySmoke(scene.time || 0, propNoise(x, 10), wind, downwind));
    } else if (type === "snowman") {
      drawCanopy(type);
      drawSnowmanDrift({ pixelRect }, groundOffset);
      // The eyes watch the rider go by, like the scarecrow, and glance up or
      // down at them too; the carrot turns with them.
      drawSnowmanFace({ pixelRect }, riderGaze(scene, x, y, mirrored, { x: 0, y: SNOWMAN_EYE_HEIGHT }));
    } else if (
      type === "tyre-wall" ||
      type === "hay-bales" ||
      type === "petrol-can" ||
      type === "pickaxe" ||
      type === "shovel" ||
      type === "bucket" ||
      isPaintOnly(type)
    ) {
      drawCanopy(type);
    } else if (type === "course-tape") {
      // The loose end blows downwind.
      const { wind, downwind } = propWind(scene, mirrored);
      drawCourseTape({ pixelRect }, groundOffset, scene.time || 0, wind, propNoise(x, 13), downwind);
    } else if (type === "banner") {
      const style = bannerStyle(text, propNoise(x, 14));
      drawBanner({ pixelRect }, style, groundOffset);
      const layout = bannerLayout(style);
      // The cloth ripples in the wind and its lettering with it: drawn once
      // for each run of columns lifted the same, clipped to that run.
      const { wind, downwind } = propWind(scene, mirrored);
      const phase = propNoise(x, 60);
      const runs = bannerRuns(layout.half, (cx) => bannerRipple(scene.time || 0, wind, downwind, phase, cx, layout.half));
      for (const { from, to, lift } of runs) {
        ctx.save();
        if (runs.length > 1) {
          ctx.beginPath();
          ctx.rect(from, BANNER_TOP - 8, to - from, BANNER_BOTTOM - BANNER_TOP + 16);
          ctx.clip();
        }
        ctx.translate(0, lift);
        drawBannerCloth({ pixelRect, drawPixelDisc }, style);
        drawPixelText(style.name, layout.text.x, layout.text.y, style.colors.text, { align: "left" });
        if (Number.isInteger(style.umlaut)) {
          const ux = layout.text.x + style.umlaut * 8;
          pixelRect(ux, layout.text.y - 4, 2, 2, style.colors.text, 2);
          pixelRect(ux + 4, layout.text.y - 4, 2, 2, style.colors.text, 2);
        }
        ctx.restore();
      }
    } else if (type === "spectators") {
      // They cheer as the rider goes by and duck from a crash nearby.
      const mood = spectatorMood(scene, x, y);
      const phase = propNoise(x, 15);
      SPECTATORS.forEach(({ x: sx, look }, index) => {
        const hop = mood === "cheer" ? spectatorHop(scene.time || 0, index, phase) : 0;
        const ground = Math.round(groundOffset(sx) / 2) * 2;
        // Each one turns their head to follow the rider from where they
        // stand, so the heads turn one after another as the rider goes by.
        const gaze = riderGaze(scene, x, y, mirrored, { x: sx, y: ground + PERSON_EYES });
        ctx.save();
        ctx.translate(sx, ground + hop);
        drawPerson({ pixelRect }, look, mood, gaze);
        ctx.restore();
      });
    } else if (type === "pit-board") {
      drawCanopy(type);
      rectDownTo(-2, PIT_BOARD_BOTTOM + 4, 2, STEEL.dark, 2, groundOffset);
      rectDownTo(0, PIT_BOARD_BOTTOM + 4, 2, STEEL.light, 2, groundOffset);
      const label = pitBoardText(text, propNoise(x, 16));
      const big = label.length <= 2;
      drawPixelText(label, 0, PIT_BOARD.top + (big ? 4 : 10), "#fffdf4", { pixel: big ? 4 : 2 });
    } else if (type === "marshal-start" || type === "marshal-finish") {
      const ground = Math.round(groundOffset(0) / 2) * 2;
      ctx.translate(0, ground);
      const gaze = riderGaze(scene, x, y, mirrored, { x: 0, y: ground + PERSON_EYES });
      // They wave the rider on, and drop the flag to duck from a crash.
      const wave = marshalFlag(scene, x, y, propNoise(x, 17));
      drawMarshal({ pixelRect, pixelPath }, type, wave, scene.time || 0, gaze, crashMood(scene, x, y));
    } else if (type === "camera-tower") {
      drawCanopy(type);
      for (const [index, lx] of CAMERA_TOWER_LEGS.entries()) {
        rectDownTo(lx, CAMERA_TOWER_BODY_BOTTOM, 2, index ? STEEL.mid : STEEL.dark, 2, groundOffset);
        rectDownTo(lx + 2, CAMERA_TOWER_BODY_BOTTOM, 2, index ? STEEL.light : STEEL.base, 2, groundOffset);
        const foot = Math.round(groundOffset(lx + 2) / 2) * 2;
        pixelRect(lx - 2, foot - 2, 8, 2, STEEL.dark, 2);
      }
      // The camera and its operator follow the rider, the tally light
      // blinking while it rolls. The operator ducks from a crash below, and
      // the camera keeps rolling.
      const gaze = riderGaze(scene, x, y, mirrored, CAMERA_EYE);
      const pose = crashMood(scene, x, y) ?? "idle";
      drawCameraCrew({ pixelRect, pixelPath, drawPixelDisc }, gaze, cameraTallyOn(scene.time || 0), pose);
      drawCameraRail({ pixelRect });
    } else if (
      type === "warning-triangle" ||
      type === "warning-bang" ||
      type === "warning-skull" ||
      type === "arrow-sign"
    ) {
      drawSignPost({ pixelRect }, type === "warning-skull" || type === "arrow-sign", groundOffset);
      drawCanopy(type);
    } else if (type === "halfway-flag") {
      // Pale until the rider passes (scene.passed), then lit, with the split
      // on its timing board.
      const passed = scene.passed;
      const { wind, downwind } = propWind(scene, mirrored);
      drawHalfwayFlag({ pixelRect }, Boolean(passed), groundOffset, scene.time || 0, wind, propNoise(x, 18), downwind);
      const { left, top, width } = HALFWAY_BOARD;
      drawPixelText(splitText(passed?.split), left + width / 2, top + 3, halfwayTextColor(Boolean(passed)));
      const flash = passed && scene.time ? halfwayFlash(passed.age) : null;
      if (flash) {
        const base = ctx.globalAlpha;
        ctx.globalAlpha = base * flash.alpha * 0.6;
        for (let i = 0; i < 16; i++) {
          const angle = (i / 16) * Math.PI * 2;
          pixelRect(
            Math.round((HALFWAY_BEACON.x + Math.cos(angle) * flash.radius) / 2) * 2 - 1,
            Math.round((HALFWAY_BEACON.y + Math.sin(angle) * flash.radius) / 2) * 2 - 1,
            2,
            2,
            HALFWAY_LIGHT.glow,
            2,
          );
        }
        ctx.globalAlpha = base;
      }
    } else if (type === "prison-fence" || type === "ball-and-chain") {
      drawCanopy(type);
    } else if (type === "watchtower") {
      drawCanopy(type);
      for (const [index, lx] of WATCHTOWER_LEGS.entries()) {
        rectDownTo(lx, WATCHTOWER_BODY_BOTTOM, 2, index ? FARM_WOOD.light : FARM_WOOD.dark, 2, groundOffset);
        rectDownTo(lx + 2, WATCHTOWER_BODY_BOTTOM, 2, index ? FARM_WOOD.tip : FARM_WOOD.base, 2, groundOffset);
        const foot = Math.round(groundOffset(lx + 2) / 2) * 2;
        pixelRect(lx - 2, foot - 4, 8, 4, "#8b978c", 2);
        pixelRect(lx - 2, foot - 4, 8, 2, "#aeb5a7", 2);
      }
      // The guard at the window leans to watch the rider. The searchlight
      // sweeps, and swings round to the rider once close.
      drawWatchtowerGuard({ pixelRect }, riderGaze(scene, x, y, mirrored, WATCHTOWER_EYES));
      const angle = searchlightAimAt(scene.time || 0, x, y, scene.riderX, scene.riderY);
      drawSearchlight({ pixelRect, pixelPath, drawPixelDisc }, angle, false);
    } else if (type === "jail-cell") {
      // The prisoner lounges on the bunk, and comes to rattle the bars when
      // the rider rides by, watching them go.
      drawCanopy(type);
      const tools = { pixelRect };
      const skin = PRISONER_SKINS[Math.floor(propNoise(x, 21) * PRISONER_SKINS.length)];
      const { pose, rattle } = cellPrisoner(scene, x, y);
      const look = riderGaze(scene, x, y, mirrored, CELL_EYES[pose]);
      ctx.save();
      if (pose === "sit") ctx.translate(CELL_BUNK.x, CELL_BUNK.y);
      else ctx.translate(rattle, -4);
      drawPrisoner(tools, skin, pose, look);
      ctx.restore();
      drawCellBars(tools);
      if (pose === "stand") {
        ctx.save();
        ctx.translate(rattle, -4);
        drawPrisonerHands(tools, skin);
        ctx.restore();
      }
    } else if (type === "escape-tunnel") {
      // A prisoner peeks out of the tunnel, and sinks back out of sight as
      // the rider comes close.
      drawCanopy(type);
      const peek = tunnelPeek(scene, x, y, propNoise(x, 20));
      if (peek.rise > 0) {
        const skin = PRISONER_SKINS[Math.floor(propNoise(x, 21) * PRISONER_SKINS.length)];
        ctx.save();
        ctx.beginPath();
        ctx.rect(-40, -80, 80, 76);
        ctx.clip();
        ctx.translate(0, -2 + Math.round(((1 - peek.rise) * TUNNEL_DEPTH) / 2) * 2);
        // Once wary, they eye the rider up or down too.
        const wary = peek.rise < 1 && Number.isFinite(scene.riderX);
        const up = wary ? riderGaze(scene, x, y, mirrored, TUNNEL_EYES).y : 0;
        drawPrisonerBust({ pixelRect }, skin, { x: peek.look, y: up });
        ctx.restore();
      }
      drawTunnelLip({ pixelRect });
    } else if (type === "wanted-poster") {
      rectDownTo(-2, WANTED_POST_TOP, 2, FARM_WOOD.base, 2, groundOffset);
      rectDownTo(0, WANTED_POST_TOP, 2, FARM_WOOD.tip, 2, groundOffset);
      drawCanopy(type);
      drawPixelText(WANTED.title.text, 0, WANTED.title.y, "#182321");
      drawPixelText(WANTED.reward.text, 0, WANTED.reward.y, "#a8322a");
    } else if (type === "vulture" && scene.swoop) {
      // Swooping down to a crashed rider: drawn at its body, which x and y
      // already are (see vultureSwoop).
      const { pose, dir, flap, dip } = scene.swoop;
      ctx.scale(dir, 1);
      if (pose === "standing") drawVultureStanding({ pixelRect }, dip);
      else if (pose === "landing") drawVultureLanding({ pixelRect }, flap);
      else drawVultureSoaring({ pixelRect }, flap);
    } else if (type === "vulture") {
      const orbit = vultureOrbit(scene.time || 0, propNoise(x, 7));
      const snap = (value) => Math.round(value / ART_PIXEL) * ART_PIXEL;
      ctx.translate(snap(orbit.dx), snap((wall?.centre ?? 0) + orbit.dy));
      if (orbit.banking) drawVultureBanking({ pixelRect });
      else {
        ctx.scale(orbit.dir, 1);
        drawVultureSoaring({ pixelRect }, orbit.flap);
      }
    } else if (CEILING_PROPS.has(type)) {
      const tools = { pixelRect };
      const fit = wall || { ceiling: null, drop: null, colors: rockColors(), body: 0 };
      const noise = (n) => propNoise(x, n);
      // With no roof found it hangs from its own anchor.
      const roof = Math.round((fit.ceiling ?? 0) / 2) * 2;
      if (type === "lantern") {
        // Swaying in the draught, and swinging after a hard landing nearby.
        const { chain, swing } = lanternHang(fit, scene, x, y);
        ctx.translate(0, Math.round((fit.body || 0) / 2) * 2);
        drawLantern(tools, chain, swing);
      } else {
        ctx.translate(0, roof);
        const room = Number.isFinite(fit.drop) ? fit.drop : Infinity;
        if (type === "hanging-roots") drawHangingRoots(tools, Math.min(64, room - 14), noise);
        else if (type === "stalactites") drawStalactites(tools, fit.colors, Math.min(32, room - 24), noise);
        else if (type === "long-stalactites") {
          const kind = dripstoneKind(x);
          longStalactiteXs(kind).forEach((local, index) => {
            const above = wall ? wall.roofs[index] : 0;
            if (above === null) return;
            const hang = Math.round(above / ART_PIXEL) * ART_PIXEL;
            const length = longStalactiteLength(index, kind, room - 24 - hang);
            ctx.translate(local, hang);
            drawSprite(rockSprite(`${type}:${kind}:${index}:${length}`, fit.colors, LONG_STALACTITE_BOUNDS, (tools, colors) => drawLongStalactite(tools, index, kind, length, colors)));
            ctx.translate(-local, -hang);
          });
        } else if (type === "glow-worms") drawGlowWormSilk(tools, wall?.roofs ?? GLOW_WORM_XS.map(() => 0), room - 24, noise);
        else if (type === "drip") drawDrip(tools, fit.colors, fit.drop, scene.time || 0, noise(4));
        else if (type === "icicles") {
          // Meltwater drips off the longest icicle, just like a cave drip.
          const tip = drawIcicles(tools, room - 24, noise, scene.time || 0);
          ctx.translate(tip.x, tip.y - 2);
          const drop = Number.isFinite(fit.drop) ? fit.drop - tip.y + 2 : null;
          drawDrip(tools, { base: ICE.light, dark: ICE.base }, drop, scene.time || 0, noise(4));
        }
        else if (type === "spiderweb") {
          // The web trembles as the rider passes, and its spider scurries up
          // out of the way.
          const { hub } = webSize(room);
          const state = webState(scene, x, y + roof + hub);
          const sway = scene.time ? Math.sin(scene.time * 0.9 + noise(5) * 6) * propWind(scene, mirrored).wind : 0;
          const { spider } = drawSpiderweb({ pixelRect, pixelPath }, room, noise, state, sway);
          ctx.translate(spider[0], spider[1]);
          drawSpider({ pixelRect, drawPixelDisc }, state.dare < 1 && scene.time ? Math.floor(scene.time * 12) % 2 : 0);
        } else if (type === "cobweb") {
          const { wind, downwind } = propWind(scene, mirrored);
          drawCobweb({ pixelRect, pixelPath }, room, noise, scene.time || 0, wind, downwind);
        } else if (type === "spider") {
          // Lets itself down on its thread, and climbs back up when the rider comes.
          const hang = danglingSpider(scene, x, y + roof, room, noise(6));
          const { spider } = drawDanglingSpider({ pixelPath }, hang);
          ctx.translate(spider[0], spider[1]);
          drawSpider({ pixelRect, drawPixelDisc }, hang.step);
        } else if (type === "cocoon")
          drawCocoon({ pixelRect, pixelPath }, room, cocoonMotion(scene.time || 0, propWind(scene, mirrored).wind, noise(7)));
        else if (type === "portcullis")
          // Grinds up into the roof as the rider comes, and down behind them.
          drawPortcullis(tools, portcullisDrop(scene, x, y + roof + Math.min(room, PORTCULLIS.height), room));
        else if (type === "hanging-chains" || type === "gibbet") {
          // Swaying in the draught, and swinging after a hard landing nearby.
          const swing = hangingSwing(scene.time || 0, propWind(scene, mirrored).wind, scene.landing, x, y + roof, noise(8), type === "gibbet" ? 0.7 : 1);
          if (type === "hanging-chains") drawHangingChains(tools, room, swing);
          else {
            const [cx, cy] = drawGibbetChain(tools, room, swing);
            ctx.translate(cx, cy);
            drawGibbetCage(tools);
          }
        }
        else drawBats(x, scene);
      }
    } else if (WATER_PROPS.has(type)) {
      drawWaterProp(type, x, y, wall, mirrored, groundOffset, scene);
    } else if (type === "mushrooms") {
      drawMushrooms({ pixelRect }, groundOffset);
    } else if (type === "minecart") {
      const fit = wall || { left: 40, right: 40, leftWall: false, rightWall: false };
      // Rails run in world space, so a mirrored cart's track is mirrored back.
      const [left, right, openLeft, openRight] = mirrored
        ? [-fit.right, fit.left, !fit.rightWall, !fit.leftWall]
        : [-fit.left, fit.right, !fit.leftWall, !fit.rightWall];
      const snapTo = (value) => Math.round(value / 2) * 2;
      drawRails({ pixelRect }, snapTo(left), snapTo(right), groundOffset, openLeft, openRight);
      // The cart tilts to sit both wheels on the rails.
      const [rear, front] = CART_WHEELS.map((wx) => snapTo(groundOffset(wx)));
      ctx.translate(0, snapTo((rear + front) / 2) + RAIL_TOP);
      ctx.rotate(Math.atan2(front - rear, CART_WHEELS[1] - CART_WHEELS[0]));
      drawCanopy(type);
    } else if (type === "stalagmites") {
      // Each stands on the ground under it.
      const kind = dripstoneKind(x);
      STALAGMITE_XS.forEach((local, index) => {
        const ground = Math.round(groundOffset(local) / ART_PIXEL) * ART_PIXEL;
        ctx.translate(local, ground);
        drawSprite(rockSprite(`stalagmite:${kind}:${index}`, wall?.colors ?? rockColors(), STALAGMITE_BOUNDS, (tools, colors) => drawStalagmite(tools, index, kind, colors)));
        ctx.translate(-local, -ground);
      });
    } else if (type === "rock-column") {
      if (wall) drawSprite(columnSprite(wall, groundOffset, propNoise(x, 84)));
    } else if (type === "column") {
      if (wall) drawSprite(pillarSprite(wall, groundOffset, x));
    } else if (type === "rubble") {
      drawSprite(rockSprite(type, wall?.colors ?? rockColors(), RUBBLE_BOUNDS, drawRubble));
    } else if (type === "gold-vein" || type === "rosette") {
      // What shows on a back wall; the rest is painted on the rock (see
      // drawWallPaint). Its sprite is already turned, and placed in the world.
      if (wall?.paint) {
        ctx.rotate(-rotation);
        ctx.translate(-Math.round(x / ART_PIXEL) * ART_PIXEL, -Math.round(y / ART_PIXEL) * ART_PIXEL);
        drawPaint(wall.paint, scene.time || 0, x);
      }
    } else if (type === "mine-lamp") {
      ctx.translate(0, wall?.body ?? 0);
      drawMineLamp({ pixelRect });
    } else if (type === "winch") {
      // The bucket sways in the draught, and swings after a hard landing nearby.
      const dir = mirrored ? -1 : 1;
      const swing = hangingSwing(scene.time || 0, propWind(scene).wind, scene.landing, x + WINCH_ROPE.x * dir, y + WINCH_ROPE.y, propNoise(x, 85), 0.8);
      const [endX, endY] = drawWinchRope({ pixelRect }, swing * dir);
      drawCanopy(type);
      ctx.translate(endX, endY);
      drawCanopy("kibble");
    } else if (type === "beams") {
      const roofs = wall?.roofs || [];
      const roofAt = (local) => roofs[(local + BEAM_HALF) / 2] ?? null;
      const found = roofs.filter((roof) => roof !== null);
      // The cap beam sits under the lowest point of the roof above it.
      let headerTop = found.length ? Math.max(...found) : -BEAM_HEIGHT;
      headerTop = Math.min(-32, Math.round(headerTop / 2) * 2);
      drawBeams({ pixelRect }, groundOffset, headerTop, roofAt, BEAM_PACKING);
    } else if (type === "tent") {
      drawCanopy(type);
      drawTentRopes({ pixelRect, pixelPath }, groundOffset);
      drawTentFlaps({ pixelRect }, tentFlaps(scene, x));
    } else if (type === "fireplace") {
      // The stones and logs; the flames are drawn with the glowing parts.
      // Smoke rises off the fire and blows downwind, like the hut's.
      drawCanopy(type);
      const { wind, downwind } = propWind(scene, mirrored);
      ctx.translate(-HUT_CHIMNEY.x, FIRE.smoke - HUT_CHIMNEY.y);
      drawSmokePuffs(chimneySmoke(scene.time || 0, propNoise(x, 35), wind, downwind), 0.8);
    } else if (type === "mill") {
      // A Danish windmill: the tower, its base down to the ground, and the
      // sails turning slowly with the wind.
      drawCanopy(type);
      drawMillBase({ pixelRect }, groundOffset);
      const { wind } = propWind(scene, mirrored);
      drawMillSails({ pixelRect, pixelPath, drawPixelDisc }, millAngle(scene.time || 0, wind, propNoise(x, 52)));
    } else if (type === "farmhouse") {
      // A half-timbered farmhouse, white or ochre by its place in the trail:
      // the house, its plinth down to the ground, and chimney smoke blown
      // downwind like the hut's.
      drawCanopy(type, propNoise(x, 53) < 0.5 ? 1 : 0);
      drawFarmhouseBase({ pixelRect }, groundOffset);
      const { wind, downwind } = propWind(scene, mirrored);
      ctx.translate(FARMHOUSE.chimney.x - HUT_CHIMNEY.x, FARMHOUSE.chimney.y - HUT_CHIMNEY.y);
      drawSmokePuffs(chimneySmoke(scene.time || 0, propNoise(x, 54), wind, downwind));
    } else if (type === "mailbox") {
      // The flag flips up as the rider passes (scene.passed), the way the
      // halfway flag lights up.
      drawMailbox({ pixelRect, pixelPath }, groundOffset, mailboxFlagLift(scene.passed?.age ?? null, scene.time || 0));
    } else if (type === "stall") {
      drawCanopy(type);
      drawStallLegs({ pixelRect }, groundOffset);
      const lines = stallSignLines(text);
      const { top, height } = STALL.sign;
      lines.forEach((line, index) => drawPixelText(line, 0, top + (height - lines.length * 12 + 2) / 2 + index * 12, "#a8322a"));
      // A coin dropping into the honesty box after the rider pays.
      const coin = scene.paid && scene.time ? stallCoin(scene.time - scene.paid.time) : null;
      if (coin) drawStallCoin({ pixelRect }, coin);
    } else if (type === "wind-turbine") {
      // Far off on the horizon, its blades turning slowly clockwise.
      drawCanopy(type);
      drawTurbineFoot({ pixelRect }, groundOffset);
      const { wind } = propWind(scene, mirrored);
      const angle = turbineAngle(scene.time || 0, wind, propNoise(x, 55));
      drawTurbineBlades({ pixelPath, drawPixelDisc }, mirrored ? Math.PI - angle : angle);
    } else if (type === "water-wheel") {
      // Turned by the stream under it, water running off its paddles as they
      // rise; flipped, it turns the other way.
      ctx.translate(0, wall?.hub ?? 0);
      drawCanopy(type, waterWheelFrame(scene.time || 0, propNoise(x, 90)));
      drawWaterWheelSpray({ pixelRect }, scene.time || 0, wall?.surface ?? null);
    } else if (type === "lookout-tower") {
      drawCanopy(type);
      drawLookoutFoot({ pixelRect }, groundOffset);
    } else if (type === "smoke") {
      // A plume rising from its anchor, on top of a chimney built from terrain
      // say, blown downwind like the hut's.
      const { wind, downwind } = propWind(scene, mirrored);
      ctx.translate(-HUT_CHIMNEY.x, -HUT_CHIMNEY.y);
      drawSmokePuffs(chimneySmoke(scene.time || 0, propNoise(x, 38), wind, downwind));
    } else if (type === "grass") {
      // Swaying downwind, and pushed flat as the rider brushes through. The
      // rider's offset is taken in the tuft's own frame.
      const side = mirrored ? -1 : 1;
      const known = Number.isFinite(scene.riderX) && Number.isFinite(scene.riderY);
      const phase = propNoise(x, 33);
      const { wind, downwind } = propWind(scene, mirrored);
      drawGrass({ pixelRect }, groundOffset, (blade) => {
        const ground = groundOffset(blade.x + 1);
        return grassLean(
          scene.time || 0, wind, downwind, phase, blade.x,
          known ? (scene.riderX - x) * side - blade.x : null,
          known ? scene.riderY - (y + ground) : null,
        );
      });
    } else if (type === "flagpole") {
      // Dannebrog flies downwind.
      const { wind, downwind } = propWind(scene, mirrored);
      drawFlagpole({ pixelRect }, groundOffset, scene.time || 0, wind, propNoise(x, 34), downwind);
    } else if (type === "dungeon-bars") {
      const bars = barLayout(wall?.roofs ?? BAR_XS.map(() => null), groundOffset, propNoise(x, 30) < 0.3);
      drawDungeonBars({ pixelRect }, bars, (n) => propNoise(x, 31 + n));
    } else if (NEON_SIGNS[type]) {
      // The sign, switched off; its lit tubes are drawn with the glowing parts.
      ctx.translate(0, wall?.body ?? 0);
      drawCanopy(type);
    } else if (type === "clothesline" || type === "clothesline-wall") {
      if (wall) {
        const { wind, downwind } = propWind(scene);
        ctx.translate(0, wall.body ?? 0);
        drawSprite(washingSprite(type, wall, x, washingFrame(scene.time || 0, wind, propNoise(x, 101)), wind, downwind));
      }
    } else if (MEADOW_PLANTS.includes(type)) {
      if (wall) drawSprite(meadowSprite(type, wall, x));
    } else if (type === "butterflies") {
      if (insectsOut(scene.weather))
        for (let index = 0; index < BUTTERFLIES; index++) {
          const at = butterflyAt(scene.time || 0, propNoise(x, 102), index);
          drawButterfly({ pixelRect }, index, { ...at, y: at.y + groundRise(groundOffset, at.x) });
        }
    } else if (type === "fireflies") {
      // Only their light shows; it is drawn with the glowing parts.
    } else if (type === "wall-torch") {
      // The bracket; its flame is drawn with the glowing parts.
      ctx.translate(0, wall?.body ?? 0);
      drawCanopy(type);
    } else if (type === "torch") {
      // The stand; its flame is drawn with the glowing parts.
      drawCanopy(type);
      drawTorchFeet({ pixelRect }, groundOffset);
    } else if (type === "skeleton") {
      // The skull turns to watch the rider, and its jaw chatters after a
      // hard landing nearby.
      drawCanopy(type);
      drawSkeletonSkull({ pixelRect }, riderGaze(scene, x, y, mirrored, SKELETON_EYES), skeletonJaw(scene.time || 0, scene.landing, x, y));
    } else if (type === "start") {
      // Same pennant as the start line, drawn by the shared function, flying
      // downwind.
      const { wind, downwind } = propWind(scene, mirrored);
      drawStartPennant(ctx, 0, 0, groundOffset, scene.time || 0, wind, downwind);
    } else if (type === "goblins-gold") {
      if (wall) drawSprite(goldSprite(wall, x));
    } else if (WALL_PROPS.has(type)) {
      if (type === "moss") ctx.translate(Math.round((wall?.at?.[0] ?? 0) / 2) * 2, Math.round((wall?.at?.[1] ?? 0) / 2) * 2);
      else if (type !== "vines") ctx.translate(wall?.face || 0, 0);
      // Grow away from the rock: rock on the right (side 1) means grow left.
      if (type === "vines") {
        // Swaying in the wind, leaning downwind in a strong one, and
        // swinging after a hard landing nearby.
        const { wind, downwind } = propWind(scene, mirrored);
        drawVines(x, wall, downwind * wind * 0.12 + hangingSwing(scene.time || 0, wind, scene.landing, x, y, propNoise(x, 59)));
      }
      else if (type === "moss") {
        // Cushions of moss along the surface, whichever way it faces.
        drawMoss({ pixelRect }, mossCushions((n) => propNoise(x, 40 + n)), wall?.normal ?? [0, -1]);
      }
      else if (type === "ivy") {
        // Climbs the face, its leaves out in the air and stirring in the wind.
        ctx.scale(wall?.side === 1 ? -1 : 1, 1);
        const phase = propNoise(x, 36);
        const layout = ivyLayout(wall?.rise || IVY.alone, (n) => propNoise(x, 37 + n));
        const { wind } = propWind(scene, mirrored);
        drawIvy({ pixelRect }, layout, (index) => ivyRustle(scene.time || 0, wind, phase, index));
      } else {
        ctx.scale(wall?.side === 1 ? -1 : 1, 1);
        drawRoots(x);
      }
    } else if (type === "sign") {
      // Post from -2 to +4: shaded left, lit right, following the slope.
      rectDownTo(-2, -22, 6, "#856d4f", 2, groundOffset);
      rectDownTo(-2, -22, 2, "#66543f", 2, groundOffset);
      rectDownTo(2, -22, 2, "#aa8a60", 2, groundOffset);
      drawBoard(0, -22, text);
    }
    ctx.restore();
  }

  /**
   * Paints a graffiti prop, or a gold vein, onto the rock, clipped to it. Draw
   * after the terrain. `time` is in seconds; 0 leaves the gold without a glint.
   */
  function drawWallPaint(trail, prop, time = 0) {
    const sprite = graffitiSprite(trail, prop);
    if (sprite) drawPaint(sprite, time, prop.x);
  }

  /** A painted prop's clipped sprite (see clippedPaint), in world units. */
  function drawPaint(sprite, time, x) {
    drawSprite(sprite);
    drawGlint({ pixelRect }, sprite.glints, time, propNoise(x, 86));
  }

  /**
   * Prop lights, drawn over the time-of-day grade so they stay bright: a street
   * lamp and the pool it throws on the ground, a crane's warning lights, a
   * lantern and the cave wall around it, and glowing mushrooms and glow-worms,
   * and the glints of goblin's gold and a shaft of daylight.
   * Lamps and cranes only light up after dark; lanterns, mushrooms and
   * glow-worms always glow, more brightly once `dark`. `time` is in seconds; 0 keeps the lights steady. `trail`,
   * `prop` and `fit` (from propWallFit) are needed for a lantern, glow-worms, goblin's gold and a light shaft, and
   * `sky`, the light outside (see ambientFor in lighting.js), for a light shaft. With
   * `emissive`, only the glowing parts are drawn (glass, spots, spores and
   * bulbs), for when the lighting pass casts the light itself.
   */
  function drawPropGlow(
    type,
    x,
    y,
    groundOffset = () => 0,
    flip = false,
    time = 0,
    { dark = true, trail = null, prop = null, fit = null, emissive = false, rotation = 0, lit = false, rider = null, weather = NO_SCENE.weather, clock = NO_SCENE.clock, landing = null, water = null, sky = [255, 255, 255] } = {},
  ) {
    const dir = flip ? -1 : 1;
    const strength = dark ? 1 : 0.5;
    // The wind and the last hard landing, for the glowing parts that move.
    const scene = { time, weather, landing };
    if (type === "mine-lamp") {
      const centreY = y + (fit?.body || 0);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = "screen";
      if (trail && prop && !emissive) {
        const light = lanternLightSprite(trail, prop, x, centreY);
        ctx.globalAlpha = strength;
        ctx.drawImage(light.canvas, light.left, light.top, light.size, light.size);
      }
      ctx.translate(Math.round(x / 2) * 2, Math.round(centreY / 2) * 2);
      if (!emissive) {
        ctx.globalAlpha = 0.25 * strength;
        drawPixelDisc(0, 2, 18, LANTERN_LIGHT.flame, 2);
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      drawMineLampBulb({ pixelRect });
      ctx.restore();
      return;
    }
    if (type === "lantern") {
      const centreY = y + (fit?.body || 0) + LANTERN_CENTRE;
      const { chain, swing } = lanternHang(fit, scene, x, y);
      const flicker = lanternFlicker(x, time);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = "screen";
      // The light on the rock stays where the lantern hangs at rest: it is
      // built pixel by pixel, too slow to follow every swing, and the swing
      // is small beside its reach.
      if (trail && prop && !emissive) {
        const light = lanternLightSprite(trail, prop, x, centreY);
        ctx.globalAlpha = strength * flicker;
        ctx.drawImage(light.canvas, light.left, light.top, light.size, light.size);
      }
      ctx.translate(Math.round(x / 2) * 2 + lanternSway(chain, swing), Math.round(centreY / 2) * 2);
      if (!emissive) {
        ctx.globalAlpha = 0.22 * strength * flicker;
        drawPixelDisc(0, 0, 16, LANTERN_LIGHT.flame, 2);
        ctx.globalAlpha = 0.3 * strength * flicker;
        drawPixelDisc(0, 0, 10, LANTERN_LIGHT.glass, 2);
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.translate(0, -LANTERN_CENTRE);
      drawLanternGlass({ pixelRect }, flicker < 0.95 ? 0 : 1);
      ctx.restore();
      return;
    }
    if (type === "torch" || type === "wall-torch" || type === "fireplace") {
      // Firelight on the rock round it, flickering like a lantern's, and the
      // flames themselves, always burning.
      const flicker = lanternFlicker(x, time);
      const angle = rotation && canRotate(type) ? rotation : 0;
      const burnsAt = type === "torch" ? TORCH_FLAME.y : type === "wall-torch" ? (fit?.body ?? 0) + WALL_TORCH.flame : FIRE.y;
      const rise = burnsAt - (type === "fireplace" ? 10 : 6);
      const flame = { x: x - Math.sin(angle) * rise, y: y + Math.cos(angle) * rise };
      const big = type === "fireplace" ? 1.3 : 1;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (!emissive) {
        ctx.globalCompositeOperation = "screen";
        if (trail && prop) {
          const light = lanternLightSprite(trail, prop, flame.x, flame.y);
          ctx.globalAlpha = strength * flicker;
          ctx.drawImage(light.canvas, light.left, light.top, light.size, light.size);
        }
        ctx.globalAlpha = 0.22 * strength * flicker;
        drawPixelDisc(flame.x, flame.y, 18 * big, FLAME.glow, 2);
        ctx.globalAlpha = 0.28 * strength * flicker;
        drawPixelDisc(flame.x, flame.y, 10 * big, FLAME.light, 2);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
      ctx.translate(Math.round(x / 2) * 2, Math.round(y / 2) * 2);
      if (angle) ctx.rotate(angle);
      const phase = propNoise(x, 32);
      ctx.translate(0, burnsAt);
      if (type !== "fireplace") {
        drawFire({ pixelRect }, fireFrame(TORCH_TONGUES, time, phase), time, phase, { sparks: 2, rise: 22 });
      } else {
        // Out in the open, the wind bends the flames and carries the sparks.
        const weather = resolveWeather(trail?.weather);
        drawFire({ pixelRect }, fireFrame(FIRE_TONGUES, time, phase), time, phase, {
          sparks: 3, rise: 36, wind: weather.wind, downwind: windSign(weather),
        });
      }
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(Math.round(x / 2) * 2, Math.round(y / 2) * 2);
    if (rotation && canRotate(type)) ctx.rotate(rotation);
    if (type === "mushrooms") {
      const caps = mushroomCaps(groundOffset);
      const pulse = mushroomPulse(x, time);
      ctx.globalCompositeOperation = "screen";
      if (!emissive) for (const cap of caps) {
        ctx.globalAlpha = 0.22 * strength * pulse;
        drawPixelDisc(cap.cx, cap.bottom - 4, cap.cap + 6, WATER.light, 2);
        ctx.globalAlpha = 0.18 * strength * pulse;
        drawPixelDisc(cap.cx, cap.bottom - 4, cap.cap + 2, WATER.bright, 2);
      }
      // Spores drifting up off the caps, one art pixel at a time.
      if (time) {
        caps.forEach((cap, index) => {
          const rise = (time * 6 + index * 11 + propNoise(x, index) * 30) % 30;
          const sx = cap.cx + Math.round(Math.sin(time + index * 2) * 1.5) * 2;
          ctx.globalAlpha = strength * (1 - rise / 30);
          pixelRect(sx, cap.bottom - 8 - Math.round(rise / 2) * 2, 2, 2, WATER.bright, 2);
        });
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      drawMushroomSpots({ pixelRect }, groundOffset);
    } else if (type === "glow-worms") {
      const roofs = fit?.roofs ?? GLOW_WORM_XS.map(() => 0);
      ctx.translate(0, Math.round((fit?.ceiling ?? 0) / 2) * 2);
      if (!emissive) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.12 * strength;
        drawPixelDisc(0, 8, 30, WATER.base, 2);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
      drawGlowWormLights({ pixelRect }, roofs, time, (n) => propNoise(x, n));
    } else if (type === "goblins-gold") {
      if (fit) drawGoldGlints({ pixelRect }, fit.surface, x, time);
    } else if (type === "light-shaft") {
      ctx.translate(0, Math.round((fit?.ceiling ?? 0) / 2) * 2);
      drawLightShaft(ctx, { pixelRect }, fit?.drop ?? SHAFT_REACH, sky, x, time);
    } else if (type === "camera-tower") {
      // The tally light, blinking while the camera rolls.
      if (cameraTallyOn(time)) {
        const cx = dir * CAMERA_TALLY.x;
        if (!emissive) {
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = 0.3 * strength;
          drawPixelDisc(cx, CAMERA_TALLY.y, 6, "#e8755b", 2);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = 1;
        }
        pixelRect(cx - 2, CAMERA_TALLY.y - 1, 4, 2, "#ffc295", 2);
      }
    } else if (type === "halfway-flag") {
      // The beacon, once the rider has passed.
      if (lit) {
        const { x: bx, y: by } = HALFWAY_BEACON;
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.3 * strength;
        drawPixelDisc(bx, by - 1, 12, HALFWAY_LIGHT.glow, 2);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        pixelRect(bx - 4, by - 4, 8, 6, HALFWAY_LIGHT.glow, 2);
        pixelRect(bx - 2, by - 2, 4, 2, HALFWAY_LIGHT.core, 2);
      }
    } else if (type === "traffic-light") {
      drawTrafficLamps({ pixelRect }, trafficLit(time, propNoise(x, 89)));
    } else if (!dark) {
      // Lamps, crane lights, hut windows and searchlights stay off by day.
    } else if (type === "watchtower") {
      // The searchlight's beam, and the spot it throws where it meets the
      // ground. It moves, so it is drawn here rather than baked into the
      // lighting.
      const angle = searchlightAimAt(time, x, y, rider?.x, rider?.y);
      const { cells, hit } = searchlightBeam(angle, groundOffset);
      ctx.globalCompositeOperation = "screen";
      for (const cell of cells) {
        ctx.globalAlpha = cell.alpha;
        pixelRect(cell.x, cell.y, 4, 4, SEARCHLIGHT_LIGHT.beam, 2);
      }
      if (hit) {
        const half = Math.round(hit.width / 2) * 2;
        for (let dx = -half; dx < half; dx += 2) {
          const reach = Math.abs(dx + 1) / half;
          ctx.globalAlpha = reach < 0.5 ? 0.4 : 0.22;
          const gy = Math.round(groundOffset(hit.x + dx) / 2) * 2;
          pixelRect(hit.x + dx, gy - 6, 2, 8, SEARCHLIGHT_LIGHT.beam, 2);
        }
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      drawSearchlight({ pixelRect, pixelPath, drawPixelDisc }, angle, true);
    } else if (BUOYS[type]) {
      // It rides the swell and leans with the buoy.
      const phase = propNoise(x, 96);
      if (buoyLit(time, phase)) {
        const surface = fit?.surface ?? 0;
        const lift = Number.isFinite(fit?.surface) && water ? water.offset(x, y + surface) : 0;
        ctx.translate(0, Math.round((surface + lift) / ART_PIXEL) * ART_PIXEL);
        drawBuoyLamp({ pixelRect }, type, buoyTilt(time, weather.wind, phase));
      }
    } else if (type === "bus-stop") {
      drawPoster({ pixelRect });
    } else if (type === "hot-dog-cart") {
      // Tilted with the ground, as the cart is.
      if (trail && prop) ctx.rotate(Math.atan(propAlignmentSlope(trail, prop)));
      if (!emissive) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.2;
        drawPixelDisc(HATCH_CENTRE[0], HATCH_CENTRE[1], 40, LAMP_LIGHT.beam, 2);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
      drawCanopy(type, 1);
    } else if (NEON_SIGNS[type]) {
      ctx.translate(0, fit?.body ?? 0);
      ctx.globalCompositeOperation = "screen";
      if (!emissive) {
        ctx.globalAlpha = 0.2;
        drawPixelDisc(0, 0, 60, NEON_SIGNS[type].glow, 2);
      }
      ctx.globalAlpha = 0.5;
      drawCanopy(type, 2);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      drawCanopy(type, 1);
    } else if (type === "fireflies") {
      const phase = propNoise(x, 103);
      for (let index = 0; insectsOut(weather) && index < FIREFLIES; index++) {
        const fly = fireflyAt(time, phase, index);
        if (fly.glow < 0.08) continue;
        const fy = fly.y + groundRise(groundOffset, fly.x);
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.16 * fly.glow;
        drawPixelDisc(fly.x, fy, 10, FIREFLY_LIGHT.glow, 2);
        ctx.globalAlpha = 0.3 * fly.glow;
        drawPixelDisc(fly.x, fy, 4, FIREFLY_LIGHT.near, 2);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.35 + 0.65 * fly.glow;
        pixelRect(fly.x, fy, 2, 2, FIREFLY_LIGHT.core, 2);
      }
    } else if (type === "tent") {
      // The lantern inside lights up the doorway, and spills out onto the
      // ground in front of it.
      const flicker = lanternFlicker(x, time);
      const [cx, cy] = TENT_DOOR_CENTRE;
      if (!emissive) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.2 * flicker;
        drawPixelDisc(cx, cy, 24, HUT_LIGHT.flame, 2);
        ctx.globalAlpha = 0.3 * flicker;
        drawPixelDisc(cx, cy, 12, HUT_LIGHT.glass, 2);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
      drawTentDoorGlow({ pixelRect }, flicker);
      // The flaps again, over the light, for when one blows across the door.
      drawTentFlaps({ pixelRect }, tentFlaps(scene, x));
    } else if (type in CLOCKS) {
      // The dial, lit from behind.
      const { light: [cx, cy], glow } = CLOCKS[type];
      if (!emissive) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.16;
        drawPixelDisc(cx, cy, glow, HUT_LIGHT.flame, 2);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
      drawCanopy(type, 1);
      drawClockHands({ pixelRect }, type, clock, true);
    } else if (type in WINDOWS) {
      // Lamplight behind about half the windows, each flickering on its own.
      if (windowLit(x, y)) {
        const flicker = lanternFlicker(x, time);
        const [cx, cy] = WINDOWS[type].light;
        if (!emissive) {
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = 0.18 * flicker;
          drawPixelDisc(cx, cy, 22, HUT_LIGHT.flame, 2);
          ctx.globalCompositeOperation = "source-over";
        }
        ctx.globalAlpha = 1;
        drawCanopy(type, 1);
      }
    } else if (type === "hut") {
      // Firelight in the window, flickering like a lantern, and the light it
      // throws on the snow below.
      const flicker = lanternFlicker(x, time);
      const { left, top, width, height } = HUT_WINDOW;
      const cx = left + width / 2,
        cy = top + height / 2;
      if (!emissive) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.2 * flicker;
        drawPixelDisc(cx, cy, 22, HUT_LIGHT.flame, 2);
        ctx.globalAlpha = 0.3 * flicker;
        drawPixelDisc(cx, cy, 13, HUT_LIGHT.glass, 2);
        for (let dx = -18; dx < 18; dx += 2) {
          const reach = Math.abs(dx + 1);
          ctx.globalAlpha = (reach < 8 ? 0.3 : reach < 14 ? 0.18 : 0.1) * flicker;
          const ground = Math.round(groundOffset(cx + dx) / 2) * 2;
          pixelRect(cx + dx, ground - 4, 2, 6, HUT_LIGHT.glass, 2);
        }
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
      drawHutWindowGlass({ pixelRect }, flicker);
    } else if (type === "farmhouse") {
      // Lamplight in most of the windows, each lamp flickering on its own.
      for (const [index, lit] of farmhouseLitWindows(x).entries()) {
        if (!lit) continue;
        const flicker = lanternFlicker(x + index * 37, time);
        const [cx, cy] = farmhouseWindowCentre(index);
        if (!emissive) {
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = 0.18 * flicker;
          drawPixelDisc(cx, cy, 20, HUT_LIGHT.flame, 2);
          ctx.globalAlpha = 0.28 * flicker;
          drawPixelDisc(cx, cy, 12, HUT_LIGHT.glass, 2);
          ctx.globalCompositeOperation = "source-over";
        }
        ctx.globalAlpha = 1;
        drawFarmhouseWindowGlass({ pixelRect }, index, flicker);
      }
    } else if (type === "lamp") {
      // Glass centre and the ground below it, relative to the anchor.
      const headX = LAMP_HEAD.x;
      const ground = Math.min(
        Math.round(groundOffset(headX) / 2) * 2,
        LAMP_HEAD.y + 200,
      );
      if (!emissive) {
        ctx.globalCompositeOperation = "screen";
        // Beam: stepped bands widening down to the ground.
        const span = ground - LAMP_HEAD.y;
        for (let py = LAMP_HEAD.y; py < ground; py += 4) {
          const t = (py - LAMP_HEAD.y) / span;
          const outer = Math.round((6 + t * 26) / 2) * 2;
          const inner = Math.round(outer * 0.5 / 2) * 2;
          ctx.globalAlpha = 0.07;
          pixelRect(headX - outer, py, outer * 2, 4, LAMP_LIGHT.beam, 2);
          ctx.globalAlpha = 0.06;
          pixelRect(headX - inner, py, inner * 2, 4, LAMP_LIGHT.beam, 2);
        }
        // Pool on the ground, brightest under the lamp, following the slope.
        for (let dx = -40; dx < 40; dx += 2) {
          const reach = Math.abs(dx + 1);
          const height = reach < 14 ? 8 : reach < 26 ? 6 : 4;
          ctx.globalAlpha = reach < 14 ? 0.34 : reach < 26 ? 0.22 : 0.12;
          const gy = Math.round(groundOffset(headX + dx) / 2) * 2;
          pixelRect(headX + dx, gy - height, 2, height + 4, LAMP_LIGHT.beam, 2);
        }
        // Halo, then the glass itself at full brightness.
        ctx.globalAlpha = 0.28;
        drawPixelDisc(headX, LAMP_HEAD.y - 2, 14, LAMP_LIGHT.beam, 2);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
      drawLampGlass({ pixelRect });
    } else if (type === "wind-turbine") {
      // The red warning light on the nacelle. A wind farm's lights blink
      // together, so every turbine blinks in step.
      if (craneLightOn(0, time)) {
        const cx = TURBINE.light.x,
          ly = TURBINE.light.y;
        if (!emissive) {
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = 0.35;
          drawPixelDisc(cx, ly, 6, "#e8755b", 2);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = 1;
        }
        pixelRect(cx - 2, ly - 2, 4, 4, "#e8755b", 2);
        pixelRect(cx, ly - 2, 2, 2, "#ffc295", 2);
      }
    } else if (type === "crane") {
      CRANE_LIGHTS.forEach(([lx, ly], index) => {
        // Blink slowly, out of step with each other.
        if (!craneLightOn(index, time)) return;
        const cx = dir * lx;
        if (!emissive) {
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = 0.35;
          drawPixelDisc(cx, ly, 6, "#e8755b", 2);
          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = 1;
        }
        pixelRect(cx - 2, ly - 2, 4, 4, "#e8755b", 2);
        pixelRect(cx, ly - 2, 2, 2, "#ffc295", 2);
      });
    }
    ctx.restore();
  }

  return {
    drawApple,
    drawFlag,
    ...createBikeArt(ctx, tools),
    drawProp,
    drawWallPaint,
    drawPropGlow,
    drawSpike,
    drawWater,
    drawBackground,
    drawTimeTint,
    drawPixelText,
  };
}
