// @ts-check
// Scenery that reacts to the rider. Its state belongs to a run, not the simulation.
import { RADIUS } from "./config.js";
import { birdFlight, duckFlight, propWallFit, crabPropAt, rabbitPropAt, catPropAt, waterPropAt } from "./prop-placement.js";
import { terrainAt, terrainCollisionsAt, terrainRaycastAt } from "./terrain.js";
import { submergedFraction, waterBodies } from "./water.js";
import { riderCollisionPoints } from "./ride.js";
import { HALFWAY_REACH, HALFWAY_SIGHT } from "./event-props.js";
import { STALL, STALL_COIN_DROP } from "./countryside-props.js";
import { WATER_PROPS, FISH_DART } from "./water-props.js";
import { SQUIRREL_HIDE_MAX } from "./forest-props.js";
import {
  COCONUTS,
  VULTURE_HEIGHT,
  VULTURE_SIGHT,
  coconutKnock,
  desertNoise,
  swoopDuration,
  vultureNotice,
  vultureOrbit,
  vulturePerch,
} from "./desert-props.js";
import { FLOCK_HASTE_SPEED, GEESE_ENTRY, GEESE_SPAN, flockFlight, flockSpread, geeseFlight } from "./flock-props.js";
import { nearestInteraction } from "./interactions.js";
import { CORGI_HEART, corgiGround, corgiPhase, corgiSit, corgiStart, corgiStep } from "./corgi-props.js";
import { RABBIT_FLEE } from "./rabbit-props.js";
import { CAT_FLEE } from "./cat-props.js";
import { birdPhase, heronFlight, pigeonIdle } from "./bird-props.js";
import { LIZARD_FLEE } from "./dry-props.js";
import { SHEEP_FLEE } from "./farm-animal-props.js";
import { DEER_FLEE } from "./woods-props.js";
import { GOAT_FLEE } from "./alpine-props.js";
import { SHOWER_SECONDS, shakesDirt } from "./earth-props.js";
import { BALL_RADIUS, CRAB_FLEE, ballStart, ballStep, crabRunOver } from "./coast-props.js";

// Perched birds, flocks and ducks take off, roosting bats scatter, fish dart
// off, rabbits, deer and goats bound away, cats, sheep and lizards run off, crabs dig in and squirrels run for
// a tree when the rider comes within `x` and `y` of them; they are gone
// `flight` seconds later (a squirrel as soon as it has hidden, a crab once it
// has buried itself), or, for the birds and ducks, which fly on along
// FLIGHT_PATHS, once out of view.
// Geese set off the same way, but fly in from the edge of the view. A flock
// looks `lead` seconds ahead as well: a rider closing fast startles it that
// much further out, so it is up before the bike gets there.
export const STARTLE = {
  bird: { x: 110, y: 140, flight: Infinity },
  pigeon: { x: 100, y: 130, flight: Infinity },
  gull: { x: 130, y: 140, flight: Infinity },
  crow: { x: 140, y: 140, flight: Infinity },
  heron: { x: 190, y: 160, flight: Infinity },
  sheep: { x: 150, y: 130, flight: SHEEP_FLEE },
  lamb: { x: 170, y: 130, flight: SHEEP_FLEE },
  lizard: { x: 90, y: 80, flight: LIZARD_FLEE },
  flock: { x: 130, y: 140, flight: Infinity, lead: 0.5 },
  geese: { x: 260, y: 520, flight: Infinity },
  bats: { x: 160, y: 200, flight: 2.2 },
  duck: { x: 130, y: 140, flight: Infinity },
  // A frog's pad stays after it leaps, so its flight never ends.
  frog: { x: 110, y: 120, flight: Infinity },
  fish: { x: 90, y: 70, flight: FISH_DART },
  squirrel: { x: 140, y: 120, flight: SQUIRREL_HIDE_MAX },
  rabbit: { x: 130, y: 110, flight: RABBIT_FLEE },
  cat: { x: 180, y: 130, flight: CAT_FLEE },
  deer: { x: 190, y: 150, flight: DEER_FLEE },
  goat: { x: 170, y: 150, flight: GOAT_FLEE },
  crab: { x: 70, y: 50, flight: CRAB_FLEE },
};
// The paths startled birds and ducks fly off along (see flyingOff).
const FLIGHT_PATHS = { bird: birdFlight, pigeon: birdFlight, gull: birdFlight, crow: birdFlight, heron: heronFlight, duck: duckFlight, flock: flockFlight, geese: geeseFlight };
// The fastest a rider is taken to close on a flock, so a rewind or restart,
// which moves the rider in one frame, doesn't startle flocks far away.
const CLOSING_MAX = 900;
// How far a flying bird, duck or flock reaches either side of where its path
// is, `age` seconds into its flight, for culling: a flock spreads out round
// its middle as it flies, and geese trail behind their leader.
const FLIGHT_REACH = { bird: () => 30, pigeon: () => 50, gull: () => 56, crow: () => 50, heron: () => 64, duck: () => 30, flock: (age) => flockSpread(age) + 30, geese: () => GEESE_SPAN.back };
// Props that change once the rider rides past them (see watchHalfway).
export const PASS_PROPS = new Set(["halfway-flag", "mailbox"]);

export function createScenery({ bucketProps, propAnchor, inView }) {
  let trail = null;
  let propScene = null;
  let frameNow = 0;
  let reducedMotion = false;
  // The interaction nearest the rider, worked out once per frame (see nearestSpot).
  let spot;
  // Birds and bats that have taken off, with when and which way, for the
  // current ride.
  const flights = new Map();
  // Where the rider was on the last frame that moved the scene, and how fast
  // they were going since, for flocks to see them coming.
  let lastFocus = null;
  let focusSpeed = { x: 0, y: 0 };
  // Vultures swooping down to the crashed rider, by prop: where from and to,
  // and when they set off. `crashedAt` is when the ragdoll first appeared.
  const swoops = new Map();
  let crashedAt = null;
  // Halfway flags and mailboxes the rider has passed this ride: the split,
  // and when.
  const passes = new Map();
  let passFrom = null;
  // Each corgi's state (see corgiStep) for the current ride, and how many
  // woofs have gone off in view since game.js last asked, for the sound.
  const corgis = new Map();
  // Each beach ball's state (see ballStep) for the current ride, where what
  // pushes them (see ballPushers) was last frame, for how fast it hits one,
  // and the hardest knock a ball in view has taken since game.js last asked,
  // for the sound.
  const balls = new Map();
  // The ride's step each ball was first pushed at.
  const pushed = new Map();
  let pushersBefore = new Map();
  let ballKnock = 0;
  // When (scene time) a coin last went into each stall's honesty box.
  const payments = new Map();
  // The coconuts knocked off each palm this ride, in the order they fell:
  // when (scene time), and which way each rolled. A palm only has so many.
  const coconuts = new Map();
  // The showers of dirt hard landings have shaken off each crumbling roof this
  // ride that are still falling: when (scene time), and how hard the landing was.
  const showers = new Map();
  let woofs = 0;

  function reset(nextTrail) {
    trail = nextTrail;
    spot = undefined;
    propScene = null;
  }

  // Rewinding draws earlier copies of the ride but keeps this run's scenery.
  function startRun() {
    flights.clear();
    corgis.clear();
    balls.clear();
    pushed.clear();
    passes.clear();
    payments.clear();
    coconuts.clear();
    showers.clear();
    swoops.clear();
    crashedAt = null;
    forgetRider();
  }

  // Where the rider was says nothing about their speed once they are moved.
  function forgetRider() {
    lastFocus = null;
    focusSpeed = { x: 0, y: 0 };
    pushersBefore = new Map();
    passFrom = null;
  }

  /**
   * Takes back what the ride set off after `step`, for a replay moved there:
   * the animals that fled, the flags passed, the coconuts knocked down, the
   * dirt shaken loose and the balls pushed since.
   */
  function rewindTo(step) {
    for (const events of [flights, passes])
      for (const [prop, event] of events) if (event.step > step) events.delete(prop);
    for (const [palm, knocked] of coconuts) coconuts.set(palm, knocked.filter((coconut) => coconut.step <= step));
    for (const [roof, shaken] of showers) showers.set(roof, shaken.filter((shower) => shower.step <= step));
    for (const [ball, at] of pushed) {
      if (at <= step) continue;
      pushed.delete(ball);
      balls.delete(ball);
    }
    forgetRider();
  }

  function step({ ride, rewinding, focus, scene, now, dt, cameraX, width, reducedMotion: reduceMotion }) {
    spot = undefined;
    propScene = scene;
    frameNow = now;
    reducedMotion = reduceMotion;
    startleProps(ride, focus, now, cameraX, width);
    watchCrash(ride, focus, now);
    watchHalfway(ride, focus, now);
    walkCorgis(focus, dt);
    rollBalls(ride, rewinding, dt);
  }

  function land(landing) {
    for (const palm of bucketProps().palms) {
      const knocked = coconuts.get(palm) ?? [];
      const dir = coconutKnock(landing, palm.x, propAnchor(palm));
      if (dir === null || knocked.length >= COCONUTS.length) continue;
      coconuts.set(palm, [...knocked, { step: landing.step, time: landing.time, dir }]);
    }
    for (const roof of bucketProps().crumbling) {
      if (!shakesDirt(landing, roof.x, propAnchor(roof))) continue;
      const falling = (showers.get(roof) ?? []).filter(({ time }) => landing.time - time < SHOWER_SECONDS);
      showers.set(roof, [...falling, { step: landing.step, time: landing.time, strength: landing.strength }]);
    }
  }

  // Perched birds, ducks, roosting bats, fish, rabbits, cats, sheep, lizards, deer, goats and squirrels take off,
  // away from the rider (a squirrel to its tree), once the rider comes close,
  // and crabs dig in, unless a wheel gets to one first and bowls it over.
  // Purely visual: nothing here feeds back into the simulation.
  function startleProps(ride, focus, now, cameraX, width) {
    if (lastFocus && now > lastFocus.now) {
      const seconds = (now - lastFocus.now) / 1000;
      focusSpeed = { x: (focus.x - lastFocus.x) / seconds, y: (focus.y - lastFocus.y) / seconds };
    }
    if (!lastFocus || now > lastFocus.now) lastFocus = { x: focus.x, y: focus.y, now };
    for (const prop of bucketProps().startled) {
      const reach = STARTLE[prop.type];
      const flight = flights.get(prop);
      if (flight) {
        if (prop.type === "crab" && flight.knocked === undefined && !ride.ragdoll) {
          const age = (now - flight.start) / 1000;
          if ([ride.rear, ride.front].some((wheel) => crabRunOver(age, wheel.x - flight.x, wheel.y + RADIUS - flight.y)))
            flight.knocked = age;
        }
        continue;
      }
      let x = prop.x,
        y = propAnchor(prop),
        from;
      if (prop.type === "bats") y += propWallFit(trail, prop)?.ceiling ?? 0;
      if (WATER_PROPS.has(prop.type)) {
        // A fish darts off from wherever it has swum to.
        ({ x, y, swim: from } = waterPropAt(trail, prop, propScene.time));
      }
      // A rabbit or a cat is off from wherever it has got to.
      if (prop.type === "rabbit") ({ x, y, from } = rabbitPropAt(trail, prop, propScene.time));
      // A pigeon flies up from where it has strutted to.
      if (prop.type === "pigeon") {
        from = pigeonIdle(propScene.time, birdPhase(prop.x)).dx * (prop.flip ? -1 : 1);
        x += from;
      }
      if (prop.type === "cat") ({ x, y, from } = catPropAt(trail, prop, propScene.time));
      // So does a crab, which digs in there.
      if (prop.type === "crab") ({ x, y, from } = crabPropAt(trail, prop, propScene.time));
      const closing = Math.min(CLOSING_MAX, Math.max(0, Math.sign(x - focus.x) * focusSpeed.x));
      if (Math.abs(focus.x - x) >= reach.x + closing * (reach.lead ?? 0) || Math.abs(focus.y - y) >= reach.y) continue;
      if (prop.type === "geese") {
        // They fly towards the rider, from just outside the view ahead, so
        // the whole V crosses the screen. The leader's beak reaches 24 ahead.
        const dir = x >= focus.x ? -1 : 1;
        const startX = dir < 0 ? cameraX + width + GEESE_ENTRY + 24 : cameraX - GEESE_ENTRY - 24;
        const flyY = y + propWallFit(trail, prop).centre;
        flights.set(prop, { step: ride.steps, start: now, dir, from: { x: startX - x, y: flyY - y }, x: startX, y: flyY });
      } else {
        const haste = prop.type === "flock" ? Math.min(1, closing / FLOCK_HASTE_SPEED) : 0;
        flights.set(prop, { step: ride.steps, start: now, dir: x >= focus.x ? 1 : -1, from, x, y, haste });
      }
    }
  }

  /**
   * Where a startled bird, flock or duck flying off, or a V of geese flying
   * over, is, or null for any other prop or one still perched. It flies on
   * along its path until it has left the view, and is `gone` from then on,
   * even if the view comes back to it. Geese set off just outside the view,
   * within their reach of it.
   */
  function flyingOff(prop) {
    if (!flights.size || reducedMotion) return null;
    const flight = flights.get(prop);
    if (!flight) return null;
    const path = FLIGHT_PATHS[prop.type];
    if (!path) return null;
    if (!flight.gone) {
      const age = (frameNow - flight.start) / 1000;
      const at = path(age, flight.dir, flight.haste);
      const reach = FLIGHT_REACH[prop.type](age);
      const x = flight.x + at.x, y = flight.y + at.y;
      if (inView(x, reach, y, reach)) return { x, y };
      flight.gone = true;
    }
    return { gone: true };
  }

  // Coda trots about and runs over to greet the rider. Purely visual, like the
  // startled animals; with reduced motion (time 0) he sits still.
  function walkCorgis(focus, dt) {
    for (const prop of bucketProps().corgis) {
      const y = propAnchor(prop);
      const state = corgiStep(corgis.get(prop) ?? corgiStart(prop.flip ? -1 : 1), {
        time: propScene.time,
        dt,
        riderDx: focus.x - prop.x,
        riderDy: focus.y - y,
        fit: propWallFit(trail, prop),
        phase: corgiPhase(prop.x),
      });
      corgis.set(prop, state);
      if (state.woofed && inView(prop.x + state.dx, 40, y, 50)) woofs++;
    }
  }

  /**
   * What pushes a beach ball, by name: the wheels, and the rider's head,
   * shoulders and hips where the ride feels them hit, or once thrown every
   * joint and the loose helmet. Each is round, `radius` across.
   */
  function ballPushers(ride) {
    const { rear, front, ragdoll } = ride;
    const body = ragdoll ? { ...ragdoll.points, ...(ragdoll.helmet && { helmet: ragdoll.helmet }) } : riderCollisionPoints(ride);
    const pushers = { rear: { x: rear.x, y: rear.y, radius: RADIUS }, front: { x: front.x, y: front.y, radius: RADIUS } };
    for (const [name, { x, y, radius }] of Object.entries(body)) pushers[name] = { x, y, radius };
    return pushers;
  }

  // Beach balls go wherever the wheels and the rider push them, for the rest
  // of the ride. The ball never pushes back. A rewind's earlier copy of the
  // ride pushes nothing: the balls roll on from where the run left them.
  function rollBalls(ride, rewinding, dt) {
    const props = bucketProps().balls;
    if (!props.length) return;
    // A long frame, such as coming back to the tab, is taken as a short one.
    // The balls roll with reduced motion too, as the rider sets them going:
    // getting one up to Sandcastle's flag is an achievement.
    const step = Math.min(dt, 0.05);
    const pushers = [];
    if (!rewinding) {
      const now = ballPushers(ride);
      for (const [name, { x, y, radius }] of Object.entries(now)) {
        const before = pushersBefore.get(name);
        pushers.push({ x, y, radius, vx: before && dt ? (x - before.x) / dt : 0, vy: before && dt ? (y - before.y) / dt : 0 });
      }
      pushersBefore = new Map(Object.entries(now));
    }
    const water = waterBodies(trail);
    for (const prop of props) {
      const state = balls.get(prop) ?? ballStart(prop.x, propAnchor(prop));
      const next = ballStep(state, {
        dt: step,
        pushers,
        contacts: (x, y, radius) => terrainCollisionsAt(trail, x, y, radius),
        submerged: (x, y, radius) => submergedFraction(water, x, y, radius),
      });
      balls.set(prop, next);
      if (state.resting && next !== state && !pushed.has(prop)) pushed.set(prop, ride.steps);
      if (next.knock && inView(next.x, BALL_RADIUS, next.y, BALL_RADIUS)) ballKnock = Math.max(ballKnock, next.knock);
    }
  }

  /** The hardest knock a beach ball in view has taken since last asked, in units per second, or 0. */
  function takeBallKnock() {
    const knock = ballKnock;
    ballKnock = 0;
    return knock;
  }

  // What the rider can interact with, by prop type (see interactions.js).
  const INTERACTIONS = {
    corgi: {
      // Coda, wherever he has trotted to. Told to sit again once his heart
      // has floated away, he is praised again.
      find(prop) {
        const state = corgis.get(prop);
        if (!state) return null;
        const anchor = propAnchor(prop);
        const ready = state.mode !== "sit" || propScene.time - state.sitAt > CORGI_HEART;
        return { x: prop.x + state.dx, y: anchor + corgiGround(propWallFit(trail, prop), state.dx), hint: 62, ready };
      },
      act(prop) {
        corgis.set(prop, corgiSit(corgis.get(prop), propScene.time));
        return { sound: "pant", announce: "Coda sits. Good dog." };
      },
    },
    stall: {
      // The honesty box, ready again once the last coin has dropped in.
      find(prop) {
        const anchor = propAnchor(prop);
        const paid = payments.get(prop);
        const ready = paid === undefined || !propScene.time || propScene.time - paid > STALL_COIN_DROP + 0.4;
        return { x: prop.x + STALL.slot.x, y: anchor, hint: -STALL.slot.y + 12, ready };
      },
      act(prop) {
        payments.set(prop, propScene.time);
        return { sound: "coin", announce: "A coin in the honesty box. Tak!" };
      },
    },
  };

  /**
   * The interaction nearest the rider and in reach, with its prop, or null.
   * Worked out once per frame and again after an interaction changes what is ready.
   */
  function nearestSpot() {
    if (!propScene) return null;
    if (spot !== undefined) return spot;
    const spots = [];
    for (const prop of bucketProps().interactive) {
      const found = INTERACTIONS[prop.type].find(prop);
      if (found) spots.push({ ...found, prop });
    }
    spot = nearestInteraction(spots, propScene.riderX, propScene.riderY);
    return spot;
  }

  /**
   * Uses the interaction nearest the rider, if one is in reach.
   * @returns {import("./interactions.js").InteractionResult | null}
   */
  function interact() {
    const found = nearestSpot();
    if (!found) return null;
    spot = undefined;
    return { type: found.prop.type, ...INTERACTIONS[found.prop.type].act(found.prop) };
  }

  /** How many times Coda has woofed in view since the last call. */
  function takeWoofs() {
    const count = woofs;
    woofs = 0;
    return count;
  }

  // After a crash, each circling vulture that can see the rider glides down
  // and lands beside them a moment later. Reduced motion leaves them circling.
  function watchCrash(ride, focus, now) {
    if (!ride.ragdoll || reducedMotion) {
      swoops.clear();
      crashedAt = null;
      return;
    }
    crashedAt ??= now;
    const groundAt = (x, above) => {
      const ground = terrainAt(trail, x, above);
      return ground.solid ? ground.y : null;
    };
    const time = propScene.time;
    const taken = { [-1]: 0, 1: 0 };
    for (const swoop of swoops.values()) taken[swoop.side]++;
    for (const prop of bucketProps().vultures) {
      const swoop = swoops.get(prop);
      if (swoop) {
        // Until it is nearly down, it steers for the rider as they slide.
        if ((now - swoop.start) / 1000 < swoop.duration * 0.7) {
          const perch = vulturePerch(focus.x, focus.y, swoop.side, swoop.slot, groundAt);
          if (perch) swoop.to = perch;
        }
        continue;
      }
      const phase = desertNoise(prop.x, 7);
      if (now - crashedAt < vultureNotice(phase) * 1000) continue;
      const anchor = propAnchor(prop);
      if (!Number.isFinite(anchor)) continue;
      const orbit = vultureOrbit(time, phase);
      const from = {
        x: prop.x + orbit.dx,
        y: anchor + (Number.isFinite(prop.y) ? 0 : -VULTURE_HEIGHT) + orbit.dy,
      };
      if (Math.hypot(focus.x - from.x, focus.y - from.y) > VULTURE_SIGHT) continue;
      if (terrainRaycastAt(trail, from.x, from.y, focus.x, focus.y)) continue;
      const side = from.x < focus.x ? -1 : 1;
      const slot = taken[side]++;
      const to = vulturePerch(focus.x, focus.y, side, slot, groundAt);
      if (!to) continue;
      swoops.set(prop, { from, to, side, slot, start: now, duration: swoopDuration(from, to) });
    }
  }

  // A halfway flag lights up once the rider rides past it, keeping the ride
  // time it was passed at for its timing board, and a mailbox's flag flips
  // up. Riding by on another level, with terrain in between, doesn't count.
  // Purely visual.
  function watchHalfway(ride, focus, now) {
    const from = passFrom;
    passFrom = ride.ragdoll ? null : { x: focus.x, y: focus.y };
    if (!ride.started || ride.ragdoll || from === null || from.x === focus.x) return;
    for (const prop of bucketProps().passable) {
      if (passes.has(prop)) continue;
      if ((from.x - prop.x) * (focus.x - prop.x) > 0) continue;
      const y = propAnchor(prop);
      // Where the rider was right at the flag, as a long frame can end well past it.
      const passY = from.y + (focus.y - from.y) * (prop.x - from.x) / (focus.x - from.x);
      if (!Number.isFinite(y) || Math.abs(passY - y) > HALFWAY_REACH) continue;
      if (terrainRaycastAt(trail, prop.x, passY, prop.x, y - HALFWAY_SIGHT)) continue;
      passes.set(prop, { step: ride.steps, split: ride.elapsed, start: now });
    }
  }

  function sceneFor(prop) {
    const corgi = corgis.get(prop);
    if (corgi) return { ...propScene, corgi };
    const paid = payments.get(prop);
    if (paid !== undefined) return { ...propScene, paid: { time: paid } };
    const knocked = coconuts.get(prop);
    if (knocked) return { ...propScene, coconuts: knocked };
    const shaken = showers.get(prop);
    if (shaken) return { ...propScene, showers: shaken };
    const pass = passes.get(prop);
    if (pass) return { ...propScene, passed: { split: pass.split, age: (frameNow - pass.start) / 1000 } };
    const flight = flights.get(prop);
    if (!flight) return propScene;
    const age = (frameNow - flight.start) / 1000;
    // With reduced motion a startled animal is simply gone (a frog leaves its empty pad behind).
    if (reducedMotion && prop.type === "frog") return { ...propScene, flight: { age: Infinity, dir: flight.dir } };
    if (reducedMotion || age > STARTLE[prop.type].flight) return null;
    return { ...propScene, flight: { age, dir: flight.dir, from: flight.from, knocked: flight.knocked, haste: flight.haste } };
  }

  return {
    reset, startRun, rewindTo, step, land, sceneFor, flyingOff,
    nearestSpot, interact, takeWoofs, takeBallKnock,
    canInteract: (type) => Boolean(INTERACTIONS[type]),
    passed: (prop) => passes.has(prop),
    ball: (prop) => balls.get(prop),
    beachBalls: () => [...balls.values()],
    swoop: (prop) => swoops.get(prop),
  };
}
