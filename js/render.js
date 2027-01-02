// Scene rendering. Everything is drawn straight onto the screen canvas, scaled
// so one art pixel covers a whole number of device pixels. Art stays on its
// pixel grid, while the camera and moving sprites are placed to the nearest
// device pixel so scrolling and riding stay smooth.
import { ENGINE, RADIUS, TAU, clamp, lerp } from "./config.js";
import { gameViewport } from "./camera.js";
import { bodyPose, riderMotion, riderSeatedPose } from "./bike-lamps.js";
import { createRiderFlex, riderFlexAirborne, stepRiderFlex } from "./rider-flex.js";
import { ART_PIXEL, createCanvas, createDrawingTools, prepareLayer } from "./drawing-tools.js";
import { createGameArt } from "./drawing.js";
import { fogAmount, fogColor, sunLight, sunShadowOffset } from "./scene-palette.js";
import { graffitiSprite, graffitiTurnedBounds, paintedBounds, paintedPropY } from "./painted-props.js";
import { propAlignmentSlope, propGroundOffset, propPlacement, propPoint, propSpan } from "./prop-placement.js";
import { propRotation } from "./prop-rules.js";
import { fallLine, terrainAt, groundShadowSamples, terrainGeometry } from "./terrain.js";
import { FINISH_FLOWER_RADIUS } from "./finish.js";
import { finishHeight } from "./trail-schema.js";
import { drawFireballGlow, drawFireballs, fireballArt } from "./fireball-art.js";
import { drawLavaGlow, fallLights, fillLava, fireballLights, poolLights, streamLights } from "./lava-art.js";
import { isLava, risenBy, waterBodies, waterColumns } from "./water.js";
import { SURFACE_PROPS, waterPropBody } from "./water-props.js";
import { drawFallOnRider, drawStream, drawWaterfall, drawWaterfallFoot, drawWaterfallMist, waterfallFrame, waterStreams, waterfalls } from "./waterfall.js";
import { riderJoints } from "./effects.js";
import { drawWeather } from "./weather-render.js";
import { createTerrainRenderer } from "./terrain-render.js";
import { rideFocus, riderCollisionPoints } from "./ride.js";
import { probeClearance } from "./debug-hud.js";
import { vehicleMetrics } from "./vehicle-physics.js";
import { applePaint, appleShine } from "./apple.js";
import { isEaster } from "./holidays.js";
import { spikeAngle } from "./spike.js";
import {
  createRiderTrails,
  hairRoot,
  hairRestDirection,
  freeHairRestDirection,
  freeHairRoot,
  hairBackSupport,
  accessoryRoot,
  accessoryRestDirection,
  freeAccessoryRoot,
  freeAccessoryRestDirection,
} from "./rider-hair.js";
import { lookParts, wetLookParts } from "./cosmetics.js";
import { reducedMotion } from "./state.js";
import { ambientFor, createLighting } from "./lighting.js";
import { createReflections, reflectionStrength } from "./reflections.js";
import { drawnFrameAxles } from "./bike-art.js";
import { lightsLevel } from "./wreck.js";
import { drawNisse, nisseWiggle } from "./nisse.js";
import { resolveWeather } from "./weather.js";
import { drawBubbles } from "./water-props.js";
import { vultureSwoop } from "./desert-props.js";
import { BALL_RADIUS } from "./coast-props.js";
import { indexProps, stackGlows, SCENERY_SHADOWS, PROP_RISE, PROP_HANG, PROP_GLOWS } from "./prop-index.js";
import { crackLines, glassPane } from "./glass.js";
import { createScenery } from "./scenery.js";

const GLASS_CRACK_COLOR = "#f6fffde6";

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
// Room around the axles and joints for the whole rider at any angle.
const RIDER_REACH = 70;
// Heat haze shimmers the scene behind it, so it stays out of the x-ray mask,
// and it is left out with reduced motion and in the lighter graphics mode.
const HAZE_PROPS = new Set(["heat-haze"]);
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
  const tools = createDrawingTools(ctx);
  const { pixelRect, pixelPath, drawPixelText } = tools;
  const gameArt = createGameArt(ctx);
  const mainLayer = { art: gameArt, tools };
  const terrainRenderer = still ? createTerrainRenderer({ still }) : liveTerrain;
  const backWallRenderer = still ? createTerrainRenderer({ backWalls: true, still }) : liveBackWalls;
  const lighting = createLighting(liveLighting, { still });
  const mirrorLights = createReflections(canvas, ctx);
  // Whether the bike's lamps are on: lit lenses in the art, and their light.
  let headlights = true;
  const popups = [];
  let W = 380,
    H = 410,
    pixelScale = 1;
  /** Foot and drivetrain animation for each ride, including the ghost. */
  const drives = new WeakMap();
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
    // How long the water has been rising in this frame's ride, for what floats on it.
    waterSteps = 0,
    // The rider's place in the last frame (world units), for the menu's resume snapshot.
    riderFocus = { x: 0, y: 0 };
  let xrayMask = null,
    xrayRider = null,
    glowLayer = null,
    glowMask = null,
    ghostHairLayer = null;
  // What props react to this frame; see drawProp.
  let propScene = { time: 0, clock: 12, riderX: null, riderY: null, weather: resolveWeather(), landing: null, easter: false };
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
  // The ride's shooting star and the seconds since it lit up, below 0 until it does.
  let shootingStar = null;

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
    const view = gameViewport(rect.width, rect.height, dpr);
    const { deviceWidth, deviceHeight } = view;
    pixelScale = view.pixelScale;
    // Setting a size, even the same one, reallocates and clears the canvas.
    if (canvas.width !== deviceWidth || ratioChanged) canvas.width = deviceWidth;
    if (canvas.height !== deviceHeight || ratioChanged) canvas.height = deviceHeight;
    W = view.width;
    H = view.height;
    // The scratch layers only grow as they are used (see prepareLayer); one left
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

  /** Starts afresh on `nextTrail`; `star` is the ride's shooting star, if it has one (see rideStar). */
  function reset(nextTrail, facing, { figureOnly = false, star = null } = {}) {
    // A restart can reuse the sorted props and their footings. Between still
    // previews the editor may have moved, added or removed props in place.
    if (still || (buckets && (trail !== nextTrail || buckets.geometry !== terrainGeometry(nextTrail)))) buckets = null;
    trail = nextTrail;
    hair = null;
    ghostHair = null;
    flipVisual = facing;
    popups.length = 0;
    landing = null;
    appleHintUntil = 0;
    shootingStar = star && { star, age: -star.wait };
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
    buckets = indexProps(trail, scenery.canInteract);
    return buckets;
  }

  // Scenery stands on the original trail, not the ride's breakable copy.
  // Share its footing across frames and the foreground and glow masks.
  // Fitting can scan the whole trail for neighbouring trees or scaffolds.
  function propFooting(prop) {
    const { footings } = bucketProps();
    let footing = footings.get(prop);
    if (!footing) {
      const { y, fit } = propPlacement(trail, prop);
      footing = {
        y, fit,
        span: y === null ? null : propSpan(prop.type, fit),
        slope: propAlignmentSlope(trail, prop),
        offset: propGroundOffset(trail, prop),
        stands: y,
        afloat: y !== null && SURFACE_PROPS.has(prop.type) ? waterPropBody(waterBodies(trail), prop.type, prop.x, y) : null,
      };
      footings.set(prop, footing);
    }
    // What floats goes up with water that rises.
    if (footing.afloat?.rise) footing.y = footing.stands - risenBy(footing.afloat, waterSteps);
    return footing;
  }

  // Where an interactive prop stands. Over a gap, where the prop isn't drawn,
  // it falls back to the trail's fall line, as terrainAt does.
  function propAnchor(prop) {
    return Number.isFinite(prop.y) ? prop.y : propFooting(prop).y ?? fallLine(trail);
  }

  /** A hard landing at x, y after `step` steps of the ride, `strength` 0…1, for the props to react to. */
  function land(x, y, step, strength = 1) {
    landing = { x, y, step, time: frameNow / 1000, strength: clamp(strength, 0, 1) };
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
   * a run, which a rewind and a replay keep while they draw copies of the ride.
   */
  function startScene(run) {
    if (sceneRun === run) return;
    sceneRun = run;
    scenery.startRun();
    flowerOpened = null;
    flowerLocked = false;
  }

  /** Takes the scene back to `step`, for a replay moved there: the finish flower is found open or shut. */
  function rewindTo(step) {
    scenery.rewindTo(step);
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
  // house windows and clocks only once it is dark around them; lanterns, mine lamps, traffic lights, mushrooms,
  // glow-worms, goblin's gold and light shafts always.
  // Back-layer props sit behind the rider, the terrain, front props and the back props after them,
  // so their glows are drawn into a layer with those cut out of it first (see drawGlowsBehind).
  function drawPropGlows(ride, look, state, full) {
    const behind = [];
    for (const prop of bucketProps().glowing) {
      const rotation = propRotation(prop);
      const source = PROP_GLOWS[prop.type];
      const reach = source.reach + (rotation ? PROP_RISE[prop.type] ?? 90 : 0);
      if (!inView(prop.x, reach)) continue;
      const { y, offset, fit, span } = propFooting(prop);
      if (y === null) continue;
      const [hx, hy] = source.head ?? [0, -10];
      const head = propPoint(prop, y, hx, hy + (source.wallMounted ? fit?.body ?? 0 : 0));
      const dark = lighting.isDark(trail, head.x, head.y);
      if (!dark && source.darkOnly) continue;
      const lit = scenery.passed(prop);
      if (prop.type === "halfway-flag" && !lit) continue;
      let [rise, hang] = span || [PROP_RISE[prop.type] ?? 90, 0];
      if (rotation) rise = hang = Math.max(rise, hang);
      if (!inView(prop.x, reach, y + hang + reach, rise + hang + reach * 2)) continue;
      const glow = [
        prop.type,
        prop.x,
        y,
        offset,
        prop.flip,
        propScene.time,
        { dark, trail, prop, fit, emissive: true, rotation, lit, rider: { x: propScene.riderX, y: propScene.riderY }, weather: propScene.weather, clock: propScene.clock, landing: propScene.landing, water: propScene.water, sky: prop.type === "light-shaft" ? ambientFor(trail).sky : undefined },
      ];
      if (prop.layer === "front") gameArt.drawPropGlow(...glow);
      else
        behind.push({
          glow,
          order: source.airborne ? Infinity : glowStack().order.get(prop) ?? -1,
          // The box the glow can reach, in world units: the one inView checked.
          left: prop.x - reach,
          right: prop.x + reach,
          top: y - rise - reach,
          bottom: y + hang + reach,
        });
    }
    if (behind.length) drawGlowsBehind(behind, ride, look, state, full);
  }

  // The world-space box a prop's art keeps to, or null where it isn't drawn.
  // A light's own reach is tighter than the usual margin for its art.
  function artBox({ prop, rotation, reach }) {
    const { y, span } = propFooting(prop);
    if (y === null) return null;
    reach = Math.min(reach, PROP_GLOWS[prop.type]?.reach ?? Infinity);
    let rise = span ? span[0] : PROP_RISE[prop.type] ?? 90;
    let hang = span ? span[1] : PROP_HANG[prop.type] ?? 0;
    if (rotation) rise = hang = Math.max(rise, hang, reach);
    return { left: prop.x - reach, right: prop.x + reach, top: y - rise, bottom: y + hang };
  }

  function glowStack() {
    const props = bucketProps();
    return (props.glowStack ??= stackGlows(props.layers.back.all, artBox));
  }

  // Draws back-layer glows into a scratch layer, cuts out everything in
  // front of them (later back props, the terrain, the flower, spikes and
  // apples, front props, the bike and rider), and lays what is left over the
  // scene. All of it is confined to the box the glows can reach, as drawXray
  // is, rather than the whole view.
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
    const context = glowLayer.context;
    // From the back forwards, so a prop hides only the glows behind it: a sign
    // on a lit window is cut out before its own light is drawn.
    const covers = glowStack().covers.filter(cover => cover.left < area.right && cover.right > area.left && cover.top < area.bottom && cover.bottom > area.top);
    let next = 0;
    for (const item of glows.sort((a, b) => a.order - b.order)) {
      for (; next < covers.length && covers[next].order <= item.order; next++) cutCover(covers[next], full);
      glowLayer.art.drawPropGlow(...item.glow);
    }
    // The rest are in front of every glow, so one cut does for them all.
    drawPropItems(covers.slice(next).map(cover => cover.item), full, glowMask.art, area);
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
    drawGoal(glowMask.art);
    drawSpikes(ride, glowMask.art);
    drawApples(ride, glowMask.art);
    drawProps("front", full, glowMask.art, area);
    drawRider(glowMask, ride, look, state);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = "destination-out";
    context.drawImage(glowMask.canvas, 0, 0, width, height, 0, 0, width, height);
    context.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(glowLayer.canvas, 0, 0, width, height, x0, y0, width, height);
    ctx.restore();
  }

  // Cuts one back prop out of the glows drawn so far. It is drawn as a hole
  // straight into their layer: by way of a mask, each prop would cost a copy
  // of the whole layer, and a row of ships can stand in front of a hundred windows.
  function cutCover(cover, full) {
    const { context, art } = glowLayer;
    context.save();
    context.globalCompositeOperation = "destination-out";
    drawPropItems([cover.item], full, art, cover);
    context.restore();
  }

  // `area` limits drawing to props that can reach a world-space box
  // { left, top, right, bottom }, and `wet` to water props (true) or the
  // others (false); returns how many props were drawn. Squirrels come last, so
  // one climbs up the front of its tree's trunk.
  function drawProps(layer, full, art = gameArt, area = null, wet = null) {
    const drawnLayer = bucketProps().layers[layer];
    return drawPropItems(wet === null ? drawnLayer.all : wet ? drawnLayer.wet : drawnLayer.dry, full, art, area);
  }

  function drawPropItems(props, full, art, area) {
    let drawn = 0;
    for (const { prop, rotation, reach } of props) {
      // A beach ball is drawn wherever it has rolled to.
      const ball = prop.type === "beach-ball" && scenery.ball(prop);
      if (ball) {
        if (!inView(ball.x, BALL_RADIUS, ball.y + BALL_RADIUS, BALL_RADIUS * 2) || (area && (ball.x < area.left - BALL_RADIUS || ball.x > area.right + BALL_RADIUS))) continue;
        art.drawProp(prop.type, Math.round(ball.x / 2) * 2, Math.round((ball.y + BALL_RADIUS) / 2) * 2, 1, 0, () => 0, "", null, false, { ...propScene, ball });
        drawn++;
        continue;
      }
      const swoop = prop.type === "vulture" && scenery.swoop(prop);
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
      const { y, slope, offset, fit, span } = propFooting(prop);
      if (y === null) continue;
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

  function placeLayer(layer, box) {
    layer ??= scratchLayer(box.width, box.height);
    prepareLayer(layer, canvas, box);
    layer.context.imageSmoothingEnabled = false;
    return layer;
  }

  function riderArea(ride, { rear, front }) {
    // Round the frame: a wheel that has come off may be rolling far away.
    const points = [rear, front];
    if (ride.ragdoll) points.push(...ride.ragdoll.list);
    if (ride.ragdoll?.helmet) points.push(ride.ragdoll.helmet);
    const area = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const point of points) {
      area.left = Math.min(area.left, point.x - RIDER_REACH);
      area.right = Math.max(area.right, point.x + RIDER_REACH);
      area.top = Math.min(area.top, point.y - RIDER_REACH);
      area.bottom = Math.max(area.bottom, point.y + RIDER_REACH);
    }
    return area;
  }

  // Redraws the bike and rider into a scratch layer, keeps only the pixels a
  // front prop covers, and lays them over the scene as a flat silhouette.
  function drawXray(ride, look, state, full, area) {
    const box = layerBox(area);
    if (!box) return;
    const { x0, y0, width, height } = box;
    xrayMask = placeLayer(xrayMask, box);
    if (!drawProps("front", full, xrayMask.art, area)) return;

    xrayRider = placeLayer(xrayRider, box);
    drawRider(xrayRider, ride, look, state);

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
    const shelled = look ? !lookParts(look).bareHead : false;
    // A shell knocked off leaves the hair open.
    if (ride.ragdoll) return freeHairRoot(ride.ragdoll.points, shelled && !ride.ragdoll.helmet);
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
      // No flutter in the wind with reduced motion.
      still: reducedMotion,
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

  /** Eases the drawn bike round to the way the ride faces. */
  function stepTurn(ride, dt) {
    flipVisual = lerp(flipVisual, ride.facing, reducedMotion ? 1 : 1 - Math.exp(-18 * dt));
    if (Math.abs(flipVisual - ride.facing) < 0.002) flipVisual = ride.facing;
  }

  /**
   * Steps what follows the ride from frame to frame (the turn, the rider's
   * seat and pedals, their hair) without drawing it, so a moment jumped to
   * looks as it does ridden to. A `dt` of 0 starts it afresh.
   */
  function follow(ride, look, dt) {
    if (dt === 0) {
      flipVisual = ride.facing;
      hair = null;
    }
    stepDrive(ride, dt);
    stepFlex(ride, dt);
    stepTurn(ride, dt);
    hair = updateHair(hair, ride, look, dt);
  }

  /**
   * Steps the engine tremor, a tap on the gear lever as the bike sets off
   * from standing at the start, and the cranks a pedalled bike turns
   * (`crank`, in radians, 0 level with the near pedal forward). `kick` is how
   * far through kick-starting the engine the rider is, 0 to 1, or null.
   * Drawing only: nothing here feeds the simulation.
   */
  function stepDrive(ride, dt, kick = null) {
    const standing =
      !ride.started && !ride.ragdoll && ride.rear.grounded && ride.front.grounded;
    let drive = drives.get(ride);
    if (!drive || ride.steps < drive.steps) {
      drive = { foot: { standing, kick: null, tap: null, crank: 0, linkVisibility: 0 }, phase: 0, vibration: 0, steps: ride.steps };
      drives.set(ride, drive);
    }
    drive.steps = ride.steps;
    const { foot } = drive;
    // Slow the engine pulses down to a visible tremor, even with the clutch in.
    const rev = reducedMotion || ride.wreck.diedAt !== null || ride.ragdoll ? 0
      : clamp((ride.vehicle.engine.rev - ENGINE.idle) / (ENGINE.redline - ENGINE.idle), 0, 1);
    drive.phase = (drive.phase + TAU * (3 + 5 * rev) * dt) % TAU;
    drive.vibration = 0.47 * rev * Math.sin(drive.phase);
    // On the gas the cranks follow the driven wheel, which is the front one
    // facing left; off it the freewheel lets the wheel run on under still feet.
    const driven = ride.facing > 0 ? ride.rear : ride.front;
    if (ride.throttle > 0.05 && !ride.ragdoll) {
      const turns = clamp((ride.facing * driven.angularVelocity) / TAU / CRANK_GEARING, CRANK_TURNS_MIN, CRANK_TURNS_MAX);
      foot.crank = (foot.crank + turns * TAU * dt) % TAU;
      if (dt > 0) foot.linkVisibility = clamp((0.48 - turns * 6 * dt) / 0.18, 0, 1);
    } else {
      const level = Math.round(foot.crank / Math.PI) * Math.PI;
      foot.crank += (level - foot.crank) * (1 - Math.exp(-CRANK_LEVEL_RATE * dt));
      foot.linkVisibility = 0;
    }
    if (foot.standing && ride.started && !ride.ragdoll) foot.tap = 0;
    else if (foot.tap !== null) {
      foot.tap += dt / GEAR_TAP_SECONDS;
      if (foot.tap >= 1) foot.tap = null;
    }
    foot.standing = standing;
    foot.kick = standing ? kick : null;
  }

  // Ease the last drawn limb offsets out over the first few crash frames.
  // The simulated ragdoll must never depend on the display frame rate.
  const RELEASE_SECONDS = 0.08;
  const releases = new WeakMap();
  function releaseLimbs(ride, flex) {
    const { drop, pitch } = bodyPose(ride.rear, ride.front, ride.facing);
    const pose = { leanVisual: ride.leanVisual, drop, ...riderMotion(ride) };
    const base = riderSeatedPose(pose);
    const drawn = riderSeatedPose({ ...pose, flex: flex.level, limbs: flex });
    const angle = bikeGeometry(ride).angle + pitch * ride.facing;
    const c = Math.cos(angle), s = Math.sin(angle);
    const offsets = {};
    for (const joint of ["hip", "knee", "elbow"]) {
      const x = (drawn[joint + "DX"] - base[joint + "DX"]) * ride.facing;
      const y = drawn[joint + "DY"] - base[joint + "DY"];
      offsets[joint] = { x: c * x - s * y, y: s * x + c * y };
    }
    releases.set(ride, { offsets, age: 0 });
  }

  function drawnRagdoll(ride) {
    const release = releases.get(ride);
    if (!release) return ride.ragdoll;
    const points = { ...ride.ragdoll.points };
    const weight = 1 - release.age / RELEASE_SECONDS;
    for (const [name, offset] of Object.entries(release.offsets)) {
      const p = points[name];
      points[name] = { ...p, x: p.x + weight * offset.x, y: p.y + weight * offset.y };
    }
    return { ...ride.ragdoll, points };
  }

  /**
   * Steps how the seated rider on `ride` rises and sinks, by `dt` seconds (see
   * rider-flex.js), starting afresh when the ride is rewound. Drawing only:
   * nothing here feeds the simulation.
   */
  function stepFlex(ride, dt) {
    const flex = flexes.get(ride);
    if (ride.ragdoll) {
      const release = releases.get(ride);
      if (flex && !reducedMotion) releaseLimbs(ride, flex);
      else if (release) {
        release.age += dt;
        if (release.age >= RELEASE_SECONDS) releases.delete(ride);
      }
      flexes.delete(ride);
      return;
    }
    const drop = bodyPose(ride.rear, ride.front, ride.facing).drop;
    if (!flex || ride.steps < flex.steps) {
      releases.delete(ride);
      flexes.set(ride, { ...createRiderFlex(drop, ride.leanVisual), steps: ride.steps });
      return;
    }
    flex.steps = ride.steps;
    const airborne = !ride.rear.grounded && !ride.front.grounded;
    stepRiderFlex(flex, { drop, airborne, lean: ride.leanVisual }, dt, !reducedMotion);
  }

  /** What the seated rider follows on `ride` besides its lean, as drawn. */
  function riderMotionDrawn(ride) {
    const flex = flexes.get(ride);
    if (!flex) return riderMotion(ride);
    return { brakePressure: ride.brakePressure, airborne: riderFlexAirborne(flex), flex: flex.level, limbs: flex };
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
    const { rear, front } = drawnFrameAxles(ride);
    return {
      rear, front,
      wheels: { rear: ride.rear, front: ride.front },
      lost: ride.wreck.lost,
      mx: (rear.x + front.x) / 2,
      my: (rear.y + front.y) / 2,
      angle: Math.atan2(front.y - rear.y, front.x - rear.x),
      length: Math.hypot(front.x - rear.x, front.y - rear.y),
    };
  }

  // Whether the hair's tail is tucked under headwear that is still on the head.
  function tailTucked(ride, look) {
    return lookParts(look).tucksHair && !ride.ragdoll?.helmet;
  }

  function drawRider(layer, ride, look, state, debug = false) {
    const { art, tools } = layer;
    const root = hair && currentHairRoot(ride, false, flipVisual, look);
    if (ride.ragdoll) hair?.drawAccessory(tools.pixelPath, root, riderParts(look));
    else hair?.draw(tools.pixelPath, root, riderParts(look), tailTucked(ride, look));
    const geometry = bikeGeometry(ride);
    if (layer === mainLayer) drawBikeShadow(ride, geometry);
    art.drawBike(bikeDrawing(ride, look, flipVisual, state, geometry));
    // Loose parts block light but aren't part of the rider's silhouette.
    if (layer !== xrayRider) {
      for (const part of ride.wreck.parts) art.drawBikePart(part, look);
    }
    if (debug) drawPhysicsOverlay(ride.vehicle, ride);
    if (ride.ragdoll) art.drawRagdoll(drawnRagdoll(ride), look, riderWet, riderGlimmer(), () => {
      if (!tailTucked(ride, look)) hair?.drawTail(tools.pixelPath, root, riderParts(look));
    });
    return geometry;
  }

  function drawBikeShadow(ride, { mx, my }) {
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
  }

  /** The rider and the bike, as rounded parts, for the water a fall pours onto them. */
  function riderOutline(ride, geometry) {
    const { foot, knee, hip, shoulder, hand, head } = riderJoints(ride);
    const parts = [
      { a: head, b: head, r: 8 },
      { a: hip, b: shoulder, r: 6 },
      { a: shoulder, b: hand, r: 3 },
      { a: hip, b: knee, r: 4 },
      { a: knee, b: foot, r: 3 },
      waterfallFrame(geometry),
    ];
    for (const end of ["rear", "front"]) if (!ride.wreck.lost[end]) parts.push({ a: ride[end], b: ride[end], r: RADIUS });
    return parts;
  }

  function bikeDrawing(
    ride,
    look,
    flip,
    state,
    geometry = bikeGeometry(ride),
  ) {
    return {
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
      foot: drives.get(ride)?.foot ?? null,
      vibration: drives.get(ride)?.vibration ?? 0,
      reducedMotion,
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
  // the result once. `paint` draws the hair, given the layer's pixelPath.
  function drawGhostHair(root, opacity, paint) {
    const box = layerBox({
      left: root.x - GHOST_HAIR_REACH,
      right: root.x + GHOST_HAIR_REACH,
      top: root.y - GHOST_HAIR_REACH,
      bottom: root.y + GHOST_HAIR_REACH,
    });
    if (!box) return;
    const { x0, y0, width, height } = box;
    ghostHairLayer = placeLayer(ghostHairLayer, box);
    paint(ghostHairLayer.tools.pixelPath);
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
    const root = ghostHair && currentHairRoot(ghost, false, ghost.facing, look);
    const parts = lookParts(look), tucked = tailTucked(ghost, look);
    if (ghostHair) drawGhostHair(root, opacity, path => {
      if (ghost.ragdoll) ghostHair.drawAccessory(path, root, parts);
      else ghostHair.draw(path, root, parts, tucked);
    });
    ctx.globalAlpha = opacity;
    for (const part of ghost.wreck.parts) gameArt.drawBikePart(part, look);
    gameArt.drawBike({
      ...bikeGeometry(ghost),
      flipVisual: ghost.facing,
      facing: ghost.facing,
      ...riderMotionDrawn(ghost),
      state: ghost.ragdoll ? "ragdoll" : "running",
      leanVisual: ghost.leanVisual,
      look,
      foot: drives.get(ghost)?.foot ?? null,
      vibration: drives.get(ghost)?.vibration ?? 0,
      reducedMotion,
      glimmer: riderGlimmer(),
    });
    if (ghost.ragdoll) gameArt.drawRagdoll(drawnRagdoll(ghost), look, null, riderGlimmer(), () => {
      if (ghostHair && !tucked) drawGhostHair(root, opacity, path => ghostHair.drawTail(path, root, parts));
    });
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
      gameArt.drawApple(x, y + 1, null, propScene.easter ? applePaint(apple) : null);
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
  function drawGoal(art = gameArt) {
    if (!inView(trail.finish.x, 65)) return;
    const goalY = finishHeight(trail);
    if (inView(trail.finish.x, 65, goalY, 115))
      art.drawFlag(trail.finish.x, goalY, flowerOpened, propScene.time);
  }

  // The shine is only decoration, so it follows the scene clock and is left
  // out with reduced motion.
  function drawApples(ride, art = gameArt) {
    for (const apple of ride.apples) {
      if (apple.taken || !inView(apple.x, 30, apple.y)) continue;
      const shine = reducedMotion ? null : appleShine(apple, sceneClock / 1000);
      art.drawApple(apple.x, apple.y, shine, propScene.easter ? applePaint(apple) : null);
    }
  }

  // The nisse's hat tip flops now and then, on the scene clock; held still
  // with reduced motion.
  function drawNisseInRide(ride) {
    const nisse = ride.nisse;
    if (!nisse || nisse.taken || !inView(nisse.x, 30, nisse.y - 12)) return;
    drawNisse({ pixelRect }, nisse.x, nisse.y, reducedMotion ? 0 : nisseWiggle(nisse, sceneClock / 1000));
  }

  function drawSpikes(ride, art = gameArt) {
    for (const spike of ride.spikes) {
      if (!inView(spike.x, spike.radius + 10, spike.y)) continue;
      art.drawSpike(
        spike.x,
        spike.y,
        spike.radius,
        // The spin is gameplay: the star kills where it is drawn.
        spikeAngle(spike, ride.spikeTime),
      );
    }
  }

  // The open columns of a body of water that are in view, and a few beyond, so
  // a sea as wide as its trail costs no more to draw than a pond.
  function columnsInView(body) {
    const margin = 8 * ART_PIXEL;
    return waterColumns(terrainGeometry(trail), body, ART_PIXEL)
      .filter(({ x }) => x > cameraX - margin && x < cameraX + W + margin);
  }

  // Drawn over the bike and rider, so whatever is in the water looks wet;
  // terrain inside a body is left dry.
  function drawWater(ride, surface) {
    if (!ride.water?.length) return;
    for (const body of ride.water) {
      if (
        body.x > cameraX + W ||
        body.x + body.width < cameraX ||
        body.y > cameraY + H ||
        body.y + body.depth < cameraY - 4
      )
        continue;
      gameArt.drawWater(body, columnsInView(body), surface, propScene.time, { top: cameraY, bottom: cameraY + H });
    }
  }

  // The lights over the water, mirrored in it after dark, once they are drawn.
  // Performance mode leaves them out.
  function drawReflections(ride, full) {
    const strength = full && ride.water?.length ? reflectionStrength(ambientFor(trail).sky) : 0;
    if (!strength) return;
    for (const body of ride.water)
      if (!isLava(body) && inView(body.x + body.width / 2, body.width / 2, body.y + body.depth, body.depth))
        mirrorLights(body, columnsInView(body), { left: cameraX, right: cameraX + W, top: cameraY, time: propScene.time, strength });
  }

  // The lights a body of lava, a fall or a stream of it throws, kept for as
  // long as it is at the same level, so each keeps the shape of its light.
  const lavaLights = new WeakMap();
  function lightsOf(source, level, make) {
    let kept = lavaLights.get(source);
    if (!kept || kept.level !== level) lavaLights.set(source, (kept = { level, lights: make(source) }));
    return kept.lights;
  }

  /** The fireballs in view, as they are at this moment of the run. */
  function fireballsInView(ride) {
    const found = [];
    for (const body of ride.water ?? []) {
      const art = body.fireballs && fireballArt(body, ride.waterSteps);
      if (!art) continue;
      const glows = art.glows.filter(({ x, y }) => inView(x, 130, y + 130, 260));
      const cells = art.cells.filter(({ x, y, width, height }) => x < cameraX + W && x + width > cameraX && y < cameraY + H && y + height > cameraY);
      if (glows.length || cells.length) found.push({ cells, glows });
    }
    return found;
  }

  /** The lava in view, what it pours, `falls` among the falls in view, and its `fireballs`, with the lights all of it throws; null without any. */
  function lavaInView(ride, falls, fireballs) {
    if (!ride.water?.some(isLava)) return null;
    const pools = ride.water.filter(isLava).map(body => ({ body, columns: columnsInView(body) })).filter(({ columns }) => columns.length);
    const hot = falls.filter(fall => isLava(fall.body));
    const streams = streamsInView(ride).filter(stream => isLava(stream.body));
    return {
      pools, falls: hot, streams, fireballs,
      lights: [
        ...pools.flatMap(({ body }) => lightsOf(body, body.y, () => poolLights(body, waterColumns(terrainGeometry(trail), body, ART_PIXEL)))),
        ...hot.flatMap(fall => lightsOf(fall, 0, fallLights)),
        ...streams.flatMap(stream => lightsOf(stream, 0, streamLights)),
        ...fireballs.flatMap(fireballLights),
      ],
    };
  }

  // The air over lava glows, the more the darker it is there.
  function drawGlowOverLava({ pools, fireballs }) {
    for (const { body, columns } of pools) {
      if (body.y < cameraY - 20 || body.y > cameraY + H + 240) continue;
      const middle = columns[columns.length >> 1].x;
      drawLavaGlow(ctx, body, columns, propScene.time, 0.25 + 0.75 * lighting.gloomAt(trail, middle, body.y - 20));
    }
    for (const art of fireballs) {
      if (!art.glows.length) continue;
      const { x, y } = art.glows[0];
      drawFireballGlow(ctx, art, 0.25 + 0.75 * lighting.gloomAt(trail, x, y));
    }
  }

  // The waterfalls in view, with room for the spray around them. They follow
  // the ride's own terrain, so breaking the glass that holds a pool in lets it out.
  function fallsInView(ride) {
    const room = 60;
    return waterfalls(terrainGeometry(ride.trail), ride.water).filter(({ left, right, top, bottom }) =>
      left - room < cameraX + W && right + room > cameraX && top < cameraY + H && bottom + room > cameraY);
  }

  function streamsInView(ride) {
    return waterStreams(terrainGeometry(ride.trail), ride.water).filter(stream =>
      stream.left < cameraX + W && stream.right > cameraX && stream.top < cameraY + H && stream.bottom > cameraY);
  }

  function drawStreams(ride) {
    for (const stream of streamsInView(ride)) drawStream(ctx, stream, propScene.time);
  }

  function drawFalls(falls, kind, offset) {
    for (const fall of falls) if (fall.kind === kind) drawWaterfall(ctx, fall, propScene.time, cameraY - 2, cameraY + H + 2, offset);
  }

  /**
   * @param {{
   *   ride: any, ghost: any, camera: any, effects: any, state: string,
   *   look?: import('./cosmetics.js').Look | null, ghostLook?: import('./cosmetics.js').Look | null,
   *   ghostOpacity?: number,
   *   full: boolean, dt: number, debug: boolean, kick?: number | null, run?: any, rewinding?: boolean,
   *   behind?: "sky" | "cave" | null
   * }} frame  `look` is the rider's, `ghostLook` the ghost's (the rider's by default);
   *   `ghostOpacity` how solid the ghost is, see-through as in a ride by default;
   *   `dt` is the seconds since the last frame, 0 for a still scene; `kick`
   *   is how far through kick-starting the engine the rider is, 0 to 1;
   *   `run` is what the scene belongs to (see startScene), `ride` itself
   *   unless copies of one ride are drawn; `rewinding`, that this one is drawn
   *   on the way back, pushing nothing; `behind`, that only what stands in
   *   front of the "sky", or of a "cave"'s back walls, is drawn (see outline)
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
    kick = null,
    run = ride,
    rewinding = false,
    speed = 0,
    behind = null,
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
    // A shooting star crosses at full speed even as the scene settles, or it
    // would hang in the sky behind the results.
    if (shootingStar && !paused) shootingStar.age += dt;
    // A ghost the player beat rides on to the finish at full speed while the
    // rest of the scene settles, and stops once it gets there.
    const ghostDt = paused || ghost?.status === "won" ? 0 : state === "won" ? dt : animationDt;
    // Posed scenes for the menu ("ready") hold the rider still, and the
    // rider's feet stop on the pedals at the finish, as the hair does.
    if (state !== "ready") {
      stepDrive(ride, ride.status === "won" ? 0 : animationDt, kick);
      stepFlex(ride, ride.status === "won" ? 0 : animationDt);
      if (ghost) {
        stepDrive(ghost, ghostDt);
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
      // The hour of the day on the trail's clocks, which a ride starts at.
      clock: trail.timeOfDay + ride.elapsed / 3600,
      riderX: focus.x,
      riderY: focus.y,
      weather: resolveWeather(trail.weather),
      water: effects.water,
      landing,
      // One-off previews look the same all year.
      easter: !still && isEaster(),
      // Where the rider came off, and how long ago, for the spectators.
      crash: ride.ragdoll ? { x: focus.x, y: focus.y, age: (now - crashStart) / 1000 } : null,
    };
    frameNow = now;
    // The water's surface rolls on and settles with the scene, and holds
    // still with reduced motion.
    waterSteps = ride.waterSteps;
    effects.raise(waterSteps);
    effects.water.step(reducedMotion ? 0 : animationDt, propScene.weather);
    const settleWaves = floatOnWaves([ride, ghost], effects.water);
    startScene(run);
    scenery.step({ ride, rewinding, focus, scene: propScene, now, dt: animationDt, cameraX, width: W, reducedMotion });
    camera.follow(focus, {
      facing: ride.facing,
      loose: Boolean(ride.ragdoll),
      width: W,
      height: H,
      // Held still while paused, so redrawing a paused scene doesn't move it.
      dt: animationDt,
      fallY: fallLine(trail),
    });
    stepTurn(ride, paused ? 0 : dt);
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
    if (behind) ctx.clearRect(0, 0, W, H);
    const clouded = behind ? 0 : gameArt.drawBackground({
      width: W,
      height: H,
      palette: trail,
      cameraX,
      cameraY,
      full,
      smooth: true,
      sceneTime: propScene.time,
      shootingStar: reducedMotion ? null : shootingStar,
    });
    // A cloud over the sun takes its strength, so shadows fall straight down
    // and a rainbow fades.
    propScene.clouded = clouded;
    frameSun = { ...frameSun, clouded, strength: frameSun.strength * (1 - clouded) };
    ctx.save();
    ctx.translate(-cameraX, -cameraY);
    effects.update(animationDt, ride.trail, reducedMotion);
    wheelDirt = effects.wheelDirt;
    wheelSquish = effects.tyreSquish;
    riderWet = effects.riderWet;
    // The sun catches each layer's glass as it is drawn, so whatever stands
    // in front of a window hides its glint.
    const glassView = { trail, ride, cameraX, cameraY, width: W, height: H, sun: frameSun };
    backWallRenderer.draw(ctx, trail, cameraX, cameraY, W, H);
    lighting.drawGlass(ctx, glassView, "back");
    if (behind === "cave") ctx.clearRect(cameraX, cameraY, W, H);
    drawProps("back", full);
    terrainRenderer.draw(ctx, ride.trail, cameraX, cameraY, W, H, propScene.time, propScene.weather);
    // Down the front of what holds the pool, but behind the rider, so a wide
    // curtain never hides them.
    const falls = fallsInView(ride);
    drawFalls(falls, "front", effects.water.offset);
    drawGlassCracks(ride.trail);
    lighting.drawGlass(ctx, glassView, "terrain");
    drawWallPaint();
    drawProps("overhang", full);
    drawTyreTracks(effects.tyreTracks);
    drawSkidMarks(effects.skidMarks);
    drawSceneryShadows(ride, full);
    drawParticles(effects.particles, true);
    drawGoal();
    drawSpikes(ride);
    drawApples(ride);
    drawNisseInRide(ride);
    // The mist where falls land rises behind the rider, so it never clouds them.
    for (const fall of falls) drawWaterfallMist(ctx, fall, propScene.time, effects.water.offset);
    if (fog && !behind) drawFog(fog, focus, ride.facing);
    if (!behind) drawGhost(ghost, ghostLook ?? look, ghostDt, ghostOpacity);
    drawFalls(falls, "end", effects.water.offset);
    hair = updateHair(hair, ride, look, ride.status === "won" ? 0 : animationDt);
    const geometry = drawRider(mainLayer, ride, look, ride.ragdoll ? "ragdoll" : state, debug);
    const wetting = falls.filter(fall => !isLava(fall.body));
    const area = wetting.length ? riderArea(ride, geometry) : null;
    if (area && wetting.some(fall => fall.left < area.right && fall.right > area.left && fall.top < area.bottom && fall.bottom > area.top))
      drawFallOnRider(ctx, wetting, riderOutline(ride, geometry), propScene.time, effects.water.offset, reducedMotion ? 0 : speed);
    // Water props in front are drawn before the water, so what is under the
    // surface looks wet.
    const wetProps = drawProps("front", full, gameArt, null, true);
    drawWater(ride, effects.water);
    drawStreams(ride);
    const fireballs = fireballsInView(ride);
    for (const art of fireballs) drawFireballs(ctx, art);
    for (const fall of falls) drawWaterfallFoot(ctx, fall, propScene.time, effects.water.offset);
    // Over the water's tint, not under it: the air in a bubble catches the light.
    drawBubbles({ pixelRect }, effects.bubbles);
    const dryProps = drawProps("front", full, gameArt, null, false);
    if (wetProps || dryProps) drawXray(ride, look, ride.ragdoll ? "ragdoll" : state, full, area ?? riderArea(ride, geometry));
    drawParticles(effects.particles, false);
    if (behind) {
      ctx.restore();
      settleWaves();
      return;
    }
    // Light the scene, then the glowing parts of props on top. Lava shines by
    // itself, so the shade leaves it alone.
    const lava = lavaInView(ride, falls, fireballs);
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
      lights: [...sparkLights(effects.particles), ...(lava?.lights ?? [])],
      shining: lava && (light => fillLava(light, lava)),
    });
    if (lava) drawGlowOverLava(lava);
    drawPropGlows(ride, look, ride.ragdoll ? "ragdoll" : state, full);
    drawReflections(ride, full);
    // Thrown off the bike, the rider can't interact, so there's no key to show.
    if (!ride.ragdoll) drawInteractHint();
    drawPopups(animationDt);
    drawAppleHints(ride);
    effects.prune();
    ctx.restore();
    drawWeather({
      ctx, pixelPath, trail, cameraX, cameraY, W, H, reducedMotion,
      light: coarsePointer || !full, fog, fogColor: frameFogColor,
      air: propScene.weather, water: propScene.water, bodies: ride.water ?? [], weather: effects.weather,
    });
    settleWaves();
  }

  /**
   * The outline of what stands in front of the sky, or with `cave` of the back
   * walls too: drawn one pixel for each of the art's, and 1 for each of them
   * in `solid`. It is drawn on the game's canvas, so the scene must be drawn
   * again after it.
   * @param {any} scene as for draw
   * @param {boolean} cave
   */
  function outline(scene, cave) {
    draw({ ...scene, dt: 0, behind: cave ? "cave" : "sky" });
    const width = W / ART_PIXEL, height = H / ART_PIXEL;
    const layer = new OffscreenCanvas(width, height);
    const context = layer.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingEnabled = false;
    context.drawImage(canvas, 0, 0, width * pixelScale, height * pixelScale, 0, 0, width, height);
    const picture = context.getImageData(0, 0, width, height);
    const solid = new Uint8Array(width * height);
    // Haze and shadows let the sky through; everything else hides it.
    for (let i = 0; i < solid.length; i++) {
      solid[i] = picture.data[i * 4 + 3] > 140 ? 1 : 0;
      picture.data[i * 4 + 3] = solid[i] * 255;
    }
    context.putImageData(picture, 0, 0);
    return { canvas: layer, solid };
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
    if (hair) hair.draw(pixelPath, currentHairRoot(ride, false, flipVisual, look), lookParts(look), tailTucked(ride, look));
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
    follow,
    rewindTo,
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
    outline,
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
