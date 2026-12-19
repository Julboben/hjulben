// The game loop and state machine: loads trails, steps the ride at a fixed
// rate, turns ride events into sound, effects and UI, and saves results.
import { STEP, MAX_STEPS_PER_FRAME, ENGINE, clamp } from './config.js';
import { PLAYTEST_ROUTE_GLOBAL, recordRoute } from './playtest-route.js';
import { trails, officialTrailEntries, bonusTrailEntries, customTrailEntries, readPlaytestTrail, reportEditorFeat, takeEditorFeats, EDITOR_FEATS_KEY, PLAYTEST_EXIT_MESSAGE, devServerWritable } from './trails.js';
import { createAudio, skidAmount } from './audio.js';
import { createPhysicsDebugger } from './physics-debug.js';
import { createFpsMeter } from './fps-meter.js';
import { terrainAt, terrainCollisionsAt, terrainGeometry } from './terrain.js';
import { waterfallLevel, waterfalls } from './waterfall.js';
import { createRide, stepRide, bikeSpeed, interpolateRide, rideFocus, RIDE_VERSION } from './ride.js';
import { encodeInputs, decodeInputs } from './replay-codec.js';
import { medalFor, normalizeTrail } from './trail-schema.js';
import { DISCORD_LINK_LENGTH, trailShareUrl } from './trail-link.js';
import { challengeUrl } from './challenge-link.js';
import { cleanRiderName } from './rider-name.js';
import {
  readBest, saveBest, readLeaderboard, recordLeaderboardRun, readGhost, saveGhost,
  saveProgress as persistProgress, savePreferences, clearSaveToken, renewSaveToken, recordAchievements, recordNisse,
  pruneStaleTrailData, STORAGE_FAILED_EVENT
} from './storage.js';
import { ballAtFlag, bikeBroken, createFeatTracker, editorProgress, eggAchievements, eventAchievements, finishAchievements, finishGains, interactAchievements, interactGains, newlyEarned, statGains } from './achievements.js';
import { createLimWatcher, installConsoleCheats } from './easter-eggs.js';
import { submitOnlineRun, fetchWorldGhost, fetchRiderGhost, refreshOnlineBoard, cachedOnlineBoard, queuePendingRun, dropPendingRun, flushPendingRuns, useBoardViewer } from './online-leaderboard.js';
import { queueSaveSync, SIGNED_OUT_EVENT, SESSION_RENEWED_EVENT } from './account.js';
import { createInput, HOLD_ACTIONS, keyLabel, shortcutName } from './input.js';
import { createRewindRecorder, FLOURISH_SECONDS, GO_BACK_TAP, GO_BACK_TUMBLE, REWIND_SECONDS, SHORTEST_REWIND, goBackSpeed, rewindStep } from './rewind.js';
import { createHaptics } from './haptics.js';
import { createCamera } from './camera.js';
import { frameAxles } from './wreck.js';
import { createEffects } from './effects.js';
import { createFireworks } from './fireworks.js';
import { offerUpdate, putOffUpdate, reloadNow, setUpdatePrompt, updateForWorldBoard, updatePromptOpen } from './update-prompt.js';
import { createRenderer } from './render.js';
import { createDebugHud } from './debug-hud.js';
import { bikeExhaustPoint, riderPalette } from './bike-art.js';
import { isChristmas } from './holidays.js';
import { RECORD_LOOK, gearCard, legacyRider, lookItem, lookOf, lookParts, newlyUnlockedItems } from './cosmetics.js';
import { createOverlay } from './ui/overlay.js';
import { createTurnUpright } from './ui/turn-upright.js';
import { keyChoices, keyTextNodes, keyTextWords } from './ui/key-text.js';
import { setPadLayout } from './ui/pad-names.js';
import { createMenu, loadStoredState, showSwitch } from './ui/menu.js';
import { $, session, currentTrailEntry, trailKey, nisseKey, timeText, runTimeText, trailMarker, isRankedSource, bonusUnlock, riderLook, wornLook, holdsRecordLook, progressOf, debugMode, ghostMode, newlyOpenedBonusTrails, reducedMotion } from './state.js';
import { notify } from './notifications.js';
import { isNight } from './time-of-day.js';
import { waterAt } from './water.js';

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
const nextSmokeDelay = ([min, max]) => min + Math.random() * (max - min);
// How far from the head's centre a head crash looks for the ground it hit.
const HEAD_GROUND_REACH = 12;
const CRASH_COLORS = { spike: '#d95832', head: '#ed8b54', fall: '#ed8b54', water: '#8fd6e8' };

/**
 * @param {{ shared?: { entry?: any, error?: Error } | null, challenge?: { trail: string, rider: string } | null }} [options]
 *   `shared`: the trail a share link opened (see trail-link.js), or why it couldn't;
 *   `challenge`: the rider and trail a challenge link dares the player to race
 *   (see challenge-link.js).
 */
export function startGame({ shared = null, challenge = null } = {}) {
  const game = $('game');
  const renderer = createRenderer(/** @type {HTMLCanvasElement} */ ($('canvas')));
  const camera = createCamera();
  const effects = createEffects();
  // Looked up when a rocket goes up, as the sounds are made further down.
  const fireworks = createFireworks({ onLaunch: (x, flight) => sounds.fireworkLaunch(x, flight), onBurst: x => sounds.fireworkBurst(x) });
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
      fallsLevel: head && ride.water.length ? waterfallLevel(waterfalls(terrainGeometry(ride.trail), ride.water), head.x, head.y) : 0,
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
    // So does the wait after going back, which a ride control ends.
    isActive: () => (session.state === 'running' || session.state === 'rewinding' || (session.state === 'paused' && waitingHands !== null)) && !menu.isOpen(),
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
      get ghost() { egg('debug-console'); return ghost; },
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
      // The fireworks for a new world record, which the dev server's empty
      // board never sets off.
      celebrate() { celebrateRecord(); }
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
   * The ghost riding along: the player's own best, the world's best or a rival's.
   * @type {{ ride: any, inputs: any[], index: number, data: any, look: any, kind: 'own' | 'world' | 'rival' } | null}
   */
  let ghost = null;
  /**
   * A recorded run being played back instead of the player's input: its
   * trail, inputs and rider. Nothing a replay does is saved or earned.
   * @type {{ source: string, index: number, data: any, inputs: any[], step: number, look: any, name: string } | null}
   */
  let replay = null;
  /** The look of whoever is riding: a replay's rider, or the player. */
  const shownLook = () => replay?.look ?? wornLook(session.look);
  /** Where the bike's exhaust smokes: null on a bike without one, or with it under water. */
  const smokingExhaust = ride => {
    const exhaust = bikeExhaustPoint({ ...frameAxles(ride), facing: ride.facing, look: shownLook() });
    return exhaust && !waterAt(ride.water, exhaust.x, exhaust.y) ? exhaust : null;
  };
  /** The ride as the renderer draws it: the rider, the ghost and their looks, and the effects around them. */
  const rideScene = () => ({ ride: session.ride, ghost: ghost?.ride ?? null, look: shownLook(), ghostLook: ghost?.look, effects });
  /** Where the ride is drawn, for the menu to fly from or to: the game's canvas, its last view and the scene's clock. */
  const rideView = () => ({ canvas: $('canvas'), view: renderer.lastView(), clock: renderer.clock });
  /** The last finished run, for Watch Replay on the results. */
  let lastRun = null;
  /** The world rider just ahead of the last finished run, for Race on the results. @type {{ key: string, name: string, time: number } | null} */
  let chase = null;
  /**
   * A world rider the player chose to race on a trail: their ghost replaces
   * the usual one on every ride there, until the player leaves the trail.
   * @type {{ key: string, name: string, data: any } | null}
   */
  let rival = null;
  // Set when this run ended the career, until its results' Roll Credits button is used.
  let creditsAfterResults = false;
  let wakeLock = null;
  const playtestData = readPlaytestTrail();
  const playtestTrail = playtestData ? normalizeTrail(playtestData) : null;
  const playtestRoute = playtestTrail ? [] : null;
  if (playtestRoute) window[PLAYTEST_ROUTE_GLOBAL] = playtestRoute;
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

  async function holdWakeLock(wanted) {
    if (!('wakeLock' in navigator)) return;
    if (wanted && !wakeLock && document.visibilityState === 'visible') {
      try {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } catch (_) { wakeLock = null; }
    } else if (!wanted && wakeLock) {
      const lock = wakeLock;
      wakeLock = null;
      lock.release().catch(() => {});
    }
  }

  const fullscreenElement = () => document.fullscreenElement;
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;

  // A controller counts once one of its buttons is pressed, the first moment
  // the browser shows it, and stops counting when it goes away or the touch
  // controls are used instead.
  window.addEventListener('gamepaddisconnected', () => {
    if (![...navigator.getGamepads()].some(gamepad => gamepad?.connected)) turnUpright.setController(false);
  });
  $('control-area').addEventListener('pointerdown', () => turnUpright.setController(false));

  // Phones are played upright, so the touch controls fit under the trail,
  // unless a controller is in hand. Locking only works while fullscreen.
  function lockOrientation() {
    if (!coarsePointer || !screen.orientation) return;
    try {
      if (fullscreenElement() && !turnUpright.controller) screen.orientation.lock?.('portrait').catch(() => {});
      else screen.orientation.unlock?.();
    } catch (_) {}
  }

  // True only while an in-game action (F, Settings) is turning fullscreen off.
  let fullscreenExitRequested = false;

  function toggleFullscreen() {
    if (!menu.isOpen()) sounds.menuSelect();
    const leaving = Boolean(fullscreenElement());
    fullscreenExitRequested = leaving;
    (leaving ? document.exitFullscreen() : game.requestFullscreen()).catch(() => { fullscreenExitRequested = false; });
  }

  function syncFullscreenSetting() {
    showSwitch($('setting-fullscreen'), fullscreenElement() ? 'on' : 'off');
  }

  function setEscapeLock(on) {
    // Keyboard Lock API (Chromium only). Without it, Esc always exits fullscreen.
    const keyboard = /** @type {any} */ (navigator).keyboard;
    if (!keyboard?.lock) return;
    if (on) keyboard.lock(['Escape']).catch(() => {});
    else keyboard.unlock();
  }

  function handleFullscreenChange() {
    const on = Boolean(fullscreenElement());
    syncFullscreenSetting();
    setEscapeLock(on);
    if (!on) {
      const requested = fullscreenExitRequested;
      fullscreenExitRequested = false;
      // Esc (or the browser's own UI) left fullscreen: treat it like Esc in-game.
      if (!requested && !menu.isOpen() && session.gameLoopStarted) {
        // A playtest ride only pauses; showMainMenu() would exit to the editor.
        if (session.trailSource === 'playtest') pauseGame();
        else { sounds.escape(); showMainMenu(); }
      }
    }
    lockOrientation();
    requestAnimationFrame(() => { resize(); menu.drawBackground(); });
  }

  // --- Preferences and progress --------------------------------------------

  function applyPreferences() {
    const { preferences } = session;
    session.look = riderLook();
    $('control-area').hidden = preferences.controls === 'hide';
    sounds.setVolume(preferences.volume / 100);
    sounds.setMusic(preferences.music === 'on');
    syncSound();
    input.setBindings(preferences.bindings);
    syncInteractKey();
    syncButtonShortcuts();
    if (ghostMode() === 'off' && ghost?.kind !== 'rival') { ghost = null; overlay.setGhost(null); }
    syncHeadlight();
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

  /** Achievements from an easter egg (see easter-eggs.js). */
  function egg(name) {
    earn(eggAchievements(name));
  }

  /**
   * Gives the active rider the Trail Maker achievements for what the editor
   * did since. They wait for a rider, and playtests leave them for the game.
   */
  function claimEditorFeats() {
    if (!session.saveGame || playtestTrail) return;
    const { ids, gains } = editorProgress(takeEditorFeats());
    earn(ids, gains);
  }

  /** Lifetime stats and achievements from a ride event or feat. */
  function trackAchievements(event) {
    const gains = statGains(event), ids = eventAchievements(event);
    if (gains || ids.length) earn(ids, gains ?? {});
  }

  /**
   * Gives the active save the achievements in `ids` and adds `gains` to its
   * lifetime stats, then announces every achievement that is new since
   * `before`, including career and stat ones the change completed, and the
   * gear the run or those achievements won. Without a
   * save nothing is kept: achievements belong to a rider. Editor playtests
   * never count, like their times.
   * @param {string[]} ids
   * @param {Record<string, number>} [gains]
   */
  function earn(ids, gains = {}, before = progressOf(session.saveGame)) {
    const { saveGame } = session;
    if (!saveGame || !before || session.trailSource === 'playtest' || replay || wentBack) return;
    const fresh = ids.filter(id => !before.has(id));
    if (fresh.length || Object.keys(gains).length) {
      const updated = recordAchievements(session.activeSaveSlot, trails.length, fresh, gains);
      if (updated) Object.assign(saveGame, updated);
    }
    const after = progressOf(saveGame);
    const earned = newlyEarned(before, after);
    const { playerId } = saveGame;
    for (const achievement of earned) {
      overlay.achievement(achievement);
      notify({
        key: `achievement:${playerId}:${achievement.id}`, playerId, label: 'ACHIEVEMENT UNLOCKED',
        title: achievement.name, text: achievement.blurb, icon: achievement.icon, opens: { view: 'achievements' },
      });
    }
    // The gear the run or those achievements won (see unlocks.js), for the Garage.
    const won = newlyUnlockedItems(before, after);
    for (const item of won) {
      const card = gearCard(item);
      overlay.gear(card);
      notify({
        key: `gear:${playerId}:${item.slot}:${item.id}`, playerId, label: 'NEW GEAR',
        title: card.name, text: card.blurb, icon: card.icon, opens: { view: 'garage' },
      });
    }
    // Bonus trails have no card of their own; the trail list shows them open.
    for (const entry of newlyOpenedBonusTrails(before, after)) {
      notify({
        key: `bonus:${playerId}:${entry.id}`, playerId, label: 'BONUS TRAIL OPEN',
        title: entry.name, text: 'Ride it from the Bonus tab in Trails.', icon: 'unlock', opens: { view: 'trails', tab: 'bonus' },
      });
    }
    // Earned in the menu: its "earned" count is on screen.
    if ((earned.length || won.length) && menu.isOpen()) menu.updateDashboard();
    if (fresh.length || Object.keys(gains).length || earned.length) queueSaveSync(saveGame);
  }

  /**
   * Remembers that the rider found this trail's nisse, then gives them any
   * career achievement that completes (finding every official one). Like
   * achievements it belongs to a rider, and playtests and replays don't count.
   */
  /** Whether the active rider has already found this trail's nisse. A playtest always shows it. */
  function nisseFound() {
    if (session.trailSource === 'playtest') return false;
    const entry = currentTrailEntry();
    return Boolean(entry && session.saveGame?.nisse?.[nisseKey(entry)]);
  }

  function findNisse() {
    const { saveGame } = session;
    if (!saveGame || session.trailSource === 'playtest' || replay || wentBack) return;
    const entry = currentTrailEntry();
    if (!entry) return;
    const before = progressOf(saveGame);
    const key = nisseKey(entry);
    if (!recordNisse(session.activeSaveSlot, trails.length, key)) return;
    saveGame.nisse = { ...saveGame.nisse, [key]: Date.now() };
    notify({
      key: `nisse:${saveGame.playerId}:${key}`, playerId: saveGame.playerId, label: 'NISSE FOUND',
      title: entry.name, text: `You found the nisse hiding on ${entry.name}.`, icon: 'nisse', opens: { view: 'trails', tab: entry.source },
    });
    earn([], {}, before);
    queueSaveSync(saveGame);
  }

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
      attempts, previousBest, worldBest, custom: session.trailSource === 'custom',
      shared: session.trailSource === 'custom' && currentTrailEntry()?.shared === true,
      christmas: isChristmas()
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
    if (!saveGame || session.trailSource !== 'official') return;
    // The open trails, and the next one Continue leads to, are worked out
    // from the finished ones (unlockedOf in state.js); the place and the
    // trail last opened are still saved for clients from before that.
    saveGame.trail = session.trailIndex;
    saveGame.unlocked = session.unlockedTrail;
    session.saveSlots[session.activeSaveSlot] = saveGame;
    persistProgress(session.activeSaveSlot, session.trailIndex, session.unlockedTrail, trails.length);
    queueSaveSync(saveGame);
  }

  // --- Trails ----------------------------------------------------------------

  /**
   * 'on' races your own best run; 'world' the fastest of that and the world's
   * best. A rival chosen from the results is raced whatever the setting.
   */
  function loadGhost(trail) {
    ghost = null;
    if (rival && !(isRankedSource(session.trailSource) && trailKey(currentTrailEntry()) === rival.key)) rival = null;
    if (rival) { useGhost(trail, rival.data, 'rival'); return; }
    const mode = ghostMode();
    if (mode === 'off') return;
    useGhost(trail, session.trailSource === 'playtest' ? playtestBest : readGhost(trailKey(currentTrailEntry())), 'own');
    if (mode !== 'world' || !isRankedSource(session.trailSource)) return;
    const ride = session.ride;
    fetchWorldGhost(trailKey(currentTrailEntry())).then(world => {
      // The player may have restarted, switched trail or changed the setting meanwhile.
      if (!world || session.ride !== ride || ghostMode() !== 'world') return;
      if (ghost && ghost.data.time <= world.time) return;
      // Steps the ghost would already have taken alongside the player.
      useGhost(trail, world, 'world', ride.started ? recorded.length - startStep : 0);
      overlay.setGhost(ghostLabel(), ride.started);
    });
  }

  function useGhost(trail, data, kind, catchUp = 0) {
    if (!data || data.physics !== RIDE_VERSION) return;
    const inputs = decodeInputs(data.inputs);
    // Ghosts from before looks existed were always drawn as the player.
    const look = data.look || data.rider ? lookOf(data) : session.look;
    const ride = createRide(trail, { seed: data.seed, helmet: lookParts(look).helmet });
    // Play the idle lead-in now so the ghost sets off with the player.
    const lead = Math.min(data.startStep + catchUp, inputs.length);
    for (let index = 0; index < lead; index++) stepRide(ride, inputs[index]);
    ghost = { ride, inputs, index: lead, data, look, kind };
  }

  /** Which ghost rides along, who rode it and their time, for the HUD. */
  function ghostLabel() {
    return ghost && { kind: ghost.kind, name: ghost.data.name ?? null, time: ghost.data.time };
  }

  /** Whether the ghost is still on its way to the finish, with inputs left to play. */
  function ghostRiding() {
    return ghost !== null && ghost.ride.status === 'running' && ghost.index < ghost.inputs.length;
  }

  function initializeTrail(trail, marker) {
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
    renderer.reset(trail, ride.facing);
    camera.reset();
    if (replay) ghost = null;
    else loadGhost(trail);
    // The world board's best time, ready for Ghostbuster when the run finishes.
    if (isRankedSource(session.trailSource)) refreshOnlineBoard(trailKey(currentTrailEntry()));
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
    session.trailSource = 'official'; session.bonusTrailIndex = -1; session.customTrailIndex = -1; session.trailIndex = index;
    initializeTrail(trails[index], String(index + 1).padStart(2, '0'));
    saveProgress();
  }

  function loadBonusTrail(index) {
    const entry = bonusTrailEntries[index];
    // A locked bonus trail stays shut, even if the menu was bypassed.
    if (!entry || !bonusUnlock(entry).open) return;
    session.trailSource = 'bonus'; session.bonusTrailIndex = index; session.customTrailIndex = -1;
    initializeTrail(entry.trail, `B${String(index + 1).padStart(2, '0')}`);
  }

  function loadCustomTrail(index) {
    const entry = customTrailEntries[index];
    if (!entry) return;
    session.trailSource = 'custom'; session.bonusTrailIndex = -1; session.customTrailIndex = index;
    initializeTrail(entry.trail, `C${String(index + 1).padStart(2, '0')}`);
  }

  // --- Replays --------------------------------------------------------------

  /**
   * Plays back a recorded run (inputs, seed and lead-in, as saved for a ghost)
   * on one of the trails. `entry` is the trail's catalog entry; without one,
   * the trail being ridden now.
   */
  function watchReplay({ entry = null, data, name }) {
    if (!data || data.physics !== RIDE_VERSION) return;
    const source = entry ? entry.source : session.trailSource;
    const index = !entry ? currentIndex()
      : source === 'official' ? officialTrailEntries.indexOf(entry)
        : source === 'bonus' ? bonusTrailEntries.indexOf(entry)
          : customTrailEntries.indexOf(entry);
    if (index < 0 && source !== 'playtest') return;
    // Ghosts from before looks existed were always drawn as the player.
    const look = data.look || data.rider ? lookOf(data) : session.look;
    replay = { source, index, data, inputs: decodeInputs(data.inputs), step: 0, look, name: name || 'Replay' };
    menu.close();
    setMenuOpen(false);
    session.rideSaveId = session.saveGame?.createdAt ?? null;
    session.gameLoopStarted = true;
    restartReplay();
  }

  function currentIndex() {
    return session.trailSource === 'bonus' ? session.bonusTrailIndex
      : session.trailSource === 'custom' ? session.customTrailIndex
        : session.trailSource === 'playtest' ? 0 : session.trailIndex;
  }

  function restartReplay() {
    const { source, index } = replay;
    session.trailSource = source;
    session.bonusTrailIndex = source === 'bonus' ? index : -1;
    session.customTrailIndex = source === 'custom' ? index : -1;
    if (source === 'official') session.trailIndex = index;
    const trail = source === 'official' ? trails[index]
      : source === 'bonus' ? bonusTrailEntries[index].trail
        : source === 'custom' ? customTrailEntries[index].trail : playtestTrail;
    const marker = source === 'playtest' ? 'TEST'
      : (source === 'bonus' ? 'B' : source === 'custom' ? 'C' : '') + String(index + 1).padStart(2, '0');
    initializeTrail(trail, marker);
    // Skip the wait before the rider set off.
    replay.step = 0;
    const lead = Math.min(replay.data.startStep || 0, replay.inputs.length);
    while (replay.step < lead) stepRide(session.ride, replay.inputs[replay.step++]);
    setState('running');
    focusGame();
  }

  function endReplay() {
    replay = null;
    overlay.setReplay(null);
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
    session.trailSource = 'playtest'; session.bonusTrailIndex = -1; session.customTrailIndex = -1;
    initializeTrail(playtestTrail, 'TEST');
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
    overlay.showPause(next === 'paused', pauseHint());
    holdWakeLock(next === 'running' || next === 'ragdoll');
  }

  const focusGame = () => game.focus({ preventScroll: true });

  function startFresh() {
    // Retry means riding: during or after a replay it starts the rider's own run.
    if (replay) { rideAfterReplay(); return; }
    stopGoingBack();
    // Pressed again during a rewind, it skips to the run.
    if (rewind) { restartRewound(rewind.shown); return; }
    if (reducedMotion || session.ride.elapsed < SHORTEST_REWIND) { restartRide(); return; }
    // A run worth rewinding is played back to the start first, unless a
    // hand is on the controls, ready to go again: then it starts at once.
    if (HOLD_ACTIONS.some(action => input.down(action))) {
      sounds.rewind(FLOURISH_SECONDS);
      restartRewound(session.ride.elapsed);
    } else startRewind();
  }

  /** Starts the run again from the start line, after its rewind if it had one. */
  function restartRide() {
    rewind = null;
    flourish = null;
    delete game.dataset.rewinding;
    delete game.dataset.rewound;
    if (session.trailSource === 'playtest') loadPlaytestTrail();
    else if (session.trailSource === 'bonus') loadBonusTrail(session.bonusTrailIndex);
    else if (session.trailSource === 'custom') loadCustomTrail(session.customTrailIndex);
    else loadTrail(session.trailIndex);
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
    if (session.trailSource === 'playtest') { exitPlaytest(); return; }
    stopGoingBack();
    // The menu opens over the new run, not the old one going back.
    if (rewind) restartRide();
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
    if (action === 'restart') startFresh();
    else if (action === 'tab-prev') startGoingBack();
    else if (action === 'pause') { if (state === 'running' || state === 'paused') togglePause(); }
    else if (action === 'menu') { sounds.menuBack(); showMainMenu(); }
    else if (action === 'flip' && state === 'running' && !replay) {
      if (source) rideDevices.add(source);
      flipDirection();
    }
    // The rider is off the bike after a crash, so the lamp and interacting only work mid-ride.
    else if (action === 'lights') { if (state === 'running') toggleHeadlight(); }
    else if (action === 'fullscreen') toggleFullscreen();
    else if (action === 'interact') { if (state === 'running') interact(); }
    else if (action === 'confirm' || action === 'cancel') {
      if (state === 'paused') resumeGame();
      else if (state === 'won' && action === 'confirm') { if (replay) startFresh(); else $('primary').click(); }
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
    button.hidden = !devServerWritable || !lastRun ||!['official', 'playtest'].includes(session.trailSource);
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

  /** Rides the trail again against the ghost of the world rider just ahead. */
  async function raceRival() {
    const button = $('race-rival');
    if (session.state !== 'won' || !chase || button.disabled) return;
    const { key, name, time } = chase;
    // While the ghost downloads the button says so, with the wheel for its flag.
    const label = [...button.childNodes];
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.dataset.iconBefore = 'wheel-spin';
    button.replaceChildren('Loading ghost');
    const data = await fetchRiderGhost(key, name, time);
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.dataset.iconBefore = 'flag';
    button.replaceChildren(...label);
    // The player may have moved on while the run was on its way.
    if (session.state !== 'won' || chase?.key !== key || chase.name !== name) return;
    if (data?.physics !== RIDE_VERSION) {
      overlay.toast('Couldn’t load ' + name + '’s run · Try again', 4000);
      return;
    }
    rival = { key, name, data };
    startFresh();
  }

  /**
   * Asks whether to race the rider a challenge link names on its trail, once
   * their run has arrived, and races their ghost as the results' Race button
   * does. A player without a rider is sent to make one: a new rider starts
   * on the first trail, so a challenge there waits on it with the ghost, and
   * one further on says the trail is locked. A trail still locked for a
   * rider stays locked.
   * @param {{ trail: string, rider: string }} link
   */
  async function openChallenge(link) {
    const shipped = [...officialTrailEntries, ...bonusTrailEntries];
    const at = shipped.findIndex(entry => entry.id === link.trail);
    const rider = cleanRiderName(link.rider);
    if (at < 0 || !rider) {
      overlay.toast('That challenge is for a trail this version of the game doesn’t have', 5000);
      return;
    }
    const entry = shipped[at];
    const key = trailKey(entry);
    // Not known until the run arrives, so nothing for the cache to compare.
    const data = await fetchRiderGhost(key, rider, 0);
    // The player may have set off on a ride meanwhile.
    if (session.state !== 'menu') return;
    const official = entry.source === 'official';
    const index = official ? at : at - officialTrailEntries.length;
    const name = data?.name ?? rider;
    const where = `${trailMarker(at)} ${entry.name}`;
    /** @param {{ text: string, confirm: string }} question */
    const ask = question => menu.askConfirm({ icon: 'flag', badge: 'CHALLENGE', title: `${name} dares you`, keep: 'Not now', ...question });
    if (data?.physics !== RIDE_VERSION) {
      const text = `Couldn’t load ${name}’s run on ${where}. Check your connection, or ask for a new link.`;
      if (await ask({ text, confirm: 'Try Again' })) openChallenge(link);
      return;
    }
    const target = `Beat ${runTimeText(data.time)} on ${where}.`;
    if (official && !session.saveGame) {
      // Any trail but the first is still locked for a new rider, and riding
      // another trail drops the ghost, so only the first can wait for them.
      const text = index === 0 ? `${target} Make a rider first, and their ghost rides with you there.`
        : `${target} Make a rider first: it opens after ${officialTrailEntries[index - 1].name} in the career.`;
      if (!await ask({ text, confirm: 'Pick a Rider' })) return;
      if (index === 0) rival = { key, name, data };
      menu.showView('riders');
      return;
    }
    const bonus = official ? null : bonusUnlock(entry);
    if (official ? index > session.unlockedTrail : !bonus.open) {
      const text = official ? `${target} It opens after ${officialTrailEntries[index - 1].name} in the career.` : `${target} It’s still locked: ${bonus.hint.toLowerCase()}.`;
      if (await ask({ text, confirm: 'See Trails' })) menu.showTrails(entry.source);
      return;
    }
    if (!await ask({ text: `${target} Their run rides beside you as a ghost.`, confirm: `Race ${name}` }) || session.state !== 'menu') return;
    rival = { key, name, data };
    // The ride belongs to this rider, as one started from the menu does, so
    // the menu offers to resume it.
    session.rideSaveId = session.saveGame?.createdAt ?? null;
    startSelectedTrail(() => (official ? loadTrail(index) : loadBonusTrail(index)), official);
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
    if (session.trailSource !== 'custom') return game;
    const link = await trailShareUrl(session.trail, game).catch(() => null);
    return link && link.length <= DISCORD_LINK_LENGTH ? link : game;
  }

  function finishRun(ride) {
    chase = null;
    if (wentBack) { finishPatchedRun(ride); return; }
    if (session.trailSource === 'playtest') { finishPlaytestRun(ride); return; }
    const entry = currentTrailEntry();
    const key = trailKey(entry);
    const time = ride.elapsed;
    const official = session.trailSource === 'official';
    // Official and bonus times are save bests and go online; only official ones progress the career.
    const ranked = isRankedSource(session.trailSource);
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
      session.unlockedTrail = Math.max(session.unlockedTrail, Math.min(session.trailIndex + 1, trails.length - 1));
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
    const racedGhost = ghost?.kind ?? null;
    // A rider's ghost raced, for the share card; the player's own isn't news.
    const raced = ghost && ghost.kind !== 'own' ? { name: ghost.data.name ?? null, time: ghost.data.time, run: ghost.data, look: ghost.look } : null;
    earn(finishAchievements(finished), finishGains(finished), before);
    const medals = session.trail.medals;
    const last = session.trailIndex === trails.length - 1;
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
      official, bonus: session.trailSource === 'bonus', time, previousBest, standing: localStanding, rider: saveGame?.name, worldPending: !!submission,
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
      const slot = session.activeSaveSlot;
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
        const raceable = ahead?.replay && racedGhost !== 'world' && !(racedGhost === 'rival' && rival?.name === ahead.name);
        // Riders who have already moved on still hear how the run placed.
        // Results behind the dashboard come back with Continue, Race button and all.
        if (shown === overlay.currentResults()) chase = raceable ? { key, name: ahead.name, time: ahead.time } : null;
        const onResults = overlay.showWorldStanding(shown, standing, raceable ? ahead.name : null);
        if (!onResults && standing) {
          overlay.toast(`WORLD RANK #${standing.rank} OF ${standing.total}`, 4000);
        }
        // A new world record gets a show, but only over its own results,
        // not over the next ride.
        if (onResults && standing?.rank === 1 && standing.improved) celebrateRecord();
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

  /** Fireworks over the trail, for a run the world board has just put first. */
  function celebrateRecord() {
    fireworks.play();
    // The scene stops being drawn once the finish has settled; this wakes it.
    redraw = true;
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
          renderer.land((ride.rear.x + ride.front.x) / 2, (ride.rear.y + ride.front.y) / 2, clamp(.4 + (event.impact - HARD_LANDING_IMPACT) / 380, .4, 1));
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
          sounds.splash(event.speed);
          splashSoundCooldown = .15;
        }
        break;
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
        const ghostSplit = ghost?.data.splits?.[event.collected - 1];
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
    physicsDebug.begin({ state: session.state, time: ride.elapsed, trail: session.trail.name, source: session.trailSource, facing: ride.facing, throttle: ride.throttle }, ride.rear, ride.front);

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
    if (playtestRoute && running && !replay && ride.started) recordRoute(playtestRoute, ride, rideFocus);
    if (!replay) rewindable.note(ride, stepInput);
    if (ride.facing !== facingBefore) overlay.setDirection(ride.facing);
    physicsDebug.capture('afterVelocityConstraint', ride.rear, ride.front);
    physicsDebug.setIteration(-1);
    physicsDebug.finish(ride.rear, ride.front);

    if (ghost && ride.started && ghost.index < ghost.inputs.length) stepRide(ghost.ride, ghost.inputs[ghost.index++]);
    else if (ghost && ghost.index >= ghost.inputs.length && ghost.ride.status === 'crashed') stepRide(ghost.ride, {});

    const braking = Boolean(stepInput.braking);
    effects.terrainSpray(ride, speed, braking);
    effects.waterWake(ride, speed);
    // A pedalled bike has no engine to smoke.
    if (ride.wreck.diedAt !== null && !reducedMotion && smokingExhaust(ride)) effects.engineSmoke(ride);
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

  // Restarting with the hands off the controls plays the run back to the
  // start first (see js/rewind.js): the run as kept, and the rewind under
  // way, with how far it has got and the time it shows. With a hand on them,
  // or once one is pressed, the run starts again at once under the flourish:
  // how far it has got, and the time the timer spins down from.
  const rewindable = createRewindRecorder();
  /** @type {{ time: number, shown: number } | null} */
  let rewind = null;
  /** @type {{ time: number, from: number } | null} */
  let flourish = null;
  // The tape look keeps the rewind's time, and the flourish's.
  game.style.setProperty('--rewind-seconds', `${REWIND_SECONDS}s`);
  game.style.setProperty('--flourish-seconds', `${FLOURISH_SECONDS}s`);

  function startRewind() {
    rewind = { time: 0, shown: session.ride.elapsed };
    idleSmokeTimer = nextSmokeDelay(IDLE_SMOKE_INTERVAL);
    setState('rewinding');
    // The rider is getting back on: no more `Rider down`.
    overlay.clearToast();
    game.dataset.rewinding = '';
    sounds.rewind(REWIND_SECONDS);
    focusGame();
  }

  /**
   * Starts the run again at once, under the flourish of the tape look, the
   * timer spinning down from `from`.
   */
  function restartRewound(from) {
    restartRide();
    flourish = { time: 0, from };
    game.dataset.rewound = '';
  }

  /** Spins the timer down with the flourish `dt` seconds on, over `ride`, the new run, and ends it. */
  function stepFlourish(dt, ride) {
    flourish.time += dt;
    const left = Math.max(0, 1 - flourish.time / FLOURISH_SECONDS);
    overlay.setTimer(Math.max(ride.elapsed, flourish.from * left ** 2));
    if (left) return;
    flourish = null;
    delete game.dataset.rewound;
  }

  /** Draws the rewind `dt` seconds on, and starts the run once it is back at the start or a ride control is pressed. */
  function stepRewind(dt) {
    rewind.time += dt;
    if (rewind.time >= REWIND_SECONDS) { restartRide(); return; }
    if (HOLD_ACTIONS.some(action => input.down(action))) { restartRewound(rewind.shown); return; }
    rewind.shown = drawKept(rewindStep(rewindable.setOff, rewindable.steps, rewind.time / REWIND_SECONDS), dt).elapsed;
  }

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
      ride, run: session.ride, ghost: null, camera, effects, look: shownLook(), state: ride.ragdoll ? 'ragdoll' : 'running',
      full: session.preferences.scenery === 'full', dt, debug: debugEnabled
    });
    overlay.setTimer(ride.elapsed);
    overlay.setApples(ride.collected, ride.apples.length);
    overlay.setDirection(ride.facing);
    return ride;
  }

  // --- Going back --------------------------------------------------------------

  /**
   * Going back, under way: the step it has reached, the step it must reach
   * (a tap's worth, and before any crash), how long it has been going and
   * when the tape is next heard.
   * @type {{ step: number, least: number, held: number, nextSpool: number } | null}
   */
  let goingBack = null;
  let backKeyHeld = false;
  const SPOOL_INTERVAL = .1;

  /**
   * Plays the run backwards for as long as the key is held, from mid-ride or
   * after a crash, then waits there for the rider to carry on. It makes a bot
   * reference of a long, hard trail possible to ride, so only the dev server
   * has it. What is left is one run from the start, which replays as any
   * other does.
   */
  function startGoingBack() {
    if (!devServerWritable || replay || !['running', 'ragdoll', 'paused'].includes(session.state)) return;
    // `recorded` ends at a crash, unlike the steps kept for the rewind.
    const ridden = recorded.length;
    if (ridden <= rewindable.setOff) return;
    goingBack = {
      step: Math.min(rewindable.steps, ridden + Math.round(GO_BACK_TUMBLE / STEP)),
      least: Math.max(rewindable.setOff, ridden - Math.round(GO_BACK_TAP / STEP)),
      held: 0, nextSpool: 0,
    };
    wentBack = true;
    waitingHands = null;
    // The ghost would have to go back as well, and this run races nobody.
    ghost = null;
    overlay.setGhost(null);
    overlay.clearToast();
    haptics.stop();
    setState('rewinding');
    game.dataset.goingBack = '';
    focusGame();
  }

  /** Draws the run `dt` seconds further back, and stops once the key is let go of or the start is reached. */
  function stepGoingBack(dt) {
    const speed = goBackSpeed(goingBack.held);
    goingBack.held += dt;
    goingBack.step = Math.max(rewindable.setOff, goingBack.step - speed * dt / STEP);
    const holding = backKeyHeld || input.down('tab-prev');
    if (goingBack.step <= rewindable.setOff || (!holding && goingBack.step <= goingBack.least)) { stopGoingBack(); return; }
    if (goingBack.held >= goingBack.nextSpool) {
      sounds.spool(speed);
      goingBack.nextSpool = goingBack.held + SPOOL_INTERVAL;
    }
    drawKept(Math.round(goingBack.step), dt);
  }

  /** Cuts the run where going back has got to, and waits there for a ride control. */
  function stopGoingBack() {
    if (!goingBack) return;
    const step = Math.min(Math.round(goingBack.step), goingBack.least);
    goingBack = null;
    delete game.dataset.goingBack;
    const ride = rewindable.cut(step);
    session.ride = ride;
    recorded.length = step;
    while (playtestRoute?.at(-1)?.step > step) playtestRoute.pop();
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

  /** Draws the ride `dt` seconds on, the ride and the ghost each `alpha` of the way to their next step. */
  function drawRide(dt, alpha = 1, ghostAlpha = 1) {
    const scene = rideScene();
    // Interpolation moves the wheels but not their previous positions.
    const speed = bikeSpeed(scene.ride);
    const restore = interpolateRide(scene.ride, alpha);
    // A finished ghost is no longer stepped: hold it where it stopped.
    const restoreGhost = scene.ghost ? interpolateRide(scene.ghost, scene.ghost.status === 'won' ? 1 : ghostAlpha) : null;
    renderer.draw({
      ...scene, camera, speed, state: session.state,
      full: session.preferences.scenery === 'full', dt, debug: debugEnabled, fireworks,
      kick: kick === null ? null : kick / KICK_SECONDS
    });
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
    if (ride && !menu.isOpen() && rewind) stepRewind(dt);
    else if (ride && !menu.isOpen() && goingBack) stepGoingBack(dt);
    else if (ride && !menu.isOpen()) {
      const { state } = session;
      if (state === 'running' || state === 'ragdoll') {
        accumulator += dt;
        let steps = 0;
        while (accumulator >= STEP) {
          physicsStep(); accumulator -= STEP;
          if (session.state !== 'running' && session.state !== 'ragdoll') { accumulator = 0; break; }
          // Drop time a slow frame cannot catch up on instead of spiralling.
          if (++steps >= MAX_STEPS_PER_FRAME) { accumulator = Math.min(accumulator, STEP); break; }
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
          stepRide(ghost.ride, ghost.inputs[ghost.index++]);
          accumulator -= STEP;
        }
        accumulator = Math.min(accumulator, STEP);
      } else accumulator = 0;
      const stepping = session.state === 'running' || session.state === 'ragdoll';
      const alpha = stepping ? accumulator / STEP : 1;
      const ghostAlpha = stepping || ghostRiding() ? accumulator / STEP : 1;
      if (flourish) stepFlourish(dt, ride);
      else overlay.setTimer(ride.elapsed);
      const still = session.state === 'paused' || (session.state === 'won' && renderer.settled() && !fireworks.active() && !ghostRiding());
      if (!still || redraw) {
        redraw = false;
        drawRide(dt, alpha, ghostAlpha);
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
    if (session.state === 'won' && !wentBack && session.trailSource === 'official' && session.trailIndex < trails.length - 1) {
      openingTrail = true;
      loadTrail(session.trailIndex + 1);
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
  $('setting-fullscreen').addEventListener('click', toggleFullscreen);
  $('setting-fullscreen-group').hidden = !document.fullscreenEnabled;
  syncFullscreenSetting();
  document.addEventListener('fullscreenchange', handleFullscreenChange);
  function resize() {
    renderer.resize();
    redraw = true;
  }
  window.addEventListener('resize', () => { resize(); menu.drawBackground(); });
  // A window dragged to a screen of another pixel density keeps its size, so
  // only the renderer notices; the dashboard backdrop is redrawn for it too.
  renderer.onPixelRatioChange(() => { redraw = true; menu.drawBackground(); });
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
  const turnUpright = createTurnUpright({ onOpen: pauseGame, onControllerChange: lockOrientation });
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
