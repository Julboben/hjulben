// Main menu: savegames, trail select, leaderboard, achievements, settings and how-to-play.
import { clamp } from '../config.js';
import { trails, officialTrailEntries, bonusTrailEntries, customTrailEntries, saveBrowserTrail, browserTrailSaved } from '../trails.js';
import { createGameArt } from '../drawing.js';
import { copyPreview, drawScene, drawTrailPreview, posedRide, findClimb, findJump, finishScene } from '../scene-preview.js';
import {
  loadSaveSlots, loadActiveSlot, saveActiveSlot, createSave, deleteSave, readBest,
  readLeaderboard, LEADERBOARD_SIZE, loadPreferences, savePreferences, cleanRiderName,
  restoreOnlineSave, linkSave, readGhost, saveLook, saveGhostMode, adoptGhostSetting, loadSeenVersion, saveSeenVersion, loadSeenHowTo, saveSeenHowTo, applyCloudSave, clearSaveToken, hasNisse
} from '../storage.js';
import { DEFAULT_LOOK, RECORD_LOOK, itemsForSlot, keepIdentity, lookKey, lookParts, newlyUnlockedItems, ownedLook, randomLook, sameLook, starterLook } from '../cosmetics.js';
import { createCustomizer, createIdentityPicker, drawLook, genderBadge } from './customizer.js';
import { ONLINE_LEADERBOARD_EVENT, ONLINE_RANKING_EVENT, ONLINE_STANDINGS_EVENT, WORLD_TOP_EVENT, boardStatus, cachedRanking, rankingStatus, refreshRanking, isOnlineBoardLoading, cachedOnlineBoard, isOnlineTrail, fetchRiderGhost, settledWorldGhost, refreshOnlineBoard, onlineBoardStanding, myStanding, refreshMyStandings, WORLD_RECORDS_EVENT, queuePendingRun, flushPendingRuns, dropPendingRuns } from '../online-leaderboard.js';
import { registerRider, loginRider, deleteRider, accountErrorText, passkeysSupported, queueSaveSync, fetchCloudSave, fetchNotifications } from '../account.js';
import { NOTIFICATIONS_EVENT, lastNoticeId, markRead, notificationsFor, notify, ringsFor, setLastNoticeId, unreadCount } from '../notifications.js';
import { isSandbox } from '../local-store.js';
import { loadTheme, onThemeChange, setTheme } from '../theme.js';
import { NAME_HINT, disallowedNameChars } from '../rider-name.js';
import { RIDE_VERSION } from '../ride.js';
import { MEDALS, normalizeAuthor, normalizeTrail, validateTrail } from '../trail-schema.js';
import { markMedal, medalCoin, medalItems } from './medals.js';
import { playAgain, sparkleBurst, springLock } from './flourish.js';
import { rollLogoIn } from './logo-roll.js';
import { ACTION_LABELS, keyLabel } from '../input.js';
import { showGamepadDiagram } from './gamepad-diagram.js';
import { createMenuScene } from './menu-scene.js';
import { keyChoices, keyTextNodes } from './key-text.js';
import { canRumble } from '../haptics.js';
import { VERSION } from '../version.js';
import { RELEASES } from '../changelog.js';
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, statProgressText } from '../achievements.js';
import { titleHoliday } from '../holidays.js';
import {
  $, session, reducedMotion, reducedMotionQuery, DEFAULT_BINDINGS, DEFAULT_PREFERENCES, sanitizePreferences,
  leaderboardTrails, trailKey, nisseKey, trailMarker, timeText, runTimeText, pointsText, trailPoints, bonusUnlock, isRankedSource, lookOwner, riderLook, wornLook, lookItemHint, progressOf, unlockedOf,
  lookItemProgress, unseenGear, markGearSeen, unseenTrails, markTrailsSeen, medalsLastSeen, garageRoom, ghostMode
} from '../state.js';

// The world the Continue card shows around the rider, in world units, and
// where the rider sits in it (see drawScene).
const CARD_VIEW = { width: 120, height: 84, anchor: /** @type {[number, number]} */ ([0.5, 0.72]) };

// A medal count that has grown starts counting up this many ms after the
// achievements screen opens, once it has slid in, and changes this far into
// its medal's quick turn (.turning in game.css), as the medal comes round.
const TALLY_COUNT_DELAY = 450;
const TALLY_TURN_HALF = 210;

// Runs made without a savegame have no name.
const runnerName = name => name || 'RIDER';

/**
 * How to play's lines for the controls the player is using: their own key
 * bindings, the gamepad's buttons (fixed, see input.js), or the on-screen buttons.
 * @param {import('../input.js').InputDevice} device
 * @param {Record<string, string[]>} bindings
 * @returns {Record<string, import('./key-text.js').KeyText>} by the paragraph's id
 */
function howToText(device, bindings) {
  const air = 'Carry momentum into jumps and use small lean inputs to match the landing. ';
  const leanTip = ' to lean. Lean forward on climbs and back under hard braking.';
  if (device === 'pad') return {
    'how-gas': ['Hold ', { pad: 'RT' }, ' or ', { pad: 'A' }, ' to accelerate. Use ', { pad: 'LT' }, ' or ', { pad: 'X' }, ' to brake.'],
    'how-lean': ['Use the ', { pad: 'L-STICK' }, ' or ', { pad: 'D-PAD' }, leanTip],
    'how-air': [air + 'Press ', { pad: 'B' }, ' to turn the bike around.'],
  };
  if (device === 'touch') return {
    'how-gas': ['Hold ', { key: 'GAS' }, ' to accelerate and ', { key: 'BRAKE' }, ' to slow down, with the buttons below the game.'],
    'how-lean': ['Use ', { key: 'LEAN BACK' }, ' and ', { key: 'LEAN FWD' }, leanTip],
    'how-air': [air + 'Tap ', { key: 'TURN' }, ' to turn the bike around.'],
  };
  // A key taken by another action leaves one with none, until it is set again.
  const unset = action => [`the ${ACTION_LABELS[action].toLowerCase()} key (unset)`];
  const either = action => bindings[action].length ? keyChoices(bindings[action].map(code => ({ key: keyLabel(code) }))) : unset(action);
  const slashed = action => bindings[action].length
    ? bindings[action].flatMap((code, index) => index ? ['/', { key: keyLabel(code) }] : [{ key: keyLabel(code) }])
    : unset(action);
  return {
    'how-gas': ['Hold ', ...either('up'), ' to accelerate. Use ', ...either('down'), ' to brake.'],
    'how-lean': ['Use ', ...slashed('back'), ' and ', ...slashed('forward'), leanTip],
    'how-air': [air + 'Press ', ...either('flip'), ' to turn the bike around.'],
  };
}

/** Shows a setting's switch: on for its on value, which the knob spells out. */
export function showSwitch(button, value) {
  const on = value === button.dataset.on;
  button.setAttribute('aria-checked', String(on));
  /** @type {HTMLElement} */ (button.firstElementChild).textContent = on ? 'on' : 'off';
}

/** Loads saves and preferences into the session. */
export function loadStoredState() {
  session.preferences = sanitizePreferences(loadPreferences(DEFAULT_PREFERENCES));
  // The Ghost setting moved into saves, so it follows the rider; a choice
  // made on this device before that is kept. Synced with the next cloud check.
  adoptGhostSetting(trails.length, session.preferences.ghost, DEFAULT_PREFERENCES.ghost);
  session.saveSlots = loadSaveSlots(trails.length);
  session.activeSaveSlot = loadActiveSlot();
  session.saveGame = session.saveSlots[session.activeSaveSlot];
  if (!session.saveGame) {
    const firstOccupied = session.saveSlots.findIndex(Boolean);
    if (firstOccupied >= 0) {
      session.activeSaveSlot = firstOccupied;
      session.saveGame = session.saveSlots[firstOccupied];
      saveActiveSlot(firstOccupied);
    }
  }
  session.unlockedTrail = unlockedOf(session.saveGame);
  session.look = riderLook();
}

/**
 * @param {{
 *   sounds: any, input: any,
 *   onStartTrail: (index: number) => void,
 *   onStartBonus: (index: number) => void,
 *   onStartCustom: (index: number) => void,
 *   onClose: () => void,
 *   leftRide: () => { ride: any, ghost: any, ghostLook: any, effects: any, look: any, trails: any },
 *   riderOnScreen: () => { x: number, y: number, worldToDevice: number },
 *   onPreferences: () => void
 * }} hooks
 */
export function createMenu({ sounds, input, onStartTrail, onStartBonus, onStartCustom, onClose, onBack, leftRide, riderOnScreen, onPreferences, onWatchReplay, onRiderChange, onPetCoda }) {
  /**
   * The best time shown on a trail's card or in the trail picker: the world's
   * if the board has been fetched, else this device's. Asks for the world
   * board in the background (throttled), so the lists fill in as it arrives.
   */
  function topTime(key) {
    refreshOnlineBoard(key);
    return readLeaderboard(key)[0]?.time ?? null;
  }
  let pendingSaveSlot = 0;
  $('app-version').textContent = 'v' + VERSION;
  const holiday = titleHoliday();
  $('menu-title-hat').hidden = $('menu-title-lights').hidden = holiday !== 'christmas';
  $('menu-title-fireworks').hidden = holiday !== 'new-year';
  $('menu-title-flag').hidden = holiday !== 'constitution-day';
  let leaderboardTrail = 0;
  /** @type {import('../online-leaderboard.js').RankingSort} */
  let rankingSort = 'points';
  let creatorFromRiders = false;
  // Sandbox riders are throwaway, so they never get an online account.
  const onlineAvailable = passkeysSupported() && !isSandbox();
  let saveMode = onlineAvailable ? 'online' : 'offline';
  // The ghost a new online rider races, picked under Online.
  let newSaveGhost = DEFAULT_PREFERENCES.ghost;
  /** True while a passkey prompt or account request is in flight. */
  let accountBusy = false;

  const isOpen = () => !$('menu-screen').hidden;

  // The screens, by name: the element of each, and the home button that
  // opens it, marked in the column while it is open. Home's buttons stay on
  // screen beside the others in the column layout, so the stylesheet shows
  // and hides them by the menu's data-view rather than the hidden attribute.
  // `start` is what a screen picks when it opens, for the keys and a gamepad:
  // the thing it is about, such as the active rider or the current trail, or
  // Back on a screen with nothing else to act on.
  const backOf = view => viewElement(view).querySelector('[data-menu-back]');
  const VIEWS = {
    home: { element: 'menu-home' },
    riders: {
      element: 'menu-riders-view', button: 'menu-riders',
      start: () => $('save-slots').children[session.activeSaveSlot]?.querySelector('.save-slot'),
    },
    trails: { element: 'menu-trail-view', button: 'menu-trails', start: () => $('menu-trail-grid').querySelector('.trail-card[aria-current]') },
    leaderboard: {
      element: 'menu-leaderboard-view', button: 'menu-leaderboard',
      start: () => (showsTrailBoard() ? $('leaderboard-trail-pick') : $('leaderboard-tab-riders')),
    },
    // A new rider starts on the name; the login shortcut is for returning riders.
    save: { element: 'menu-save-view', start: () => $('new-save-name') },
    look: { element: 'menu-look-view', button: 'menu-garage', start: () => $('menu-look-view').querySelector('.look-tab[aria-selected="true"]') },
    // Before the first ride, How to play leads on to it.
    how: { element: 'menu-how-view', button: 'menu-how-to', start: () => ($('how-ride-bar').hidden ? backOf('how') : $('how-ride')) },
    settings: { element: 'menu-settings-view', button: 'menu-settings', start: () => $('menu-settings-view').querySelector('[role="tab"][aria-selected="true"]') },
    changelog: { element: 'menu-changelog-view', start: () => backOf('changelog') },
    credits: { element: 'menu-credits-view', start: () => backOf('credits') },
    achievements: { element: 'menu-achievements-view', button: 'menu-achievements', start: () => backOf('achievements') }
  };
  let currentView = 'home';
  const onHome = () => currentView === 'home';
  const viewElement = view => $(VIEWS[view].element);

  /** The home button that opens `view`, or led to it: Credits from Settings, a new rider from Riders. */
  function viewButton(view) {
    if (view === 'credits') return creditsFrom === 'settings' ? $('menu-settings') : null;
    if (view === 'save') return creatorFromRiders ? $('menu-riders') : null;
    return VIEWS[view].button ? $(VIEWS[view].button) : null;
  }

  /** Whether the stylesheet lays the menu out as a column beside the open screen (see .menu-screen in css/game.css). */
  const columnLayout = () => getComputedStyle($('menu-screen')).getPropertyValue('--menu-layout').trim() === 'column';

  // Fresh world results rebuild the board while the menu is on screen.
  window.addEventListener(ONLINE_LEADERBOARD_EVENT, () => {
    if (isOpen()) buildLeaderboard();
  });
  window.addEventListener(ONLINE_RANKING_EVENT, () => {
    if (isOpen()) buildRanking();
  });
  // The rider's places arrive after the trail picker has opened.
  window.addEventListener(ONLINE_STANDINGS_EVENT, () => {
    if (isTrailPickerOpen()) $('leaderboard-picker').querySelectorAll('.leaderboard-pick').forEach(fillPickStanding);
  });
  // A world record or title won or lost can change how the rider is drawn
  // (see recordLook) and what they may wear, such as the crown.
  window.addEventListener(WORLD_RECORDS_EVENT, event => {
    if (/** @type {CustomEvent} */ (event).detail.playerId !== session.saveGame?.playerId) return;
    const before = session.look;
    session.look = riderLook();
    if (!isOpen()) return;
    if ($('menu-look-view').hidden) updateDashboard();
    else regearGarage(before);
  });

  // Opening the board, flipping to a trail or coming back to the tab fetches
  // other riders' runs, unless the board is only seconds old.
  const BOARD_VIEW_MAX_AGE = 5_000;
  // The Leaderboard screen shows a trail's board or the riders ranking, by its tab.
  const showsTrailBoard = () => !$('leaderboard-trails').hidden;
  const isLeaderboardShown = () => isOpen() && !$('menu-leaderboard-view').hidden;
  const isBoardShown = () => isLeaderboardShown() && showsTrailBoard();
  const shownBoardKey = () => trailKey(leaderboardTrails()[leaderboardTrail]);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !isLeaderboardShown()) return;
    if (showsTrailBoard()) refreshOnlineBoard(shownBoardKey(), BOARD_VIEW_MAX_AGE);
    else refreshRanking(rankingSort, BOARD_VIEW_MAX_AGE);
  });

  // Typing a name must not reach the game's key handlers (W/A/S/D, R, Esc).
  // Escape is left alone so it still closes the menu.
  const nameInput = $('new-save-name');
  for (const type of ['keydown', 'keyup', 'keypress']) {
    nameInput.addEventListener(type, event => { if (event.key !== 'Escape') event.stopPropagation(); });
  }
  nameInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); $('new-save-next').click(); }
  });
  // Says which characters won't be kept, instead of dropping them silently.
  function showNameFeedback() {
    const bad = disallowedNameChars(nameInput.value);
    nameInput.ariaInvalid = String(bad.length > 0);
    setStatus('save-status', bad.length ? `Can’t use ${bad.join(' ')} in names. ${NAME_HINT}.` : '', bad.length > 0);
  }
  nameInput.addEventListener('input', showNameFeedback);

  /**
   * Whether there is a ride behind the menu to go back to: one opened since
   * the page loaded that still belongs to the active save. Before the rider
   * sets off on it, Continue leads back to it; after, Resume ride does.
   */
  function rideBehind() {
    if (!session.gameLoopStarted) return false;
    if (session.trailSource === 'official' && !session.saveGame) return false;
    return (session.saveGame?.createdAt ?? null) === session.rideSaveId;
  }

  /** A ride to resume: one the rider has set off on, as nothing is lost before then. */
  const canResume = () => rideBehind() && Boolean(session.ride?.started);

  function startTrail(index) {
    beforeFirstRide(() => {
      session.rideSaveId = session.saveGame?.createdAt ?? null;
      onStartTrail(index);
    });
  }

  function startBonus(index) {
    beforeFirstRide(() => {
      session.rideSaveId = session.saveGame?.createdAt ?? null;
      onStartBonus(index);
    });
  }

  function startCustom(index) {
    beforeFirstRide(() => {
      session.rideSaveId = session.saveGame?.createdAt ?? null;
      onStartCustom(index);
    });
  }

  /** Writes How to play's lines for what the player is using now; the game calls it when that changes. */
  function syncHowTo() {
    if (!isOpen() || currentView !== 'how') return;
    const lines = howToText(input.device, session.preferences.bindings);
    for (const [id, line] of Object.entries(lines)) $(id).replaceChildren(...keyTextNodes(line));
  }

  /** The ride How to play starts when its Let's ride button is pressed. */
  let rideAfterHowTo = null;

  // Riders who had already ridden before How to play showed itself have
  // played; it is only for someone's very first ride on this device.
  const hasRidden = () => session.saveSlots.some(save => save && (
    save.unlocked > 0 || Object.keys(save.bestTimes || {}).length > 0 || Object.keys(save.stats || {}).length > 0));

  /** Shows How to play before the first ride on this device, then rides. */
  function beforeFirstRide(ride) {
    if (loadSeenHowTo() || hasRidden()) { ride(); return; }
    showView('how');
    rideAfterHowTo = ride;
    $('how-ride-bar').hidden = false;
  }

  // Menu art is drawn by the game's renderer from the trails themselves, a
  // frame at a time, and kept until the rider or scenery changes; only the
  // official and bonus trails' thumbnails come drawn ahead (see trailPreview).
  // Room for the custom trails' cards plus a slot's worth of look swatches and avatars.
  const PREVIEW_CACHE_SIZE = 96;
  const previewCache = new Map();
  let previewQueue = [], previewFrame = 0;

  /** A cache key for a scene that shows the active rider. */
  function previewKey(...parts) {
    return sceneKey(...parts, lookKey(wornLook(session.look)));
  }

  /** A cache key for a scene, with the settings that change how it looks. */
  function sceneKey(...parts) {
    const { scenery, headlight } = session.preferences;
    return [...parts, scenery, headlight].join('|');
  }

  function sceneOptions() {
    return {
      look: wornLook(session.look),
      full: session.preferences.scenery === 'full',
      headlights: session.preferences.headlight !== 'off'
    };
  }

  function renderPreview(key, render) {
    let image = previewCache.get(key);
    if (!image) {
      image = document.createElement('canvas');
      render(image);
      previewCache.set(key, image);
      if (previewCache.size > PREVIEW_CACHE_SIZE) previewCache.delete(previewCache.keys().next().value);
    }
    return image;
  }

  /** Paints a cached preview now, or queues it so menus open without a stall. */
  function paintPreview(target, key, render, { now = false } = {}) {
    previewQueue = previewQueue.filter(job => job.target !== target);
    if (now || previewCache.has(key)) { copyPreview(renderPreview(key, render), target); return; }
    previewQueue.push({ target, key, render });
    previewFrame ||= requestAnimationFrame(drainPreviews);
  }

  // A preview paints a frame, and only one shown on the open screen or about
  // to be scrolled into view. The first of a trail costs a good part of a
  // second, so previews nobody sees never hold up the frames of the moving
  // backdrop: they wait until their screen opens or scrolls near (see
  // paintShownPreviews and the scroll listener).
  const onScreen = job => {
    const box = job.target.getBoundingClientRect();
    return box.width > 0 && box.bottom > -innerHeight && box.top < 2 * innerHeight;
  };
  function discardDetachedPreviews() {
    previewQueue = previewQueue.filter(job => job.target.isConnected);
  }
  function drainPreviews() {
    previewFrame = 0;
    if (!isOpen()) { previewQueue = []; return; }
    discardDetachedPreviews();
    // A preview queued as the screen opens mustn't stall its slide. If the
    // slide is cancelled, check the screen that's open then instead.
    const slide = viewElement(currentView).getAnimations().find(animation =>
      animation instanceof CSSAnimation && animation.animationName === 'menu-view-in');
    if (slide) { slide.finished.then(paintShownPreviews, paintShownPreviews); return; }
    const job = previewQueue.find(onScreen);
    if (!job) return;
    previewQueue.splice(previewQueue.indexOf(job), 1);
    copyPreview(renderPreview(job.key, job.render), job.target);
    if (previewQueue.some(onScreen)) previewFrame = requestAnimationFrame(drainPreviews);
  }
  const paintShownPreviews = () => {
    if (previewQueue.length) previewFrame ||= requestAnimationFrame(drainPreviews);
  };

  /** A rider's head, as a round avatar for the rider list and leaderboard. */
  function riderAvatar(look) {
    const avatar = document.createElement('span');
    avatar.className = 'save-avatar';
    const portrait = document.createElement('canvas');
    portrait.setAttribute('aria-hidden', 'true');
    paintPreview(portrait, sceneKey('avatar', lookKey(look)), image => drawLook(image, look, 'head'));
    avatar.append(portrait);
    return avatar;
  }

  function drawActiveSaveIllustration() {
    const canvasElement = $('active-save-bike');
    if (rideBehind()) { drawRideSnapshot(canvasElement); return; }
    if (!session.saveGame) {
      canvasElement.getContext('2d').clearRect(0, 0, canvasElement.width, canvasElement.height);
      return;
    }
    const entry = officialTrailEntries[session.unlockedTrail];
    paintPreview(canvasElement, previewKey('continue', trailKey(entry)), image => drawScene(image, {
      ...sceneOptions(), ...CARD_VIEW, trail: entry.trail
    }), { now: true });
  }

  /**
   * The ride as it was when the menu opened: the game canvas still holds its
   * last frame, so one copy, cropped to the card around the rider, is all it costs.
   * It crops as much of the world as the card's own scene shows, so the rider
   * is the same size whether the card was drawn before or after a ride, on any screen.
   */
  function drawRideSnapshot(target) {
    const source = /** @type {HTMLCanvasElement} */ ($('canvas'));
    const context = target.getContext('2d');
    context.clearRect(0, 0, target.width, target.height);
    if (!source.width || !source.height) return;
    // Placed on the rider as in the card's scene, but kept inside the frame.
    const rider = riderOnScreen();
    const aspect = CARD_VIEW.width / CARD_VIEW.height;
    const width = Math.min(CARD_VIEW.width * rider.worldToDevice, source.width, source.height * aspect);
    const height = width / aspect;
    const x = clamp(rider.x - width * CARD_VIEW.anchor[0], 0, source.width - width);
    const y = clamp(rider.y - height * CARD_VIEW.anchor[1], 0, source.height - height);
    context.imageSmoothingEnabled = false;
    context.drawImage(source, x, y, width, height, 0, 0, target.width, target.height);
  }

  // Creating a rider takes two steps: who they are (name, gender, skin), then
  // their style. The Garage changes the active rider's style later.
  const customizerHooks = { paint: paintPreview, previewKey: sceneKey, hint: lookItemHint };
  // A new rider starts in their gender's starter gear with a random hair
  // cut, colour and beard, leaning to the gender picked. Until the style is
  // changed by hand, picking another gender rolls new hair; a new skin tone
  // keeps it.
  let creatorStart = DEFAULT_LOOK;
  let creatorTouched = false;
  const rollCreatorLook = (identity, options) => {
    const { hair, hairColor, beard } = randomLook(identity);
    creatorStart = { ...starterLook(identity.gender, identity.skin), hair, hairColor, beard };
    creator.setLook(creatorStart, options);
  };
  const identityPicker = createIdentityPicker($('new-save-identity'), {
    ...customizerHooks,
    onChange: identity => {
      if (!creatorTouched && identity.gender !== creatorStart.gender) rollCreatorLook(identity);
      else {
        const look = keepIdentity(creator.look(), identity);
        if (!creatorTouched) creatorStart = look;
        creator.setLook(look);
      }
    }
  });
  const creator = createCustomizer($('new-save-look'), {
    ...customizerHooks,
    onChange: look => { creatorTouched = !sameLook(look, creatorStart); }
  });
  creator.actions.append($('create-save'));
  // The Garage offers what the active rider has unlocked, checked when it opens,
  // with what they have won since they last looked tagged NEW for the visit.
  let garageOwns = lookOwner(null);
  let garageProgress = null;
  let garageFresh = new Set();
  // The bike the Garage shows, so a newly picked one can be heard.
  let garageBike = null;
  const garage = createCustomizer($('garage-look'), {
    ...customizerHooks, onChange: changeGarage, owns: (slot, id) => garageOwns(slot, id),
    // A locked item says how close the rider is, too.
    hint: item => [lookItemHint(item), lookItemProgress(item, garageProgress)].filter(Boolean).join(' · '),
    isNew: (slot, id) => garageFresh.has(slot + ':' + id),
    onSeen: keys => markGearSeen(session.saveGame, keys),
    worn: look => wornLook(look),
    room: () => garageRoom(session.saveGame),
    onPet: calm => { sounds.woof(); if (calm) petCoda(); }
  });
  garage.actions.append($('save-look'));

  // Buttons for the whole of a screen, which wide screens put in its head,
  // beside the ✕, in reach however far it scrolls: the action bars (a
  // customizer's Random, Undo, Redo and its Save, a new rider's Next and How
  // to play's Let's Ride), with the new rider's status under them, and
  // Settings' Reset and Credits. Narrower windows keep them where the page
  // has them, which pins the action bars to the bottom (see .action-bar).
  // By button: its screen, and where it goes back to.
  const HEAD_BUTTONS = [
    [garage.actions, 'menu-look-view'], [creator.actions, 'menu-save-view'],
    [$('new-save-next-bar'), 'menu-save-view'], [$('save-status'), 'menu-save-view'],
    [$('how-ride-bar'), 'menu-how-view'], [$('leaderboard-ride-bar'), 'menu-leaderboard-view'],
    [$('reset-settings'), 'menu-settings-view'], [$('show-credits'), 'menu-settings-view'],
  ].map(([button, view]) => ({ button, view, parent: button.parentElement, before: button.nextSibling }));
  function placeHeadButtons() {
    const column = columnLayout();
    for (const { button, view, parent, before } of HEAD_BUTTONS) {
      const back = $(view).querySelector('.menu-view-head [data-menu-back]');
      if (column === (button.parentElement === back.parentElement)) continue;
      if (column) back.before(button);
      else parent.insertBefore(button, before);
    }
    // Credits was all the About section had.
    $('settings-about').hidden = column;
  }
  placeHeadButtons();
  window.addEventListener('resize', placeHeadButtons);

  function showSaveStep(step) {
    $('new-save-identity-step').hidden = step !== 1;
    $('new-save-style-step').hidden = step !== 2;
    creator.actions.hidden = step !== 2;
    $('new-save-next-bar').hidden = step !== 1;
    for (const shown of [1, 2]) {
      const tab = $('new-save-step-' + shown);
      if (step === shown) tab.setAttribute('aria-current', 'step');
      else tab.removeAttribute('aria-current');
    }
    $('new-save-title').textContent = step === 1 ? 'Who are you?' : 'Pick your style';
    if (step === 2) creator.refresh();
  }

  /** Checks the rider name before moving on; false (and a marked field) if it won't do. */
  function checkNewSaveName() {
    const name = cleanRiderName(nameInput.value);
    // Characters that won't do are named as they are typed (see the name's input listener).
    const bad = disallowedNameChars(nameInput.value).length > 0;
    if (name && !bad) return name;
    if (!bad) setStatus('save-status', 'Name your rider first.', true);
    showSaveStep(1);
    nameInput.ariaInvalid = 'true';
    nameInput.focus();
    return null;
  }

  function syncGarage() {
    $('save-look').disabled = !session.saveGame || sameLook(garage.look(), session.look);
  }

  /** A change in the Garage: a different bike revs, or rings its bell. */
  function changeGarage(look) {
    if (look.bike !== garageBike) {
      garageBike = look.bike;
      sounds.revBike(lookParts(look).bike);
    }
    syncGarage();
  }

  function openGarage() {
    if (!session.saveGame) return;
    // The rider's name, then their gender, in the rider list's symbols.
    const gender = session.look.gender === 'female' ? 'female' : 'male';
    const genderMark = genderBadge(gender);
    const genderText = document.createElement('span');
    genderText.className = 'sr-only';
    genderText.textContent = ', ' + gender;
    const name = document.createElement('span');
    name.className = 'garage-rider-name';
    name.textContent = session.saveGame.name;
    $('garage-rider').replaceChildren(name, genderText, genderMark);
    $('garage-slot').textContent = 'SAVE SLOT ' + (session.activeSaveSlot + 1);
    garageOwns = lookOwner(session.saveGame);
    garageProgress = progressOf(session.saveGame);
    garageFresh = new Set(unseenGear(session.saveGame));
    // Whether the rider still holds the world records and titles that change their look.
    refreshMyStandings();
    // Opens on the tab the rider was last on.
    garage.setLook(session.look);
    garage.refresh();
    garageBike = session.look.bike;
    syncGarage();
    showView('look');
  }

  /**
   * Gear won or lost while the Garage is open, such as the crown: a look left
   * as it was follows the saved one, now drawn as `before` wasn't, and an
   * edited look keeps its edits but gives back what the rider no longer owns.
   * The save is left alone, so a crown saved on stays on for when it is won back.
   */
  function regearGarage(before) {
    garageOwns = lookOwner(session.saveGame);
    garageProgress = progressOf(session.saveGame);
    garageFresh = new Set(unseenGear(session.saveGame));
    const draft = garage.look();
    const next = sameLook(draft, before) ? session.look : ownedLook(draft, garageOwns);
    // A new look starts the Garage's undo afresh, so undo can't bring back what was lost.
    if (!sameLook(next, draft)) garage.setLook(next);
    garage.refresh();
    syncGarage();
  }

  /** Coda petted in the Garage, which counts as on the trail: gear it wins is there to try on at once. */
  function petCoda() {
    const before = garageProgress;
    onPetCoda();
    garageProgress = progressOf(session.saveGame);
    if (newlyUnlockedItems(before, garageProgress).length) regearGarage(session.look);
  }

  /** True while the Garage shows a look that differs from the saved one. */
  function garageUnsaved() {
    return !$('menu-look-view').hidden && Boolean(session.saveGame) && !sameLook(garage.look(), session.look);
  }

  const lookConfirm = /** @type {HTMLDialogElement} */ ($('look-confirm'));
  const isLookConfirmOpen = () => lookConfirm.open;

  // Leaving the Garage with an unsaved look asks first, so Back never silently drops it.
  function setLookConfirm(open) {
    if (open && !lookConfirm.open) lookConfirm.showModal();
    else if (!open && lookConfirm.open) lookConfirm.close();
    if (open) requestAnimationFrame(() => selectControl($('look-confirm-save')));
  }

  const askDialog = /** @type {HTMLDialogElement} */ ($('ask-confirm'));
  /** The menu's question on show, if any: the Garage's or askConfirm's. */
  const openConfirm = () => (lookConfirm.open ? lookConfirm : askDialog.open ? askDialog : null);

  /**
   * Asks before something that can't be undone, in the menu's own dialog,
   * which the keys and a gamepad can answer, unlike the browser's confirm().
   * The keep button is picked first, so a double tap or a stray press never
   * confirms. A dangerous confirm is red with a bin; any other leads on with
   * an arrow. Resolves true when the player confirms.
   * @param {{ icon: string, badge: string, title: string, text: string,
   *   confirm: string, keep: string, danger?: boolean }} question
   * @returns {Promise<boolean>}
   */
  function askConfirm({ icon, badge, title, text, confirm, keep, danger = false }) {
    const opener = selectedControl();
    $('ask-confirm-badge').dataset.iconBefore = icon;
    $('ask-confirm-badge').textContent = badge;
    $('ask-confirm-title').textContent = title;
    $('ask-confirm-text').textContent = text;
    const yes = $('ask-confirm-yes');
    yes.textContent = confirm;
    yes.classList.toggle('danger', danger);
    if (danger) { yes.dataset.iconBefore = 'trash'; delete yes.dataset.iconAfter; }
    else { yes.dataset.iconAfter = 'arrow-right'; delete yes.dataset.iconBefore; }
    $('ask-confirm-no').textContent = keep.toUpperCase();
    askDialog.returnValue = '';
    askDialog.showModal();
    requestAnimationFrame(() => selectControl($('ask-confirm-no')));
    return new Promise(resolve => {
      askDialog.addEventListener('close', () => {
        // Back where the question came from, unless what was asked about has gone.
        if (opener?.isConnected && !$('menu-screen').hidden) selectControl(opener);
        resolve(askDialog.returnValue === 'yes');
      }, { once: true });
    });
  }

  function closeLookConfirm() {
    if (!isLookConfirmOpen()) return false;
    setLookConfirm(false);
    selectControl($('save-look'));
    return true;
  }

  function discardGarageLook() {
    setLookConfirm(false);
    updateDashboard();
    showView('home');
  }

  function saveGarageLook() {
    if (!session.saveGame) return;
    const saved = saveLook(session.activeSaveSlot, trails.length, garage.look(), garageOwns);
    setLookConfirm(false);
    if (!saved) return;
    session.saveSlots[session.activeSaveSlot] = saved;
    session.saveGame = saved;
    session.look = saved.look;
    queueSaveSync(saved);
    updateDashboard();
    showView('home');
  }

  function selectSaveSlot(index) {
    session.activeSaveSlot = clamp(index, 0, session.saveSlots.length - 1);
    saveActiveSlot(session.activeSaveSlot);
    session.saveGame = session.saveSlots[session.activeSaveSlot];
    session.unlockedTrail = unlockedOf(session.saveGame);
    session.look = riderLook();
    updateDashboard();
    onRiderChange();
    refreshNotifications();
    refreshMyStandings();
  }

  /** The pixel cross on a rider's delete button. */
  function closeIcon() {
    const icon = document.createElement('span');
    icon.dataset.icon = 'close';
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  /** Frees a slot on this device and moves on to another rider if it was the active one. */
  function removeSlot(index) {
    deleteSave(index, trails.length);
    session.saveSlots[index] = null;
    if (index === session.activeSaveSlot) {
      const fallback = session.saveSlots.findIndex(Boolean);
      selectSaveSlot(fallback >= 0 ? fallback : index); // also refreshes the dashboard
    } else updateDashboard();
    requestAnimationFrame(() => selectControl($('save-slots').children[index]?.querySelector('.save-slot')));
  }

  /**
   * Frees a slot, once the player says so. An online rider keeps their
   * account, so the question says what goes and what stays.
   */
  async function deleteSlot(index) {
    const save = session.saveSlots[index];
    if (!save) return;
    const account = Boolean(save.token || save.online);
    const sure = await askConfirm({
      icon: 'helmet', badge: 'RIDERS',
      title: account ? `Remove ${save.name} from this device?` : `Delete ${save.name}?`,
      text: account
        ? `${save.name} stays on the world board with every time. Log in with ${save.name}’s passkey to ride here again.`
        : `${save.name}’s progress, best times and look on this device are deleted. This can’t be undone.`,
      confirm: account ? 'Remove from device' : 'Delete rider',
      keep: `Keep ${save.name}`, danger: true,
    });
    if (sure && session.saveSlots[index] === save) removeSlot(index);
  }

  /**
   * Deletes an online rider for good: on the server (name, cloud save,
   * passkeys and world-board runs) and then from this device. The rider
   * confirms with their passkey; deleting the slot alone keeps the account.
   */
  async function deleteOnlineRider(index) {
    const save = session.saveSlots[index];
    if (!save?.token || accountBusy) return;
    const sure = await askConfirm({
      icon: 'satellite', badge: 'WORLD BOARD',
      title: `Delete ${save.name} for good?`,
      text: `${save.name}’s name, cloud save and every world board time are deleted on all devices. The name becomes free for anyone.`,
      confirm: 'Delete for good', keep: `Keep ${save.name}`, danger: true,
    });
    if (!sure || session.saveSlots[index] !== save || accountBusy) return;
    setAccountBusy(true);
    setStatus('riders-status', 'Confirm with ' + save.name + '’s passkey…');
    try {
      await deleteRider(save.token);
      dropPendingRuns(save.playerId);
      removeSlot(index);
      setStatus('riders-status', save.name + ' has been deleted from the world board. The name is free again.');
    } catch (error) {
      setStatus('riders-status', accountErrorText(error), true);
    } finally {
      setAccountBusy(false);
      buildSaveSlots();
    }
  }

  function buildSaveSlots() {
    if (!isOpen() || currentView !== 'riders') return;
    const rows = session.saveSlots.map((save, index) => {
      const row = document.createElement('div');
      row.className = 'save-slot-row';
      const button = document.createElement('button');
      button.className = 'save-slot';
      button.setAttribute('aria-pressed', String(Boolean(save) && index === session.activeSaveSlot));
      const active = save && index === session.activeSaveSlot ? ' · ACTIVE' : '';
      const mode = save ? (save.token ? ' · ONLINE' : save.online ? ' · SIGNED OUT' : ' · OFFLINE') : '';
      const gender = save?.look.gender === 'female' ? 'female' : 'male';
      const copy = document.createElement('span');
      copy.className = 'save-slot-copy';
      const label = document.createElement('span');
      label.className = 'save-label';
      label.textContent = 'SLOT ' + (index + 1) + active + mode;
      const title = document.createElement('strong');
      const detail = document.createElement('small');
      if (save) {
        // The rider's gender before their name, in the creator's symbols.
        const nameLine = document.createElement('span');
        nameLine.className = 'save-slot-name';
        const genderMark = genderBadge(gender);
        const spoken = document.createElement('span');
        spoken.className = 'sr-only';
        spoken.textContent = ', ' + gender;
        title.append(save.name, spoken);
        nameLine.append(genderMark, title);
        const next = unlockedOf(save);
        detail.textContent = (next + 1) + ' / ' + trails.length + ' trails · ' + trails[next].name;
        copy.append(label, nameLine, detail);
        button.append(riderAvatar(save.look), copy);
      } else {
        const avatar = document.createElement('span');
        avatar.className = 'save-avatar empty';
        const plus = document.createElement('span');
        plus.dataset.icon = 'plus';
        plus.setAttribute('aria-hidden', 'true');
        avatar.append(plus);
        title.textContent = 'NEW RIDER';
        detail.textContent = 'Start a fresh career in this slot';
        copy.append(label, title, detail);
        button.append(avatar, copy);
      }
      button.addEventListener('click', () => {
        if (save) { selectSaveSlot(index); showView('home'); return; }
        creatorFromRiders = true;
        showSaveCreator(index);
      });
      row.append(button);
      if (save && !save.token && onlineAvailable) {
        // A signed-out online rider logs back in; an offline one claims its name.
        const link = document.createElement('button');
        link.className = 'link-save';
        link.type = 'button';
        link.textContent = save.online ? 'LOG IN' : 'GO ONLINE';
        link.disabled = accountBusy;
        link.setAttribute('aria-label', (save.online ? 'Log ' + save.name + ' back in' : 'Take ' + save.name + ' online') + ' with a passkey');
        link.addEventListener('click', () => (save.online ? logIn('riders-status') : goOnline(index)));
        row.classList.add('has-link');
        row.append(link);
      }
      if (save?.token && onlineAvailable) {
        // × only frees the slot; this removes the rider from the server too.
        const erase = document.createElement('button');
        erase.className = 'link-save delete-online';
        erase.type = 'button';
        erase.textContent = 'DELETE ONLINE';
        erase.disabled = accountBusy;
        erase.setAttribute('aria-label', 'Delete ' + save.name + ' from the world board, for good');
        erase.addEventListener('click', () => deleteOnlineRider(index));
        row.classList.add('has-link');
        row.append(erase);
      }
      if (save) {
        const remove = document.createElement('button');
        remove.className = 'delete-save';
        remove.type = 'button';
        remove.append(closeIcon());
        remove.dataset.slot = String(index);
        remove.setAttribute('aria-label', 'Delete save slot ' + (index + 1));
        remove.addEventListener('click', () => deleteSlot(index));
        row.append(remove);
      }
      return row;
    });
    $('save-slots').replaceChildren(...rows);
  }

  function goBack() {
    if (askDialog.open) { askDialog.close(); return; }
    if (closeLookConfirm()) return;
    if (garageUnsaved()) { setLookConfirm(true); return; }
    if (!$('menu-save-view').hidden && creatorFromRiders) { showView('riders'); return; }
    if (!$('menu-credits-view').hidden && creditsFrom === 'settings') { syncSettings(); showView('settings'); return; }
    showView('home');
    updateDashboard();
  }

  /** The guide arc on the How to play art, in the UI's colour (--color-guide in css/tokens.css). */
  const guideColor = () => getComputedStyle(document.documentElement).getPropertyValue('--color-guide').trim();

  // Each card shows its move where it really happens on the official trails.
  const HOW_TO_SCENES = {
    drive: () => {
      const trail = trails[0];
      return { trail, ride: posedRide(trail) };
    },
    lean: () => {
      const climb = findClimb(trails);
      if (!climb) return HOW_TO_SCENES.drive();
      return { trail: climb.trail, ride: posedRide(climb.trail, { x: climb.x, facing: climb.facing, lean: .8 }) };
    },
    air: () => {
      const jump = findJump(trails);
      const trail = jump?.trail ?? trails[0];
      const ride = posedRide(trail, { x: jump?.x ?? trail.start.x, facing: jump?.facing ?? trail.start.facing, air: 16, ground: jump?.lip, lean: -.2 });
      // Higher in the frame, so the lip it took off from shows below.
      return { trail, ride, arc: true, anchor: [.5, .6] };
    },
    goal: () => {
      const trail = trails[0];
      return { trail, ...finishScene(trail) };
    }
  };

  function drawHowToPlayIllustrations() {
    document.querySelectorAll('[data-how-art]').forEach(canvasElement => {
      const kind = canvasElement.dataset.howArt;
      const scene = HOW_TO_SCENES[kind];
      if (!scene) return;
      paintPreview(canvasElement, previewKey('how', kind), image => {
        const { trail, ride, focus, anchor, arc } = scene();
        const view = drawScene(image, { ...sceneOptions(), trail, ride, focus, anchor, width: 240, height: 100 });
        if (!arc) return;
        // The path through the air, as a guide drawn over the scene.
        const context = image.getContext('2d');
        const scale = view.worldToDevice;
        const x = ((ride.rear.x + ride.front.x) / 2 - view.x) * scale;
        const y = ((ride.rear.y + ride.front.y) / 2 - view.y + 12) * scale;
        context.save();
        context.strokeStyle = guideColor(); context.lineWidth = 2 * scale; context.setLineDash([5 * scale, 4 * scale]);
        context.beginPath();
        if (ride.facing > 0) context.arc(x, y, 47 * scale, Math.PI * 1.1, Math.PI * 1.82);
        else context.arc(x, y, 47 * scale, Math.PI * 1.18, Math.PI * 1.9);
        context.stroke();
        context.restore();
      });
    });
  }

  // The game art keeps sprite caches per context, so each canvas gets one
  // set for its lifetime instead of a fresh one on every redraw.
  const gameArts = new WeakMap();
  const gameArtFor = context => {
    let art = gameArts.get(context);
    if (!art) gameArts.set(context, (art = createGameArt(context)));
    return art;
  };

  // Behind the menu, the ride it was opened from, as it was left, or else the
  // rider waiting at the start of the career's next trail while the camera
  // glides along it (see menu-scene.js).
  const menuScene = createMenuScene(/** @type {HTMLCanvasElement} */ ($('menu-background')));

  /**
   * Shows the backdrop's scene: over a ride that can be resumed, the ride as
   * it was left; over one not yet set off on, its trail; else the rider's
   * next trail.
   */
  function showBackdrop() {
    const left = canResume() ? leftRide() : null;
    const trail = rideBehind() ? session.trail : trails[session.unlockedTrail];
    menuScene.show(trail, left?.look ?? wornLook(session.look), session.preferences.headlight !== 'off', left);
  }

  /**
   * The camera's point across the backdrop, as a fraction of its width: in
   * the column layout the trail is seen beside the column, so the middle of
   * that part of the screen.
   */
  function backdropFocus(bounds) {
    const column = columnLayout() ? document.querySelector('.menu-column')?.getBoundingClientRect() : null;
    return column ? (column.right - bounds.left + bounds.width) / 2 / bounds.width : 0.5;
  }

  /** Draws the backdrop `dt` seconds on from the last frame, or the flight it is part of. */
  function drawBackground(dt = 0) {
    // The animation already picks up changes to the scene and screen size on its next frame.
    if (!isOpen() || (backgroundFrame && !reducedMotion)) return;
    if (flight) { fly(dt); return; }
    showBackdrop();
    const bounds = $('menu-background').getBoundingClientRect();
    menuScene.draw({
      viewWidth: Math.round(bounds.width), viewHeight: Math.round(bounds.height),
      dt, focus: backdropFocus(bounds), full: session.preferences.scenery === 'full',
      // Only home beside the column shows the trail clearly; everywhere else
      // it sits behind a veil, drawn more coarsely, and behind an open screen
      // it drifts slower too.
      sharp: columnLayout() && onHome(), pace: onHome() ? 1 : 0.5
    });
  }

  // The trail moves while the menu is open. The browser holds animation
  // frames in a hidden tab, so the loop pauses there too, and the frame after
  // a long pause steps on as little as any other.
  let backgroundFrame = 0;
  reducedMotionQuery.addEventListener('change', () => {
    if (isOpen() && !reducedMotion) animateBackground();
  });
  function animateBackground() {
    if (backgroundFrame || reducedMotion) return;
    let last = performance.now();
    const step = now => {
      backgroundFrame = 0;
      if (!isOpen()) return;
      if (reducedMotion) {
        // Turned on mid-flight, it lands the flight at once rather than leave it hanging.
        if (flight) { flight.time = flight.duration; fly(0); }
        return;
      }
      drawBackground(Math.min(0.05, Math.max(0, now - last) / 1000));
      last = now;
      backgroundFrame = requestAnimationFrame(step);
    };
    backgroundFrame = requestAnimationFrame(step);
  }

  // The camera flies between the backdrop and the ride's own view: into the
  // ride when the trail the backdrop shows is started or gone back to, with
  // the menu fading off it, and out of a ride behind the menu as it opens
  // over it, which can be used at once. The renderer only draws whole device
  // pixels per art pixel, so the backdrop is drawn at its own and its canvas
  // stretched to the zoom between. It draws just the world its part of the
  // screen shows, which narrows from the whole menu to the ride's canvas or
  // widens back, as the sky, sun and stars are placed by the view's size.
  let flight = null;
  // The seconds a flight takes: longer the farther the backdrop's camera has
  // glided from the rider, up to the most.
  const FLIGHT = { least: 0.7, most: 1.4, perWorldUnit: 1 / 3000 };

  /** Whether the backdrop shows `trail`, so starting it can fly into the ride. */
  const showsTrail = trail => isOpen() && !reducedMotion && menuScene.trail === trail;

  /**
   * Where a canvas drawn with `view` (see the renderer's lastView) is on
   * screen, and where it puts the world there: the CSS pixels per world
   * unit, and the world's origin on screen.
   */
  function placement(canvas, view) {
    const box = canvas.getBoundingClientRect();
    const scale = view.worldToDevice * box.width / canvas.width;
    return { box, scale, x: box.left - view.x * scale, y: box.top - view.y * scale };
  }

  /**
   * Starts a flight from placement `from` to `to`, turning on the middle of
   * `ride`, the ride's placement; `out` of the ride or into it, which the
   * menu can't be used during. Resolves with the backdrop's clocks (see the
   * menu scene's) once it has landed. It takes over from a flight out that
   * hasn't landed yet, from where that has got to.
   */
  function startFlight(from, to, ride, out) {
    const anchor = { x: ride.box.left + ride.box.width / 2, y: ride.box.top + ride.box.height / 2 };
    const start = { x: (anchor.x - from.x) / from.scale, y: (anchor.y - from.y) / from.scale };
    const end = { x: (anchor.x - to.x) / to.scale, y: (anchor.y - to.y) / to.scale };
    const duration = clamp(FLIGHT.least + Math.hypot(end.x - start.x, end.y - start.y) * FLIGHT.perWorldUnit, FLIGHT.least, FLIGHT.most);
    $('menu-screen').dataset.flying = out ? 'out' : 'in';
    $('menu-screen').inert = !out;
    return new Promise(resolve => {
      flight = { from, to, anchor, start, end, duration, out, time: 0, screen: $('menu-screen').getBoundingClientRect(), resolve };
    });
  }

  /**
   * Flies from the backdrop into `view`, the ride as drawn on `canvas`
   * (see the game's rideView), which the menu covers; resolves with the
   * backdrop's clocks when the ride can take over, and the menu closes.
   */
  function flyInto({ canvas, view }) {
    const ride = placement(canvas, view);
    return startFlight(placement($('menu-background'), menuScene.lastView()), ride, ride, false);
  }

  /**
   * Flies out of a ride, `view` as drawn on `canvas` at `clock` (see the
   * game's rideView), to the backdrop resting on it, behind the menu as it
   * opens: on the rider where they were left, or waiting at the start.
   */
  function flyOutOf({ canvas, view, clock }) {
    showBackdrop();
    menuScene.setClock(clock);
    const screen = $('menu-screen').getBoundingClientRect();
    const rest = menuScene.restingView(Math.round(screen.width), Math.round(screen.height), backdropFocus(screen));
    const scale = screen.width / rest.width;
    const ride = placement(canvas, view);
    return startFlight(ride, { box: screen, scale, x: screen.left - rest.x * scale, y: screen.top - rest.y * scale }, ride, true);
  }

  /** Puts the backdrop back as the menu shows it, after a flight. */
  function endFlight() {
    flight = null;
    delete $('menu-screen').dataset.flying;
    $('menu-screen').inert = false;
    $('menu-background').removeAttribute('style');
  }

  /** Draws the flight `dt` seconds on, and lands it once it is there. */
  function fly(dt) {
    const { from, to, anchor, start, end, duration, out, screen, resolve } = flight;
    if (flight.time >= duration) {
      resolve(menuScene.clocks());
      // Into the ride, the menu waits to close; out of it, the backdrop is the menu's again.
      if (out) { endFlight(); drawBackground(); }
      return;
    }
    flight.time = Math.min(duration, flight.time + dt);
    const t = flight.time / duration;
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    const along = (a, b) => a + (b - a) * eased;
    // The zoom grows by the same factor every frame, so it feels even.
    const scale = from.scale * (to.scale / from.scale) ** eased;
    const centre = { x: along(start.x, end.x), y: along(start.y, end.y) };
    const left = along(from.box.left, to.box.left), top = along(from.box.top, to.box.top);
    menuScene.draw({
      viewWidth: Math.ceil(along(from.box.width, to.box.width) / scale),
      viewHeight: Math.ceil(along(from.box.height, to.box.height) / scale),
      dt, full: session.preferences.scenery === 'full', sharp: true,
      at: { x: centre.x - (anchor.x - left) / scale, y: centre.y - (anchor.y - top) / scale }
    });
    const backdrop = $('menu-background'), drawn = menuScene.lastView().worldToDevice;
    Object.assign(backdrop.style, {
      inset: 'auto', left: `${left - screen.left}px`, top: `${top - screen.top}px`,
      width: `${backdrop.width / drawn * scale}px`, height: `${backdrop.height / drawn * scale}px`
    });
  }

  function updateDashboard() {
    const hasSave = Boolean(session.saveGame);
    // One orange card: resume the ride going on, else continue the ride
    // waiting at its start or the save, else Start riding takes its place.
    // Retry is in the game's own controls. Either way it names the trail it
    // leads to, the one behind the menu. The rider's name says whose career
    // it is, the more so on a shared device; then the trail's number, out of
    // the career's when continuing it. Resume ride keeps to the number, so the
    // line fits a small phone.
    const behind = rideBehind(), resumable = canResume();
    $('active-save-label').textContent = resumable ? 'RESUME RIDE' : 'CONTINUE';
    const at = behind ? currentLeaderboardTrail() : session.unlockedTrail;
    $('active-save-title').textContent = behind ? session.trail.name : hasSave ? trails[at].name : '';
    const career = !resumable && at < officialTrailEntries.length;
    const number = `Trail ${trailMarker(at)}` + (career ? ` of ${officialTrailEntries.length}` : '');
    $('active-save-progress').textContent = behind || hasSave ? [session.saveGame?.name, number].filter(Boolean).join(' · ') : '';
    // A first visit leads to Start riding; trails saved in this browser, such
    // as one opened from a share link, can still be ridden without a rider.
    $('menu-trails').hidden = !hasSave && !customTrailEntries.some(entry => entry.storage === 'browser');
    $('menu-continue').hidden = !hasSave && !behind;
    $('menu-first-ride').hidden = hasSave;
    $('menu-first-ride').classList.toggle('menu-action-primary', !behind);
    $('menu-riders').hidden = !hasSave;
    $('menu-garage').hidden = !hasSave;
    $('garage-new-badge').hidden = !hasSave || !unseenGear(session.saveGame).length;
    $('menu-achievements').hidden = !hasSave;
    if (hasSave) $('menu-achievements-detail').textContent = earnedCount(progressOf(session.saveGame)) + ' / ' + ACHIEVEMENTS.length + ' earned';
    buildSaveSlots();
    drawBackground();
    drawActiveSaveIllustration();
    if (currentView === 'how') drawHowToPlayIllustrations();
    if (currentView === 'trails') buildTrailCards();
    syncBell();
  }

  /**
   * The controls in `area` the keys and a gamepad can pick. Skips those in
   * hidden parts, such as another tab's panel, and ones the stylesheet hides,
   * such as the trail editor on touch screens.
   */
  const pickable = area => [...area.querySelectorAll('button:not([disabled]), input:not([disabled])')]
    .filter(control => !control.closest('[hidden]') && control.getClientRects().length > 0);

  function controls() {
    const question = openConfirm();
    if (question) return [...question.querySelectorAll('button')];
    if (panel.open) return [...panel.querySelectorAll('button')];
    const list = pickable(viewElement(currentView));
    // The bell sits above the home view's buttons, so up from the first reaches it.
    return $('notification-bell').hidden ? list : [$('notification-bell'), ...list];
  }

  const selectedControl = () => $('menu-screen').querySelector('.menu-selected');

  /** Marks `control`, or nothing, as the selection. */
  function markSelected(control) {
    const before = selectedControl();
    if (control === before) return;
    before?.classList.remove('menu-selected');
    control?.classList.add('menu-selected');
    if (control === $('menu-continue')) hopArrow();
  }

  /** Continue's arrow hops forward, but not behind the start-up screen. */
  function hopArrow() {
    if (!('booting' in $('game').dataset)) playAgain($('menu-continue'), 'hopping');
  }

  /** The logo's wheel rolls in as the game opens on home, and Continue's arrow hops as it stops. */
  function rollIn() {
    if (!isOpen() || !onHome()) return;
    rollLogoIn($('menu-logo'), $('menu-screen'), () => {
      if (selectedControl() === $('menu-continue')) hopArrow();
    });
  }

  /** Picks `control`, scrolling it into view unless `scroll` is false, as for the mouse pointing at it. */
  function selectControl(control, { scroll = true } = {}) {
    markSelected(control);
    if (!control) return;
    control.focus({ preventScroll: !scroll });
  }

  // In the column layout home's buttons stay beside the open screen: up and
  // down move within the side the selection is on, left and right cross over.
  const inColumn = control => columnLayout() && !onHome() && Boolean(control) && $('menu-home').contains(control);

  function moveSelection(direction) {
    const selected = selectedControl();
    const list = inColumn(selected) ? pickable($('menu-home')) : controls();
    if (!list.length) return false;
    const current = list.indexOf(selected);
    const next = current < 0 ? 0 : (current + direction + list.length) % list.length;
    selectControl(list[next]);
    sounds.menuMove();
    return true;
  }

  /** Crosses to the column (`toColumn`) or to the open screen; false when the selection is already there. */
  function crossOver(toColumn) {
    if (!columnLayout() || onHome() || openConfirm() || panel.open) return false;
    if (inColumn(selectedControl()) === toColumn) return false;
    const opener = viewButton(currentView);
    const target = toColumn
      ? (opener && !opener.hidden ? opener : pickable($('menu-home'))[0])
      : controls().find(control => !control.closest('.menu-view-head')) ?? controls()[0];
    if (!target) return false;
    selectControl(target);
    sounds.menuMove();
    return true;
  }

  /** LB / RB on a gamepad: the previous or next tab of the open view's tab bar, wrapping round. */
  function stepTab(direction) {
    if (openConfirm()) return;
    const tablist = [...document.querySelectorAll('.menu-view:not([hidden]) [role="tablist"]')]
      .find(list => !list.closest('[hidden]'));
    if (!tablist) return;
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    const current = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
    const next = /** @type {HTMLElement} */ (tabs[(current + direction + tabs.length) % tabs.length]);
    next.click();
    selectControl(next);
  }

  /** Settings tabs; the one picked stays picked for the next visit. */
  function showSettingsTab(picked) {
    document.querySelectorAll('#menu-settings-view [role="tab"]').forEach(tab => {
      tab.setAttribute('aria-selected', String(tab === picked));
      $(tab.getAttribute('aria-controls')).hidden = tab !== picked;
    });
    if (!$('settings-controls').hidden) {
      buildKeyBindings();
      // The diagram follows the connected pad itself once it has been drawn.
      const figure = $('gamepad-diagram');
      if (!figure.firstElementChild) showGamepadDiagram(figure, input.connectedGamepad);
    }
  }

  // --- History ---------------------------------------------------------------
  // Each view, and the menu itself over a paused ride, gets a history entry,
  // so a phone's back gesture goes back a view instead of leaving the game.
  // View-to-view moves replace the entry, so at most two are ever added.
  // The URL never changes: a share link's hash was already replaced by main.js.
  let fromHistory = false;
  const historyTag = view => ({ hjulben: view });
  function pushView(view) {
    if (fromHistory || typeof history.pushState !== 'function') return;
    const current = history.state?.hjulben;
    if (current && current !== 'menu') history.replaceState(historyTag(view), '');
    else history.pushState(historyTag(view), '');
  }
  /**
   * A ride started from the dashboard gets a history entry of its own, so a
   * phone's back gesture reaches the game (which opens the menu) rather
   * than leaving the page with the ride.
   */
  function markRideStarted() {
    if (typeof history.pushState !== 'function' || history.state?.hjulben) return;
    history.pushState(historyTag('ride'), '');
  }
  function markMenuOpen() {
    if (!rideBehind() || typeof history.pushState !== 'function') return;
    if (history.state?.hjulben) history.replaceState(historyTag('menu'), '');
    else history.pushState(historyTag('menu'), '');
  }
  window.addEventListener('popstate', () => {
    // A flight into the ride lands in it whatever happens on the way.
    if (flight && !flight.out) return;
    // Mid-ride, a phone's back gesture opens the menu, as Escape does.
    if (!isOpen()) { if (session.gameLoopStarted) onBack?.(); return; }
    fromHistory = true;
    try {
      if (closeNotifications()) return;
      if (closeTrailPicker(true)) return;
      if (!onHome()) goBack();
      else onClose();
    } finally {
      fromHistory = false;
    }
  });

  function clearViewCards(view) {
    if (view === 'trails') $('menu-trail-grid').replaceChildren();
    else if (view === 'riders') $('save-slots').replaceChildren();
    else return;
    // A queued preview would keep its detached card alive.
    discardDetachedPreviews();
  }

  function showView(view) {
    setTrailPicker(false);
    setLookConfirm(false);
    if (askDialog.open) askDialog.close();
    if (panel.open) panel.close();
    if (view !== 'home') pushView(view);
    const closing = currentView;
    currentView = view;
    if (closing !== view) clearViewCards(closing);
    $('menu-screen').dataset.view = view;
    for (const name of Object.keys(VIEWS)) if (name !== 'home') viewElement(name).hidden = name !== view;
    if (view !== 'credits') stopCredits();
    document.querySelectorAll('#menu-home [aria-current]').forEach(button => button.removeAttribute('aria-current'));
    viewButton(view)?.setAttribute('aria-current', 'page');
    // Opened by hand, How to play has no ride waiting; either way it has been seen.
    rideAfterHowTo = null;
    $('how-ride-bar').hidden = true;
    if (view === 'how') { syncHowTo(); drawHowToPlayIllustrations(); saveSeenHowTo(); }
    if (view === 'riders') buildSaveSlots();
    syncBell();
    const opened = viewElement(view);
    paintShownPreviews();
    // Each screen opens at its top, whichever of the two scrolls it.
    $('menu-scroll').scrollTop = 0;
    const body = opened.querySelector('.menu-view-body');
    if (body) body.scrollTop = 0;
    requestAnimationFrame(() => {
      // Back home, the button of the screen just closed stays picked, so the
      // keys and a gamepad carry on from where they were.
      const opener = view === 'home' ? viewButton(closing) : null;
      if (opener && !opener.hidden) { selectControl(opener); return; }
      const start = VIEWS[view].start?.();
      selectControl(start && controls().includes(start) ? start : controls()[0]);
    });
  }

  /**
   * Opens the menu, over `ride` if it is opened from one: its canvas, view
   * and clock (see flyOutOf), which the backdrop flies out of.
   */
  function open(ride = null) {
    // Home first, while the menu is hidden: shown on the screen it closed on,
    // as when a trail is picked from Trails, it would be drawn with that
    // screen's veil for a moment, which then fades.
    showView('home');
    $('menu-screen').hidden = false;
    markMenuOpen();
    // Catches up with a cloud look that arrived while riding.
    if (session.saveGame) session.look = riderLook();
    syncWhatsNew();
    if (ride && rideBehind() && !reducedMotion) flyOutOf(ride);
    updateDashboard();
    animateBackground();
    requestAnimationFrame(selectFirst);
    refreshCloudSave();
    refreshNotifications();
    refreshMyStandings();
  }

  /** Selects home's first button: back to the ride, or on with the rider. */
  const selectFirst = () => selectControl($(rideBehind() || session.saveGame ? 'menu-continue' : 'menu-first-ride'));

  /**
   * Pulls the active online rider's look and progress from the cloud, so a
   * change made on another device shows up here without logging in again.
   */
  async function refreshCloudSave() {
    const slot = session.activeSaveSlot;
    const token = session.saveGame?.token;
    const playerId = session.saveGame?.playerId;
    if (!token) return;
    const cloud = await fetchCloudSave(token, playerId);
    // The rider may have switched slots, signed out, or left the menu
    // meanwhile. (The token itself may have been renewed by this very fetch,
    // so it is the rider that is compared, not the token.)
    if (!cloud || session.activeSaveSlot !== slot || session.saveGame?.playerId !== playerId || !session.saveGame?.token) return;
    if ('signedOut' in cloud) {
      clearSaveToken(slot, trails.length);
      session.saveSlots = loadSaveSlots(trails.length);
      session.saveGame = session.saveSlots[slot];
      buildSaveSlots();
      return;
    }
    const result = applyCloudSave(slot, trails.length, cloud);
    if (!result) return;
    if (result.ahead) queueSaveSync(result.save);
    if (!result.changed) return;
    session.saveSlots[slot] = result.save;
    session.saveGame = result.save;
    session.unlockedTrail = unlockedOf(result.save);
    // Mid-ride the rider keeps their look until they are back in the menu.
    if (!isOpen()) return;
    session.look = riderLook();
    // An open Garage keeps the look being edited; Home and the rest redraw.
    if ($('menu-look-view').hidden) updateDashboard();
  }

  function close() {
    cancelAnimationFrame(backgroundFrame);
    backgroundFrame = 0;
    setLookConfirm(false);
    if (askDialog.open) askDialog.close();
    if (panel.open) panel.close();
    $('menu-screen').hidden = true;
    clearViewCards(currentView);
    if (flight) endFlight();
    menuScene.forgetRide();
  }

  // Riders from an earlier version get a NEW badge on What's new until they
  // open it. Brand-new players have nothing to catch up on.
  function syncWhatsNew() {
    let seen = loadSeenVersion();
    if (seen === null && !session.saveSlots?.some(Boolean)) {
      seen = VERSION;
      saveSeenVersion(seen);
    }
    $('whats-new-badge').hidden = seen === VERSION;
    // A new version is news for everyone on the device, once.
    const title = 'Hjulben v' + VERSION;
    if (seen !== VERSION && notificationsFor(null).find(item => item.key === 'version')?.title !== title) {
      notify({
        key: 'version', playerId: null, label: 'NEW VERSION', title,
        text: 'See what’s new in the changelog.', icon: 'update', opens: { view: 'changelog' },
      });
    }
  }

  const CHANGE_LABELS = { 'heads-up': 'HEADS UP', new: 'NEW', improved: 'IMPROVED', fixed: 'FIXED' };

  function buildChangelog() {
    const releases = RELEASES.map((release, index) => {
      const article = document.createElement('article');
      article.className = 'changelog-release';
      const head = document.createElement('header');
      const title = document.createElement('h4');
      title.textContent = 'v' + release.version;
      if (index === 0) {
        const latest = document.createElement('span');
        latest.className = 'changelog-latest';
        latest.textContent = 'LATEST';
        title.append(' ', latest);
      }
      const date = document.createElement('time');
      date.dateTime = release.date;
      date.textContent = new Date(release.date + 'T12:00:00')
        .toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
      head.append(title, date);
      const list = document.createElement('ul');
      for (const change of release.changes) {
        const item = document.createElement('li');
        const type = document.createElement('b');
        type.className = 'changelog-type';
        type.dataset.type = change.type;
        type.textContent = CHANGE_LABELS[change.type] || change.type.toUpperCase();
        const text = document.createElement('span');
        text.textContent = change.text;
        item.append(type, text);
        list.append(item);
      }
      article.append(head, list);
      return article;
    });
    $('changelog-list').replaceChildren(...releases);
  }

  // --- Notifications ---------------------------------------------------------
  // The bell in the home view's corner counts what the rider hasn't seen, and
  // drops down a panel with the log (see notifications.js). Opening it reads all.

  const panel = /** @type {HTMLDialogElement} */ ($('notification-panel'));
  const riderId = () => session.saveGame?.playerId ?? null;
  // What was unread when it came into the panel: still marked new while it is
  // open, though opening it has read it.
  let newInPanel = new Set();
  // In English like the rest of the game, whatever the browser's language.
  const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  function agoText(at) {
    const minutes = Math.round((at - Date.now()) / 60000);
    if (minutes > -1) return 'just now';
    if (minutes > -60) return relativeTime.format(minutes, 'minute');
    const hours = Math.round(minutes / 60);
    if (hours > -24) return relativeTime.format(hours, 'hour');
    return relativeTime.format(Math.round(hours / 24), 'day');
  }

  function syncBell() {
    const count = unreadCount(riderId());
    $('notification-bell').hidden = !isOpen() || !onHome();
    $('notification-bell').setAttribute('aria-label', count ? `Notifications, ${count} unread` : 'Notifications');
    $('notification-count').hidden = !count;
    $('notification-count').textContent = count > 9 ? '9+' : String(count);
    // Something new rings it, once, when the rider can see it.
    if (!$('notification-bell').hidden && ringsFor(riderId()) && !reducedMotion) playAgain($('notification-bell'), 'ringing');
  }

  function buildNotifications() {
    const items = notificationsFor(riderId());
    for (const item of items) if (!item.read) newInPanel.add(item.key);
    $('notification-list').replaceChildren(...items.map(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'notification' + (newInPanel.has(item.key) ? ' unread' : '');
      const icon = document.createElement('span');
      icon.dataset.icon = item.icon;
      icon.setAttribute('aria-hidden', 'true');
      const copy = document.createElement('span');
      copy.className = 'notification-copy';
      const label = document.createElement('small');
      label.textContent = item.label + ' · ' + agoText(item.at);
      const title = document.createElement('strong');
      title.textContent = item.title;
      const text = document.createElement('span');
      text.replaceChildren(...keyTextNodes(item.text));
      copy.append(label, title, text);
      button.append(icon, copy);
      button.addEventListener('click', () => openNotification(item));
      return button;
    }));
    $('notification-empty').hidden = items.length > 0;
  }

  function openNotifications() {
    newInPanel = new Set();
    buildNotifications();
    // The panel hangs from the bell, wherever the menu's frame puts it, and
    // ends inside the frame.
    const bell = $('notification-bell').getBoundingClientRect();
    const frame = $('menu-screen').getBoundingClientRect();
    panel.style.setProperty('--drop-top', `${bell.bottom + 12}px`);
    panel.style.setProperty('--drop-right', `${innerWidth - bell.right}px`);
    panel.style.setProperty('--drop-bottom', `${innerHeight - frame.bottom + 14}px`);
    panel.style.setProperty('--notch-right', `${bell.width / 2 - 7}px`);
    panel.showModal();
    pushView('notifications');
    // Read once shown: the bell clears, while the list still marks what was new.
    markRead(riderId());
    requestAnimationFrame(() => selectControl(controls().find(button => button.id !== 'notification-close') ?? $('notification-close')));
  }

  function closeNotifications() {
    if (!panel.open) return false;
    panel.close();
    return true;
  }

  /** Goes where an entry points: the menu view it is about, or a trail's world board. */
  function openNotification(item) {
    const { opens } = item;
    if (opens.view === 'achievements') { buildAchievements(); showView('achievements'); }
    else if (opens.view === 'garage') { closeNotifications(); openGarage(); }
    else if (opens.view === 'trails') showTrails(opens.tab);
    else if (opens.view === 'changelog') showChangelog();
    else if (opens.view === 'leaderboard') {
      // By catalog id: the board for the trail as it is now, even after a change.
      const id = opens.trail.replace(/@.*/, '');
      const index = leaderboardTrails().findIndex(entry => entry.id === id);
      if (index >= 0) leaderboardTrail = index;
      showLeaderboardTab('trails');
      showView('leaderboard');
    } else if (opens.view === 'riders') {
      // The news is about the ranking by points.
      rankingSort = 'points';
      showLeaderboardTab('riders');
      showView('leaderboard');
    }
  }

  /**
   * A log entry for the server's news about another rider's run on one of
   * this rider's trails: one entry per kind and trail, opening its board.
   */
  function boardNotice(playerId, notice, { label, icon, text }) {
    const trail = String(notice.trail);
    const id = trail.replace(/@.*/, '');
    const rival = cleanRiderName(notice.name) || 'Another rider';
    return {
      key: `${notice.kind}:${playerId}:${id}`, playerId, at: Number(notice.at) || Date.now(), label, icon,
      title: leaderboardTrails().find(entry => entry.id === id)?.name ?? 'A trail', text: text(rival),
      opens: { view: 'leaderboard', trail },
    };
  }

  const BOARD_NOTICES = {
    'record-lost': notice => ({
      label: 'WORLD RECORD LOST', icon: 'crown',
      // The record that changes its holder's look takes it along, if they wear the curls.
      text: rival => `${rival} beat your world record with ${runTimeText(Number(notice.time))}, ahead of your ${runTimeText(Number(notice.was))}.`
        + (String(notice.trail).replace(/@.*/, '') === RECORD_LOOK.trail && riderLook()[RECORD_LOOK.slot] === RECORD_LOOK.id
          ? ' Your curls lose their hairspray shine.' : ''),
    }),
    'top-ten-lost': notice => ({
      label: 'OUT OF THE TOP TEN', icon: 'arrow-down',
      text: rival => `${rival} pushed you out of the top ten with ${runTimeText(Number(notice.time))}.`,
    }),
  };

  /**
   * A log entry for the server's news that another rider's run pushed this
   * one out of the world top ten. Only the latest is kept; it opens the
   * ranking.
   */
  function rankingNotice(playerId, notice) {
    const rival = cleanRiderName(notice.name) || 'Another rider';
    const gap = Number(notice.gap);
    return {
      key: `${notice.kind}:${playerId}`, playerId, at: Number(notice.at) || Date.now(),
      label: 'OUT OF THE WORLD TOP 10', icon: 'arrow-down', title: 'World ranking',
      text: `${rival}’s run put you at #${Number(notice.rank)}, ${gap} ${gap === 1 ? 'point' : 'points'} from the top ten.`,
      opens: { view: 'riders' },
    };
  }

  // A rider's own run that takes them into the world top ten, or to first
  // place, is kept in the log too, after the results screen has cheered it.
  window.addEventListener(WORLD_TOP_EVENT, event => {
    const { playerId, trail, rank } = /** @type {CustomEvent} */ (event).detail;
    if (!playerId) return;
    const id = trail.replace(/@.*/, '');
    const name = leaderboardTrails().find(entry => entry.id === id)?.name ?? 'a trail';
    notify({
      key: `world-top:${playerId}`, playerId, label: rank === 1 ? 'WORLD NO. 1' : 'WORLD TOP 10', icon: 'crown',
      title: 'World ranking', text: `Your run on ${name} took you to #${rank} in the world.`, opens: { view: 'riders' },
    });
  });

  let fetchingNotifications = false;
  // Asked again while fetching, maybe for another rider: fetch once more after.
  let notificationsAskedAgain = false;

  /** Takes the active online rider's news from the server into the log. */
  async function refreshNotifications() {
    if (fetchingNotifications) { notificationsAskedAgain = true; return; }
    const save = session.saveGame;
    if (!save?.token) return;
    fetchingNotifications = true;
    try {
      let page;
      do {
        page = await fetchNotifications(save.token, save.playerId, lastNoticeId(save.playerId));
        for (const notice of page?.notices ?? []) {
          const kind = BOARD_NOTICES[notice.kind];
          if (kind) notify(boardNotice(save.playerId, notice, kind(notice)));
          // A lost record may change the rider's look.
          if (notice.kind === 'record-lost') refreshMyStandings({ fresh: true });
          else if (notice.kind === 'ranking-top-ten-lost') notify(rankingNotice(save.playerId, notice));
          setLastNoticeId(save.playerId, notice.id);
        }
      } while (page?.more);
    } finally {
      fetchingNotifications = false;
      if (notificationsAskedAgain) { notificationsAskedAgain = false; refreshNotifications(); }
    }
  }

  $('notification-bell').addEventListener('click', openNotifications);
  // Not left on, or it would ring again each time the bell is shown.
  $('notification-bell').addEventListener('animationend', () => $('notification-bell').classList.remove('ringing'));
  $('notification-close').addEventListener('click', closeNotifications);
  // A click on the menu outside the panel lands on its backdrop, and closes it.
  panel.addEventListener('click', event => { if (event.target === panel) closeNotifications(); });
  panel.addEventListener('close', () => {
    syncBell();
    if (isOpen() && onHome()) selectControl($('notification-bell'));
  });
  window.addEventListener(NOTIFICATIONS_EVENT, () => {
    syncBell();
    // News that arrives while the panel is open shows there, and counts as read.
    if (panel.open && unreadCount(riderId())) { buildNotifications(); markRead(riderId()); }
  });

  // --- Credits ---------------------------------------------------------------

  /** Where the credits were opened from, so Back returns there: Settings, or home after the career. */
  let creditsFrom = 'settings';
  let creditsRoll = null;

  /** Bonus trail makers, from the trails' own author credit, so a new maker is listed automatically. */
  function bonusTrailMakers() {
    const makers = new Map();
    for (const entry of bonusTrailEntries) {
      const author = entry.trail.author?.trim();
      if (!author) continue;
      if (!makers.has(author)) makers.set(author, []);
      makers.get(author).push(entry.trail.name);
    }
    return [...makers];
  }

  /** Coda as the game draws him in the woods, for his line in the credits. */
  let codaCanvas = null;
  function codaPortrait() {
    if (codaCanvas) return codaCanvas;
    const canvasElement = document.createElement('canvas');
    canvasElement.className = 'credits-coda';
    canvasElement.width = 72;
    canvasElement.height = 44;
    canvasElement.setAttribute('aria-hidden', 'true');
    const context = canvasElement.getContext('2d');
    context.imageSmoothingEnabled = false;
    gameArtFor(context).drawProp('corgi', 36, 40);
    codaCanvas = canvasElement;
    return canvasElement;
  }

  function buildCredits() {
    const block = (role, ...lines) => {
      const section = document.createElement('section');
      section.className = 'credits-block';
      if (role) {
        const heading = document.createElement('h4');
        heading.textContent = role;
        section.append(heading);
      }
      for (const line of lines) section.append(line);
      return section;
    };
    const text = (tag, content, className = '') => {
      const node = document.createElement(tag);
      node.textContent = content;
      if (className) node.className = className;
      return node;
    };
    const logo = document.createElement('span');
    logo.className = 'credits-logo';
    logo.dataset.icon = 'logo';
    logo.setAttribute('aria-hidden', 'true');
    const makers = bonusTrailMakers();
    $('credits-roll').replaceChildren(
      block('', logo, text('strong', 'Hjulben', 'credits-title')),
      block('A GAME BY', text('strong', 'Julian Bo Bendtsen'),
        text('p', 'Design, code, physics, pixel art, sound and trails')),
      ...(makers.length ? [block('BONUS TRAILS', ...makers.flatMap(([author, names]) => [
        text('strong', author), text('p', names.join(' · '))
      ]))] : []),
      block('CHIEF MORALE OFFICER', codaPortrait(), text('strong', 'Coda the corgi'),
        text('p', 'For the company on every late night, and for riding along on the trails')),
      block('WITH LOVE AND THANKS TO', text('strong', 'Emilie'),
        text('p', 'For the patience with all the late nights and “just one more trail”')),
      block('BUILT WITH THE HELP OF', text('strong', 'AI tools'),
        text('p', 'Including Claude by Anthropic, as a coding partner')),
      block('TYPE', text('strong', 'Jersey 10'),
        text('p', 'By The Soft Type Project, under the SIL Open Font License')),
      block('', text('strong', 'Thanks for riding', 'credits-end')),
    );
  }

  /** Rolls the credits up through the frame, ending on "Thanks for riding". */
  function rollCredits() {
    stopCredits();
    const frame = $('credits');
    const roll = $('credits-roll');
    // Still motion off: the list simply scrolls.
    frame.classList.toggle('credits-still', reducedMotion);
    $('credits-hint').textContent = reducedMotion ? 'Scroll to read · Back to leave' : 'Hold to pause · Back to leave';
    if (reducedMotion || typeof roll.animate !== 'function') return;
    const height = frame.clientHeight;
    // From just below the frame to the last line resting in its middle.
    const from = height;
    const to = height / 2 - roll.scrollHeight + (roll.lastElementChild?.offsetHeight ?? 0) / 2;
    const PIXELS_PER_SECOND = 40;
    creditsRoll = roll.animate(
      [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }],
      { duration: ((from - to) / PIXELS_PER_SECOND) * 1000, easing: 'linear', fill: 'forwards' }
    );
  }

  function stopCredits() {
    creditsRoll?.cancel();
    creditsRoll = null;
  }

  /** Opens the credits: from Settings, or after the last official trail, when Back goes home. */
  function showCredits(from = 'settings') {
    creditsFrom = from;
    buildCredits();
    showView('credits');
    // After the view is laid out, so the frame has its height.
    requestAnimationFrame(rollCredits);
  }

  // Holding the pointer (or a finger) on the credits pauses them.
  const pauseCredits = () => creditsRoll?.pause();
  const playCredits = () => { if (creditsRoll?.playState === 'paused') creditsRoll.play(); };
  $('credits').addEventListener('pointerdown', pauseCredits);
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) $('credits').addEventListener(type, playCredits);

  function showChangelog() {
    buildChangelog();
    saveSeenVersion(VERSION);
    $('whats-new-badge').hidden = true;
    markRead(null, ['version']);
    showView('changelog');
  }

  const earnedCount = progress => ACHIEVEMENTS.filter(a => progress.has(a.id)).length;

  /** One achievement: earned, locked, counting towards its goal, or a secret. */
  function achievementRow(achievement, progress) {
    const earned = progress.has(achievement.id);
    const hidden = achievement.secret && !earned;
    const row = document.createElement('div');
    row.className = 'achievement' + (earned ? ' earned' : '');
    const icon = document.createElement('span');
    icon.className = 'achievement-icon';
    icon.dataset.icon = hidden ? 'lock' : achievement.icon;
    icon.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span');
    copy.className = 'achievement-copy';
    const name = document.createElement('strong');
    name.textContent = hidden ? 'SECRET' : achievement.name.toUpperCase();
    const blurb = document.createElement('small');
    blurb.replaceChildren(...keyTextNodes(hidden ? achievement.hint ?? 'Keep riding to find out.' : achievement.blurb));
    copy.append(name, blurb);
    const state = document.createElement('span');
    state.className = 'achievement-state';
    if (earned) {
      const check = document.createElement('span');
      check.dataset.icon = 'check';
      state.append(check);
      state.setAttribute('aria-label', 'Earned');
    } else if (achievement.stat) {
      const count = Math.min(progress.stats[achievement.stat] || 0, achievement.goal);
      state.textContent = statProgressText(achievement, count);
      const bar = document.createElement('span');
      bar.className = 'achievement-bar';
      bar.style.setProperty('--progress', String(count / achievement.goal));
      copy.append(bar);
    } else {
      state.textContent = 'LOCKED';
    }
    row.append(icon, copy, state);
    return row;
  }

  /**
   * A medal count goes up: its medal turns over once, quickly, and as it
   * comes round the number steps up to `now`, with a few sparkles.
   */
  function countMedals(item, coin, count, now) {
    playAgain(coin, 'turning');
    coin.addEventListener('animationend', () => coin.classList.remove('turning'), { once: true });
    setTimeout(() => {
      item.classList.remove('none');
      count.textContent = String(now);
      playAgain(count, 'counting');
      sparkleBurst(item, coin, { cell: 3, spots: [[-8, -5, 0], [8, -6, 60], [7, 6, 120], [-8, 5, 90]] });
    }, TALLY_TURN_HALF);
  }

  function buildAchievements() {
    const progress = progressOf(session.saveGame);
    if (!progress) return;
    // The medals won on the official trails, gold first, each trail counted
    // once by its best. A count that has grown since the screen was last
    // seen starts from where it was, then counts up as the screen comes in.
    const before = medalsLastSeen(session.saveGame, progress.medals);
    $('medal-tally').replaceChildren(...MEDALS.map(medal => {
      const now = progress.medals[medal];
      const shown = reducedMotion ? now : Math.min(before[medal], now);
      const item = document.createElement('li');
      item.dataset.medal = medal;
      item.classList.toggle('none', !shown);
      const coin = medalCoin(medal);
      const count = document.createElement('strong');
      count.textContent = String(shown);
      const name = document.createElement('small');
      name.textContent = medal.toUpperCase();
      item.append(coin, count, name);
      if (shown < now) setTimeout(() => countMedals(item, coin, count, now), TALLY_COUNT_DELAY);
      return item;
    }));
    $('achievements-summary').textContent = session.saveGame.name + ' has earned ' + earnedCount(progress)
      + ' of ' + ACHIEVEMENTS.length + ' achievements. Each rider earns their own.';
    const items = [];
    for (const group of ACHIEVEMENT_GROUPS) {
      items.push(menuSection(group.title, group.blurb));
      for (const achievement of ACHIEVEMENTS) if (achievement.group === group.id) items.push(achievementRow(achievement, progress));
    }
    $('achievement-list').replaceChildren(...items);
  }

  // Views with only a Back button, where the arrow keys scroll instead.
  // Not while a question is open over them: the arrows pick its answer then.
  const scrollsWithArrows = () => !openConfirm() && (!$('menu-changelog-view').hidden || !$('menu-achievements-view').hidden);

  function menuSection(title, description) {
    const heading = document.createElement('h4');
    heading.className = 'menu-section';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const small = document.createElement('small');
    small.textContent = description;
    heading.append(strong, small);
    return heading;
  }

  /**
   * A trail's medal times as a quiet line under its status on a trail card or
   * the board's trail, with the medal `best` won standing out.
   */
  function medalLadder(medals, best) {
    const list = document.createElement('ul');
    list.className = 'medal-ladder trail-medals';
    list.setAttribute('aria-label', 'Medal times');
    list.append(...medalItems(medals, best));
    return list;
  }

  function trailCard({ entry, number, status, best = null, locked = false, current = false, kind = 'official', nisse = false, onSelect }) {
    const { trail } = entry;
    const button = document.createElement('button');
    button.className = `trail-card${kind === 'official' ? '' : ` ${kind}-trail-card`}`;
    button.dataset.trailId = entry.id;
    button.disabled = locked;
    // The career's next trail, where Trails opens.
    if (current) button.setAttribute('aria-current', 'true');
    const preview = trailPreview(entry);
    preview.className = 'trail-preview';
    const numberLabel = document.createElement('span');
    numberLabel.className = 'trail-number';
    numberLabel.textContent = number;
    const copy = document.createElement('span');
    copy.className = 'trail-copy';
    const name = document.createElement('strong');
    name.textContent = trail.name.toUpperCase();
    const detail = document.createElement('small');
    const author = normalizeAuthor(trail.author);
    detail.textContent = author ? status + ' · BY ' + author.toUpperCase() : status;
    copy.append(name, detail);
    const bestLabel = document.createElement('span');
    bestLabel.className = 'trail-best';
    bestLabel.textContent = best === null ? '—' : runTimeText(best);
    if (best !== null) markMedal(bestLabel, trail.medals, best, { coin: true });
    if (trail.medals) copy.append(medalLadder(trail.medals, best));
    button.append(preview, numberLabel, copy, bestLabel);
    // Which trails hide a nisse is a secret: the badge only shows once this
    // rider has found it.
    if (trail.nisse && nisse) {
      const badge = document.createElement('span');
      badge.className = 'trail-nisse';
      // The icon paints its own background, so it sits inside the badge's frame.
      const icon = document.createElement('span');
      icon.dataset.icon = 'nisse';
      icon.setAttribute('aria-hidden', 'true');
      badge.append(icon);
      badge.title = 'Nisse found';
      badge.setAttribute('aria-label', badge.title);
      button.append(badge);
    }
    if (!locked) button.addEventListener('click', onSelect);
    return button;
  }

  // Where the author framed it, else its most eventful stretch; zoomed out,
  // without a rider. Official and bonus trails come with it drawn (see
  // scripts/lib/thumbnails.mjs), so the Trails screen opens without drawing
  // them; others are drawn here. The framing is in the cache key, as it
  // doesn't change the trail's hash.
  function trailPreview(entry) {
    if (entry.thumbnail) {
      const image = document.createElement('img');
      image.alt = '';
      image.decoding = 'async';
      image.loading = 'lazy';
      image.src = `trails/${entry.thumbnail}`;
      return image;
    }
    const { trail } = entry;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const framing = trail.preview ? `${trail.preview.x},${trail.preview.y}` : 'auto';
    paintPreview(canvas, sceneKey('trail', trailKey(entry), framing), image => drawTrailPreview(image, trail, sceneOptions()));
    return canvas;
  }

  /** Whether the active rider has found a trail's nisse; never, without a rider. */
  const nisseFound = entry => Boolean(session.saveGame) && hasNisse(session.activeSaveSlot, nisseKey(entry), trails.length);

  /** @typedef {'official' | 'bonus' | 'custom'} TrailsTab */
  // The Trails tab shown, kept while the game is open so Trails comes back to it.
  /** @type {TrailsTab} */
  let trailsTab = 'official';

  /** Opens Trails on `tab`, or on the tab it was left on. */
  function showTrails(tab = trailsTab) {
    buildTrailCards(tab);
    showView('trails');
    openNewTrails();
  }

  /**
   * The trails shown that the rider has opened since Trails last showed
   * them: each is locked a moment longer, then its lock springs open and the
   * card lights up, with a few sparkles.
   */
  function openNewTrails() {
    const fresh = unseenTrails(session.saveGame);
    const cards = [...$('menu-trail-grid').querySelectorAll('.trail-card')]
      .filter(card => fresh.includes(/** @type {HTMLElement} */ (card).dataset.trailId));
    for (const card of /** @type {HTMLElement[]} */ (cards)) springLock(card, () => {
      playAgain(card, 'lighting');
      sparkleBurst(card, /** @type {HTMLElement} */ (card.querySelector('.trail-preview')),
        { cell: 3, spots: [[-9, -5, 0], [9, -6, 60], [8, 6, 120], [-8, 6, 90]] });
    });
    markTrailsSeen(session.saveGame, cards.map(card => /** @type {HTMLElement} */ (card).dataset.trailId));
  }

  /** Shows the trail cards of `tab`, or of the tab already shown. */
  function buildTrailCards(tab = trailsTab) {
    trailsTab = tab === 'bonus' && !bonusTrailEntries.length ? 'official' : tab;
    $('trails-tab-bonus').hidden = !bonusTrailEntries.length;
    document.querySelectorAll('[data-trails-tab]').forEach(button =>
      button.setAttribute('aria-selected', String(button.dataset.trailsTab === trailsTab)));
    $('menu-trail-panel').setAttribute('aria-labelledby', `trails-tab-${trailsTab}`);
    $('trail-import').hidden = trailsTab !== 'custom';
    if (trailsTab !== 'custom') setImportStatus('');
    const cards = trailsTab === 'official' ? officialTrailCards() : trailsTab === 'bonus' ? bonusTrailCards() : customTrailCards();
    $('menu-trail-grid').replaceChildren(...cards);
  }

  /**
   * The career, a heading for each world: how many of its trails the rider has
   * finished and how many nisse they've found there. Nisse not yet found
   * aren't counted, so which trails hide one stays a secret.
   */
  function officialTrailCards() {
    const cards = [];
    const progress = progressOf(session.saveGame);
    let world;
    officialTrailEntries.forEach((entry, index) => {
      const locked = !session.saveGame || index > session.unlockedTrail;
      if (entry.trail.world !== world) {
        world = entry.trail.world;
        const group = officialTrailEntries.filter(other => other.trail.world === world);
        // Finished under any version of the trail, as the career counts it.
        const finished = progress ? group.filter(other => progress.finished(other.id)).length : 0;
        const found = group.filter(nisseFound).length;
        cards.push(menuSection((world ?? 'More trails').toUpperCase(), locked ? 'LOCKED'
          : `${finished} / ${group.length} FINISHED${found ? ` · ${found} NISSE` : ''}`));
      }
      cards.push(trailCard({
        entry,
        number: String(index + 1).padStart(2, '0'),
        status: locked ? 'LOCKED' : (index === session.unlockedTrail ? 'CURRENT TRAIL' : 'UNLOCKED'),
        current: !locked && index === session.unlockedTrail,
        best: readBest(session.activeSaveSlot, trailKey(entry), trails.length),
        locked,
        nisse: nisseFound(entry),
        onSelect: () => startTrail(index)
      }));
    });
    return cards;
  }

  function bonusTrailCards() {
    return [
      menuSection('BONUS TRAILS', 'Outside the career, opened by medals, with best times and world boards'),
      ...bonusTrailEntries.map((entry, index) => {
        const key = trailKey(entry);
        const { open, hint } = bonusUnlock(entry);
        return trailCard({
          entry,
          number: `B${String(index + 1).padStart(2, '0')}`,
          status: open ? 'BONUS TRAIL' : hint,
          best: session.saveGame ? readBest(session.activeSaveSlot, key, trails.length) : topTime(key),
          locked: !open,
          kind: 'bonus',
          nisse: nisseFound(entry),
          onSelect: () => startBonus(index)
        });
      }),
    ];
  }

  function customTrailCards() {
    if (!customTrailEntries.length) {
      const empty = document.createElement('p');
      empty.className = 'trail-grid-empty';
      empty.textContent = 'No custom trails yet. Import one, open a share link, or build one in the editor.';
      return [empty];
    }
    return [
      menuSection('CUSTOM TRAILS', 'Your own and shared trails, outside the career'),
      ...customTrailEntries.map((entry, index) => trailCard({
        entry,
        number: `C${String(index + 1).padStart(2, '0')}`,
        status: entry.storage === 'browser' ? 'CUSTOM · SAVED IN BROWSER' : 'CUSTOM TRAIL',
        best: topTime(trailKey(entry)),
        kind: 'custom',
        nisse: nisseFound(entry),
        onSelect: () => startCustom(index)
      })),
    ];
  }

  const BOARD_FAILED_NOTE = 'Couldn’t reach the world board · Showing runs from this device';
  const BOARD_LOADING_NOTE = 'Fetching the world board';

  /** A line under the board while it loads or about what went wrong, or none. */
  function showBoardNote(text, loading = false) {
    const note = $('leaderboard-note');
    note.replaceChildren(text);
    if (loading) {
      const wheel = document.createElement('span');
      wheel.dataset.icon = 'wheel-spin';
      wheel.setAttribute('aria-hidden', 'true');
      note.prepend(wheel);
    }
    note.classList.toggle('loading', loading);
    note.hidden = !text;
  }

  /** Whether the player may ride a trail, and so watch runs on it. */
  function canRide(entry) {
    if (entry.source === 'official') return Boolean(session.saveGame) && officialTrailEntries.indexOf(entry) <= session.unlockedTrail;
    if (entry.source === 'bonus') return bonusUnlock(entry).open;
    return true;
  }

  /**
   * How to get the recorded run behind a board row, or null when it can't be
   * watched: this device's best or the world's at once, or another world
   * rider's from the server when asked for.
   * @returns {(() => Promise<object | null>) | null}
   */
  function replayFor(run, key) {
    const same = replay => replay?.physics === RIDE_VERSION && Math.abs(replay.time - run.time) < .001;
    const local = readGhost(key);
    if (same(local)) return () => Promise.resolve(local);
    const world = settledWorldGhost(key);
    if (same(world) && (!run.name || run.name === world.name)) return () => Promise.resolve(world);
    if (!run.replay || !run.name) return null;
    // The rider may have gone faster since: their latest best is shown then.
    return () => fetchRiderGhost(key, run.name, run.time).then(replay => (replay?.physics === RIDE_VERSION ? replay : null));
  }

  // This device's runs carry the save's id. World runs only carry a name,
  // which is reserved for an online rider, so it is only trusted for one.
  const isMine = run => Boolean(session.saveGame && (
    (run.saveId && run.saveId === session.saveGame.createdAt) ||
    (run.playerId && run.playerId === session.saveGame.playerId) ||
    (run.name && session.saveGame.token && run.name === session.saveGame.name)
  ));

  /**
   * A row in the shape of a run, held while the world board loads so nothing
   * moves when the runs arrive. The rows light up in turn, down the board.
   * @param {number} place
   */
  function loadingRow(place) {
    const row = document.createElement('li');
    row.className = 'leaderboard-row skeleton';
    row.setAttribute('aria-hidden', 'true');
    row.style.setProperty('--row', String(place - 1));
    const rank = document.createElement('span');
    rank.className = 'leaderboard-rank';
    rank.textContent = String(place).padStart(2, '0');
    const block = name => {
      const part = document.createElement('span');
      part.className = name;
      return part;
    };
    const lines = block('skeleton-lines');
    lines.append(block('skeleton-name'), block('skeleton-detail'));
    row.append(rank, block('skeleton-avatar'), lines, block('skeleton-time'));
    return row;
  }

  /** A board row with no rider in it: `text` stands where they would. */
  function openRow(place, text) {
    const row = document.createElement('li');
    row.className = 'leaderboard-row open';
    const rank = document.createElement('span');
    rank.className = 'leaderboard-rank';
    rank.textContent = String(place).padStart(2, '0');
    const empty = document.createElement('span');
    empty.className = 'leaderboard-open';
    empty.textContent = text;
    row.append(rank, empty);
    return row;
  }

  /**
   * A board row's start, which a run's time or a rider's score follows: its
   * rank, the rider's avatar, and their name over `detail`, marked as the
   * player's own when it is.
   * @param {number} rank
   * @param {{ name: string | null, look: any }} rider
   * @param {boolean} mine
   * @param {...(string | Node)} detail
   */
  function boardRow(rank, rider, mine, ...detail) {
    const row = document.createElement('li');
    row.className = 'leaderboard-row' + (rank === 1 ? ' podium-1' : '');
    row.classList.toggle('mine', mine);
    const rankLabel = document.createElement('span');
    rankLabel.className = 'leaderboard-rank';
    rankLabel.textContent = String(rank).padStart(2, '0');
    const avatar = riderAvatar(rider.look);
    // The rider's gender before their name, as in the rider list.
    const gender = rider.look?.gender === 'female' ? 'female' : 'male';
    const copy = document.createElement('span');
    copy.className = 'leaderboard-copy';
    const name = document.createElement('strong');
    name.textContent = runnerName(rider.name);
    const spoken = document.createElement('span');
    spoken.className = 'sr-only';
    spoken.textContent = ', ' + gender;
    name.append(spoken);
    const nameLine = document.createElement('span');
    nameLine.className = 'save-slot-name';
    nameLine.append(genderBadge(gender), name);
    if (mine) {
      // Outside the name, so a long name is cut short and the tag stays whole.
      const you = document.createElement('span');
      you.className = 'leaderboard-you';
      you.textContent = '· YOU';
      nameLine.append(you);
    }
    const detailLine = document.createElement('small');
    detailLine.append(...detail);
    copy.append(nameLine, detailLine);
    row.append(rankLabel, avatar, copy);
    return row;
  }

  /**
   * @param {object | undefined} run
   * @param {number} rank its rank, or its place on the board for an open row
   * @param {(() => Promise<object | null>) | null} [replay]
   * @param {number | null} [record] the world record's time, on a world board,
   *   to show under each time the points it scores in the riders ranking
   */
  function leaderboardRow(run, rank, entry = null, replay = null, record = null) {
    if (!run) return openRow(rank, rank > 1 ? '— — —' : 'NO RUNS YET · FINISH THE TRAIL TO CLAIM IT');
    const date = run.date ? new Date(run.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase() : 'CAREER BEST';
    // A world board's runs are all online, so only this device's runs say
    // where they were ridden.
    const where = run.name && run.slot === null ? '' : run.slot === null ? 'NO SAVE · ' : 'SLOT ' + (run.slot + 1) + ' · ';
    const row = boardRow(rank, run, isMine(run), where + date);
    const time = document.createElement('span');
    time.className = 'leaderboard-time';
    time.textContent = runTimeText(run.time);
    markMedal(time, entry?.trail?.medals, run.time);
    // Beside the medal drawn after the time, so the points go under both.
    const score = document.createElement('span');
    score.className = 'leaderboard-score';
    score.append(time);
    if (record) {
      const points = document.createElement('small');
      points.textContent = pointsText(trailPoints(record, run.time)) + ' POINTS';
      score.append(points);
    }
    row.append(score);
    if (replay) {
      const watch = document.createElement('button');
      watch.type = 'button';
      watch.className = 'leaderboard-watch';
      watch.setAttribute('aria-label', 'Watch the run by ' + runnerName(run.name));
      watch.title = 'Watch replay';
      const icon = document.createElement('span');
      icon.dataset.icon = 'play';
      icon.setAttribute('aria-hidden', 'true');
      watch.append(icon);
      watch.addEventListener('click', async () => {
        watch.disabled = true;
        watch.setAttribute('aria-busy', 'true');
        icon.dataset.icon = 'wheel-spin';
        const data = await replay();
        watch.disabled = false;
        watch.removeAttribute('aria-busy');
        icon.dataset.icon = 'play';
        // The player may have left the board, or moved to another, while it loaded.
        if (!isBoardShown() || shownBoardKey() !== trailKey(entry)) return;
        if (data) onWatchReplay({ entry, data, name: runnerName(run.name) });
        else showBoardNote('Couldn’t load that run · Try again');
      });
      row.classList.add('watchable');
      row.append(watch);
    }
    return row;
  }

  /** The break between the top of a board and the player's own row further down. */
  function gapRow() {
    const gap = document.createElement('li');
    gap.className = 'leaderboard-gap';
    gap.setAttribute('aria-hidden', 'true');
    gap.textContent = '⋯';
    return gap;
  }

  /** @param {boolean} [fresh] the player brought this board up, so fetch its latest runs */
  function buildLeaderboard(fresh = false) {
    const trails = leaderboardTrails();
    leaderboardTrail = (leaderboardTrail + trails.length) % trails.length;
    const entry = trails[leaderboardTrail];
    const key = trailKey(entry);
    if (fresh) refreshOnlineBoard(key, BOARD_VIEW_MAX_AGE);
    const runs = readLeaderboard(key);
    // Wait for the online board instead of showing local times that it then replaces.
    const loading = isOnlineBoardLoading(key);
    $('leaderboard-trail-number').textContent = trailMarker(leaderboardTrail);
    $('leaderboard-trail-name').textContent = entry.name.toUpperCase();
    const author = normalizeAuthor(entry.trail?.author);
    const standing = loading ? null : onlineBoardStanding(key);
    $('leaderboard-trail-meta').textContent = entry.source.toUpperCase() + ' TRAIL'
      + (author ? ' · BY ' + author.toUpperCase() : '')
      + (standing?.total ? ' · ' + standing.total + (standing.total === 1 ? ' RIDER' : ' RIDERS') : '')
      + ' · ' + (leaderboardTrail + 1) + ' / ' + trails.length;
    const watchable = canRide(entry);
    // Only the world board's top is the record the ranking scores against.
    const record = cachedOnlineBoard(key)?.[0]?.time ?? null;
    const row = (run, place) => leaderboardRow(run, run?.rank ?? place, entry, run && watchable ? replayFor(run, key) : null, record);
    const top = runs.slice(0, LEADERBOARD_SIZE);
    const rows = Array.from({ length: LEADERBOARD_SIZE }, (_, index) => loading ? loadingRow(index + 1) : row(top[index], index + 1));
    // A rider below the top sees their own row too, between the riders either side.
    const near = standing?.near ?? [];
    if (near.length) rows.push(gapRow(), ...near.map(run => row(run, run.rank)));
    $('leaderboard-list').replaceChildren(...rows);
    syncRide(entry);
    // An unreachable world board falls back to this device's runs, and says so.
    const failed = !loading && isOnlineTrail(key) && boardStatus(key) === 'failed';
    showBoardNote(loading ? BOARD_LOADING_NOTE : failed ? BOARD_FAILED_NOTE : '', loading);
  }

  /**
   * The board's trail shows its medal times, the rider's best among them,
   * and the screen's RIDE rides it, or says what unlocks it while it is
   * locked. Without a rider there is nothing to ride with, so no RIDE.
   */
  function syncRide(entry) {
    const save = session.saveGame;
    const { medals } = entry.trail;
    const key = trailKey(entry);
    // A custom trail has no save best: its board keeps every rider's runs on this device.
    const best = !save ? null
      : isRankedSource(entry.source) ? readBest(session.activeSaveSlot, key, trails.length)
      : readLeaderboard(key).find(isMine)?.time ?? null;
    const copy = $('leaderboard-trail-pick').querySelector('.trail-copy');
    copy.querySelector('.trail-medals')?.remove();
    if (medals) copy.append(medalLadder(medals, best));
    $('leaderboard-ride-bar').hidden = !save || isTrailPickerOpen() || !showsTrailBoard();
    if (!save) return;
    const open = canRide(entry);
    const button = $('leaderboard-ride');
    button.disabled = !open;
    button.dataset.iconBefore = open ? 'flag' : 'lock';
    button.textContent = open ? 'RIDE' : entry.source === 'bonus' ? bonusUnlock(entry).hint : lockedOfficialHint(entry);
  }

  /** Finishing the trail before an official one unlocks it. */
  function lockedOfficialHint(entry) {
    const index = officialTrailEntries.indexOf(entry) - 1;
    return 'FINISH ' + trailMarker(index) + ' ' + officialTrailEntries[index].name.toUpperCase() + ' TO UNLOCK';
  }

  // --- Riders ranking -------------------------------------------------------

  /** A count of world records, as 3 RECORDS. */
  const recordsText = records => records + (records === 1 ? ' RECORD' : ' RECORDS');

  /**
   * A rider's row: what the ranking is sorted by stands where a run's time
   * would, and the rest under their name, with how many of the `trails` they
   * have a time on.
   */
  function rankingRow(rider, trails) {
    const byPoints = rankingSort === 'points';
    const finished = rider.trails + '/' + trails + ' TRAILS';
    const detail = [];
    if (!byPoints) detail.push(pointsText(rider.points) + ' POINTS · ');
    else if (rider.records) {
      const crown = document.createElement('span');
      crown.className = 'ranking-crown';
      crown.dataset.icon = 'crown';
      crown.setAttribute('aria-hidden', 'true');
      detail.push(crown, recordsText(rider.records) + ' · ');
    }
    const row = boardRow(rider.rank, rider, isMine(rider), ...detail, finished);
    const score = document.createElement('span');
    score.className = 'leaderboard-time ranking-score';
    const label = document.createElement('small');
    label.textContent = byPoints ? 'POINTS' : rider.records === 1 ? 'RECORD' : 'RECORDS';
    score.append(byPoints ? pointsText(rider.points) : String(rider.records), ' ', label);
    row.append(score);
    if (!byPoints) {
      row.classList.add('ranking-records');
      row.append(recordStrip(rider));
    }
    return row;
  }

  // How far above or below a records strip a finger may be lifted and still
  // open the board it names; further away, it lets go without opening one.
  const RECORD_LET_GO = 30;
  /** The records strips on screen, each with how the keys and a gamepad step it (see stepRecordStrip). */
  const recordStrips = new WeakMap();

  /**
   * A rider's records in the ranking by records: a mark for every shipped
   * trail in the career's order, grouped by world, gold where they hold the
   * record. Pointing at the strip names the nearest record and a click opens
   * its board; a finger does the same by touching, sliding along and
   * lifting, so the marks never have to be hit exactly. With the keys or a
   * gamepad, left and right step through the records and confirm opens one.
   */
  function recordStrip(rider) {
    const held = new Set(rider.recordTrails);
    const strip = document.createElement('button');
    strip.type = 'button';
    strip.className = 'record-strip';
    const label = runnerName(rider.name) + '’s records';
    strip.setAttribute('aria-label', label);
    /** @type {{ mark: HTMLElement, index: number, entry: any, group: string }[]} */
    const records = [];
    let group = null;
    let groupBox = null;
    leaderboardTrails().forEach((entry, index) => {
      if (!isRankedSource(entry.source)) return;
      // Official trails by their world, as the career shows them, then the bonus trails.
      const name = entry.source === 'bonus' ? 'BONUS TRAIL' : (entry.trail.world ?? 'More trails').toUpperCase();
      if (name !== group || !groupBox) {
        group = name;
        groupBox = document.createElement('span');
        groupBox.className = 'record-strip-world';
        strip.append(groupBox);
      }
      const mark = document.createElement('i');
      if (held.has(trailKey(entry))) {
        mark.className = 'held';
        records.push({ mark, index, entry, group: name });
      }
      groupBox.append(mark);
    });
    // A rider without records keeps the strip, so every row lines up, but nothing to pick.
    if (!records.length) {
      strip.disabled = true;
      strip.setAttribute('aria-hidden', 'true');
      return strip;
    }

    const tip = document.createElement('span');
    tip.className = 'record-tip';
    const crown = document.createElement('span');
    crown.dataset.icon = 'crown';
    const tipName = document.createElement('b');
    const tipGroup = document.createElement('small');
    tip.append(crown, tipName, tipGroup);
    /** @type {typeof records[number] | null} */
    let active = null;

    /** Names `record` over its mark, kept inside the row at either end of the strip; null puts the name away. */
    function show(record) {
      active?.mark.classList.remove('active');
      active = record;
      if (!record) {
        tip.remove();
        strip.setAttribute('aria-label', label);
        return;
      }
      record.mark.classList.add('active');
      const name = trailMarker(record.index) + ' ' + record.entry.name.toUpperCase();
      tipName.textContent = name;
      tipGroup.textContent = record.group;
      strip.setAttribute('aria-label', label + ': ' + name);
      strip.append(tip);
      const box = strip.getBoundingClientRect();
      const row = strip.closest('.leaderboard-row').getBoundingClientRect();
      const mark = record.mark.getBoundingClientRect();
      const width = tip.offsetWidth;
      const left = Math.min(Math.max(mark.left + mark.width / 2 - width / 2, row.left + 4), row.right - 4 - width);
      tip.style.left = left - box.left + 'px';
    }
    const nearest = x => records.reduce((best, record) => {
      const mark = record.mark.getBoundingClientRect();
      const box = best.mark.getBoundingClientRect();
      return Math.abs(mark.left + mark.width / 2 - x) < Math.abs(box.left + box.width / 2 - x) ? record : best;
    });

    // A finger names the record under it while it is down and opens it when
    // lifted; the mouse names it on hover and opens it with a click.
    strip.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') return;
      strip.setPointerCapture(event.pointerId);
      show(nearest(event.clientX));
    });
    strip.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' || strip.hasPointerCapture(event.pointerId)) show(nearest(event.clientX));
    });
    strip.addEventListener('pointerup', event => {
      if (event.pointerType === 'mouse' || !active) return;
      const box = strip.getBoundingClientRect();
      const record = active;
      show(null);
      if (event.clientY > box.top - RECORD_LET_GO && event.clientY < box.bottom + RECORD_LET_GO) openRecordBoard(record.index);
    });
    // Scrolling the list takes the finger over, and lets go of the record.
    strip.addEventListener('pointercancel', () => show(null));
    strip.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') show(null);
    });
    strip.addEventListener('blur', () => show(null));
    // A finger opens the board as it lifts, so only the mouse's click opens
    // one here, and Enter or a gamepad's confirm (a click without a pointer):
    // the first record when none is named yet, as it would be on first
    // stepping into the strip.
    strip.addEventListener('click', event => {
      if (event.detail === 0 && !active) show(records[0]);
      else if (active) openRecordBoard(active.index);
    });
    recordStrips.set(strip, direction => {
      const at = active ? records.indexOf(active) + direction : direction > 0 ? 0 : records.length - 1;
      if (at < 0 || at >= records.length) return false;
      show(records[at]);
      return true;
    });
    return strip;
  }

  /**
   * Steps the selected records strip to the record before or after the one it
   * names, for the keys and a gamepad; false when no records strip is selected
   * or it is already at its first or last record, so the selection moves on.
   */
  function stepRecordStrip(direction) {
    const step = recordStrips.get(selectedControl());
    if (!step?.(direction)) return false;
    sounds.menuMove();
    return true;
  }

  /** Opens the board of the trail at `index` in leaderboardTrails(), from a rider's records. */
  function openRecordBoard(index) {
    leaderboardTrail = index;
    showLeaderboardTab('trails');
    selectControl($('leaderboard-tab-trails'));
  }

  /**
   * Sizes the records strips' marks to whole pixels, as wide as fit the
   * strip with the gaps the stylesheet puts between them, so the marks stay
   * crisp however many trails there are. Every strip is as wide as the next.
   */
  function sizeRecordMarks() {
    const strip = $('ranking-list').querySelector('.record-strip');
    if (!strip?.clientWidth) return;
    const groups = strip.querySelectorAll('.record-strip-world');
    const marks = strip.querySelectorAll('i').length;
    const groupGap = parseFloat(getComputedStyle(strip).columnGap) || 0;
    const markGap = parseFloat(getComputedStyle(groups[0]).columnGap) || 0;
    const room = strip.clientWidth - (groups.length - 1) * groupGap - (marks - groups.length) * markGap;
    $('ranking-list').style.setProperty('--record-mark', Math.max(1, Math.floor(room / marks)) + 'px');
  }
  new ResizeObserver(sizeRecordMarks).observe($('ranking-list'));

  /** @param {boolean} [fresh] the player brought the ranking up, so fetch it again */
  function buildRanking(fresh = false) {
    if (fresh) refreshRanking(rankingSort, BOARD_VIEW_MAX_AGE);
    document.querySelectorAll('[data-ranking-sort]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.rankingSort === rankingSort));
    });
    const status = rankingStatus(rankingSort);
    const ranking = cachedRanking(rankingSort);
    // Short enough to share a line with the sort switch on the narrowest phones.
    $('ranking-total').textContent = ranking?.total
      ? ranking.total + (ranking.total === 1 ? ' RIDER · ' : ' RIDERS · ') + ranking.trails + ' TRAILS'
      : 'OFFICIAL + BONUS TRAILS';
    /** @type {HTMLElement[]} */
    let rows;
    if (status === 'loading') rows = Array.from({ length: LEADERBOARD_SIZE }, (_, index) => loadingRow(index + 1));
    else if (!ranking) rows = [];
    else if (!ranking.riders.length) rows = [openRow(1, 'NO RIDERS YET · FINISH A TRAIL ONLINE TO CLAIM IT')];
    else {
      rows = ranking.riders.map(rider => rankingRow(rider, ranking.trails));
      if (ranking.near.length) rows.push(gapRow(), ...ranking.near.map(rider => rankingRow(rider, ranking.trails)));
    }
    $('ranking-list').replaceChildren(...rows);
    sizeRecordMarks();
    const note = $('ranking-note');
    note.textContent = status === 'failed' ? 'Couldn’t reach the world ranking · Try again later' : '';
    note.hidden = !note.textContent;
  }

  /** Shows the trails' boards or the riders ranking, fetching what the tab shows. */
  function showLeaderboardTab(tab) {
    const trails = tab === 'trails';
    if (!trails) closeTrailPicker();
    $('leaderboard-tab-trails').setAttribute('aria-selected', String(trails));
    $('leaderboard-tab-riders').setAttribute('aria-selected', String(!trails));
    $('leaderboard-trails').hidden = !trails;
    $('leaderboard-riders').hidden = trails;
    if (trails) buildLeaderboard(true);
    else {
      $('leaderboard-ride-bar').hidden = true;
      buildRanking(true);
    }
  }

  /** Rides the board's trail, from wherever it sits in the career, the bonus trails or the custom ones. */
  function rideBoardTrail() {
    const bonusStart = officialTrailEntries.length;
    const customStart = bonusStart + bonusTrailEntries.length;
    if (leaderboardTrail < bonusStart) startTrail(leaderboardTrail);
    else if (leaderboardTrail < customStart) startBonus(leaderboardTrail - bonusStart);
    else startCustom(leaderboardTrail - customStart);
  }

  function stepLeaderboard(direction) {
    closeTrailPicker();
    leaderboardTrail += direction;
    buildLeaderboard(true);
  }

  const isTrailPickerOpen = () => !$('leaderboard-picker').hidden;

  function setTrailPicker(open) {
    $('leaderboard-picker').hidden = !open;
    $('leaderboard-list').hidden = open;
    $('leaderboard-ride-bar').hidden = open || !session.saveGame || !showsTrailBoard();
    $('leaderboard-help').hidden = open;
    $('leaderboard-note').hidden = open || !$('leaderboard-note').textContent;
    $('leaderboard-trail-pick').setAttribute('aria-expanded', String(open));
  }

  function closeTrailPicker(focusTrail = false) {
    if (!isTrailPickerOpen()) return false;
    setTrailPicker(false);
    if (focusTrail) selectControl($('leaderboard-trail-pick'));
    return true;
  }

  function pickerSection(source) {
    return {
      official: ['OFFICIAL TRAILS', 'Career trails'],
      bonus: ['BONUS TRAILS', 'Extra shipped trails'],
      custom: ['CUSTOM TRAILS', 'Runs on this device']
    }[source] || [source.toUpperCase() + ' TRAILS', ''];
  }

  /**
   * The active rider's own time under a trail in the picker: with their world
   * rank and the points the time scores in the riders ranking once the server
   * has sent them, their place on this device's board for a custom trail, or
   * else just their best.
   */
  function fillPickStanding(button) {
    const entry = leaderboardTrails()[Number(button.dataset.index)];
    const key = trailKey(entry);
    const save = session.saveGame;
    const world = myStanding(key);
    const local = entry.source === 'custom' && save ? readLeaderboard(key).find(run => run.saveId === save.createdAt) : null;
    const best = world?.time ?? local?.time ?? (save && entry.source !== 'custom' ? readBest(session.activeSaveSlot, key, trails.length) : null);
    const place = world ? ' · #' + world.rank + ' / ' + world.total : local ? ' · #' + local.rank : '';
    const yours = button.querySelector('.leaderboard-pick-copy small');
    yours.textContent = best == null ? '' : 'YOU ' + runTimeText(best) + place;
    if (world) {
      const points = document.createElement('span');
      points.className = 'leaderboard-pick-points';
      points.textContent = ' · ' + pointsText(trailPoints(world.recordTime, world.time)) + ' POINTS';
      yours.append(points);
    }
    yours.hidden = best == null;
  }

  /** Lists every trail with a board, so one can be picked without stepping through the rest. */
  function openTrailPicker() {
    refreshMyStandings();
    const items = [];
    let section = null;
    let current = null;
    leaderboardTrails().forEach((entry, index) => {
      if (entry.source !== section) {
        section = entry.source;
        items.push(menuSection(...pickerSection(section)));
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `leaderboard-pick ${entry.source}-pick`;
      const number = document.createElement('span');
      number.className = 'trail-number';
      number.textContent = trailMarker(index);
      const copy = document.createElement('span');
      copy.className = 'leaderboard-pick-copy';
      const name = document.createElement('strong');
      name.textContent = entry.name.toUpperCase();
      const yours = document.createElement('small');
      copy.append(name, yours);
      const best = document.createElement('span');
      best.className = 'trail-best';
      const top = topTime(trailKey(entry));
      best.textContent = top == null ? '—' : runTimeText(top);
      if (top != null) markMedal(best, entry.trail?.medals, top);
      button.dataset.index = String(index);
      button.append(number, copy, best);
      fillPickStanding(button);
      if (index === leaderboardTrail) {
        button.setAttribute('aria-current', 'true');
        current = button;
      }
      button.addEventListener('click', () => {
        leaderboardTrail = index;
        buildLeaderboard(true);
        closeTrailPicker(true);
      });
      items.push(button);
    });
    $('leaderboard-picker').replaceChildren(...items);
    setTrailPicker(true);
    requestAnimationFrame(() => selectControl(current));
  }

  function currentLeaderboardTrail() {
    if (session.trailSource === 'bonus' && session.bonusTrailIndex >= 0) return officialTrailEntries.length + session.bonusTrailIndex;
    if (session.trailSource === 'custom' && session.customTrailIndex >= 0) {
      return officialTrailEntries.length + bonusTrailEntries.length + session.customTrailIndex;
    }
    return session.gameLoopStarted ? session.trailIndex : session.unlockedTrail;
  }

  function showSaveCreator(slotIndex) {
    pendingSaveSlot = slotIndex;
    $('new-save-slot-label').textContent = 'SAVE SLOT ' + (slotIndex + 1);
    nameInput.value = '';
    showNameFeedback();
    setStatus('save-login-status', '');
    // A new rider starts online, on the world leaderboard with their progress
    // backed up; setSaveMode falls back to offline where passkeys aren't
    // available.
    setSaveMode('online');
    setNewSaveGhost(DEFAULT_PREFERENCES.ghost);
    // The skin tone starts random too; the player can pick another.
    const skins = itemsForSlot('skin');
    const identity = { gender: DEFAULT_LOOK.gender, skin: skins[Math.floor(Math.random() * skins.length)].id };
    identityPicker.setIdentity(identity);
    creatorTouched = false;
    rollCreatorLook(identity, { tab: 'hair' });
    showSaveStep(1);
    showView('save');
  }

  // --- Online riders ---------------------------------------------------------

  /** A live region, so only its text changes: hiding it would mute it (.account-status:empty hides an empty one). */
  function setStatus(id, text, isError = false) {
    const status = $(id);
    status.textContent = text;
    status.classList.toggle('error', isError);
  }

  function setAccountBusy(busy) {
    accountBusy = busy;
    for (const id of ['create-save', 'save-login-button', 'riders-login-button']) $(id).disabled = busy;
    document.querySelectorAll('.link-save, .delete-online').forEach(button => { button.disabled = busy; });
  }

  function setSaveMode(mode) {
    saveMode = onlineAvailable ? mode : 'offline';
    const online = saveMode === 'online';
    document.querySelectorAll('[data-save-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.saveMode === saveMode));
    });
    $('save-mode').hidden = !onlineAvailable;
    $('save-login').hidden = !onlineAvailable;
    // Only online riders are asked: the world's best is what they signed up to chase.
    $('save-ghost').hidden = !online;
    $('save-mode-help').textContent = online
      ? 'Your name is yours alone on the world leaderboard. Sign in with a passkey (fingerprint, face or device PIN) to back up your progress.'
      : 'Stays in this browser only: no world leaderboard, and clearing site data deletes it. You can take it online later from Riders.';
  }

  function setNewSaveGhost(mode) {
    newSaveGhost = mode;
    document.querySelectorAll('[data-save-ghost]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.saveGhost === mode));
    });
  }

  function useNewSave(index, save) {
    session.saveSlots[index] = save;
    selectSaveSlot(index);
    queueSaveSync(save);
  }

  async function createOnlineSave(name) {
    setAccountBusy(true);
    setStatus('save-status', 'Confirm with your passkey…');
    try {
      const look = creator.look();
      const { token, player } = await registerRider(name, look);
      const save = createSave(pendingSaveSlot, look, trails.length, player.name, { playerId: player.id, token }, newSaveGhost);
      if (!save) {
        // The passkey exists now, so the rider is not lost: it logs in like any other.
        showView('riders');
        setStatus('riders-status', `Rider “${player.name}” was created, but slot ${pendingSaveSlot + 1} is full. Log in with your passkey to use it.`, true);
        return;
      }
      session.unlockedTrail = 0;
      useNewSave(pendingSaveSlot, save);
      startTrail(0);
    } catch (error) {
      setStatus('save-status', accountErrorText(error), true);
      if (error.message === 'name taken' || error.message === 'name not allowed' || error.message === 'invalid name') {
        showSaveStep(1);
        nameInput.ariaInvalid = 'true';
        nameInput.focus();
      }
    } finally {
      setAccountBusy(false);
    }
  }

  /** Signs in with a passkey and puts that rider into a slot, with their cloud save and ghosts. */
  async function logIn(statusId) {
    if (accountBusy) return;
    setAccountBusy(true);
    setStatus(statusId, 'Choose your passkey…');
    try {
      const account = await loginRider();
      const index = restoreOnlineSave(trails.length, account);
      if (index < 0) {
        setStatus(statusId, 'All rider slots are full. Delete a rider, then log in again.', true);
        return;
      }
      session.saveSlots = loadSaveSlots(trails.length);
      useNewSave(index, session.saveSlots[index]);
      showView('home');
    } catch (error) {
      setStatus(statusId, accountErrorText(error), true);
    } finally {
      setAccountBusy(false);
    }
  }

  /** Claims an offline save's name online, then sends its best runs to the world board. */
  async function goOnline(index) {
    const save = session.saveSlots[index];
    if (!save || save.token || accountBusy) return;
    setAccountBusy(true);
    setStatus('riders-status', 'Confirm with your passkey…');
    try {
      const { token, player } = await registerRider(save.name, save.look);
      const linked = linkSave(index, trails.length, { playerId: player.id, token, name: player.name });
      session.saveSlots[index] = linked;
      if (index === session.activeSaveSlot) session.saveGame = linked;
      queueSaveSync(linked);
      buildSaveSlots();
      setStatus('riders-status', `${linked.name} is online. Sending best runs…`);
      // The best runs go through the waiting queue: the server takes only so
      // many a minute, and whatever it can't take now is sent later.
      let queued = 0;
      for (const entry of [...officialTrailEntries, ...bonusTrailEntries]) {
        const key = trailKey(entry);
        const ghost = readGhost(key);
        // Ghosts are shared by every save on this device, so only send the
        // one that set this save's best time, and never one the game ran in
        // slow motion for.
        if (!ghost || ghost.physics !== RIDE_VERSION || ghost.slow || ghost.time !== linked.bestTimes[key]) continue;
        if (queuePendingRun(key, { look: linked.look, playerId: linked.playerId, time: ghost.time, run: { inputs: ghost.inputs, seed: ghost.seed, physics: ghost.physics } })) queued++;
      }
      const sent = await flushPendingRuns(id => session.saveSlots.find(save => save?.playerId === id)?.token ?? null);
      const waiting = queued - sent;
      setStatus('riders-status', `${linked.name} is online.`
        + (sent ? ` ${sent} best ${sent === 1 ? 'run is' : 'runs are'} on the world leaderboard.` : '')
        + (waiting > 0 ? ` ${waiting} more will be sent shortly.` : ''));
    } catch (error) {
      setStatus('riders-status', error.message === 'name taken'
        ? `“${save.name}” is already taken online. If it’s yours, log in below; otherwise create a new online rider.`
        : accountErrorText(error), true);
    } finally {
      setAccountBusy(false);
    }
  }

  function setImportStatus(text, isError = false) {
    $('import-trail-status').textContent = text;
    $('import-trail-status').classList.toggle('error', isError);
  }

  /** Opens the trail list with a message by Import trail, such as why a share link failed. */
  function showTrailsStatus(text, isError = false) {
    showTrails('custom');
    setImportStatus(text, isError);
  }

  /** Sets the ghost to race, for the active rider (synced to their other devices) and as this device's setting. */
  function setGhostMode(mode) {
    session.preferences.ghost = mode;
    if (!session.saveGame) return;
    const saved = saveGhostMode(session.activeSaveSlot, trails.length, mode);
    if (!saved) return;
    session.saveSlots[session.activeSaveSlot] = saved;
    session.saveGame = saved;
    queueSaveSync(saved);
  }

  function persistPreferences() {
    savePreferences(session.preferences);
    onPreferences();
    syncSettings();
  }

  function buildKeyBindings() {
    const { bindings } = session.preferences;
    const buttons = Object.entries(ACTION_LABELS).map(([action, label], index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'key-binding';
      const name = document.createElement('span');
      name.textContent = label;
      const keys = document.createElement('kbd');
      const shortcuts = bindings[action].map(keyLabel).join(' / ') || '—';
      button.append(name, keys);
      // Only the focused binding may take a key, never a later screen.
      function stopListening() {
        button.classList.remove('listening');
        keys.textContent = shortcuts;
        button.setAttribute('aria-label', label + ': ' + shortcuts + '. Select to change.');
      }
      stopListening();
      button.addEventListener('click', () => {
        selectControl(button, { scroll: false });
        button.addEventListener('blur', stopListening, { once: true });
        button.classList.add('listening');
        keys.textContent = 'PRESS A KEY';
        button.setAttribute('aria-label', label + ': Press a key. Escape cancels.');
      });
      button.addEventListener('keydown', event => {
        if (!button.classList.contains('listening')) return;
        event.stopPropagation();
        if (event.code === 'Tab') return;
        event.preventDefault();
        if (event.repeat || !event.code) return;
        if (event.code === 'Escape') return stopListening();
        const next = {};
        for (const [other, codes] of Object.entries(bindings)) next[other] = codes.filter(code => code !== event.code);
        next[action] = [event.code];
        session.preferences.bindings = next;
        persistPreferences();
        selectControl($('key-bindings').children[index], { scroll: false });
      });
      return button;
    });
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'menu-back key-reset';
    reset.textContent = 'RESET KEYS';
    reset.dataset.iconBefore = 'undo';
    reset.addEventListener('click', () => {
      session.preferences.bindings = structuredClone(DEFAULT_BINDINGS);
      persistPreferences();
      selectControl($('key-bindings').querySelector('.key-reset'), { scroll: false });
    });
    $('key-bindings').replaceChildren(...buttons, reset);
  }

  // Vibration is offered on a phone that can vibrate, and while a gamepad that
  // can rumble is connected. Desktop browsers have navigator.vibrate too, but
  // no motor to run.
  const coarsePointer = window.matchMedia('(pointer: coarse)');
  const phoneVibrates = 'vibrate' in navigator && coarsePointer.matches;
  function syncVibrationSetting() {
    const pads = typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()] : [];
    $('setting-haptics-group').hidden = !phoneVibrates && !pads.some(canRumble);
  }
  window.addEventListener('gamepadconnected', syncVibrationSetting);
  window.addEventListener('gamepaddisconnected', syncVibrationSetting);
  // Picked here, in the editor or, for System, by the device.
  onThemeChange(syncSettings);

  function syncSettings() {
    syncVibrationSetting();
    document.querySelectorAll('.setting-option[data-setting]').forEach(button => {
      const { setting } = button.dataset;
      const value = setting === 'ghost' ? ghostMode() : setting === 'theme' ? loadTheme() : session.preferences[setting];
      button.setAttribute('aria-pressed', String(value === button.dataset.value));
    });
    document.querySelectorAll('.setting-switch[data-setting]').forEach(button => showSwitch(button, session.preferences[button.dataset.setting]));
    $('setting-volume').value = String(session.preferences.volume);
    $('setting-volume-value').textContent = String(session.preferences.volume);
    if (!$('settings-controls').hidden) buildKeyBindings();
  }

  /** What scrolls the open screen: its body beside the column, the whole menu otherwise. */
  const scroller = () => (columnLayout() && viewElement(currentView).querySelector('.menu-view-body')) || $('menu-scroll');

  /** Whether left and right step the leaderboard's trail: on its screen, unless the selection is in the column. */
  const stepsLeaderboard = () => !$('menu-leaderboard-view').hidden && showsTrailBoard() && !isTrailPickerOpen() && !openConfirm() && !inColumn(selectedControl());

  /** Gamepad navigation while the menu is open. */
  /**
   * Focuses the selected control again: picked while the page was still
   * hidden as it loaded, it couldn't take the focus, so Enter did nothing.
   */
  function focusSelected() {
    if (isOpen()) selectedControl()?.focus({ preventScroll: true });
  }

  function handlePad(action) {
    if (scrollsWithArrows() && (action === 'nav-up' || action === 'nav-down')) {
      scroller().scrollBy({ top: action === 'nav-up' ? -160 : 160, behavior: reducedMotion ? 'auto' : 'smooth' });
      return;
    }
    const stepsTrail = stepsLeaderboard();
    if (action === 'nav-up' || action === 'nav-left') {
      if (action === 'nav-left' && stepRecordStrip(-1)) return;
      if (action === 'nav-left' && stepsTrail) { stepLeaderboard(-1); sounds.menuMove(); return; }
      if (action === 'nav-left' && crossOver(true)) return;
      moveSelection(-1);
    } else if (action === 'nav-down' || action === 'nav-right') {
      if (action === 'nav-right' && stepRecordStrip(1)) return;
      if (action === 'nav-right' && stepsTrail) { stepLeaderboard(1); sounds.menuMove(); return; }
      if (action === 'nav-right' && crossOver(false)) return;
      moveSelection(1);
    } else if (action === 'confirm') {
      const selected = $('menu-screen').querySelector('.menu-selected');
      if (selected instanceof HTMLButtonElement) selected.click();
    } else if (action === 'tab-prev' || action === 'tab-next') {
      stepTab(action === 'tab-prev' ? -1 : 1);
    } else if (action === 'cancel') {
      if (closeNotifications() || closeTrailPicker(true)) sounds.menuBack();
      else if (!onHome()) { sounds.menuBack(); goBack(); } else onClose();
    }
  }

  // Wiring.
  // Previews scrolled near paint (see drainPreviews); scrolling doesn't
  // bubble, so this listens on the way down for whatever scrolls the screen.
  $('menu-screen').addEventListener('scroll', paintShownPreviews, { capture: true, passive: true });
  // With the column beside an open screen, the button of that screen closes
  // it, and another (Changelog included) asks first if the Garage holds an
  // unsaved look. Caught on the way down, before the button's own handler
  // opens its screen.
  document.querySelector('.menu-column').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || onHome()) return;
    if (button === viewButton(currentView)) {
      event.stopPropagation();
      sounds.menuBack();
      goBack();
    } else if (garageUnsaved()) {
      event.stopPropagation();
      setLookConfirm(true);
    }
  }, true);
  // The logo and name lead back too, as a shortcut for the mouse.
  document.querySelector('.menu-hero').addEventListener('click', event => {
    if (event.target.closest('button') || onHome()) return;
    sounds.menuBack();
    goBack();
  });
  $('menu-how-to').addEventListener('click', () => showView('how'));
  $('menu-whats-new').addEventListener('click', showChangelog);
  $('show-credits').addEventListener('click', () => showCredits('settings'));
  $('menu-editor').addEventListener('click', async () => {
    // Leaving the page ends a paused ride, so a resumable one asks first.
    if (canResume() && !await askConfirm({
      icon: 'pencil', badge: 'TRAIL EDITOR', title: 'Leave this ride?',
      text: 'Your current run will be lost when the trail editor opens.',
      confirm: 'Open editor', keep: 'Keep riding',
    })) return;
    window.location.href = './editor.html';
  });
  $('menu-settings').addEventListener('click', () => { syncSettings(); showView('settings'); });
  document.querySelectorAll('#menu-settings-view [role="tab"]').forEach(tab => {
    tab.addEventListener('click', () => showSettingsTab(tab));
  });
  $('menu-screen').addEventListener('keydown', event => {
    // Left and right adjust a focused slider instead of moving the selection.
    if (event.target.type === 'range' && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) return;
    const trailStep = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[event.code];
    if (trailStep && stepRecordStrip(trailStep)) {
      event.preventDefault();
      return;
    }
    if (trailStep && stepsLeaderboard()) {
      event.preventDefault();
      stepLeaderboard(trailStep);
      sounds.menuMove();
      return;
    }
    if (trailStep && crossOver(trailStep < 0)) {
      event.preventDefault();
      return;
    }
    const direction = { ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1, ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1 }[event.code];
    if (!direction) return;
    if (scrollsWithArrows() && event.code.startsWith('Arrow')) return;
    if (moveSelection(direction)) event.preventDefault();
  });
  $('menu-screen').addEventListener('focusin', event => {
    const control = event.target.closest('button, input');
    if (!control?.closest('.menu-view, .menu-confirm, .notification-panel, .notification-bell')) return;
    markSelected(control);
  });
  $('menu-screen').addEventListener('pointerover', event => {
    const button = event.target.closest('button');
    if (event.pointerType === 'mouse' && button && !button.contains(event.relatedTarget)) {
      if (button.closest('.menu-view, .menu-confirm, .notification-panel, .notification-bell')) selectControl(button, { scroll: false });
      // It is often picked already, so pointing at it counts too.
      if (button === $('menu-continue')) hopArrow();
      sounds.menuMove();
    }
  });
  $('menu-screen').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[data-menu-back], #look-confirm-discard, #look-confirm-cancel, #ask-confirm-no')) sounds.menuBack();
    else if (button.id === 'create-save' || button.id === 'save-look' || button.id === 'look-confirm-save' || button.id === 'new-save-next' || button.id === 'menu-continue' || button.id === 'menu-first-ride' || button.id === 'how-ride') sounds.menuConfirm();
    else sounds.menuSelect();
  });
  $('menu-continue').addEventListener('click', () => {
    if (rideBehind()) onClose();
    else startTrail(session.unlockedTrail);
  });
  $('how-ride').addEventListener('click', () => {
    const ride = rideAfterHowTo;
    rideAfterHowTo = null;
    ride?.();
  });
  $('menu-first-ride').addEventListener('click', () => {
    creatorFromRiders = false;
    showSaveCreator(Math.max(0, session.saveSlots.findIndex(save => !save)));
  });
  $('menu-riders').addEventListener('click', () => { setStatus('riders-status', ''); showView('riders'); });
  $('save-login-button').addEventListener('click', () => logIn('save-login-status'));
  $('riders-login-button').addEventListener('click', () => logIn('riders-status'));
  $('menu-garage').addEventListener('click', openGarage);
  $('menu-achievements').addEventListener('click', () => { buildAchievements(); showView('achievements'); });
  $('save-look').addEventListener('click', saveGarageLook);
  $('look-confirm-save').addEventListener('click', saveGarageLook);
  $('look-confirm-discard').addEventListener('click', discardGarageLook);
  $('look-confirm-cancel').addEventListener('click', closeLookConfirm);
  // Escape is handled by the game; other close requests (such as a phone's
  // back gesture) mean Keep Editing too.
  lookConfirm.addEventListener('cancel', event => { event.preventDefault(); closeLookConfirm(); });
  // Browsers honour that once; a second request closes the dialog anyway, so
  // the selection goes back to Save as if Keep Editing had been pressed.
  lookConfirm.addEventListener('close', () => { if (!$('menu-look-view').hidden) selectControl($('save-look')); });
  $('riders-login').hidden = !onlineAvailable;
  if (onlineAvailable) {
    $('menu-first-ride').querySelector('small').textContent = 'New rider, or log in with your passkey';
    $('menu-riders').querySelector('small').textContent = 'Switch, add or log in';
  }
  document.querySelectorAll('[data-save-mode]').forEach(button => button.addEventListener('click', () => {
    setSaveMode(button.dataset.saveMode);
    showNameFeedback();
  }));
  document.querySelectorAll('[data-save-ghost]').forEach(button => button.addEventListener('click', () => setNewSaveGhost(button.dataset.saveGhost)));
  $('menu-trails').addEventListener('click', () => showTrails());
  $('import-trail').addEventListener('click', () => $('import-trail-file').click());
  document.querySelectorAll('[data-trails-tab]').forEach(button => button.addEventListener('click', () => {
    buildTrailCards(/** @type {TrailsTab} */ (button.dataset.trailsTab));
    openNewTrails();
  }));
  $('import-trail-file').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const trail = normalizeTrail(JSON.parse(await file.text()), customTrailEntries.length);
      const errors = validateTrail(trail).filter(message => message.type === 'error');
      if (errors.length) throw new Error(errors[0].text);
      saveBrowserTrail(trail);
      updateDashboard();
      showTrails('custom');
      const kept = await browserTrailSaved();
      setImportStatus(kept
        ? `Imported “${trail.name}”. It is saved in this browser.`
        : `Imported “${trail.name}” for now, but browser storage is full or blocked, so it will be gone after a reload.`, !kept);
    } catch (error) {
      setImportStatus(`Could not import ${file.name}: ${error.message}`, true);
    }
  });
  // The screen opens on the tab it was last left on.
  $('menu-leaderboard').addEventListener('click', () => {
    leaderboardTrail = currentLeaderboardTrail();
    showLeaderboardTab(showsTrailBoard() ? 'trails' : 'riders');
    showView('leaderboard');
  });
  $('leaderboard-tab-trails').addEventListener('click', () => showLeaderboardTab('trails'));
  $('leaderboard-tab-riders').addEventListener('click', () => showLeaderboardTab('riders'));
  document.querySelectorAll('[data-ranking-sort]').forEach(button => button.addEventListener('click', () => {
    rankingSort = /** @type {import('../online-leaderboard.js').RankingSort} */ (button.dataset.rankingSort);
    buildRanking(true);
  }));
  $('leaderboard-prev').addEventListener('click', () => stepLeaderboard(-1));
  $('leaderboard-next').addEventListener('click', () => stepLeaderboard(1));
  $('leaderboard-ride').addEventListener('click', rideBoardTrail);
  $('leaderboard-trail-pick').addEventListener('click', () => {
    if (isTrailPickerOpen()) closeTrailPicker(true);
    else openTrailPicker();
  });
  document.querySelectorAll('[data-menu-back]').forEach(button => button.addEventListener('click', goBack));
  function showStyleStep() {
    if (!checkNewSaveName()) return;
    setStatus('save-status', '');
    showSaveStep(2);
    selectControl($('new-save-look').querySelector('.look-tab[aria-selected="true"]'), { scroll: false });
    $('menu-save-view').scrollIntoView?.({ block: 'start' });
  }
  $('new-save-next').addEventListener('click', showStyleStep);
  $('new-save-step-2').addEventListener('click', showStyleStep);
  $('new-save-step-1').addEventListener('click', () => showSaveStep(1));
  $('create-save').addEventListener('click', () => {
    if (accountBusy) return;
    const name = checkNewSaveName();
    if (!name) return;
    if (saveMode === 'online') { createOnlineSave(name); return; }
    const save = createSave(pendingSaveSlot, creator.look(), trails.length, name);
    if (!save) { showView('riders'); return; }
    session.saveGame = save;
    session.activeSaveSlot = pendingSaveSlot;
    saveActiveSlot(session.activeSaveSlot);
    session.saveSlots[session.activeSaveSlot] = save;
    session.look = save.look;
    session.unlockedTrail = 0;
    startTrail(0);
  });
  document.querySelectorAll('[data-setting]').forEach(button => {
    button.addEventListener('click', () => {
      const { setting } = button.dataset;
      // The theme is kept apart from the preferences, as the editor shares it.
      if (setting === 'theme') { setTheme(button.dataset.value); return; }
      if (setting === 'ghost') setGhostMode(button.dataset.value);
      else if (button.matches('.setting-switch')) {
        session.preferences[setting] = session.preferences[setting] === button.dataset.on ? button.dataset.off : button.dataset.on;
      } else session.preferences[setting] = button.dataset.value;
      persistPreferences();
      drawBackground();
    });
  });
  $('setting-volume').addEventListener('input', event => {
    session.preferences.volume = Number(event.target.value);
    $('setting-volume-value').textContent = event.target.value;
    onPreferences();
  });
  $('setting-volume').addEventListener('change', () => { savePreferences(session.preferences); sounds.menuMove(); });

  let resetArmed = false, resetTimer = 0;
  $('reset-settings').addEventListener('click', event => {
    const button = event.currentTarget;
    if (!resetArmed) {
      resetArmed = true;
      button.textContent = { pad: 'PRESS', touch: 'TAP', keys: 'CLICK' }[input.device] + ' AGAIN TO RESET';
      resetTimer = setTimeout(() => { resetArmed = false; button.textContent = 'RESET ALL SETTINGS'; }, 2500);
      return;
    }
    clearTimeout(resetTimer);
    resetArmed = false;
    button.textContent = 'RESET ALL SETTINGS';
    session.preferences = sanitizePreferences({});
    setGhostMode(session.preferences.ghost);
    setTheme('system');
    persistPreferences();
    drawBackground();
  });

  const back = () => {
    if (closeNotifications()) return true;
    if (closeTrailPicker(true)) return true;
    if (!onHome()) { goBack(); return true; }
    return false;
  };
  return { open, close, isOpen, showsTrail, flyInto, syncHowTo, showTrails, showTrailsStatus, updateDashboard, drawBackground, syncSettings, handlePad, focusSelected, rollIn, showView, askConfirm, showCredits, rideBehind, back, refreshCloudSave, refreshNotifications, markRideStarted };
}
