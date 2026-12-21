// Main menu: savegames, trail select, leaderboard, achievements, settings and how-to-play.
import { clamp } from '../config.js';
import { trails, officialTrailEntries, bonusTrailEntries, customTrailEntries } from '../trails.js';
import { drawScene, posedRide, findClimb, findJump, finishScene } from '../scene-preview.js';
import {
  loadSaveSlots, loadActiveSlot, saveActiveSlot, loadPreferences, savePreferences,
  saveLook, saveGhostMode, adoptGhostSetting, loadSeenVersion, saveSeenVersion, loadSeenHowTo, saveSeenHowTo, applyCloudSave, clearSaveToken
} from '../storage.js';
import { lookParts, newlyUnlockedItems, ownedLook, sameLook } from '../cosmetics.js';
import { createCustomizer, genderBadge } from './customizer.js';
import { refreshMyStandings, WORLD_RECORDS_EVENT } from '../online-leaderboard.js';
import { queueSaveSync, fetchCloudSave } from '../account.js';
import { markRead, notificationsFor, notify } from '../notifications.js';
import { loadTheme, onThemeChange, setTheme } from '../theme.js';
import { MEDALS } from '../trail-schema.js';
import { medalCoin } from './medals.js';
import { playAgain, sparkleBurst } from './flourish.js';
import { rollLogoIn } from './logo-roll.js';
import { ACTION_LABELS, keyLabel } from '../input.js';
import { showGamepadDiagram } from './gamepad-diagram.js';
import { createCredits } from './credits.js';
import { createKeyBindings } from './key-bindings.js';
import { createLeaderboard } from './leaderboard.js';
import { createMenuScene } from './menu-scene.js';
import { menuSection } from './menu-section.js';
import { createMenuPreviews, previewKey, sceneKey, sceneOptions } from './menu-previews.js';
import { createNotificationBell } from './notification-bell.js';
import { createRiderCreator } from './rider-creator.js';
import { createRidersScreen } from './riders-screen.js';
import { setStatus } from './status-line.js';
import { createTrailsScreen } from './trails-screen.js';
import { keyChoices, keyTextNodes } from './key-text.js';
import { canRumble } from '../haptics.js';
import { VERSION } from '../version.js';
import { RELEASES } from '../changelog.js';
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, statProgressText } from '../achievements.js';
import { titleHoliday } from '../holidays.js';
import {
  $, session, reducedMotion, reducedMotionQuery, DEFAULT_PREFERENCES, sanitizePreferences,
  trailKey, trailMarker, activeTrailIndex, lookOwner, riderLook, wornLook, lookItemHint, progressOf, unlockedOf,
  lookItemProgress, unseenGear, markGearSeen, medalsLastSeen, garageRoom, ghostMode
} from '../state.js';

// The world the Continue card shows around the rider, in world units, and
// where the rider sits in it (see drawScene).
const CARD_VIEW = { width: 120, height: 84, anchor: /** @type {[number, number]} */ ([0.5, 0.72]) };

// A medal count that has grown starts counting up this many ms after the
// achievements screen opens, once it has slid in, and changes this far into
// its medal's quick turn (.turning in game.css), as the medal comes round.
const TALLY_COUNT_DELAY = 450;
const TALLY_TURN_HALF = 210;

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
  $('app-version').textContent = 'v' + VERSION;
  const holiday = titleHoliday();
  $('menu-title-hat').hidden = $('menu-title-lights').hidden = holiday !== 'christmas';
  $('menu-title-fireworks').hidden = holiday !== 'new-year';
  $('menu-title-egg').hidden = holiday !== 'easter';
  $('menu-title-flag').hidden = holiday !== 'constitution-day';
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
      start: () => leaderboard.start(),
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
    if (view === 'save') return creatorFrom === 'riders' ? $('menu-riders') : null;
    return VIEWS[view].button ? $(VIEWS[view].button) : null;
  }

  /** Whether the stylesheet lays the menu out as a column beside the open screen (see .menu-screen in css/game.css). */
  const columnLayout = () => getComputedStyle($('menu-screen')).getPropertyValue('--menu-layout').trim() === 'column';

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

  /**
   * Whether there is a ride behind the menu to go back to: one opened since
   * the page loaded that still belongs to the active save. Before the rider
   * sets off on it, Continue leads back to it; after, Resume ride does.
   */
  function rideBehind() {
    if (!session.gameLoopStarted) return false;
    if (session.activeTrail.source === 'official' && !session.saveGame) return false;
    return (session.saveGame?.createdAt ?? null) === session.rideSaveId;
  }

  /** A ride to resume: one the rider has set off on, as nothing is lost before then. */
  const canResume = () => rideBehind() && Boolean(session.ride?.started);

  /** Rides the trail at `index` in leaderboardTrails(), after How to play before the very first ride. */
  function startTrail(index) {
    beforeFirstRide(() => {
      session.rideSaveId = session.saveGame?.createdAt ?? null;
      const bonusStart = officialTrailEntries.length;
      const customStart = bonusStart + bonusTrailEntries.length;
      if (index < bonusStart) onStartTrail(index);
      else if (index < customStart) onStartBonus(index - bonusStart);
      else onStartCustom(index - customStart);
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

  const previews = createMenuPreviews({ isOpen, openView: () => viewElement(currentView) });

  function drawActiveSaveIllustration() {
    const canvasElement = $('active-save-bike');
    if (rideBehind()) { drawRideSnapshot(canvasElement); return; }
    if (!session.saveGame) {
      canvasElement.getContext('2d').clearRect(0, 0, canvasElement.width, canvasElement.height);
      return;
    }
    const entry = officialTrailEntries[session.unlockedTrail];
    previews.paint(canvasElement, previewKey('continue', trailKey(entry)), image => drawScene(image, {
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

  const customizerHooks = { paint: previews.paint, previewKey: sceneKey, hint: lookItemHint };
  const riders = createRidersScreen({
    isShown: () => isOpen() && currentView === 'riders',
    select: selectControl,
    riderAvatar: previews.riderAvatar,
    askConfirm,
    goHome: () => showView('home'),
    onNewRider: index => showCreator(index, 'riders'),
    onRiderChange: () => { updateDashboard(); onRiderChange(); bell.refresh(); },
    onSlotFreed: updateDashboard,
  });
  /** Where the new rider's screen was opened from, so Back returns there: Riders, or home on a first visit. */
  let creatorFrom = 'home';
  const creator = createRiderCreator({
    customizerHooks, riders,
    select: selectControl,
    showRiders: () => showView('riders'),
    onCreated: () => startTrail(0),
  });

  /** Opens the new rider's screen for the slot at `index`. */
  function showCreator(index, from = 'home') {
    creatorFrom = from;
    creator.start(index);
    showView('save');
  }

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
    if (open) requestAnimationFrame(() => {
      if (lookConfirm.open) selectControl($('look-confirm-save'));
    });
  }

  const askDialog = /** @type {HTMLDialogElement} */ ($('ask-confirm'));
  const bell = createNotificationBell({
    isShown: () => isOpen() && onHome(),
    select: selectControl,
    onShown: () => pushView('notifications'),
    onOpen: openNotification,
  });
  const dialogs = [lookConfirm, askDialog, bell.panel];
  const openDialog = () => dialogs.find(dialog => dialog.open);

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
    requestAnimationFrame(() => {
      if (askDialog.open) selectControl($('ask-confirm-no'));
    });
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

  function goBack() {
    if (askDialog.open) { askDialog.close(); return; }
    if (closeLookConfirm()) return;
    if (garageUnsaved()) { setLookConfirm(true); return; }
    if (!$('menu-save-view').hidden && creatorFrom === 'riders') { showView('riders'); return; }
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
      previews.paint(canvasElement, previewKey('how', kind), image => {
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
    const at = behind ? activeTrailIndex() : session.unlockedTrail;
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
    riders.build();
    drawBackground();
    drawActiveSaveIllustration();
    if (currentView === 'how') drawHowToPlayIllustrations();
    if (currentView === 'trails') trailsScreen.build();
    bell.sync();
  }

  /**
   * The controls in `area` the keys and a gamepad can pick. Skips those in
   * hidden parts, such as another tab's panel, and ones the stylesheet hides,
   * such as the trail editor on touch screens.
   */
  const pickable = area => [...area.querySelectorAll('button:not([disabled]), input:not([disabled])')]
    .filter(control => !control.closest('[hidden]') && control.getClientRects().length > 0);

  function controls() {
    const dialog = openDialog();
    if (dialog) return pickable(dialog);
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
    if (!columnLayout() || onHome() || openDialog()) return false;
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
    if (openDialog()) return;
    const tablist = [...document.querySelectorAll('.menu-view:not([hidden]) [role="tablist"]')]
      .find(list => !list.closest('[hidden]'));
    if (!tablist) return;
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    const current = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
    const next = /** @type {HTMLElement} */ (tabs[(current + direction + tabs.length) % tabs.length]);
    next.click();
    selectControl(next);
  }

  let refreshBindings;
  /** Settings tabs; the one picked stays picked for the next visit. */
  function showSettingsTab(picked) {
    cancelSettingsReset();
    document.querySelectorAll('#menu-settings-view [role="tab"]').forEach(tab => {
      tab.setAttribute('aria-selected', String(tab === picked));
      $(tab.getAttribute('aria-controls')).hidden = tab !== picked;
    });
    if (!$('settings-controls').hidden) {
      refreshBindings ??= createKeyBindings($('key-bindings'), persistPreferences);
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
      if (!back()) onClose();
    } finally {
      fromHistory = false;
    }
  });

  function clearViewCards(view) {
    if (view === 'trails') $('menu-trail-grid').replaceChildren();
    else if (view === 'riders') $('save-slots').replaceChildren();
    else return;
    // A queued preview would keep its detached card alive.
    previews.discardDetached();
  }

  function showView(view) {
    if (currentView === 'settings') cancelSettingsReset();
    leaderboard.closePicker();
    setLookConfirm(false);
    if (askDialog.open) askDialog.close();
    bell.close();
    if (view !== 'home') pushView(view);
    const closing = currentView;
    currentView = view;
    if (closing !== view) clearViewCards(closing);
    $('menu-screen').dataset.view = view;
    for (const name of Object.keys(VIEWS)) if (name !== 'home') viewElement(name).hidden = name !== view;
    if (view !== 'credits') credits.stop();
    document.querySelectorAll('#menu-home [aria-current]').forEach(button => button.removeAttribute('aria-current'));
    viewButton(view)?.setAttribute('aria-current', 'page');
    // Opened by hand, How to play has no ride waiting; either way it has been seen.
    rideAfterHowTo = null;
    $('how-ride-bar').hidden = true;
    if (view === 'how') { syncHowTo(); drawHowToPlayIllustrations(); saveSeenHowTo(); }
    if (view === 'riders') riders.build();
    bell.sync();
    const opened = viewElement(view);
    previews.paintShown();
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
    bell.refresh();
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
      riders.build();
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
    cancelSettingsReset();
    cancelAnimationFrame(backgroundFrame);
    backgroundFrame = 0;
    setLookConfirm(false);
    if (askDialog.open) askDialog.close();
    bell.close();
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

  /** Goes where a notification points: the menu view it is about, or a trail's world board. */
  function openNotification(opens) {
    if (opens.view === 'achievements') { buildAchievements(); showView('achievements'); }
    else if (opens.view === 'garage') { bell.close(); openGarage(); }
    else if (opens.view === 'trails') trailsScreen.show(opens.tab);
    else if (opens.view === 'changelog') showChangelog();
    else if (opens.view === 'leaderboard') {
      leaderboard.openBoard(opens.trail.replace(/@.*/, ''));
      showView('leaderboard');
    } else if (opens.view === 'riders') {
      // The news is about the ranking by points.
      leaderboard.openRanking();
      showView('leaderboard');
    }
  }

  const trailsScreen = createTrailsScreen({
    paint: previews.paint,
    showScreen: () => showView('trails'),
    onRide: startTrail,
    onImported: updateDashboard,
  });

  /** Where the credits were opened from, so Back returns there: Settings, or home after the career. */
  let creditsFrom = 'settings';
  const credits = createCredits();

  const leaderboard = createLeaderboard({
    isOpen, onWatchReplay,
    riderAvatar: previews.riderAvatar,
    select: selectControl,
    onRide: startTrail,
  });

  /** Opens the credits: from Settings, or after the last official trail, when Back goes home. */
  function showCredits(from = 'settings') {
    creditsFrom = from;
    credits.build();
    showView('credits');
    // After the view is laid out, so the frame has its height.
    requestAnimationFrame(credits.play);
  }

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
  // A dialog over the view keeps the arrows for its own buttons.
  const scrollsWithArrows = () => !openDialog() && (!$('menu-changelog-view').hidden || !$('menu-achievements-view').hidden);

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
  }

  /** What scrolls the open screen: its body beside the column, the whole menu otherwise. */
  const scroller = () => (columnLayout() && viewElement(currentView).querySelector('.menu-view-body')) || $('menu-scroll');

  /**
   * Left and right on the Leaderboard: steps the selected records strip, or
   * else the board's trail, unless the selection is in the column. False when
   * there is neither to step, so the selection moves instead.
   */
  function stepLeaderboard(direction) {
    const selected = selectedControl();
    if (!leaderboard.stepRecords(selected, direction)) {
      if (!leaderboard.canStep() || openDialog() || inColumn(selected)) return false;
      leaderboard.step(direction);
    }
    sounds.menuMove();
    return true;
  }

  /**
   * Focuses the selected control again: picked while the page was still
   * hidden as it loaded, it couldn't take the focus, so Enter did nothing.
   */
  function focusSelected() {
    if (isOpen()) selectedControl()?.focus({ preventScroll: true });
  }

  /** Gamepad navigation while the menu is open. */
  function handlePad(action) {
    if (action === 'nav-left' || action === 'nav-right') {
      const slider = selectedControl();
      if (slider instanceof HTMLInputElement && slider.type === 'range' && !openDialog()) {
        const before = slider.value;
        if (action === 'nav-left') slider.stepDown();
        else slider.stepUp();
        if (slider.value !== before) {
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          slider.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
    }
    if (scrollsWithArrows() && (action === 'nav-up' || action === 'nav-down')) {
      scroller().scrollBy({ top: action === 'nav-up' ? -160 : 160, behavior: reducedMotion ? 'auto' : 'smooth' });
      return;
    }
    if (action === 'nav-up' || action === 'nav-left') {
      if (action === 'nav-left' && stepLeaderboard(-1)) return;
      if (action === 'nav-left' && crossOver(true)) return;
      moveSelection(-1);
    } else if (action === 'nav-down' || action === 'nav-right') {
      if (action === 'nav-right' && stepLeaderboard(1)) return;
      if (action === 'nav-right' && crossOver(false)) return;
      moveSelection(1);
    } else if (action === 'confirm') {
      const selected = $('menu-screen').querySelector('.menu-selected');
      if (selected instanceof HTMLButtonElement) selected.click();
    } else if (action === 'tab-prev' || action === 'tab-next') {
      stepTab(action === 'tab-prev' ? -1 : 1);
    } else if (action === 'cancel') {
      if (back()) sounds.menuBack();
      else onClose();
    }
  }

  // Wiring.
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
    if (event.target.type === 'range' && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
      event.stopPropagation();
      return;
    }
    const trailStep = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[event.code];
    if (trailStep && stepLeaderboard(trailStep)) {
      event.preventDefault();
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
    showCreator(Math.max(0, session.saveSlots.findIndex(save => !save)));
  });
  $('menu-riders').addEventListener('click', () => { setStatus('riders-status', ''); showView('riders'); });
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
  $('menu-trails').addEventListener('click', () => trailsScreen.show());
  $('menu-leaderboard').addEventListener('click', () => {
    leaderboard.open();
    showView('leaderboard');
  });
  document.querySelectorAll('[data-menu-back]').forEach(button => button.addEventListener('click', goBack));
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
    sounds.setVolume(session.preferences.volume / 100);
  });
  $('setting-volume').addEventListener('change', () => { savePreferences(session.preferences); sounds.menuMove(); });

  let resetTimer = 0;
  function cancelSettingsReset() {
    if (!resetTimer) return;
    clearTimeout(resetTimer);
    resetTimer = 0;
    $('reset-settings').textContent = 'RESET ALL SETTINGS';
  }
  $('reset-settings').addEventListener('click', event => {
    const button = event.currentTarget;
    if (!resetTimer) {
      button.textContent = { pad: 'PRESS', touch: 'TAP', keys: 'CLICK' }[input.device] + ' AGAIN TO RESET';
      resetTimer = setTimeout(cancelSettingsReset, 2500);
      return;
    }
    cancelSettingsReset();
    session.preferences = sanitizePreferences({});
    refreshBindings?.();
    setGhostMode(session.preferences.ghost);
    setTheme('system');
    persistPreferences();
    drawBackground();
  });

  const back = () => {
    if (bell.close()) return true;
    if (openDialog()) { goBack(); return true; }
    if (leaderboard.closePicker(true)) return true;
    if (!onHome()) { goBack(); return true; }
    return false;
  };
  return { open, close, isOpen, showsTrail, flyInto, syncHowTo, showTrails: trailsScreen.show, showTrailsStatus: trailsScreen.showStatus, updateDashboard, drawBackground, syncSettings, handlePad, focusSelected, rollIn, showView, askConfirm, showCredits, rideBehind, back, refreshCloudSave, refreshNotifications: bell.refresh, markRideStarted };
}
