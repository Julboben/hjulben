// The game loop and state machine: loads trails, steps the ride at a fixed
// rate, turns ride events into sound, effects and UI, and saves results.
import { STEP, MAX_STEPS_PER_FRAME, ENGINE, clamp } from './config.js';
import { PLAYTEST_RIDE_GLOBAL, recordRoute } from './playtest-route.js';
import { trails, officialTrailEntries, bonusTrailEntries, customTrailEntries, readPlaytestTrail, reportEditorFeat, EDITOR_FEATS_KEY, PLAYTEST_EXIT_MESSAGE, devServerWritable } from './trails.js';
import { createAudio, skidAmount } from './audio.js';
import { createPhysicsDebugger } from './physics-debug.js';
import { createFpsMeter } from './fps-meter.js';
import { terrainAt, terrainCollisionsAt, terrainGeometry } from './terrain.js';
import { waterfallLevel, waterfalls } from './waterfall.js';
import { createRide, stepRide, bikeSpeed, interpolateRide, rideFocus, RIDE_VERSION } from './ride.js';
import { encodeInputs } from './replay-codec.js';
import { medalFor, normalizeTrail } from './trail-schema.js';
import { DISCORD_LINK_LENGTH, trailShareUrl } from './trail-link.js';
import { challengeUrl } from './challenge-link.js';
import { readBest, saveBest, readLeaderboard, recordLeaderboardRun, readGhost, saveGhost, saveProgress as persistProgress, savePreferences, clearSaveToken, renewSaveToken, pruneStaleTrailData, STORAGE_FAILED_EVENT } from './storage.js';
import { ballAtFlag, bikeBroken, createFeatTracker, finishAchievements, finishGains, interactAchievements, interactGains } from './achievements.js';
import { createLimWatcher, installConsoleCheats } from './easter-eggs.js';
import { submitOnlineRun, fetchRiderGhost, refreshOnlineBoard, cachedOnlineBoard, queuePendingRun, dropPendingRun, flushPendingRuns, useBoardViewer } from './online-leaderboard.js';
import { queueSaveSync, SIGNED_OUT_EVENT, SESSION_RENEWED_EVENT } from './account.js';
import { createInput, HOLD_ACTIONS, keyLabel, shortcutName } from './input.js';
import { createRewindRecorder } from './rewind.js';
import { createHaptics } from './haptics.js';
import { createCamera } from './camera.js';
import { createEffects } from './effects.js';
import { createFireworks } from './fireworks.js';
import { offerUpdate, putOffUpdate, reloadNow, setUpdatePrompt, updateForWorldBoard, updatePromptOpen } from './update-prompt.js';
import { createRenderer } from './render.js';
import { createDebugHud } from './debug-hud.js';
import { bikeExhaustPoint, drawnFrameAxles, riderPalette } from './bike-art.js';
import { isChristmas, isEaster } from './holidays.js';
import { RECORD_LOOK, legacyRider, lookItem, lookParts } from './cosmetics.js';
import { createOverlay } from './ui/overlay.js';
import { keyChoices, keyTextNodes, keyTextWords } from './ui/key-text.js';
import { setPadLayout } from './ui/pad-names.js';
import { createMenu, loadStoredState } from './ui/menu.js';
import { $, session, currentTrailEntry, trailKey, trailMarker, activeTrailIndex, isRankedSource, bonusUnlock, riderLook, wornLook, holdsRecordLook, progressOf, debugMode, ghostMode, reducedMotion } from './state.js';
import { isNight } from './time-of-day.js';
import { rideStar } from './shooting-star.js';
import { hasBrightSky } from './scene-palette.js';
import { ART_PIXEL } from './drawing-tools.js';
import { lavaLevel, lavaNearness } from './lava.js';
import { isLava, waterAt } from './water.js';
import { createGameDisplay } from './game-display.js';
import { createRideRewards } from './ride-rewards.js';
import { createReplay, startPlayback, createGhostRace } from './ride-playback.js';
import { createReplayRun } from './replay-run.js';
import { createReplayControls } from './ui/replay-controls.js';
import { createRideRecovery } from './ride-recovery.js';

/** @typedef {import('./ui/key-text.js').KeyPart} KeyPart */

const LANDING_SOUND_IMPACT = 45;
const HARD_LANDING_IMPACT = 170;
// The kick-start on opening a trail: the foot up onto the lever, the stamp
// that catches the engine halfway through, and the foot back to the peg.
const KICK_SECONDS = .9;
// The drawing's stamp bottoms out at this point too (riderAnkle in bike-art.js).
const KICK_CATCHES = KICK_SECONDS / 2;
// Seconds between the wisps of smoke an idling engine puffs, fewer than when
// the rider revs it, and the speed (world units/s) below which it idles.
const IDLE_SMOKE_INTERVAL = [.35, .45];
const REV_SMOKE_INTERVAL = [.18, .26];
const IDLE_SMOKE_SPEED = 40;
// Milliseconds of each frame a replay may spend reading its run ahead.
const REPLAY_READING = 4;
const nextSmokeDelay = ([min, max]) => min + Math.random() * (max - min);
// How far from the head's centre a head crash looks for the ground it hit.
const HEAD_GROUND_REACH = 12;
const CRASH_COLORS = { spike: '#d95832', head: '#ed8b54', fall: '#ed8b54', water: '#8fd6e8', lava: '#ed774e' };

/**
 * @param {{ shared?: { entry?: any, error?: Error } | null, challenge?: { trail: string, rider: string } | null }} [options]
 *   `shared`: the trail a share link opened (see trail-link.js), or why it couldn't;
 *   `challenge`: the rider and trail a challenge link dares the player to race
 *   (see challenge-link.js).
 */
export function startGame({ shared = null, challenge = null } = {}) {
  const game = $('game');
  const focusGame = () => game.focus({ preventScroll: true });
  const renderer = createRenderer(/** @type {HTMLCanvasElement} */ ($('canvas')));
  const camera = createCamera();
  const effects = createEffects();
  // Looked up when a rocket goes up, as the sounds are made further down.
  const fireworks = createFireworks(/** @type {HTMLCanvasElement} */ ($('record-fireworks')), { onLaunch: (x, flight) => sounds.fireworkLaunch(x, flight), onBurst: x => sounds.fireworkBurst(x) });
  // Results closed by the browser (a second Escape, a phone's back gesture)
  // go to the menu, where the ride can be picked up again.
  const overlay = createOverlay({
    onDismiss: () => { if (session.state === 'won' && !menu.isOpen()) showMainMenu(); },
    // A ride event can earn an achievement before its own sound plays (the
    // nisse, the finish); waiting a microtask lets that jingle start first,
    // so the card's sound can wait for it to ring out.
    onCard: card => queueMicrotask(() => card.opens === 'garage' ? sounds.gear() : sounds.achievement()),
  });
  // The rider's hand on the grip, ahead of the physics' smoothed throttle.
  let gasHeld = false;
  const sounds = createAudio(() => {
    if (session.state === 'paused') return { state: session.state };
    const ride = session.ride;
    const head = ride?.ragdoll?.points.head ?? ride?.previousRiderContacts?.head;
    return {
      state: session.state, rear: ride?.rear, front: ride?.front, facing: ride?.facing, engine: ride?.vehicle.engine, gas: gasHeld && session.state === 'running', started: ride?.started ?? false,
      ignition: kick === null ? 'on' : kick < KICK_CATCHES ? 'off' : 'kicked',
      brakePressure: ride?.brakePressure ?? 0, weather: session.trail?.weather, trail: session.trail,
      fallsLevel: head && ride.water.length ? waterfallLevel(waterfalls(terrainGeometry(ride.trail), ride.water).filter(fall => !isLava(fall.body)), head.x, head.y) : 0,
      lavaLevel: head && ride.water.some(isLava) ? lavaLevel(ride, head.x, head.y) : 0,
      underwater: Boolean(head && waterAt(ride.water, head.x, head.y)),
      // A replay sounds like the bike it was ridden on.
      bike: ride ? lookParts(shownLook()).bike : undefined,
    };
  });
  const input = createInput({
    element: game,
    buttons: [...document.querySelectorAll('[data-action]')],
    indicators: [...document.querySelectorAll('[data-shows]')],
    // A rewind counts too: a ride control pressed during it skips to the run
    // and is held as it starts.
    // So does the wait after going back, which a ride control ends. A replay
    // has its own rider, and the controls work it instead (see replayKey).
    isActive: () => !replay && (session.state === 'running' || session.state === 'rewinding' || (session.state === 'paused' && waitingHands !== null)) && !menu.isOpen(),
    onPress: handlePress,
    onDevice: () => syncDevice(),
  });
  const menu = createMenu({
    sounds, input,
    onStartTrail: index => startSelectedTrail(() => loadTrail(index)),
    onStartBonus: index => startSelectedTrail(() => loadBonusTrail(index), false),
    onStartCustom: index => startSelectedTrail(() => loadCustomTrail(index), false),
    onClose: closeMainMenu,
    // The ride the menu was opened from, for its backdrop.
    leftRide: () => ({ ...rideScene(), trails: renderer.trails }),
    // The back gesture mid-ride: the menu, which pauses the ride, as Escape does.
    onBack: () => { sounds.escape(); showMainMenu(); },
    riderOnScreen: () => renderer.riderOnScreen(),
    onWatchReplay: watchReplay,
    onPreferences: applyPreferences,
    onPetCoda: () => earn(interactAchievements('corgi'), interactGains('corgi')),
    // Editor achievements wait for a rider, so a new or newly picked one gets
    // them, and a rider just logged in sends the runs that waited for them.
    onRiderChange: () => { claimEditorFeats(); flushPendingRuns(tokenFor); }
  });
  // An online rider's boards come with their own row, when it is below the top.
  useBoardViewer(() => session.saveGame?.token ? { playerId: session.saveGame.playerId, token: session.saveGame.token } : null);

  // ?debug=1 turns on every debugging aid, on a developer's machine only (see
  // debugMode): the frame-rate meter, the readout of the ride, the physics
  // overlay and traces, and the console tools.
  const debugEnabled = debugMode();
  const viewport = /** @type {Element} */ (document.querySelector('.viewport'));
  const fpsMeter = debugEnabled ? createFpsMeter(viewport) : null;
  const debugHud = debugEnabled ? createDebugHud(viewport) : null;
  /** The latest step's dynamics, for the debug readout. */
  let lastDynamics = null;
  const physicsDebug = createPhysicsDebugger({
    enabled: debugEnabled,
    step: STEP,
    inspectPoint(point, round) {
      const ground = terrainAt(session.trail, point.x, point.y);
      return {
        groundY: round(ground.y),
        slope: round(ground.slope)
      };
    }
  });
  const debugHooks = debugEnabled ? {
    dynamics: values => { lastDynamics = values; physicsDebug.recordDynamics(values); },
    afterIntegration: () => physicsDebug.capture('afterIntegration', session.ride.rear, session.ride.front),
    iteration: value => physicsDebug.setIteration(value),
    constraint: correction => physicsDebug.recordConstraint(correction, session.ride.rear, session.ride.front),
    contact: value => physicsDebug.recordContact(value),
    contactsResolved: () => physicsDebug.recordContactsResolved(session.ride.rear, session.ride.front),
    traction: (wheelName, result, point) => physicsDebug.recordTraction(wheelName, result, point)
  } : undefined;

  if (debugEnabled) {
    // Reaching in from the console is an easter egg (see achievements.js).
    window.hjulbenGame = {
      get ride() { egg('debug-console'); return session.ride; },
      get ghost() { egg('debug-console'); return race.ghost; },
      get state() { return session.state; },
      // Copies the current attempt (trail, seed and every step's input) so it
      // can be replayed exactly outside the browser.
      dumpRun() {
        const ride = session.ride;
        const run = JSON.stringify({ physics: RIDE_VERSION, seed: ride?.seed, trail: session.trail, inputs: encodeInputs(recorded) });
        console.log('[Hjulben] Run JSON:\n' + run);
        navigator.clipboard?.writeText(run).then(() => console.log('[Hjulben] Copied the run.'), () => {});
        return run;
      },
      // The fireworks for a new world record over the results, which the dev
      // server's empty board never sets off.
      celebrate() { fireworks.play(); }
    };
    // In the editor's playtest, the same tools also answer from the editor
    // page's console, so there is no frame to pick.
    if (window.parent !== window) {
      try {
        Object.assign(window.parent, { hjulbenGame: window.hjulbenGame, hjulbenPhysicsDebug: globalThis.hjulbenPhysicsDebug });
      } catch {}
    }
  }

  let lastTime = 0, accumulator = 0, landingSoundCooldown = 0, splashSoundCooldown = 0, frameSoundCooldown = 0;
  // A paused scene is still, as is the scene behind the results once it has
  // settled, so it is only redrawn when something changes it.
  let redraw = true;
  /** Inputs of the current attempt, one per step, for saving a ghost. */
  let recorded = [], startStep = 0, flips = 0;
  /** @type {Set<import('./input.js').InputDevice>} */
  const rideDevices = new Set();
  /** Whether the current attempt's physics has come apart, for Here Be Kraken. */
  let broken = false;
  // Whether a beach ball has been brought to the flag this run (see king-of-the-castle).
  let ballAtFinish = false;
  // Whether this attempt has gone back and carried on (see startGoingBack): it can be
  // saved as a bot reference, but earns nothing and is no time of the rider's.
  let wentBack = false;
  /**
   * After going back, the ride controls that were already held: the ride
   * stands still until another is pressed. Null when it isn't waiting.
   * @type {Set<string> | null}
   */
  let waitingHands = null;
  // Attempts that got going since the trail was opened from the menu or Next
  // Trail, for achievements such as First Try.
  let attempts = 0, openingTrail = false;
  // Opening a trail, the rider kick-starts the engine: seconds into the kick,
  // or null once it has caught, on a retry, or when the rider sets off first.
  // It is drawing and sound only; the bike can be ridden from the first frame.
  let kick = null;
  let idleSmokeTimer = nextSmokeDelay(IDLE_SMOKE_INTERVAL);
  // How much of the attempt was simulated against the time that passed. A
  // device too slow for the fixed step drops time (see frame()), which plays
  // in slow motion: more time to react per simulated second, so such a run
  // is kept on the device but not posted to the world board.
  let simulatedTime = 0, passedTime = 0;
  const SLOW_MOTION_RATIO = .9;
  /** Time in the air and on one wheel during the current attempt, for achievements. */
  const feats = createFeatTracker(STEP);
  /**
   * A recorded run being played back instead of the player's input: its
   * trail, inputs and rider. Nothing a replay does is saved or earned.
   * @type {{ source: string, index: number, data: any, inputs: any[], step: number, look: any, name: string, run?: ReturnType<typeof createReplayRun> } | null}
   */
  let replay = null;
  /** The look of whoever is riding: a replay's rider, or the player. */
  const shownLook = () => replay?.look ?? wornLook(session.look);
  /** Where the bike's exhaust smokes: null on a bike without one, or with it under water. */
  const smokingExhaust = ride => {
    const exhaust = bikeExhaustPoint({ ...drawnFrameAxles(ride), facing: ride.facing, look: shownLook() });
    return exhaust && !waterAt(ride.water, exhaust.x, exhaust.y) ? exhaust : null;
  };
  /**
   * The ride as the renderer draws it: the rider, the ghost and their looks,
   * and the effects around them. Every moment of a replay is its own copy of
   * the ride, so the scene belongs to the replay.
   */
  const rideScene = () => ({ ride: session.ride, run: replay ?? session.ride, ghost: race.ghost?.ride ?? null, look: shownLook(), ghostLook: race.ghost?.look, effects });
  /** Where the ride is drawn, for the menu to fly from or to: the game's canvas, its last view and the scene's clock. */
  const rideView = () => ({ canvas: $('canvas'), view: renderer.lastView(), clock: renderer.clock });
  /** The last finished run, for Watch Replay on the results. */
  let lastRun = null;
  // Set when this run ended the career, until its results' Roll Credits button is used.
  let creditsAfterResults = false;
  const playtestData = readPlaytestTrail();
  const playtestTrail = playtestData ? normalizeTrail(playtestData) : null;
  const playtestRide = playtestTrail ? { points: [], seed: 0, startStep: 0, inputs: [] } : null;
  if (playtestRide) window[PLAYTEST_RIDE_GLOBAL] = playtestRide;
  /** Best playtest run; kept in memory so edited trails never reach saved ghosts or leaderboards. */
  let playtestBest = null;

  // --- Device features -----------------------------------------------------

  /**
   * The keys prompts name, for what the player is using (see input.device):
   * the gamepad's buttons, their own key bindings, or none on a touch screen.
   * `pause` lists every key that resumes, as Esc does too on a keyboard.
   * @returns {{ confirm: KeyPart | null, restart: KeyPart | null, pause: KeyPart[] }}
   */
  function promptKeys() {
    if (input.device === 'pad') return { confirm: { pad: 'A' }, restart: { pad: 'Y' }, pause: [{ pad: 'START' }] };
    if (input.device === 'touch') return { confirm: null, restart: null, pause: [] };
    const { bindings } = session.preferences;
    return {
      confirm: { key: 'Enter' },
      restart: bindings.restart.length ? { key: keyLabel(bindings.restart[0]) } : null,
      pause: [...bindings.pause.slice(0, 1).map(code => ({ key: keyLabel(code) })), { key: 'Esc' }],
    };
  }

  /** How to leave the pause screen. A tap anywhere on it works everywhere. */
  function pauseHint() {
    const { pause } = promptKeys();
    return pause.length ? ['Press ', ...keyChoices(pause), ' to resume'] : 'Tap to resume';
  }

  // The key cap over what the rider can interact with: the bound key, d-pad
  // down on a gamepad, or a tap on the trail on a touch screen.
  function syncInteractKey() {
    const code = session.preferences.bindings.interact?.[0];
    renderer.setInteractKey(input.device === 'pad' ? '↓' : input.device === 'touch' ? 'TAP' : code ? keyLabel(code) : '');
  }

  // Prompts on screen follow the device the player picks up, and a pad's own
  // button names: How to play, the pause hint, the results' badges, a toast
  // naming a key, and the interact key cap. A pad button also lets a phone or
  // handheld ride sideways.
  function syncDevice() {
    setPadLayout(input.padLayout);
    if (input.device === 'pad') turnUpright.setController(true);
    menu.syncHowTo();
    if (session.state === 'paused') overlay.setPauseHint(pauseHint());
    overlay.setResultKeys(promptKeys());
    overlay.refreshToast();
    syncInteractKey();
  }

  // The on-screen buttons tell assistive technology their keys, which follow the bindings.
  function syncButtonShortcuts() {
    for (const button of document.querySelectorAll('#control-area [data-action], #control-area [data-shows]')) {
      const { action, shows } = /** @type {HTMLElement} */ (button).dataset;
      const codes = session.preferences.bindings[action || shows || ''] ?? [];
      if (codes.length) button.setAttribute('aria-keyshortcuts', codes.map(shortcutName).join(' '));
      else button.removeAttribute('aria-keyshortcuts');
    }
  }

  // Phone vibration and gamepad rumble. Watching a replay is not riding, so it stays still.
  const haptics = createHaptics({
    enabled: () => !replay && session.preferences.haptics === 'on',
    gamepad: () => input.activeGamepad(),
  });

  // --- Preferences and progress --------------------------------------------

  function applyPreferences() {
    const { preferences } = session;
    session.look = riderLook();
    syncControlArea();
    sounds.setVolume(preferences.volume / 100);
    sounds.setMusic(preferences.music === 'on');
    syncSound();
    input.setBindings(preferences.bindings);
    syncInteractKey();
    syncButtonShortcuts();
    if (ghostMode() === 'off' && race.ghost?.kind !== 'rival') { race.clearGhost(); overlay.setGhost(null); }
    syncHeadlight();
  }

  /** Shows the bike's controls under the trail, unless they are hidden in the settings or a replay's take their place. */
  function syncControlArea() {
    $('control-area').hidden = Boolean(replay) || session.preferences.controls === 'hide';
    game.toggleAttribute('data-replay', Boolean(replay));
  }

  function syncHeadlight() {
    const on = session.preferences.headlight !== 'off';
    redraw = true;
    renderer.setHeadlights(on);
    $('headlight').setAttribute('aria-pressed', String(on));
  }

  /** Uses whatever the rider is close enough to interact with (see interactions.js). */
  function interact() {
    const result = renderer.interact();
    if (!result) return;
    if (result.sound) sounds[result.sound]?.();
    if (result.announce) overlay.announce(result.announce);
    if (result.type) earn(interactAchievements(result.type), interactGains(result.type));
  }

  const { egg, claimEditorFeats, trackAchievements, earn, nisseFound, findNisse } = createRideRewards({
    menu, overlay, playtestTrail,
    canEarn: () => session.activeTrail.source !== 'playtest' && !replay && !wentBack,
  });

  /**
   * What a run that just reached the finish did (see FinishedRun in
   * achievements.js), given the best time on the trail before it and the
   * world-best time.
   */
  function finishedRun(ride, previousBest, worldBest) {
    const { medals, weather, timeOfDay } = session.trail;
    return {
      flips, time: ride.elapsed, medal: medalFor(medals, ride.elapsed), gold: medals?.gold ?? null,
      helmet: lookParts(session.look).helmet, bike: session.look.bike,
      night: isNight(timeOfDay), rain: (weather?.rain ?? 0) > 0, snow: (weather?.snow ?? 0) > 0,
      attempts, previousBest, worldBest, custom: session.activeTrail.source === 'custom',
      shared: session.activeTrail.source === 'custom' && currentTrailEntry()?.shared === true,
      christmas: isChristmas(), easter: isEaster()
    };
  }

  function syncSound() {
    const on = session.preferences.sound === 'on';
    sounds.setEnabled(on);
    $('sound-control').setAttribute('aria-pressed', String(on));
  }

  function toggleSound() {
    session.preferences.sound = session.preferences.sound === 'on' ? 'off' : 'on';
    savePreferences(session.preferences);
    syncSound();
  }

  function toggleHeadlight() {
    const on = session.preferences.headlight === 'off';
    session.preferences.headlight = on ? 'on' : 'off';
    savePreferences(session.preferences);
    syncHeadlight();
    sounds.headlight(on);
  }

  function saveProgress() {
    const { saveGame } = session;
    if (!saveGame || session.activeTrail.source !== 'official') return;
    // The open trails, and the next one Continue leads to, are worked out
    // from the finished ones (unlockedOf in state.js); the place and the
    // trail last opened are still saved for clients from before that.
    saveGame.trail = session.activeTrail.index;
    saveGame.unlocked = session.unlockedTrail;
    session.saveSlots[session.activeSaveSlot] = saveGame;
    persistProgress(session.activeSaveSlot, session.activeTrail.index, session.unlockedTrail, trails.length);
    queueSaveSync(saveGame);
  }

  // --- Trails ----------------------------------------------------------------

  const race = createGhostRace({
    menu, overlay, startFresh, riddenSteps: () => recorded.length - startStep,
    startChallenge: (official, index) => startSelectedTrail(() => (official ? loadTrail(index) : loadBonusTrail(index)), official),
  });
  const { ghostLabel, ghostRiding, raceRival, openChallenge } = race;

  function initializeTrail(source, index) {
    session.activeTrail = { source, index };
    const trail = source === 'playtest' ? playtestTrail : currentTrailEntry().trail;
    const marker = source === 'playtest' ? 'TEST' : trailMarker(activeTrailIndex());
    kick = openingTrail && !replay ? 0 : null;
    idleSmokeTimer = nextSmokeDelay(IDLE_SMOKE_INTERVAL);
    if (openingTrail) attempts = 0;
    openingTrail = false;
    feats.reset();
    session.trail = trail;
    const seed = replay ? replay.data.seed : (Math.random() * 2 ** 31) >>> 0;
    const ride = createRide(trail, { seed, helmet: lookParts(shownLook()).helmet });
    // Once found, the nisse is gone from the trail for this rider, on every
    // ride after. Replays still show the run as it was ridden.
    if (!replay && nisseFound()) ride.nisse = null;
    session.ride = ride;
    if (replay) rewindable.clear();
    else rewindable.start(ride, seed);
    recorded = []; startStep = 0; flips = 0; broken = false; ballAtFinish = false; wentBack = false; waitingHands = null; simulatedTime = 0; passedTime = 0;
    rideDevices.clear();
    accumulator = 0; landingSoundCooldown = 0; splashSoundCooldown = 0; frameSoundCooldown = 0;
    effects.reset(trail);
    renderer.reset(trail, ride.facing, { star: rideStar(trail, seed) });
    camera.reset();
    if (replay) race.clearGhost();
    else race.loadGhost(trail, playtestBest);
    // The world board's best time, ready for Ghostbuster when the run finishes.
    if (isRankedSource(session.activeTrail.source)) refreshOnlineBoard(trailKey(currentTrailEntry()));
    // Keys and buttons still held carry over, so gas held through a restart
    // sets off at once, and restart held keeps the bike on the line.
    input.paint();
    overlay.setDirection(ride.facing);
    overlay.setTrail(trail.name, marker, ride.apples.length, trail.medals);
    overlay.setReplay(replay?.name ?? null);
    overlay.setGhost(ghostLabel());
    overlay.setTimer(0);
  }

  function loadTrail(index) {
    index = clamp(index, 0, session.unlockedTrail);
    initializeTrail('official', index);
    saveProgress();
  }

  function loadBonusTrail(index) {
    const entry = bonusTrailEntries[index];
    // A locked bonus trail stays shut, even if the menu was bypassed.
    if (!entry || !bonusUnlock(entry).open) return;
    initializeTrail('bonus', index);
  }

  function loadCustomTrail(index) {
    const entry = customTrailEntries[index];
    if (!entry) return;
    initializeTrail('custom', index);
  }

  // --- Replays --------------------------------------------------------------

  /**
   * Plays back a recorded run (inputs, seed and lead-in, as saved for a ghost)
   * on one of the trails. `entry` is the trail's catalog entry; without one,
   * the trail being ridden now.
   */
  function watchReplay(options) {
    const run = createReplay(options);
    if (!run) return;
    replay = run;
    menu.close();
    setMenuOpen(false);
    session.rideSaveId = session.saveGame?.createdAt ?? null;
    session.gameLoopStarted = true;
    initializeTrail(replay.source, replay.index);
    const { seed, helmet, apples } = session.ride;
    replay.step = startPlayback(session.ride, replay);
    replay.run = createReplayRun(createRide(session.trail, { seed, helmet }), replay.inputs, replay.step, effects.soakRider);
    replayControls.open(replay.run, { time: replay.data.time, apples: apples.length });
    syncControlArea();
    setState('running');
    focusGame();
  }

  const replayControls = createReplayControls({
    seek: seekReplay, pause: pauseGame, play: resumeGame, ride: startFresh, focusGame,
    playing: () => session.state === 'running',
  });

  /** Shows the replay as it was after `step` steps, to play on from there. */
  function seekReplay(step) {
    replay.step = replay.run.clamp(step);
    // Paused, the moment is drawn once, so the turn, the hair and the tyres
    // can't ease into place over the next frames.
    const ride = replay.run.at(replay.step, (passing, dt) => {
      renderer.follow(passing, shownLook(), dt);
      effects.follow(passing, dt);
    });
    session.ride = ride;
    accumulator = 0;
    effects.rewindTo(ride.steps);
    Object.assign(effects.riderWet, replay.run.wetnessAt(replay.step));
    renderer.rewindTo(ride.steps);
    camera.snap = true;
    overlay.clearToast();
    overlay.setDirection(ride.facing);
    overlay.setApples(ride.collected, ride.apples.length);
    // Back from the finish, it waits to be played.
    if (session.state === 'won') { setState('paused'); focusGame(); }
    redraw = true;
  }

  /** Reads on and shows where the replay has got to, and what its rider holds. */
  function showReplay() {
    replay.run.readAhead(REPLAY_READING);
    replayControls.update(replay.step, session.ride.elapsed, replay.run.heldAt(replay.step));
  }

  /** Works the replay with the keys bound to the ride. @returns {boolean} whether the key was for it */
  function replayKey(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return false;
    // The replay's own buttons and timeline keep the keys that work them.
    const { target } = event;
    if (target === $('replay-timeline') ? /^(Arrow|Home|End|Page)/.test(event.code)
      : target instanceof HTMLButtonElement && ['Enter', 'Space'].includes(event.code)) return true;
    if (!replayControls.press(input.actionOf(event.code), { repeat: event.repeat, shift: event.shiftKey })) return false;
    event.preventDefault();
    return true;
  }

  function endReplay() {
    replay = null;
    overlay.setReplay(null);
    replayControls.close();
    syncControlArea();
  }

  function finishReplay() {
    setState('won');
    $('crash-retry').hidden = false;
    // Focused, so Enter rides the trail, as it continues from the results.
    $('crash-retry').focus({ preventScroll: true });
    overlay.toast(() => {
      const { restart } = promptKeys();
      return restart ? ['Replay finished · Press ', restart, ' to ride this trail'] : 'Replay finished';
    }, Infinity);
    const { restart } = promptKeys();
    overlay.announce('Replay finished. ' + (restart ? 'Press ' + keyTextWords([restart]) + ' or select' : 'Select') + ' Ride This Trail to ride it yourself.');
  }

  /**
   * Leaves a replay for a ride of your own on its trail, at once: the replay
   * is no run of the rider's to rewind. It counts as more attempts on the
   * trail, not a fresh opening, so watching a replay doesn't hand out First Try.
   */
  function rideAfterReplay() {
    const { source, index } = replay;
    endReplay();
    // An official trail still needs a rider who has got that far.
    if (source === 'official' && (!session.saveGame || index > session.unlockedTrail)) {
      showMainMenu();
      overlay.toast(session.saveGame ? 'That trail is still locked · Finish the ones before it first' : 'Pick a rider to ride the trails', 5000);
      return;
    }
    restartRide();
  }

  function loadPlaytestTrail() {
    initializeTrail('playtest', 0);
  }

  function exitPlaytest() {
    input.clear();
    pauseGame();
    if (window.parent !== window) window.parent.postMessage({ type: PLAYTEST_EXIT_MESSAGE }, window.location.origin);
    else window.location.href = './editor.html';
  }

  // --- State machine ---------------------------------------------------------

  function setState(next) {
    session.state = next;
    redraw = true;
    if (next === 'running') waitingHands = null;
    // Held controls stay held through a restart, a crash and the menu; only
    // losing focus lets go of them, so a key released while the page wasn't
    // listening can't stay stuck.
    input.paint();
    if (next !== 'won') { overlay.hide(); fireworks.stop(); }
    $('crash-retry').hidden = next !== 'ragdoll';
    $('crash-retry').textContent = replay ? 'Ride This Trail' : 'Retry';
    // A paused replay stays in full view, with its own button to play on.
    overlay.showPause(next === 'paused' && !replay, pauseHint());
    holdWakeLock(next === 'running' || next === 'ragdoll');
  }

  function startFresh() {
    // Retry means riding: during or after a replay it starts the rider's own run.
    if (replay) { rideAfterReplay(); return; }
    stopGoingBack();
    recovery.retry();
  }

  /** Starts the run again from the start line, after its rewind if it had one. */
  function restartRide() {
    recovery.reset();
    if (session.activeTrail.source === 'playtest') loadPlaytestTrail();
    else if (session.activeTrail.source === 'bonus') loadBonusTrail(session.activeTrail.index);
    else if (session.activeTrail.source === 'custom') loadCustomTrail(session.activeTrail.index);
    else loadTrail(session.activeTrail.index);
    setState('running'); focusGame();
  }

  function pauseGame() {
    stopGoingBack();
    // A rewind under way skips to the new run, which waits paused, so losing
    // the focus never lets a run start while the player is away.
    if (session.state === 'rewinding') restartRide();
    if (session.state === 'running') { setState('paused'); haptics.stop(); }
  }
  function resumeGame() {
    if (session.state !== 'paused') return;
    // Going back left its hint up.
    if (waitingHands) overlay.clearToast();
    setState('running'); focusGame();
  }
  function togglePause() { session.state === 'paused' ? resumeGame() : pauseGame(); }

  function flipDirection() {
    const ride = session.ride;
    const airborne = !ride.rear.grounded && !ride.front.grounded;
    ride.facing *= -1;
    overlay.setDirection(ride.facing);
    sounds.flip(airborne);
  }

  function showMainMenu() {
    if (session.activeTrail.source === 'playtest') { exitPlaytest(); return; }
    stopGoingBack();
    // The menu opens over the new run, not the old one going back.
    if (recovery.rewinding) restartRide();
    if (session.state !== 'menu') session.stateBeforeMenu = session.state;
    session.state = 'menu';
    // Keys still held carry on when the ride does, so gas held through the
    // menu keeps the bike going; the on-screen controls hide with the ride.
    input.clearTouches();
    haptics.stop();
    overlay.hide();
    fireworks.stop();
    $('crash-retry').hidden = true;
    holdWakeLock(false);
    setMenuOpen(true);
    // Over a ride, the backdrop flies out of it behind the menu.
    menu.open(session.ride ? rideView() : null);
    offerUpdate();
    // A good moment to send runs that couldn't be posted when they were ridden.
    flushPendingRuns(tokenFor).then(sent => { if (sent) overlay.toast(sent === 1 ? 'Posted a waiting run to the world board' : `Posted ${sent} waiting runs to the world board`, 4000); });
  }

  /** The session token of a rider on this device, for posting their runs. */
  function tokenFor(playerId) {
    return session.saveSlots.find(save => save?.playerId === playerId)?.token ?? null;
  }

  function setMenuOpen(open) {
    game.classList.toggle('menu-open', open);
    if (open) delete game.dataset.arrived;
  }

  // While the menu flies into a ride, which nothing may interrupt.
  let flying = false;

  function closeMainMenu() {
    if (!menu.rideBehind() || flying) return;
    // The backdrop shows the ride as it was left, or its trail, so it is flown back into.
    if (menu.showsTrail(session.trail)) flyIn(returnToRide);
    else returnToRide();
  }

  function returnToRide() {
    menu.close();
    setMenuOpen(false);
    focusGame();
    const previous = session.stateBeforeMenu;
    if (previous === 'ragdoll') setState('ragdoll');
    else if (previous === 'won') {
      // Reopen the results as they were; finishing again would save the run twice.
      setState('won');
      if (!replay) overlay.reopen();
    } else {
      // A ride not yet set off on has nothing to hold, so it carries on unpaused.
      setState(previous === 'paused' && session.ride.started ? 'paused' : 'running');
    }
  }

  function startSelectedTrail(load, requiresSave = true) {
    if (requiresSave && !session.saveGame) return;
    endReplay();
    menu.markRideStarted();
    openingTrail = true;
    load();
    // The trail the menu's backdrop shows is flown into.
    if (menu.showsTrail(session.trail)) flyIn(enterRide);
    else enterRide();
  }

  /**
   * Flies from the menu's backdrop, which shows the trail, into the ride,
   * then `land`s in it. The ride is drawn first, behind the menu, which sets
   * the camera's view to land on and readies the trail.
   */
  function flyIn(land) {
    // The menu, which goes inert, gives the focus back first: focus lost from
    // the game would let go of keys still held.
    focusGame();
    flying = true;
    drawRide(0);
    menu.flyInto(rideView()).then(clocks => {
      flying = false;
      // The ride's clouds, animals and rain carry on from the backdrop's, and
      // it is drawn again with them, so nothing jumps as the menu goes.
      renderer.clock = clocks.scene;
      effects.carryWeather(clocks.weather);
      drawRide(0);
      game.dataset.arrived = '';
      land();
    });
  }

  function enterRide() {
    menu.close();
    setMenuOpen(false);
    setState('running');
    focusGame();
    session.gameLoopStarted = true;
  }

  function handlePress(action, source = null) {
    if (flying) return;
    // A new release waits for its reload; a pad confirms it, or puts it off when it may be.
    if (updatePromptOpen()) {
      if (action === 'confirm') reloadNow();
      else if (action === 'cancel') putOffUpdate();
      return;
    }
    if (menu.isOpen()) {
      if (action === 'menu' || action === 'pause') closeMainMenu();
      else menu.handlePad(action);
      return;
    }
    const { state } = session;
    // The d-pad's lights and interact would come along with its speeds.
    if (replay && source === 'pad' && (action === 'lights' || action === 'interact')) return;
    if (replay && replayControls.press(action)) return;
    if (action === 'restart') startFresh();
    else if (action === 'tab-prev') startGoingBack();
    else if (action === 'pause') { if (state === 'running' || state === 'paused') togglePause(); }
    else if (action === 'menu') { sounds.menuBack(); showMainMenu(); }
    else if (action === 'flip' && state === 'running') {
      if (source) rideDevices.add(source);
      flipDirection();
    }
    // The rider is off the bike after a crash, so the lamp and interacting only work mid-ride.
    else if (action === 'lights') { if (state === 'running') toggleHeadlight(); }
    else if (action === 'fullscreen') toggleFullscreen();
    else if (action === 'interact') { if (state === 'running') interact(); }
    else if (action === 'confirm' || action === 'cancel') {
      if (state === 'paused') resumeGame();
      else if (state === 'won' && action === 'confirm') $('primary').click();
      else if (state === 'ragdoll' && action === 'confirm') startFresh();
    }
  }

  // --- Simulation ------------------------------------------------------------

  // The replay bot's reference runs live in the repo (tests/replays/human), so
  // only the dev server can save them. It works out which official trail the
  // run finishes, which also covers playtests.
  function showSaveReference() {
    const button = $('save-reference');
    // Run from the local dev server, finished runs can be saved for the replay bot.
    button.hidden = !devServerWritable || !lastRun ||!['official', 'playtest'].includes(session.activeTrail.source);
    button.disabled = false;
  }

  async function saveReferenceRun() {
    const button = $('save-reference');
    if (session.state !== 'won' || !lastRun || button.disabled) return;
    button.disabled = true;
    try {
      const response = await fetch(new URL('../api/reference-runs', import.meta.url), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lastRun)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `The dev server answered ${response.status}.`);
      overlay.toast(`Bot reference saved for ${result.name}${result.replaced ? ' · replaced the old one' : ''}`, 4000);
    } catch (error) {
      button.disabled = false;
      overlay.toast(error instanceof Error ? error.message : String(error), 5000);
    }
  }

  /** A run that went back and carried on: it can be a bot reference, and nothing else. */
  function finishPatchedRun(ride) {
    const time = ride.elapsed;
    const { medals, author } = session.trail;
    lastRun = { time, startStep, seed: ride.seed, inputs: encodeInputs(recorded), physics: RIDE_VERSION, look: session.look };
    overlay.showResults({
      official: false, time, previousBest: null, standing: null, medals, medal: medalFor(medals, time),
      apples: ride.apples.length, author, primaryLabel: 'Play Again', keys: promptKeys()
    });
    showSaveReference();
    $('overlay-badge').textContent = 'REFERENCE RUN';
    $('overlay-description').textContent = 'You went back during this run, so its time doesn’t count. It can be saved as a bot reference.';
    $('overlay-description').hidden = false;
    setState('won');
  }

  function finishPlaytestRun(ride) {
    const time = ride.elapsed;
    const previousBest = playtestBest?.time ?? null;
    lastRun = { time, startStep, seed: ride.seed, inputs: encodeInputs(recorded), physics: RIDE_VERSION, look: session.look };
    if (previousBest === null || time < previousBest) {
      playtestBest = { ...lastRun, splits: ride.splits.slice() };
    }
    const medals = session.trail.medals;
    overlay.showResults({
      official: false, time, previousBest, standing: null, medals, medal: medalFor(medals, time),
      apples: ride.apples.length, author: session.trail.author,
      primaryLabel: 'Play Again',
      keys: promptKeys()
    });
    // Test Pilot: given to the rider back in the game, as playtests don't count as riding.
    if (!replay) reportEditorFeat('playtest');
    showSaveReference();
    $('overlay-badge').textContent = 'PLAYTEST COMPLETED';
    $('overlay-description').replaceChildren(...keyTextNodes(['Playtest runs are not saved. Press ', { key: 'Esc' }, ' to return to the editor.']));
    $('overlay-description').hidden = false;
    setState('won');
  }

  /** The game's own address, which links to it start from. */
  const gameUrl = () => new URL('./', window.location.href).href;

  /**
   * The link sent with a shared run: the game, or for a custom trail the
   * trail's own share link, which opens it, when it fits in a chat message.
   * Once an official or bonus run is on the world board, the overlay sends a
   * challenge link instead (see `challenge` on its results).
   */
  async function runLink() {
    const game = gameUrl();
    if (session.activeTrail.source !== 'custom') return game;
    const link = await trailShareUrl(session.trail, game).catch(() => null);
    return link && link.length <= DISCORD_LINK_LENGTH ? link : game;
  }

  function finishRun(ride) {
    race.setChase(null);
    if (wentBack) { finishPatchedRun(ride); return; }
    if (session.activeTrail.source === 'playtest') { finishPlaytestRun(ride); return; }
    const entry = currentTrailEntry();
    const key = trailKey(entry);
    const time = ride.elapsed;
    const official = session.activeTrail.source === 'official';
    // Official and bonus times are save bests and go online; only official ones progress the career.
    const ranked = isRankedSource(session.activeTrail.source);
    const { saveGame } = session;
    // Taken before this run counts, so career achievements it completes are announced.
    const before = progressOf(saveGame);
    const worldBest = ranked ? cachedOnlineBoard(key)?.[0]?.time ?? null : null;
    const previousBest = official
      ? (saveGame ? readBest(session.activeSaveSlot, key, trails.length) : null)
      : ranked && saveGame
        ? readBest(session.activeSaveSlot, key, trails.length)
        // An open bonus trail can be ridden without a save, like a custom one.
        : readLeaderboard(key)[0]?.time ?? null;
    const device = rideDevices.size === 1 ? rideDevices.values().next().value : undefined;
    const localStanding = recordLeaderboardRun(key, {
      time, device, look: session.look, rider: legacyRider(session.look), name: saveGame?.name,
      slot: saveGame ? session.activeSaveSlot : null, saveId: saveGame?.createdAt
    });
    if (official) {
      session.unlockedTrail = Math.max(session.unlockedTrail, Math.min(session.activeTrail.index + 1, trails.length - 1));
      saveProgress();
    }
    if (ranked) {
      if (saveGame && (previousBest === null || time < previousBest)) {
        saveBest(session.activeSaveSlot, key, time, trails.length);
        saveGame.bestTimes[key] = time;
        queueSaveSync(saveGame);
      }
    }
    const storedGhost = readGhost(key);
    const run = { inputs: encodeInputs(recorded), seed: ride.seed, physics: RIDE_VERSION, device };
    // A device too slow for the fixed step drops time (see frame()), which
    // plays in slow motion: more time to react per simulated second. Such a
    // run counts here, but is never posted to the world board, now or later.
    const slowMotion = passedTime > 0 && simulatedTime / passedTime < SLOW_MOTION_RATIO;
    lastRun = { ...run, time, startStep, look: session.look };
    if (!storedGhost || storedGhost.physics !== RIDE_VERSION || time < storedGhost.time) {
      saveGhost(key, { ...lastRun, splits: ride.splits.slice(), ...(slowMotion ? { slow: true } : {}) });
    }
    const finished = finishedRun(ride, previousBest, worldBest);
    const { ghost } = race;
    const racedGhost = ghost?.kind ?? null;
    // A rider's ghost raced, for the share card; the player's own isn't news.
    const raced = ghost && ghost.kind !== 'own' ? { name: ghost.data.name ?? null, time: ghost.data.time, run: ghost.data, look: ghost.look } : null;
    earn(finishAchievements(finished), finishGains(finished), before);
    const medals = session.trail.medals;
    const last = session.activeTrail.index === trails.length - 1;
    // Beating the last official trail for the first time ends the career: the
    // results' main button rolls the credits.
    creditsAfterResults = official && last && Boolean(saveGame) && previousBest === null;
    // Only a run the player actually rode, at full speed, is sent to the
    // world board. Offline saves stay local-only. The server replays the
    // inputs to time the run. The run is kept as waiting before it is sent,
    // so closing the tab mid-upload, or a refused session, doesn't lose it;
    // the server's answer settles it.
    const eligible = ranked && session.state === 'running' && Boolean(saveGame?.token) && !slowMotion;
    const queued = eligible ? queuePendingRun(key, { look: session.look, playerId: saveGame.playerId, run, time }) : null;
    // Taking the record that changes the holder's look is told on the results,
    // and gear a title won with the run (see TITLES in unlocks.js) gets its card.
    const heldRecordLook = holdsRecordLook(saveGame);
    const titlesBefore = progressOf(saveGame);
    const submission = eligible
      ? submitOnlineRun(key, { look: session.look, token: saveGame.token, playerId: saveGame.playerId, run })
      : null;
    if (ranked && saveGame?.token && slowMotion) {
      overlay.toast('Not posted to the world board: the game ran in slow motion · Try Performance mode in Settings', 6000);
    }
    overlay.showResults({
      official, bonus: session.activeTrail.source === 'bonus', time, previousBest, standing: localStanding, rider: saveGame?.name, worldPending: !!submission,
      medals, medal: medalFor(medals, time),
      apples: ride.apples.length, author: session.trail.author,
      primaryLabel: official && !last ? 'Next Trail' : creditsAfterResults ? 'Roll Credits' : 'Play Again',
      keys: promptKeys(),
      share: {
        trail: session.trail, url: runLink(), raced, run: lastRun,
        // The world riders a run passed or leads are fetched for the card's picture.
        riderRun: ranked ? (name, time) => fetchRiderGhost(key, name, time) : null,
        challenge: ranked && saveGame?.token && saveGame.name ? challengeUrl(gameUrl(), entry.id, saveGame.name) : null
      }
    });
    showSaveReference();
    if (submission) {
      const shown = overlay.currentResults();
      submission.then(result => {
        // Settled, one way or the other; a signed-out rider's run waits for their login.
        const settled = result && ('rank' in result || 'rejected' in result);
        if (settled && queued?.at) dropPendingRun(key, saveGame.playerId, queued.at);
        if (result && 'signedOut' in result) {
          signOut(saveGame.playerId);
        } else if (result && 'rejected' in result) {
          // The server replayed the inputs and they didn't finish: that's the egg.
          if (result.reason === 'run does not finish') egg('rejected-run');
          else if (result.reason === 'bad inputs') overlay.toast('Too long for the world board · Runs over ten minutes stay on this device', 6000);
          // Its game version or its trail is older than the board's.
          else if (/^(outdated|unknown trail)/.test(result.reason)) updateForWorldBoard(() => session.state === 'won' && overlay.currentResults() === shown);
          else overlay.toast('The world board didn’t take the run', 6000);
        } else if (result && 'failed' in result) {
          // Offline or a server hiccup: the waiting run goes when the server can be reached.
          overlay.toast(queued ? 'Couldn’t reach the world board · Run saved to post later'
            : 'Couldn’t reach the world board, and browser storage is too full to keep the run', 6000);
        }
        const standing = result && 'rank' in result ? result : null;
        // The rider just ahead can be raced, unless this run already raced the
        // world's best, which is ahead of them, or raced that very rider.
        const ahead = standing?.ahead;
        const raceable = ahead?.replay && racedGhost !== 'world' && !(racedGhost === 'rival' && race.rivalName === ahead.name);
        // Riders who have already moved on still hear how the run placed.
        // Results behind the dashboard come back with Continue, Race button and all.
        if (shown === overlay.currentResults()) race.setChase(raceable ? { key, name: ahead.name, time: ahead.time } : null);
        const onResults = overlay.showWorldStanding(shown, standing, raceable ? ahead.name : null);
        if (!onResults && standing) {
          overlay.toast(`WORLD RANK #${standing.rank} OF ${standing.total}`, 4000);
        }
        // A new world record gets a show, but only over its own results,
        // not over the next ride.
        if (onResults && standing?.rank === 1 && standing.improved) fireworks.play();
        if (!heldRecordLook && holdsRecordLook(saveGame)) {
          const curls = lookItem(RECORD_LOOK.slot, RECORD_LOOK.id).name;
          overlay.toast(riderLook(saveGame)[RECORD_LOOK.slot] === RECORD_LOOK.id
            ? `Your ${curls} curls shine with hairspray while the record is yours`
            : `Wear the ${curls} curls while the record is yours, and they shine with hairspray`, 6000);
        }
        // Only titles can have changed since the finish, which announced the
        // rest, and only for the rider who sent the run: they may have ridden
        // again or switched saves while it was on its way.
        const now = session.saveGame?.playerId === saveGame.playerId ? progressOf(session.saveGame) : null;
        if (now) earn([], {}, { ...now, holds: titlesBefore.holds });
      });
    }
    setState('won');
    haptics.play(medalFor(medals, time) === 'gold' ? 'gold' : 'cheer');
  }

  /** What the fireworks for a new world record are staged in: the scene at rest behind the results. */
  function fireworksStage() {
    const { parentElement: dialog } = $('record-fireworks'), { x, y, worldToDevice } = renderer.riderOnScreen();
    return {
      scene: /** @type {HTMLCanvasElement} */ ($('canvas')), card: dialog.querySelector('.modal'),
      pills: document.querySelectorAll('.hud-pill'), notices: [$('achievement-popover')],
      rider: { x, y }, pixel: worldToDevice * ART_PIXEL, bright: hasBrightSky(session.trail),
      outline: (/** @type {boolean} */ cave) => {
        // The outline is drawn over the scene, which this frame then draws again.
        redraw = true;
        return renderer.outline(rideFrame(), cave);
      }
    };
  }

  function wreckNearness(ride, event) {
    const { head } = ride.ragdoll.points;
    return clamp(1 - Math.hypot(event.x - head.x, event.y - head.y) / 1000, 0, 1);
  }

  function handleEvent(ride, event) {
    // How long the rider waited at the start, for Patience.
    if (!replay) trackAchievements(event.type === 'start' ? { ...event, wait: ride.time } : event);
    switch (event.type) {
      case 'start':
        startStep = recorded.length - 1;
        // Only from here on does a new ride replace the last one in the editor,
        // so a restart just before leaving doesn't lose it.
        if (playtestRide && !replay) Object.assign(playtestRide, { seed: ride.seed, startStep, inputs: recorded });
        attempts++;
        // Setting off from a standstill, the rider clicks into first.
        if (ride.rear.grounded && ride.front.grounded) sounds.gearClunk();
        break;
      case 'airTurn':
        sounds.airTurn(event.full);
        break;
      case 'flip': {
        flips += event.count;
        const mx = (ride.rear.x + ride.front.x) / 2, my = (ride.rear.y + ride.front.y) / 2;
        renderer.popup('+' + event.count + (event.count === 1 ? ' FLIP' : ' FLIPS'), mx, my - 70);
        overlay.announce(event.count + (event.count === 1 ? ' flip.' : ' flips.'));
        haptics.play('tick', { phonePattern: 25 });
        break;
      }
      case 'land':
        if (ride.status !== 'running' || event.impact <= LANDING_SOUND_IMPACT || landingSoundCooldown > 0) break;
        sounds.land(event.impact);
        landingSoundCooldown = .12;
        for (const wheel of [ride.rear, ride.front]) if (wheel.grounded && wheel.impactSpeed > LANDING_SOUND_IMPACT) effects.dustPuff(wheel, wheel.impactSpeed);
        if (event.impact > HARD_LANDING_IMPACT) {
          haptics.play('thump', {
            strength: clamp((event.impact - HARD_LANDING_IMPACT) / 400, 0, 1),
            phonePattern: Math.round(clamp(event.impact / 12, 10, 40)),
          });
          // Shakes the snow off nearby snowy pines.
          renderer.land((ride.rear.x + ride.front.x) / 2, (ride.rear.y + ride.front.y) / 2, ride.steps, clamp(.4 + (event.impact - HARD_LANDING_IMPACT) / 380, .4, 1));
        }
        break;
      case 'suspension':
        if (ride.status !== 'running') break;
        // Bottoming out thumps the gamepad, as hard as the clunk sounds; a
        // landing that bottoms out thumps once.
        if (event.end === 'bottom') haptics.play('thump', { strength: clamp((event.speed - 100) / 300, 0, 1), phone: false });
        if (frameSoundCooldown > 0) break;
        sounds.suspension(event.end, event.speed);
        frameSoundCooldown = .06;
        break;
      case 'splash':
        effects.splash(event.x, event.y, event.speed, event.rider);
        if (splashSoundCooldown <= 0) {
          if (event.lava) sounds.sizzle();
          else sounds.splash(event.speed);
          splashSoundCooldown = .15;
        }
        break;
      case 'fireball': {
        const near = lavaNearness(event, ride.ragdoll?.points.head ?? ride.front);
        if (near > 0) sounds.fireball(event.end, near);
        break;
      }
      case 'shatter':
        effects.shatter(event);
        sounds.shatter(event.speed);
        if (session.preferences.shake === 'on') camera.kick(3);
        haptics.play('jolt');
        break;
      case 'crack':
        effects.crack(event);
        sounds.crack(event.speed);
        haptics.play('tick');
        break;
      case 'crash': {
        effects.burst(event.x, event.y, CRASH_COLORS[event.cause], event.cause === 'spike' ? 18 : 15);
        // Under the burst, a head that hits the ground throws it up: snow and
        // sand fly, hard ground hardly stirs.
        const ground = event.cause === 'head' ? terrainCollisionsAt(ride.trail, event.x, event.y, HEAD_GROUND_REACH)[0] : null;
        if (ground) effects.crashDebris(ground);
        sounds.crash();
        frameSoundCooldown = .12;
        if (session.preferences.shake === 'on') camera.kick(6);
        haptics.play('crash');
        setState('ragdoll');
        const { restart } = promptKeys();
        overlay.announce('Rider down. ' + (restart ? 'Press ' + keyTextWords([restart]) + ' or select' : 'Select') + ' Retry to try again.');
        overlay.toast(() => {
          const { restart } = promptKeys();
          return restart ? ['Rider down · Press ', restart, ' to retry'] : 'Rider down';
        }, Infinity);
        break;
      }
      case 'scrape':
        effects.sparks(event, reducedMotion ? 2 : Math.round(Math.min(10, event.speed / 45)));
        if (frameSoundCooldown > 0) break;
        sounds.scrape(event.speed, wreckNearness(ride, event));
        frameSoundCooldown = .1;
        break;
      case 'breakoff': {
        const wheel = event.part === 'wheel';
        effects.sparks(event, reducedMotion ? 4 : wheel ? 18 : 8);
        sounds.breakoff(event.part, event.speed);
        haptics.play('jolt', { phonePattern: 25 });
        if (!wheel) break;
        if (session.preferences.shake === 'on') camera.kick(5);
        overlay.announce('A wheel came off.');
        break;
      }
      case 'wheelBounce': {
        if (landingSoundCooldown > 0) break;
        landingSoundCooldown = .12;
        // Heard from where the rider lies, as it bounces away.
        sounds.wheelBounce(event.speed, wreckNearness(ride, event));
        break;
      }
      case 'helmet':
        effects.burst(event.x, event.y, riderPalette(shownLook()).helmet, 8);
        sounds.helmet(event.speed);
        haptics.play('jolt', { phonePattern: 25 });
        overlay.announce('The helmet came off.');
        break;
      case 'apple': {
        effects.burst(event.apple.x, event.apple.y, '#ef8150');
        sounds.apple();
        overlay.collectApple(event.collected, event.total);
        overlay.announce(event.collected + ' of ' + event.total + ' apples collected.');
        const ghostSplit = race.ghost?.data.splits?.[event.collected - 1];
        if (Number.isFinite(ghostSplit)) overlay.split(event.split - ghostSplit);
        if (event.collected === event.total) overlay.toast('All apples collected! Finish flower unlocked', undefined, 'flag');
        break;
      }
      case 'nisse':
        // Optional and hidden: a puff of red, a jingle, and a note in the save.
        effects.burst(event.x, event.y - 12, '#d63b2c', 14);
        sounds.nisse();
        haptics.play('cheer', { phonePattern: 30 });
        overlay.toast('You found the nisse!', 3200, 'nisse', { sparkle: true });
        overlay.announce('You found the nisse.');
        findNisse();
        break;
      case 'goalLocked':
        // Only at the finish do the missing apples get pointed out, so
        // finding them along the way stays part of the trail.
        overlay.toast(event.missing + (event.missing === 1 ? ' apple left to collect!' : ' apples left to collect!'), 4000);
        renderer.pointToApples(4);
        break;
      case 'win': {
        const mx = (ride.rear.x + ride.front.x) / 2, my = (ride.rear.y + ride.front.y) / 2;
        effects.burst(mx, my - 55, '#e8964f', 25);
        sounds.win(medalFor(session.trail.medals, ride.elapsed) === 'gold');
        if (replay) finishReplay();
        else finishRun(ride);
        break;
      }
    }
  }

  function physicsStep() {
    const ride = session.ride;
    const thunder = effects.stepWeather();
    if (thunder) sounds.thunder(thunder.intensity, thunder.distance, thunder.x);
    landingSoundCooldown = Math.max(0, landingSoundCooldown - STEP);
    splashSoundCooldown = Math.max(0, splashSoundCooldown - STEP);
    frameSoundCooldown = Math.max(0, frameSoundCooldown - STEP);
    physicsDebug.begin({ state: session.state, time: ride.elapsed, trail: session.trail.name, source: session.activeTrail.source, facing: ride.facing, throttle: ride.throttle }, ride.rear, ride.front);

    // Holding restart keeps the bike on the start line with the clock stopped.
    const holding = input.held('restart');
    const stepInput = replay ? {
      facing: ride.facing, leanInput: 0, accelerating: false, braking: false,
      ...replay.inputs[replay.step++]
    } : {
      facing: ride.facing,
      // Rounded like the replay codec, so the recorded run is exactly the run
      // that was simulated and replays (ghost, server check) match it.
      leanInput: holding ? 0 : Math.round(input.leanInput() * 100) / 100,
      accelerating: holding ? 0 : input.pressure('up'),
      braking: holding ? 0 : input.pressure('down')
    };
    const running = ride.status === 'running';
    gasHeld = running && Boolean(stepInput.accelerating);
    physicsDebug.recordInput({ ...stepInput, accelerating: running && stepInput.accelerating, braking: running && stepInput.braking });
    if (running && !replay) {
      if (!holding && rideDevices.size < 2) input.noteRideDevices(rideDevices);
      recorded.push(stepInput);
    }
    const speed = bikeSpeed(ride);
    const facingBefore = ride.facing;
    const events = stepRide(ride, stepInput, debugHooks);
    if (playtestRide && running && !replay && ride.started) recordRoute(playtestRide.points, ride, rideFocus);
    if (!replay) rewindable.note(ride, stepInput);
    if (ride.facing !== facingBefore) overlay.setDirection(ride.facing);
    physicsDebug.capture('afterVelocityConstraint', ride.rear, ride.front);
    physicsDebug.setIteration(-1);
    physicsDebug.finish(ride.rear, ride.front);

    race.stepGhost(ride.started);

    const braking = Boolean(stepInput.braking);
    effects.terrainSpray(ride, speed, braking);
    effects.waterWake(ride, speed);
    // A pedalled bike has no engine to smoke.
    if (ride.wreck.diedAt !== null && !reducedMotion && smokingExhaust(ride)) effects.engineSmoke(ride);
    if (ride.ragdoll && !reducedMotion) effects.burn(ride);
    effects.brakeMarks(ride, speed, braking);
    effects.layTracks(ride);
    effects.wheelGrime(ride, braking);
    effects.squishTyres(ride);
    effects.riderWetness(ride);
    // A crash throws away the feat in progress; reaching the finish completes it.
    if (replay) feats.reset();
    else if (ride.status === 'running') feats.step(ride.rear.grounded, ride.front.grounded).forEach(trackAchievements);
    else if (ride.status === 'won') feats.finish().forEach(trackAchievements);
    else feats.reset();
    for (const event of events) handleEvent(ride, event);
    if (!broken && !replay && ride.status === 'running' && bikeBroken(ride.rear, ride.front)) {
      broken = true;
      egg('kraken');
    }
  }

  // --- Rewind ----------------------------------------------------------------

  const rewindable = createRewindRecorder();
  const recovery = createRideRecovery({
    game, input, sounds, overlay, rewindable, restartRide, drawKept, focusGame, onCut: restoreRide,
    onRewind() {
      idleSmokeTimer = nextSmokeDelay(IDLE_SMOKE_INTERVAL);
      setState('rewinding');
    },
  });
  const { stopGoingBack } = recovery;

  /** Draws the run as it was after `step` steps, `dt` seconds after the last one drawn, and returns that ride. */
  function drawKept(step, dt) {
    const ride = rewindable.at(step);
    effects.rewindTo(ride.steps);
    // The weather carries on, as everything around the ride does.
    for (accumulator += dt; accumulator >= STEP; accumulator -= STEP) effects.stepWeather();
    // The camera keeps up with the ride going back, however fast.
    camera.snap = true;
    // The animals, Coda and the beach balls carry on with the run, not
    // with each copy of it the rewind draws.
    renderer.draw({
      ride, run: session.ride, rewinding: true, ghost: null, camera, effects, look: shownLook(), state: ride.ragdoll ? 'ragdoll' : 'running',
      full: session.preferences.scenery === 'full', dt, debug: debugEnabled
    });
    overlay.setTimer(ride.elapsed);
    overlay.setApples(ride.collected, ride.apples.length);
    overlay.setDirection(ride.facing);
    return ride;
  }

  // --- Going back --------------------------------------------------------------

  let backKeyHeld = false;

  function startGoingBack() {
    if (!devServerWritable || replay || !['running', 'ragdoll', 'paused'].includes(session.state)) return;
    // `recorded` ends at a crash, unlike the steps kept for the rewind.
    if (!recovery.startGoingBack(recorded.length)) return;
    wentBack = true;
    waitingHands = null;
    // The ghost would have to go back as well, and this run races nobody.
    race.clearGhost();
    overlay.setGhost(null);
    overlay.clearToast();
    haptics.stop();
    setState('rewinding');
    focusGame();
  }

  function restoreRide(ride, step) {
    session.ride = ride;
    recorded.length = step;
    while (playtestRide?.points.at(-1)?.step > step) playtestRide.points.pop();
    accumulator = 0;
    feats.reset();
    effects.rewindTo(step);
    camera.reset();
    overlay.setDirection(ride.facing);
    overlay.setApples(ride.collected, ride.apples.length);
    setState('paused');
    overlay.showPause(false);
    waitingHands = new Set(HOLD_ACTIONS.filter(action => input.down(action)));
    overlay.toast('Press a ride control to carry on', Infinity);
  }

  /** Carries on once a ride control is pressed that wasn't held when the run went back. */
  function waitForHands() {
    const pressed = HOLD_ACTIONS.filter(action => input.down(action));
    if (pressed.some(action => !waitingHands.has(action))) resumeGame();
    else waitingHands = new Set(pressed);
  }

  // --- Frame loop ----------------------------------------------------------

  /** The ride as the renderer draws it, but for the time that has passed. */
  const rideFrame = () => ({
    ...rideScene(), camera, speed: bikeSpeed(session.ride), state: session.state,
    full: session.preferences.scenery === 'full', debug: debugEnabled,
    kick: kick === null ? null : kick / KICK_SECONDS
  });

  /** Draws the ride `dt` seconds on, the ride and the ghost each `alpha` of the way to their next step. */
  function drawRide(dt, alpha = 1, ghostAlpha = 1) {
    // Its speed is taken first, as interpolation moves the wheels but not their previous positions.
    const scene = rideFrame();
    const restore = interpolateRide(scene.ride, alpha);
    // A finished ghost is no longer stepped: hold it where it stopped.
    const restoreGhost = scene.ghost ? interpolateRide(scene.ghost, scene.ghost.status === 'won' ? 1 : ghostAlpha) : null;
    renderer.draw({ ...scene, dt });
    restoreGhost?.();
    restore();
  }

  function frame(now) {
    fpsMeter?.frame(now);
    const elapsed = lastTime ? (now - lastTime) / 1000 : 1 / 60;
    const dt = Math.min(elapsed, .05);
    lastTime = now;
    input.pollGamepad();
    // Toasts time out in the menu too, where achievements can still be earned.
    overlay.tick(now);
    if (waitingHands && session.state === 'paused' && !menu.isOpen()) waitForHands();
    const ride = session.ride;
    if (ride && !menu.isOpen() && recovery.rewinding) recovery.stepRewind(dt);
    else if (ride && !menu.isOpen() && recovery.goingBack) recovery.stepGoingBack(dt, backKeyHeld);
    else if (ride && !menu.isOpen()) {
      const { state } = session;
      // A replay plays at the speed picked for it, and all around it too.
      const speed = replay ? replayControls.speed : 1;
      if (state === 'running' || state === 'ragdoll') {
        accumulator += dt * speed;
        const mostSteps = MAX_STEPS_PER_FRAME * Math.max(1, speed);
        let steps = 0;
        while (accumulator >= STEP) {
          physicsStep(); accumulator -= STEP;
          if (session.state !== 'running' && session.state !== 'ragdoll') { accumulator = 0; break; }
          // Drop time a slow frame cannot catch up on instead of spiralling.
          if (++steps >= mostSteps) { accumulator = Math.min(accumulator, STEP); break; }
        }
        // Measured from the rider setting off, as waiting at the line is free.
        if (ride.started && state === 'running') { simulatedTime += steps * STEP; passedTime += elapsed; }
        // As the kick catches, the engine coughs smoke out of the exhaust.
        if (kick !== null && !ride.started && kick < KICK_CATCHES && kick + dt >= KICK_CATCHES && !reducedMotion) {
          const exhaust = smokingExhaust(ride);
          if (exhaust) effects.exhaustPuff(exhaust, ride.facing);
          idleSmokeTimer = nextSmokeDelay(IDLE_SMOKE_INTERVAL);
        }
        if (kick !== null) kick = ride.started || kick + dt >= KICK_SECONDS ? null : kick + dt;
        if (ride.started) overlay.setOff();
        // Idling, at the line or standing on the ground, the running engine
        // puffs wisps of smoke, more often as the rider revs it.
        const idling = state === 'running' && (kick === null || kick >= KICK_CATCHES) &&
          (!ride.started || ((ride.rear.grounded || ride.front.grounded) && Math.abs(bikeSpeed(ride)) < IDLE_SMOKE_SPEED));
        if (idling && !reducedMotion) {
          const revving = ride.throttle > .1 || (ride.vehicle.engine.rev - ENGINE.idle) / (ENGINE.redline - ENGINE.idle) > .15;
          const interval = revving ? REV_SMOKE_INTERVAL : IDLE_SMOKE_INTERVAL;
          // Revving cuts short a longer wait from idling.
          if (revving && idleSmokeTimer > interval[1]) idleSmokeTimer = nextSmokeDelay(interval);
          idleSmokeTimer -= dt;
          if (idleSmokeTimer <= 0) {
            const exhaust = smokingExhaust(ride);
            if (exhaust) effects.exhaustWisp(exhaust, ride.facing, revving);
            idleSmokeTimer = nextSmokeDelay(interval);
          }
        } else idleSmokeTimer = Math.max(idleSmokeTimer, IDLE_SMOKE_INTERVAL[0]);
      } else if (state === 'won' && ghostRiding()) {
        // A ghost the player beat rides on to the finish while all else stays frozen.
        accumulator += dt;
        for (let steps = 0; accumulator >= STEP && steps < MAX_STEPS_PER_FRAME && ghostRiding(); steps++) {
          race.stepGhost(true);
          accumulator -= STEP;
        }
        accumulator = Math.min(accumulator, STEP);
      } else accumulator = 0;
      const stepping = session.state === 'running' || session.state === 'ragdoll';
      const alpha = stepping ? accumulator / STEP : 1;
      const ghostAlpha = stepping || ghostRiding() ? accumulator / STEP : 1;
      if (recovery.flourishing) recovery.stepFlourish(dt, ride);
      else overlay.setTimer(ride.elapsed);
      if (replay) showReplay();
      if (fireworks.active() && renderer.settled()) fireworks.step(dt, fireworksStage);
      const still = session.state === 'paused' || (session.state === 'won' && renderer.settled() && !ghostRiding());
      if (!still || redraw) {
        redraw = false;
        drawRide(dt * speed, alpha, ghostAlpha);
        if (!replay && !ballAtFinish && renderer.beachBalls().some(ball => ballAtFlag(ball, ride.flower))) {
          ballAtFinish = true;
          trackAchievements({ type: 'ball-at-flag', trail: currentTrailEntry()?.id });
        }
        if (renderer.takeWoofs()) sounds.woof();
        const knock = renderer.takeBallKnock();
        if (knock) sounds.beachBall(knock);
      }
    }
    fpsMeter?.drawn(now);
    debugHud?.update({ ride: session.ride, state: session.state, trailName: session.trail?.name, dynamics: lastDynamics }, now);
    sounds.update();
    // A light buzz while the tyre skids under braking, like the skid sound.
    const current = session.ride;
    if (current) haptics.skid(skidAmount({ state: session.state, rear: current.rear, front: current.front, brakePressure: current.brakePressure ?? 0 }));
    requestAnimationFrame(frame);
  }

  // --- Wiring ----------------------------------------------------------------

  game.addEventListener('keydown', event => {
    // Held controls pressed in the menu, or on the way back to the ride, are
    // held when it carries on.
    if (flying) { event.preventDefault(); input.holdKey(event); return; }
    if (event.code === 'Escape') {
      event.preventDefault();
      // With the keyboard lock held, Esc can repeat; one press must be one action.
      if (event.repeat) return;
      sounds.escape();
      if (menu.isOpen()) { if (!menu.back()) closeMainMenu(); }
      else if (session.state === 'paused') resumeGame();
      else showMainMenu();
      return;
    }
    if (menu.isOpen()) { input.holdKey(event); return; }
    if (event.code === 'Backspace' && devServerWritable) {
      event.preventDefault();
      if (!event.repeat) { backKeyHeld = true; startGoingBack(); }
      return;
    }
    if (replay && replayKey(event)) return;
    input.keyDown(event);
  });
  // Auto-pause fires when focus leaves the game, so resuming must not need it.
  document.addEventListener('keydown', event => {
    if (event.repeat) return;
    if (game.contains(/** @type {Node} */ (event.target)) || session.state !== 'paused') return;
    if (session.preferences.bindings.pause.includes(event.code) || event.code === 'Escape') { event.preventDefault(); resumeGame(); }
  });
  // On the way down, so a release that a field keeps to itself (the rider's
  // name) still lets go of a control held through the menu.
  window.addEventListener('keyup', event => {
    if (event.code === 'Backspace') backKeyHeld = false;
    input.keyUp(event);
  }, { capture: true });
  game.addEventListener('focusout', event => {
    if (!game.contains(/** @type {Node} */ (event.relatedTarget))) { input.clear(); pauseGame(); }
  });
  $('canvas').addEventListener('pointerdown', focusGame);
  // On touch screens, tapping the game tells a nearby Coda to sit.
  $('canvas').addEventListener('pointerdown', () => { if (!menu.isOpen()) handlePress('interact'); });
  window.addEventListener('blur', () => { input.clear(); backKeyHeld = false; pauseGame(); });
  document.addEventListener('visibilitychange', () => {
    // The frame loop stops with the tab, so the sound is stopped here: the
    // pause alone would leave the engine or the rain running in the background.
    if (document.hidden) { input.clear(); pauseGame(); sounds.suspend(); }
    else {
      holdWakeLock(session.state === 'running' || session.state === 'ragdoll');
      // Another device may have changed the rider, or another rider taken
      // their record, while this tab was away.
      if (menu.isOpen()) { menu.refreshCloudSave(); menu.refreshNotifications(); }
    }
    lastTime = 0; accumulator = 0;
  });
  // Back online: runs finished while away can go up now.
  window.addEventListener('online', () => { flushPendingRuns(tokenFor); });

  /** The server no longer accepts a rider's session; they log in again for a new one. */
  function signOut(playerId) {
    const slot = session.saveSlots.findIndex(save => save?.playerId === playerId && save.token);
    if (slot < 0) return;
    clearSaveToken(slot, trails.length);
    Object.assign(session.saveSlots[slot], { token: null, online: true });
    overlay.toast('Signed out · Log in from the menu to keep posting world times and backing up', 6000);
    if (menu.isOpen()) menu.updateDashboard();
  }
  window.addEventListener(SIGNED_OUT_EVENT, event => signOut(/** @type {CustomEvent} */ (event).detail.playerId));
  // A session about to expire was renewed by the server; the rider stays signed in.
  window.addEventListener(SESSION_RENEWED_EVENT, event => {
    const { playerId, token } = /** @type {CustomEvent} */ (event).detail;
    const slot = renewSaveToken(playerId, token, trails.length);
    if (slot >= 0 && session.saveSlots[slot]) session.saveSlots[slot].token = token;
  });
  // Storage is full: the game carries on, but the player should know that a reload loses progress.
  let storageWarned = false;
  window.addEventListener(STORAGE_FAILED_EVENT, () => {
    if (storageWarned) return;
    storageWarned = true;
    overlay.toast('Couldn’t save: browser storage is full · Progress will be lost on reload until space is freed', Infinity);
  });

  $('primary').addEventListener('click', () => {
    if (session.state === 'won' && creditsAfterResults) {
      creditsAfterResults = false;
      sounds.menuConfirm();
      showMainMenu();
      menu.showCredits('home');
      return;
    }
    // On the last trail the button reads Play Again, so it falls through to a retry.
    if (session.state === 'won' && !wentBack && session.activeTrail.source === 'official' && session.activeTrail.index < trails.length - 1) {
      openingTrail = true;
      loadTrail(session.activeTrail.index + 1);
      setState('running'); focusGame();
    } else startFresh();
  });
  $('secondary').addEventListener('click', startFresh);
  $('save-reference').addEventListener('click', saveReferenceRun);
  $('race-rival').addEventListener('click', raceRival);
  $('watch-replay').addEventListener('click', () => {
    if (session.state === 'won' && lastRun) watchReplay({ data: lastRun, name: session.saveGame?.name || 'Your run' });
  });
  // Focus the game first: hiding the focused button would blur it and auto-pause.
  $('pause-overlay').addEventListener('click', resumeGame);
  $('crash-retry').addEventListener('click', () => { focusGame(); startFresh(); });
  $('headlight').addEventListener('click', () => { handlePress('lights'); focusGame(); });
  $('sound-control').addEventListener('click', () => { toggleSound(); focusGame(); });
  // A click rather than a data-action: the touch buttons only work mid-ride,
  // and restart is wanted most after a crash.
  $('restart-control').addEventListener('click', () => handlePress('restart'));
  $('menu').addEventListener('click', () => { sounds.menuBack(); showMainMenu(); });
  function resize() {
    renderer.resize();
    fireworks.refit();
    redraw = true;
  }
  window.addEventListener('resize', () => { resize(); menu.drawBackground(); });
  // A window dragged to a screen of another pixel density keeps its size, so
  // only the renderer notices; the dashboard backdrop is redrawn for it too.
  renderer.onPixelRatioChange(() => { fireworks.refit(); redraw = true; menu.drawBackground(); });
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe($('canvas'));
  window.addEventListener('gamepadconnected', () => { if (menu.isOpen()) sounds.menuMove(); });

  // Browsers only let sound start from a gesture, and iOS may not count the
  // first one (or stops the sound again for a call), so every gesture asks
  // until the context is actually running, then they stop listening.
  const unlockEvents = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  const unlockAudio = () => {
    sounds.init();
    if (sounds.isRunning()) for (const type of unlockEvents) window.removeEventListener(type, unlockAudio, { capture: true });
  };
  for (const type of unlockEvents) window.addEventListener(type, unlockAudio, { capture: true });
  const lim = createLimWatcher();
  window.addEventListener('keydown', event => {
    if (event.repeat || !lim.down(event.code)) return;
    console.info('[Hjulben] You now have 100% Health, 99 Ammo and both Keys! Note that you have basically eliminated your chances of getting a high score!');
    egg('lim');
  }, { capture: true });
  window.addEventListener('keyup', event => lim.up(event.code), { capture: true });
  window.addEventListener('blur', () => lim.clear());
  installConsoleCheats(() => egg('cheat'));
  // In the menu, the card is a shortcut to the achievements or the Garage. It
  // ignores clicks on the ride (see the CSS), so it can't interrupt a run.
  $('achievement-popover').addEventListener('click', () => {
    if (!menu.isOpen() || !session.saveGame) return;
    const popover = $('achievement-popover');
    popover.hidePopover();
    $(popover.dataset.opens === 'garage' ? 'menu-garage' : 'menu-achievements').click();
  });
  // Back from the editor: a reload, a page restored from the back-forward
  // cache, or the editor open in another tab.
  window.addEventListener('pageshow', event => { if (event.persisted) claimEditorFeats(); });
  window.addEventListener('storage', event => { if (event.key === EDITOR_FEATS_KEY) claimEditorFeats(); });

  // Starting sideways can open the prompt immediately, so the ride and
  // rewind state that pauseGame reads must already be initialised.
  const { holdWakeLock, toggleFullscreen, handleFullscreenChange, turnUpright } =
    createGameDisplay({ game, menu, sounds, pauseGame, showMainMenu, resize });
  loadStoredState();
  // Ghosts and local boards of trail versions that are gone only take up room.
  pruneStaleTrailData([...officialTrailEntries, ...bonusTrailEntries].map(trailKey));
  applyPreferences();
  handleFullscreenChange();
  resize();
  // A new release asks for its reload on the menu only, never mid-ride.
  setUpdatePrompt({ canShow: () => menu.isOpen() });
  if (playtestTrail) {
    $('menu').setAttribute('aria-label', 'Back to the editor');
    startSelectedTrail(loadPlaytestTrail, false);
  } else if (shared?.entry) {
    startSelectedTrail(() => loadCustomTrail(customTrailEntries.indexOf(shared.entry)), false);
    overlay.toast(`Shared trail “${shared.entry.name}” · Saved in Trails, under Custom`, 5000);
  } else {
    showMainMenu();
    claimEditorFeats();
    if (shared?.error) menu.showTrailsStatus(`Could not open the shared trail: ${shared.error.message}`, true);
    if (challenge) openChallenge(challenge);
  }
  requestAnimationFrame(frame);
  // Queued after the first two frames, so the reveal shows a fully drawn
  // screen, and the menu's backdrop has done the slow first draw of its trail.
  // The menu's first button, picked while all was hidden, takes the focus then.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    game.removeAttribute('data-booting');
    menu.focusSelected();
    menu.rollIn();
  }));
}
