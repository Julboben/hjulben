// @ts-check
// Cosmetic effects: particles, skid marks, terrain spray, the water's drawn
// surface and weather timing.
// None of this feeds back into the simulation, so it may use Math.random.
import { STEP, RADIUS, TAU, GRAVITY, clamp, lerp } from './config.js';
import { terrainMaterials } from './materials.js';
import { terrainAt, terrainGeometry } from './terrain.js';
import { inGlass } from './glass.js';
import { ringArea } from './terrain-geometry.js';
import { LAVA_COLORS } from './lava-art.js';
import { WATER_COLORS, createWaterSurface, deepWater, isLava, raiseWater, submergedFraction, waterAt, waterBodies } from './water.js';
import { inWaterfall, waterfalls } from './waterfall.js';
import { terrainSolidAt } from './terrain-runtime.js';
import { RIDER_HAND, RIDER_PEG, riderKnee, riderMotion } from './bike-lamps.js';
import { riderBodyFrame } from './rider-hair.js';
import { rainSlant, resolveWeather, windSign } from './weather.js';
import { weatherGroundAt } from './weather-fall.js';
import { frameAxles, frameMiddle } from './wreck.js';

const MAX_PARTICLES = 400;
const MAX_BUBBLES = 160;
// Bubbles after something goes into deep water. The air dragged under comes
// off the rider in a rush for BUBBLE_RUSH seconds, then in a thinning trail
// until BUBBLE_TRAIL; the bike lets go of its own rush, then burps now and
// then as it sinks, until BUBBLE_GURGLE. Rates are bubbles a second for the
// hardest entry.
const BUBBLE_RUSH = .35, BUBBLE_TRAIL = 1.4, BUBBLE_GURGLE = 7;
const RIDER_RUSH = 70, RIDER_TRAIL = 14, BIKE_RUSH = 40;
// How long a bubble's pop shows at the surface, and how long a bubble lasts
// where it appears with reduced motion, when it doesn't rise.
const BUBBLE_POP = .18, BUBBLE_STILL = .6;
const MAX_SKID_MARKS = 120;
const MAX_TYRE_TRACKS = 600;
/** How long (s) a tyre track takes to fade, and how far apart (px) its pieces are laid. */
const TRACK_LIFE = 5, TRACK_PIECE = 4;
const MAX_CLUMPS = 6;
/** How readily each loose surface sticks to a tyre; the rest wipe it clean. */
const DIRT_PICKUP = { dirt: 1, grass: .7, sand: .6, snow: .8 };
/** Spin (rad/s) above which clumps start to fly off the tyre. */
const FLING_SPIN = 40;
/** How fast particles fall (px/s²), unless they set their own gravity. */
const PARTICLE_GRAVITY = 210;
// How fast (per second) the rider's clothes soak up the water they are in,
// and dry off out of it: soaked in a quarter of a second, dry in twelve.
const WET_SOAK = 4, WET_DRY = 1 / 12;
// Rain wets the rider from the top down, as far as each part's share of the
// rain's strength, and slowly: a storm takes about twenty seconds to soak
// them as far as it will, and never soaks them through as a dunk does.
const RAIN_WET = { head: .85, body: .75, legs: .6, boots: .4 };
const RAIN_SOAK = 1 / 25;
// Wetness from which a part drips, and the drops a second it sheds soaked.
const DRIP_FROM = .3, DRIP_RATE = 6;
// The frame and tyres shed water much sooner than wet clothes.
const BIKE_DRY_TIME = 2;
// Falling water soaks the rider right through, as a dunk does. It bounces off the rider as this many drops a second, and stirs the
// pool it lands in this hard, this often.
const FALL_SPRAY = 70, FALL_STIR = 1.1, FALL_STIRS = 14;

// Tyre load, against the load at rest, from which a tyre is drawn flat or
// bulging, and how long (s) each level is held; see squishTyres.
const TYRE_FLAT_LOAD = 3, TYRE_BULGE_LOAD = 18, TYRE_SQUISH_HOLD = .1;

// Compacts live entries to the front in place, keeping draw order, and drops
// the oldest entries beyond `limit`.
function removeExpired(list, limit) {
  let kept = 0;
  const overflow = Math.max(0, list.length - limit);
  for (let index = overflow; index < list.length; index++) {
    if (list[index].life > 0) list[kept++] = list[index];
  }
  list.length = kept;
}

const SPARK_COLORS = ['#fff6cf', '#ffd257', '#ff9a3d'];
// How long a wrecked engine smokes, and the seconds between its puffs.
const ENGINE_SMOKE_SECONDS = 5;
const ENGINE_SMOKE_INTERVAL = .12;
// What burns in lava, for how long after the crash, and how many flames and
// puffs of dark smoke a second it gives off.
const BURN_SECONDS = 6, BURN_FLAMES = 90, BURN_SMOKE = 16;
const SOOT_COLORS = ['#3a2a30', '#54464c', '#6f5f64'];

export function createEffects() {
  /** @type {any[]} */ const particles = [];
  /** @type {any[]} */ const skidMarks = [];
  /** @type {any[]} */ const tyreTracks = [];
  /** Where each wheel's track was last laid, or null off soft ground. */
  const trackFrom = { rear: /** @type {number | null} */ (null), front: /** @type {number | null} */ (null) };
  const weather = { time: 0, nextLightning: Infinity, flash: 0, x: .5, distance: .5 };
  let trail = null, sprayAccumulator = 0, skidAccumulator = 0, wakeAccumulator = 0, smokeAccumulator = 0, fallAccumulator = 0;
  let wheelSlip = 0, spinAccumulator = 0;
  /** Clumps stuck to each tyre, at angles fixed to the tyre so they turn with it. */
  const wheelDirt = { rear: /** @type {any[]} */ ([]), front: /** @type {any[]} */ ([]) };
  const dirtAccumulator = { rear: 0, front: 0 };
  /** How flat each tyre is drawn, 0 … 2, and which way the ground is from its centre. */
  const tyreSquish = { rear: { level: 0, hold: 0, dx: 0, dy: 1 }, front: { level: 0, hold: 0, dx: 0, dy: 1 } };
  /** How wet each part of the rider is; see riderWetness. @type {import('./cosmetics.js').Wetness} */
  const riderWet = { boots: 0, legs: 0, body: 0, head: 0 };
  /** The thrown rider that burns, the step they went into the lava at, and the flames and smoke building up since (see burn). */
  const burning = { rider: null, from: 0, flames: 0, smoke: 0 };
  /** Drops building up at each spot that drips (see riderJoints' `drips`). */
  const dripAccumulator = [0, 0, 0, 0];
  const bikeDrips = { rear: 0, front: 0, frame: 0 };
  /** How hard it rains, 0 … 1, and how far the drops drift sideways per unit they fall. */
  const rain = { strength: 0, drift: 0 };
  /** The water's drawn surface, which the bike, the rider and splashes stir up. */
  const water = createWaterSurface();
  /** Bubbles rising in the water, the water the trail has, and which of it is deep. @type {any[]} */
  const bubbles = [];
  let allBodies = [], deepBodies = [];
  /**
   * How hard the rider and the bike went into deep water and how long ago,
   * and when the bike next burps, or null while they haven't; and whether a
   * helmet knocked off has let go of its bubbles.
   * @type {{ rider: any, bike: any, helmet: boolean }}
   */
  const dunks = { rider: null, bike: null, helmet: false };

  function reset(nextTrail) {
    trail = nextTrail;
    allBodies = waterBodies(trail);
    water.reset(allBodies, terrainGeometry(trail));
    deepBodies = allBodies.filter(body => !isLava(body) && deepWater(body.depth + (body.rise?.height ?? 0)));
    bubbles.length = 0;
    dunks.rider = null; dunks.bike = null; dunks.helmet = false;
    particles.length = 0; skidMarks.length = 0; tyreTracks.length = 0;
    trackFrom.rear = null; trackFrom.front = null;
    sprayAccumulator = 0; skidAccumulator = 0; wakeAccumulator = 0; smokeAccumulator = 0; fallAccumulator = 0;
    wheelSlip = spinAccumulator = 0;
    wheelDirt.rear.length = 0; wheelDirt.front.length = 0;
    dirtAccumulator.rear = 0; dirtAccumulator.front = 0;
    roundTyres();
    riderWet.boots = 0; riderWet.legs = 0; riderWet.body = 0; riderWet.head = 0;
    dripAccumulator.fill(0);
    bikeDrips.rear = bikeDrips.front = bikeDrips.frame = 0;
    const air = resolveWeather(trail.weather);
    rain.strength = air.rain;
    rain.drift = windSign(air) * rainSlant(air.wind);
    weather.time = 0; weather.flash = 0; weather.x = .5; weather.distance = .5;
    weather.nextLightning = trail.weather?.lightning ? 2.5 + Math.random() * 4 : Infinity;
  }

  /** Moves the drawn water to the level it has risen to `steps` after the timer started (see Ride's `waterSteps`). */
  function raise(steps) {
    if (raiseWater(allBodies, steps)) water.follow();
  }

  function roundTyres() {
    for (const squish of [tyreSquish.rear, tyreSquish.front]) { squish.level = 0; squish.hold = 0; }
  }

  function burst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = TAU * i / count;
      const speed = 25 + Math.random() * 85;
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 35, life: .65, max: .65, color });
    }
  }

  /** What a landing knocks up off the ground, more on loose ground (see `roost` in materials.js). */
  function dustPuff(wheel, impactSpeed) {
    const x = wheel.contact?.pointX ?? wheel.x;
    const y = (wheel.contact?.pointY ?? wheel.y + RADIUS) - 2;
    const { spray, roost } = terrainMaterials[wheel.material] || terrainMaterials.grass;
    const count = Math.round(clamp(impactSpeed / 40, 3, 9) * roost.landing);
    for (let index = 0; index < count; index++) {
      const side = index % 2 ? 1 : -1;
      const life = (.3 + Math.random() * .25) * roost.hang;
      particles.push({
        x: x + side * (2 + Math.random() * 6), y,
        vx: side * (30 + Math.random() * 50), vy: -roost.lift * (10 + Math.random() * 30),
        life, max: life, color: spray[index % spray.length], size: Math.random() < roost.chunks ? 4 : 2, drag: 5,
        gravity: PARTICLE_GRAVITY * roost.fall
      });
    }
  }

  const EXHAUST_COLORS = ['#eceee9', '#c4c9c3', '#9aa29c'];

  /**
   * The engine's cough as the kick-start catches: grey puffs out of the
   * exhaust, thrown back against `facing`, that slow, drift up, swell and
   * fade.
   */
  function exhaustPuff({ x, y }, facing) {
    for (let index = 0; index < 10; index++) {
      const life = .4 + Math.random() * .35;
      particles.push({
        x, y: y + (Math.random() - .5) * 3,
        vx: -facing * (20 + Math.random() * 50), vy: -(2 + Math.random() * 16),
        life, max: life, color: EXHAUST_COLORS[index % EXHAUST_COLORS.length], size: 4, grow: index % 2 ? 4 : 2, drag: 5, gravity: -24
      });
    }
  }

  /**
   * A subtle idle smoke wisp from a running motorised bike's exhaust: grey
   * smoke starting at 2 units (1 art pixel), growing gently to 4 as it drifts
   * backward and lazily upward and fades out.
   */
  function exhaustWisp({ x, y }, facing, revving = false) {
    const count = revving ? 2 : 1;
    for (let index = 0; index < count; index++) {
      const life = (revving ? .45 : .55) + Math.random() * .25;
      particles.push({
        x, y: y + (Math.random() - .5) * 2,
        vx: -facing * ((revving ? 18 : 10) + Math.random() * (revving ? 16 : 10)),
        vy: -(3 + Math.random() * 6),
        life, max: life,
        color: EXHAUST_COLORS[Math.floor(Math.random() * EXHAUST_COLORS.length)],
        size: 2, grow: 2, drag: 3.5, gravity: -18,
        alpha: revving ? .72 : .6,
      });
    }
  }

  /** Sparks off the bike's metal where it is hit: thin, bright and gone at once. Under water there are none. */
  function sparks({ x, y, speed }, count) {
    if (waterAt(allBodies, x, y)) return;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * Math.random();
      const pace = (60 + Math.random() * 170) * clamp(speed / 350, .6, 1.5);
      const life = .16 + Math.random() * .3;
      particles.push({
        x, y, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace,
        life, max: life, size: 2, color: SPARK_COLORS[i % SPARK_COLORS.length], spark: true,
      });
    }
  }

  /** Steps the smoke that rises off a wrecked bike's engine for a few seconds, unless it lies in water. */
  function engineSmoke(ride) {
    if ((ride.steps - ride.wreck.diedAt) * STEP > ENGINE_SMOKE_SECONDS) return;
    smokeAccumulator += STEP;
    if (smokeAccumulator < ENGINE_SMOKE_INTERVAL) return;
    smokeAccumulator = 0;
    const { x, y } = frameMiddle(ride);
    if (waterAt(allBodies, x, y)) return;
    const life = 1 + Math.random() * .5;
    particles.push({
      x: x + (Math.random() - .5) * 8, y: y - 4,
      vx: 5 + Math.random() * 8, vy: -24 - Math.random() * 12,
      life, max: life, color: EXHAUST_COLORS[Math.floor(Math.random() * EXHAUST_COLORS.length)],
      size: 4, grow: 8, drag: .5, gravity: -10, alpha: .38,
    });
  }

  /**
   * The ground thrown up where the rider's head hits it, away from the
   * surface, more off loose ground (see `roost` in materials.js).
   */
  function crashDebris({ pointX, pointY, nx, ny, material }) {
    const { spray, roost } = terrainMaterials[material] || terrainMaterials.grass;
    const count = Math.round(15 * roost.landing);
    const away = Math.atan2(ny, nx);
    for (let index = 0; index < count; index++) {
      const angle = away + (Math.random() - .5) * 2.4;
      const speed = roost.lift * (40 + Math.random() * 90);
      const life = (.4 + Math.random() * .35) * roost.hang;
      particles.push({
        x: pointX, y: pointY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 20,
        life, max: life, color: spray[index % spray.length], size: Math.random() < roost.chunks ? 4 : 2, drag: 2,
        gravity: PARTICLE_GRAVITY * roost.fall
      });
    }
  }

  function brakeMarks(ride, speed, braking) {
    const magnitude = Math.abs(speed);
    if (ride.status !== 'running' || !braking || magnitude < 24) { skidAccumulator = 0; return; }
    skidAccumulator += STEP;
    if (skidAccumulator < .045) return;
    skidAccumulator = 0;
    const direction = Math.sign(speed || ride.facing);
    for (const wheel of [ride.rear, ride.front]) {
      if (!wheel.grounded) continue;
      const ground = wheel.contact || terrainAt(trail, wheel.x, wheel.y - RADIUS);
      const length = clamp(magnitude * .035 * ride.brakePressure, 3, 10);
      skidMarks.push({
        x: ground.pointX ?? wheel.x, y: (ground.pointY ?? ground.y) - 1, slope: ground.slope,
        direction, length, life: 1.6, max: 1.6, step: ride.steps
      });
    }
  }

  /**
   * Tyres rolling on soft ground leave tracks pressed into it (`tracks` in
   * materials.js), laid in short pieces along the surface. In the air or on
   * other ground the track breaks off.
   */
  function layTracks(ride) {
    for (const name of /** @type {const} */ (['rear', 'front'])) {
      const wheel = ride[name], contact = wheel.contact;
      const colors = ride.status === 'running' && wheel.grounded && contact ? terrainMaterials[wheel.material]?.tracks : null;
      const from = trackFrom[name];
      if (!colors || from === null) { trackFrom[name] = colors ? contact.pointX : null; continue; }
      if (Math.abs(contact.pointX - from) < TRACK_PIECE) continue;
      tyreTracks.push({ from, to: contact.pointX, y: contact.pointY, slope: contact.slope, colors, life: TRACK_LIFE, max: TRACK_LIFE, step: ride.steps });
      trackFrom[name] = contact.pointX;
    }
  }

  // A climbing bike can be nearly stationary while the driven tyre digs in.
  // Measure travel along the slope so suspension movement doesn't count as slip.
  function wheelspinSpray(wheel, facing, powered) {
    const contact = wheel.contact;
    const spin = facing * wheel.angularVelocity * RADIUS;
    if (!powered || !wheel.grounded || !contact || spin <= 0) {
      wheelSlip = spinAccumulator = 0;
      return;
    }
    const { nx, ny, pointX, pointY } = contact;
    const tx = -ny * facing, ty = nx * facing;
    const travel = ((wheel.x - wheel.ox) * tx + (wheel.y - wheel.oy) * ty) / STEP;
    wheelSlip = lerp(wheelSlip, Math.max(0, spin - travel), .17);
    const strength = clamp((wheelSlip - 12) / 75, 0, 1);
    if (!strength) return;
    const { spray, roost, edge } = terrainMaterials[wheel.material];
    spinAccumulator += strength * roost.amount * STEP * 39;
    while (spinAccumulator >= 1) {
      spinAccumulator--;
      const back = roost.reach * (30 + strength * 42 + Math.random() * 35);
      const lift = roost.lift * (32 + Math.random() * 50 + strength * 24);
      const life = (.18 + Math.random() * .23) * roost.hang;
      particles.push({
        x: pointX - tx * 8 + nx * 3, y: pointY - ty * 8 + ny * 3,
        vx: -tx * back + nx * lift, vy: -ty * back + ny * lift - roost.lift * 16 * strength,
        life, max: life, color: Math.random() < .23 ? edge : spray[Math.floor(Math.random() * spray.length)],
        size: Math.random() < roost.chunks ? 4 : 2, drag: 1.5,
        gravity: PARTICLE_GRAVITY * roost.fall, splatter: true
      });
    }
  }

  function terrainSpray(ride, speed, braking) {
    if (ride.status !== 'running') return;
    const magnitude = Math.abs(speed);
    const wheel = ride.facing > 0 ? ride.rear : ride.front;
    wheelspinSpray(wheel, ride.facing, !braking && ride.throttle > .12);
    if (!wheel.grounded || magnitude < 28 || (!braking && ride.throttle < .12)) {
      sprayAccumulator = Math.min(sprayAccumulator, .8);
      return;
    }
    // How much is thrown, how high and how far depends on the ground (see
    // `roost` in materials.js).
    const { spray, roost } = terrainMaterials[wheel.material] || terrainMaterials.grass;
    const intensity = clamp(magnitude / 210, .15, 1) * (braking ? 1.5 : .8 + ride.throttle * .7);
    sprayAccumulator += intensity * STEP * 24 * roost.amount;
    while (sprayAccumulator >= 1) {
      sprayAccumulator--;
      const direction = Math.sign(speed || ride.facing);
      const color = spray[Math.floor(Math.random() * spray.length)];
      const life = (.28 + Math.random() * .32) * roost.hang;
      particles.push({
        x: (wheel.contact?.pointX ?? wheel.x) - direction * (RADIUS - 2),
        y: (wheel.contact?.pointY ?? terrainAt(trail, wheel.x, wheel.y).y) - 2,
        vx: speed * .12 - direction * roost.reach * (35 + Math.random() * (braking ? 95 : 65)),
        vy: -roost.lift * (25 + Math.random() * (braking ? 90 : 55)),
        life, max: life, color, size: Math.random() < roost.chunks ? 4 : 2, drag: 2.5,
        gravity: PARTICLE_GRAVITY * roost.fall, splatter: true
      });
    }
  }

  /**
   * Droplets thrown up where something hits the water, more the harder it
   * hits. In deep water it starts the bubbles off the `rider` (or the bike,
   * when false) as well.
   */
  function splash(x, y, speed, rider = false) {
    const body = waterAt(allBodies, x, y + 1);
    if (body && isLava(body)) {
      spatter(x, y, speed);
      return;
    }
    water.disturb(x, y, clamp(speed / 60, 1.5, 6), 6);
    const deep = waterAt(deepBodies, x, y + 1);
    const key = rider ? 'rider' : 'bike';
    if (deep && !dunks[key]) {
      const power = clamp(speed / 500, .15, 1);
      dunks[key] = { age: 0, power, burp: 0 };
      for (let index = Math.round(3 + 5 * power); index > 0; index--)
        addBubble(deep, x + (Math.random() - .5) * 16, y + 2 + Math.random() * 10, power);
    }
    const count = Math.round(clamp(speed / 22, 5, 18));
    for (let index = 0; index < count; index++) {
      const side = index % 2 ? 1 : -1;
      const life = .35 + Math.random() * .35;
      particles.push({
        x: x + side * Math.random() * 10, y: y - 1,
        vx: side * (15 + Math.random() * 70), vy: -(40 + Math.random() * clamp(speed * .9, 60, 260)),
        life, max: life, color: WATER_COLORS.splash[index % WATER_COLORS.splash.length],
        size: Math.random() < .6 ? 2 : 4, drag: 1.5
      });
    }
  }

  /** Gobs of lava thrown up where something lands in it, glowing as they fly. */
  function spatter(x, y, speed) {
    const count = Math.round(clamp(speed / 20, 8, 22));
    for (let index = 0; index < count; index++) {
      const life = .5 + Math.random() * .6;
      particles.push({
        x: x + (Math.random() - .5) * 20, y: y - 2,
        vx: (Math.random() - .5) * 130, vy: -(60 + Math.random() * clamp(speed * .6, 80, 200)),
        life, max: life, color: LAVA_COLORS[1 + index % 3], size: Math.random() < .55 ? 2 : 4, drag: 1, spark: true,
      });
    }
  }

  /**
   * The flames and smoke of whatever a crash left lying in lava: the rider,
   * the bike and the wheels off it. Called every physics step after one.
   */
  function burn(ride) {
    if (ride.crashCause !== 'lava') return;
    if (burning.rider !== ride.ragdoll) {
      burning.rider = ride.ragdoll;
      burning.from = ride.steps;
    }
    const age = (ride.steps - burning.from) * STEP;
    if (age > BURN_SECONDS) return;
    const points = [...ride.ragdoll.list, ...ride.vehicle.bikePoints];
    const rate = 1 - age / BURN_SECONDS;
    burning.flames += BURN_FLAMES * rate * STEP;
    burning.smoke += BURN_SMOKE * rate * STEP;
    const pick = () => {
      const { x, y } = points[Math.floor(Math.random() * points.length)];
      // What has gone under burns at the surface over it.
      const body = waterAt(allBodies, x, y);
      return { x: x + (Math.random() - .5) * 8, y: body ? body.y - 2 : y };
    };
    for (; burning.flames >= 1; burning.flames--) {
      const life = .25 + Math.random() * .4;
      particles.push({
        ...pick(), vx: (Math.random() - .5) * 22, vy: -20 - Math.random() * 30,
        life, max: life, color: LAVA_COLORS[1 + Math.floor(Math.random() * 3)], size: Math.random() < .5 ? 2 : 4, gravity: -130, drag: 1, spark: true,
      });
    }
    for (; burning.smoke >= 1; burning.smoke--) {
      const life = .9 + Math.random() * .8, { x, y } = pick();
      particles.push({
        x, y: y - 8, vx: (Math.random() - .5) * 14, vy: -34 - Math.random() * 20,
        life, max: life, color: SOOT_COLORS[Math.floor(Math.random() * SOOT_COLORS.length)], size: 4, grow: 10, drag: .5, gravity: -12, alpha: .5,
      });
    }
  }

  /**
   * Shards from a pane of glass breaking: spread over the pane, thrown away
   * from where it was hit, more for a bigger pane.
   */
  function shatter({ x, y, speed, left, right, top, bottom, rings }) {
    const spray = terrainMaterials.glass.spray;
    const width = right - left, height = bottom - top;
    const area = rings ? Math.abs(ringArea(rings[0])) : width * height;
    const count = Math.round(clamp(area / 60, 14, 60));
    const throwSpeed = clamp(speed * .35, 40, 160);
    for (let index = 0, tries = 0; index < count && tries < count * 20; tries++) {
      const sx = left + Math.random() * width, sy = top + Math.random() * height;
      // Only where the glass was: a tilted pane fills little of its box.
      if (rings && !inGlass(rings, sx, sy)) continue;
      index++;
      const away = Math.atan2(sy - y, sx - x) + (Math.random() - .5) * 1.2;
      const push = throwSpeed * (.4 + Math.random() * .8);
      const life = .5 + Math.random() * .5;
      particles.push({
        x: sx, y: sy,
        vx: Math.cos(away) * push, vy: Math.sin(away) * push - 20 - Math.random() * 40,
        life, max: life, color: spray[index % spray.length], size: Math.random() < .75 ? 2 : 4, drag: 1.2
      });
    }
  }

  /** A few glints flicking off where a pane cracked. */
  function crack({ x, y, speed }) {
    const spray = terrainMaterials.glass.spray;
    const count = Math.round(clamp(speed / 40, 3, 7));
    for (let index = 0; index < count; index++) {
      const side = index % 2 ? 1 : -1;
      const life = .25 + Math.random() * .2;
      particles.push({
        x: x + side * Math.random() * 4, y: y - 1,
        vx: side * (20 + Math.random() * 40), vy: -(30 + Math.random() * 50),
        life, max: life, color: spray[index % spray.length], size: 2, drag: 3
      });
    }
  }

  /**
   * Spray from wheels pushing through the water's surface, and ripples from
   * the wheels and the thrown rider moving through it.
   */
  function waterWake(ride, speed) {
    const bodies = ride.water?.filter(body => !isLava(body));
    if (!bodies?.length) return;
    stirWater(ride, bodies);
    releaseBubbles(ride);
    if (ride.status !== 'running') return;
    const magnitude = Math.abs(speed);
    let surface = null, x = 0;
    for (const wheel of [ride.rear, ride.front]) {
      const wet = submergedFraction(bodies, wheel.x, wheel.y, RADIUS);
      if (wet <= 0 || wet >= 1) continue;
      const body = waterAt(bodies, wheel.x, wheel.y + RADIUS);
      if (body) { surface = body.y; x = wheel.x; }
    }
    if (surface === null || magnitude < 30) { wakeAccumulator = 0; return; }
    wakeAccumulator += clamp(magnitude / 200, .2, 1.4) * STEP * 30;
    const direction = Math.sign(speed || ride.facing);
    while (wakeAccumulator >= 1) {
      wakeAccumulator--;
      const life = .3 + Math.random() * .3;
      particles.push({
        x: x - direction * Math.random() * RADIUS, y: surface - 1,
        vx: speed * .25 - direction * Math.random() * 40, vy: -(30 + Math.random() * magnitude * .35),
        life, max: life, color: WATER_COLORS.splash[Math.floor(Math.random() * 3)], size: 2, drag: 2
      });
    }
  }

  // A bubble in `body` at (x, y): mostly small, a big one now and then, more
  // often the harder (`power`, 0…1) whatever let it go went in.
  function addBubble(body, x, y, power, size = Math.random() < .1 * power ? 6 : Math.random() < .35 ? 4 : 2) {
    if (y <= body.y + 2) return;
    bubbles.push({ x, y, size, body, speed: 6 + size * 2 + Math.random() * 4, phase: Math.random() * TAU, age: 0, popped: false, life: 0 });
  }

  // Lets go of bubbles from what went into deep water, every physics step:
  // the rider's rush and trail, the sinking bike's rush and burps, and a few
  // from a helmet knocked off under water.
  function releaseBubbles(ride) {
    const rider = dunks.rider, bike = dunks.bike;
    if (rider && ride.ragdoll) {
      rider.age += STEP;
      const rate = rider.age < BUBBLE_RUSH ? RIDER_RUSH * rider.power
        : RIDER_TRAIL * (1 - rider.age / BUBBLE_TRAIL) * (.4 + rider.power);
      if (rider.age < BUBBLE_TRAIL && Math.random() < rate * STEP) {
        const point = ride.ragdoll.list[Math.floor(Math.random() * ride.ragdoll.list.length)];
        const body = waterAt(deepBodies, point.x, point.y);
        if (body) addBubble(body, point.x + (Math.random() - .5) * 6, point.y + (Math.random() - .5) * 6, rider.power);
      }
      const helmet = ride.ragdoll.helmet;
      if (helmet && !dunks.helmet) {
        const body = waterAt(deepBodies, helmet.x, helmet.y);
        dunks.helmet = true;
        if (body) for (let index = 0; index < 3; index++)
          addBubble(body, helmet.x + (Math.random() - .5) * 8, helmet.y + index * 4, rider.power, index ? 2 : 4);
      }
    }
    if (bike && bike.age < BUBBLE_GURGLE) {
      // From the frame, wherever its wheels have gone, and only once it is in
      // the water itself: a wheel or a part may have gone in ahead of it.
      const { rear, front } = frameAxles(ride);
      const x = (rear.x + front.x) / 2, y = (rear.y + front.y) / 2;
      const body = waterAt(deepBodies, x, y);
      if (!body) return;
      bike.age += STEP;
      if (bike.age < BUBBLE_RUSH * 1.5 && Math.random() < BIKE_RUSH * bike.power * STEP)
        addBubble(body, x + (Math.random() - .5) * 24, y + (Math.random() - .5) * 8, bike.power);
      // Air escaping from the tank and the tyres: big burps at first, then
      // smaller and further apart.
      bike.burp -= STEP;
      if (bike.burp <= 0) {
        bike.burp = .35 + bike.age * .25 + Math.random() * .4;
        const big = bike.age < 3 && Math.random() < .5;
        addBubble(body, x + 4, y - 4, bike.power, big ? 6 : 4);
        if (Math.random() < .6) addBubble(body, x + 6, y + 4, bike.power, 2);
      }
    }
  }

  // Bubbles wobble up, small ones slowly and big ones faster, as real ones
  // do, and pop at the drawn surface with a fleck and a ripple. With reduced
  // motion (`still`) they stay where they appear and fade.
  function stepBubbles(dt, still) {
    const compiled = terrainGeometry(trail);
    for (const bubble of bubbles) {
      bubble.age += dt;
      if (bubble.popped) { bubble.life -= dt; continue; }
      if (still) {
        if (bubble.age > BUBBLE_STILL) bubble.popped = true;
        continue;
      }
      bubble.speed = Math.min(bubble.speed + 20 * dt, 12 + bubble.size * 4);
      bubble.y -= bubble.speed * dt;
      bubble.x += Math.sin(bubble.age * 7 + bubble.phase) * (bubble.size > 2 ? 10 : 6) * dt;
      const { body } = bubble;
      const surface = body.y + water.offset(bubble.x, body.y);
      // Rock over the water, under an overhang or in a cave, holds them.
      if (compiled && terrainSolidAt(compiled, bubble.x, bubble.y - bubble.size)) { bubble.popped = true; bubble.life = 0; continue; }
      if (bubble.y - bubble.size > surface) continue;
      bubble.popped = true;
      bubble.y = surface;
      bubble.life = BUBBLE_POP;
      water.disturb(bubble.x, body.y, .08 * bubble.size, 2);
    }
    let kept = 0;
    for (const bubble of bubbles) if (!bubble.popped || bubble.life > 0) bubbles[kept++] = bubble;
    bubbles.length = kept;
    if (bubbles.length > MAX_BUBBLES) bubbles.splice(0, bubbles.length - MAX_BUBBLES);
  }

  // Anything moving along through the surface pushes up a bow wave ahead of
  // it and leaves a trough behind, harder the faster it goes. Called every
  // physics step, so the push is a step's share of a spring step's.
  function stirWater(ride, bodies) {
    const share = STEP * 60;
    const stir = (point, radius) => {
      const wet = submergedFraction(bodies, point.x, point.y, radius);
      if (wet <= 0 || wet >= 1) return;
      const along = (point.x - point.ox) / STEP;
      const push = clamp(Math.abs(along) / 200, 0, 1.2) * share;
      if (push < .01 * share) return;
      const ahead = Math.sign(along);
      water.disturb(point.x + ahead * radius, point.y, -.2 * push, radius * .6);
      water.disturb(point.x - ahead * radius * .5, point.y, .25 * push, radius * .8);
    };
    if (ride.ragdoll) for (const point of ride.ragdoll.list) stir(point, 6);
    else for (const wheel of [ride.rear, ride.front]) stir(wheel, RADIUS);
  }

  /**
   * Loose ground sticks to the tyres as they roll, more when they skid under
   * the brake or spin up. Clumps dry and drop off with time, wear away on
   * hard ground, wash off in water and fly off a fast-spinning wheel.
   */
  function wheelGrime(ride, braking) {
    if (ride.status !== 'running') return;
    for (const name of /** @type {const} */ (['rear', 'front'])) {
      const wheel = ride[name], clumps = wheelDirt[name];
      const spin = wheel.angularVelocity || 0;
      const rolled = Math.abs(spin) * RADIUS * STEP;
      const wet = ride.water?.length ? submergedFraction(ride.water, wheel.x, wheel.y, RADIUS) : 0;
      const pickup = wheel.grounded && !wet ? DIRT_PICKUP[wheel.material] || 0 : 0;
      const wear = STEP + wet * STEP * 6 + (wheel.grounded && !pickup ? rolled * .008 : 0);
      for (const clump of clumps) {
        clump.life -= wear;
        if (Math.abs(spin) > FLING_SPIN && Math.random() < STEP * (Math.abs(spin) - FLING_SPIN) * .04) {
          fling(wheel, clump);
          clump.life = 0;
        }
      }
      removeExpired(clumps, MAX_CLUMPS);
      if (!pickup) continue;
      const groundSpeed = Math.hypot(wheel.x - wheel.ox, wheel.y - wheel.oy) / STEP;
      const slip = Math.abs(Math.abs(spin) * RADIUS - groundSpeed);
      const skid = braking ? ride.brakePressure * clamp(groundSpeed / 120, 0, 1) : 0;
      dirtAccumulator[name] += pickup * (rolled * .006 + slip * STEP * .02 + skid * STEP * 3);
      while (dirtAccumulator[name] >= 1) {
        dirtAccumulator[name]--;
        stick(wheel, clumps, ride.steps);
      }
    }
  }

  /** A clump where the tyre meets the ground, replacing the driest one when the tyre is full. */
  function stick(wheel, clumps, step) {
    const normal = wheel.contact;
    const down = normal ? Math.atan2(-normal.ny, -normal.nx) : TAU / 4;
    const spray = terrainMaterials[wheel.material].spray;
    const life = 7 + Math.random() * 4;
    const clump = {
      angle: down - (wheel.spin || 0), life, max: life, step,
      color: spray[Math.floor(Math.random() * 2)], size: Math.random() < .35 ? 2 : 1,
    };
    if (clumps.length < MAX_CLUMPS) clumps.push(clump);
    else {
      let driest = 0;
      for (let index = 1; index < clumps.length; index++) if (clumps[index].life < clumps[driest].life) driest = index;
      clumps[driest] = clump;
    }
  }

  function fling(wheel, clump) {
    const angle = (wheel.spin || 0) + clump.angle;
    const spin = wheel.angularVelocity || 0;
    const life = .35 + Math.random() * .2;
    particles.push({
      x: wheel.x + Math.cos(angle) * RADIUS, y: wheel.y + Math.sin(angle) * RADIUS,
      vx: (wheel.x - wheel.ox) / STEP - Math.sin(angle) * spin * RADIUS * .6,
      vy: (wheel.y - wheel.oy) / STEP + Math.cos(angle) * spin * RADIUS * .6 - 20,
      life, max: life, color: clump.color, size: 2, drag: 2, splatter: true
    });
  }

  /**
   * A tyre flattens where it meets the ground under load, and on a hard hit
   * its sidewalls bulge. The ground's push on each tyre comes from the
   * physics, against the share of the bike's weight it carries at rest: from
   * 3 times that (hard braking, any real landing) it is drawn flat, and from
   * 18 times (about a 60 px drop) bulging. The peaks last a step or two, so
   * each level is held a moment before the tyre springs back.
   */
  function squishTyres(ride) {
    let mass = 0;
    for (const point of ride.vehicle.bikePoints) mass += 1 / point.inverseMass;
    const restLoad = mass * GRAVITY * STEP / 2;
    for (const name of /** @type {const} */ (['rear', 'front'])) {
      const wheel = ride[name], squish = tyreSquish[name];
      const load = wheel.grounded && wheel.contact ? (wheel.groundLoad || 0) / restLoad : 0;
      const level = load >= TYRE_BULGE_LOAD ? 2 : load >= TYRE_FLAT_LOAD ? 1 : 0;
      if (!wheel.grounded || !wheel.contact) { squish.level = 0; squish.hold = 0; continue; }
      squish.dx = -wheel.contact.nx; squish.dy = -wheel.contact.ny;
      if (level >= squish.level) { squish.level = level; squish.hold = TYRE_SQUISH_HOLD; continue; }
      squish.hold -= STEP;
      if (squish.hold <= 0) { squish.level--; squish.hold = TYRE_SQUISH_HOLD; }
    }
  }

  /**
   * The rider's clothes soak up the water each part of them is in, and the
   * rain where nothing overhead shelters them, and dry off out of both,
   * dripping from the boot, the knee, the hem and the glove while they are
   * wet. cosmetics.js's wetLookParts draws them wet. The frame and each
   * tyre drip briefly after passing through a waterfall.
   */
  function riderWetness(ride) {
    if (!canWet(ride)) return;
    const joints = riderJoints(ride), { falls, falling, under } = waterAround(ride);
    const { knee, shoulder, hand, head } = joints;
    fallSpray([head, shoulder, hand, knee].filter(falling));
    soakRider(riderWet, ride, joints);
    joints.drips.forEach(({ part, at: point }, index) => {
      const wet = riderWet[part];
      if (wet <= DRIP_FROM || under(point)) { dripAccumulator[index] = 0; return; }
      dripAccumulator[index] += (wet - DRIP_FROM) / (1 - DRIP_FROM) * DRIP_RATE * STEP * (.5 + Math.random());
      if (dripAccumulator[index] < 1) return;
      dripAccumulator[index]--;
      drip(point.x, point.y, point.vx, point.vy);
    });
    if (falls.length || bikeDrips.rear || bikeDrips.front || bikeDrips.frame) {
      const { rearMount, frontMount } = ride.vehicle.chassis;
      const frame = midpoint(rearMount, frontMount);
      shed('frame', frame, (rearMount.x - rearMount.ox + frontMount.x - frontMount.ox) / (2 * STEP),
        (rearMount.y - rearMount.oy + frontMount.y - frontMount.oy) / (2 * STEP));
      for (const end of ['rear', 'front']) {
        const wheel = ride[end];
        shed(end, wheel, (wheel.x - wheel.ox) / STEP, (wheel.y - wheel.oy) / STEP, RADIUS);
      }
    }

    function shed(part, point, vx, vy, radius = 0) {
      if (falling(point) || (radius && inWaterfall(falls, point.x, point.y - radius))) {
        bikeDrips[part] = BIKE_DRY_TIME;
        return;
      }
      if (!bikeDrips[part]) return;
      bikeDrips[part] = Math.max(0, bikeDrips[part] - STEP);
      if (Math.random() >= DRIP_RATE * STEP * bikeDrips[part] / BIKE_DRY_TIME) return;
      const x = point.x - Math.sign(vx || ride.facing) * radius * .8, y = point.y + radius * .6;
      if (!under({ x, y })) drip(x, y, vx, vy);
    }
  }

  /** On a dry trail without water the rider never gets wet. */
  const canWet = ride => Boolean(ride.water?.some(body => !isLava(body))) || rain.strength > 0;

  /** The falling water around `ride`, and whether a point is in that, or under any water. */
  function waterAround(ride) {
    const bodies = (ride.water ?? []).filter(body => !isLava(body));
    const falls = waterfalls(terrainGeometry(ride.trail), ride.water ?? []).filter(fall => !isLava(fall.body));
    const falling = point => inWaterfall(falls, point.x, point.y);
    const under = point => bodies.length > 0 && (waterAt(bodies, point.x, point.y) !== null || falling(point));
    return { falls, falling, under };
  }

  /**
   * Steps `wet`, how wet each part of the rider is, and nothing else, so a
   * replay can work it out ahead of the picture.
   * @param {import('./cosmetics.js').Wetness} wet
   */
  function soakRider(wet, ride, joints = riderJoints(ride)) {
    if (!canWet(ride)) return;
    const { under } = waterAround(ride);
    const share = points => points.filter(under).length / points.length;
    const { foot, knee, hip, shoulder, hand, head } = joints;
    const shin = midpoint(foot, knee), thigh = midpoint(knee, hip), chest = midpoint(hip, shoulder);
    // The rain reaches the rider where it would land on them or below them,
    // as it is drawn.
    const rained = rain.strength > 0 && weatherGroundAt(trail, ride.water ?? [], head.x, head.y, rain.drift).y >= head.y;
    const rainWet = part => (rained ? RAIN_WET[part] * rain.strength : 0);
    wet.boots = soaked(wet.boots, under(foot) ? 1 : 0, rainWet('boots'));
    wet.legs = soaked(wet.legs, share([shin, knee, thigh, hip]), rainWet('legs'));
    wet.body = soaked(wet.body, share([hip, chest, shoulder, hand]), rainWet('body'));
    wet.head = soaked(wet.head, under(head) ? 1 : 0, rainWet('head'));
  }

  function drip(x, y, vx, vy) {
    const life = .5 + Math.random() * .3;
    particles.push({
      x: x + (Math.random() - .5) * 2, y: y + 2, vx: vx * .9, vy: vy + 10,
      life, max: life, color: WATER_COLORS.splash[Math.random() < .5 ? 1 : 2], size: 2, drag: 1.5, splatter: true, drip: true
    });
  }

  /** Drops bouncing off the parts of the rider, `hit`, that falling water lands on. */
  function fallSpray(hit) {
    if (!hit.length) return;
    fallAccumulator += FALL_SPRAY * STEP;
    for (; fallAccumulator >= 1; fallAccumulator--) {
      const at = hit[Math.floor(Math.random() * hit.length)];
      const life = .25 + Math.random() * .3;
      particles.push({
        x: at.x + (Math.random() - .5) * 10, y: at.y - 4,
        vx: (Math.random() - .5) * 150, vy: -(20 + Math.random() * 80),
        life, max: life, color: WATER_COLORS.splash[Math.floor(Math.random() * 3)], size: Math.random() < .7 ? 2 : 4, drag: 1.5
      });
    }
  }

  /** Keeps the pools that waterfalls over `terrain` land in stirred up, for `dt` seconds. */
  function stirPools(dt, terrain) {
    for (const fall of waterfalls(terrainGeometry(terrain), allBodies))
      for (const { left, right, ground, pool } of fall.landings)
        if (pool && Math.random() < FALL_STIRS * dt) water.disturb(left + Math.random() * (right - left), ground[0], FALL_STIR, 5);
  }

  /**
   * A part's wetness, `wet`, a step on: towards how much of it is under
   * water, `inWater`, quickly, or more slowly towards how wet the rain leaves
   * it, `inRain`; past both it dries.
   */
  function soaked(wet, inWater, inRain) {
    if (inWater > wet) return Math.min(inWater, wet + WET_SOAK * STEP);
    if (inRain > wet) return Math.min(inRain, wet + RAIN_SOAK * rain.strength * STEP);
    return Math.max(inWater, inRain, wet - WET_DRY * STEP);
  }

  /** Advances weather by one step; returns a thunder strike when one happens. */
  function stepWeather() {
    weather.time += STEP;
    weather.flash = Math.max(0, weather.flash - STEP * 4.5);
    const intensity = clamp(Number(trail.weather?.lightning) || 0, 0, 1);
    if (!intensity || weather.time < weather.nextLightning) return null;
    weather.distance = Math.pow(Math.random(), .75);
    const proximity = 1 - weather.distance;
    weather.flash = (.4 + intensity * .35) * (.45 + proximity * .55);
    weather.x = .15 + Math.random() * .7;
    const interval = lerp(12, 4.5, intensity);
    weather.nextLightning = weather.time + interval * (.7 + Math.random() * .65);
    return { intensity, distance: weather.distance, x: weather.x };
  }

  /**
   * Carries the weather on from `time`, another scene's weather clock, as if
   * it had been stepping all along: the rain falls on where that scene's
   * was, and the next lightning keeps its distance.
   */
  function carryWeather(time) {
    weather.nextLightning += time - weather.time;
    weather.time = time;
  }

  /**
   * Moves the effects on by `dt` seconds over `terrain`, the ride's own
   * trail, where glass may have broken; `still` is for reduced motion.
   */
  function update(dt, terrain, still = false) {
    stepBubbles(dt, still);
    if (!still) stirPools(dt, terrain);
    for (const mark of skidMarks) mark.life -= dt;
    for (const track of tyreTracks) track.life -= dt;
    for (const p of particles) {
      p.life -= dt;
      if (p.drag) p.vx *= Math.exp(-p.drag * dt);
      const from = p.y;
      // Particles fall unless they set their own gravity, as smoke rises.
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.gravity ?? PARTICLE_GRAVITY) * dt;
      if (p.splatter) {
        // The floor under the particle, so spray in a cave lands on the cave
        // floor instead of jumping onto the rock above it.
        const ground = terrainAt(terrain, p.x, p.y - 6);
        if (p.drip && water.catchDrop(p.x, from, ground.solid ? Math.min(p.y, ground.y) : p.y, still)) {
          p.life = 0;
          continue;
        }
        if (ground.solid && p.y > ground.y - 1) {
          p.y = ground.y - 1;
          p.vx *= .45; p.vy = -Math.abs(p.vy) * .16;
          p.life = Math.min(p.life, .16);
        }
      }
    }
  }

  /**
   * Steps what the ride does to its tyres on the way to a moment of a replay,
   * as the renderer's `follow` does the rest. A `dt` of 0 starts them afresh.
   */
  function follow(ride, dt) {
    if (dt === 0) roundTyres();
    else squishTyres(ride);
  }

  /**
   * Takes back what the ride left after `step`, for a rewind passing back
   * over it: the tracks and skid marks laid and the dirt picked up since, and
   * whatever was flying.
   */
  function rewindTo(step) {
    for (const marks of [tyreTracks, skidMarks, wheelDirt.rear, wheelDirt.front]) {
      const kept = marks.filter(mark => mark.step <= step);
      marks.splice(0, marks.length, ...kept);
    }
    particles.length = 0;
    wheelSlip = spinAccumulator = 0;
    bikeDrips.rear = bikeDrips.front = bikeDrips.frame = 0;
  }

  function prune() {
    removeExpired(particles, MAX_PARTICLES);
    removeExpired(skidMarks, MAX_SKID_MARKS);
    removeExpired(tyreTracks, MAX_TYRE_TRACKS);
  }

  return { particles, skidMarks, tyreTracks, wheelDirt, tyreSquish, riderWet, weather, water, bubbles, reset, burst, dustPuff, exhaustPuff, exhaustWisp, sparks, engineSmoke, crashDebris, brakeMarks, layTracks, terrainSpray, splash, shatter, crack, waterWake, wheelGrime, squishTyres, raise, burn, riderWetness, soakRider, stepWeather, carryWeather, follow, rewindTo, update, prune };
}

const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * Where the rider's joints are in the world, on the bike as drawBike draws
 * them or thrown off it, and the spots water drips from: each with the part
 * whose wetness it sheds, and how fast it moves (units a second).
 */
export function riderJoints(ride) {
  if (ride.ragdoll) {
    const { foot, knee, hip, shoulder, hand, head } = ride.ragdoll.points;
    const moving = point => ({ x: point.x, y: point.y, vx: (point.x - point.ox) / STEP, vy: (point.y - point.oy) / STEP });
    return {
      foot, knee, hip, shoulder, hand, head,
      drips: [
        { part: 'boots', at: moving(foot) }, { part: 'legs', at: moving(knee) },
        { part: 'body', at: moving(hip) }, { part: 'body', at: moving(hand) },
      ],
    };
  }
  const { rear, front, facing, leanVisual } = ride;
  const frame = riderBodyFrame({ rear, front, facing, leanVisual, ...riderMotion(ride) }, true);
  const { hip, shoulder } = frame.seated;
  const knee = riderKnee(hip, RIDER_PEG);
  const vx = (rear.x - rear.ox + front.x - front.ox) / 2 / STEP, vy = (rear.y - rear.oy + front.y - front.oy) / 2 / STEP;
  const moving = (x, y) => ({ ...frame.bodyPoint(x, y), vx, vy });
  return {
    foot: frame.bodyPoint(RIDER_PEG[0], RIDER_PEG[1]),
    knee: frame.bodyPoint(knee[0], knee[1]),
    hip: frame.bodyPoint(hip[0], hip[1]),
    shoulder: frame.bodyPoint(shoulder[0], shoulder[1]),
    hand: frame.bodyPoint(RIDER_HAND[0], RIDER_HAND[1]),
    head: frame.headPoint(0, 0),
    // The boot drips from its toe and the jacket from its hem, behind the hip.
    drips: [
      { part: 'boots', at: moving(RIDER_PEG[0] + 4, RIDER_PEG[1] + 3) },
      { part: 'legs', at: moving(knee[0], knee[1]) },
      { part: 'body', at: moving(hip[0] - 2, hip[1] + 3) },
      { part: 'body', at: moving(RIDER_HAND[0], RIDER_HAND[1]) },
    ],
  };
}
