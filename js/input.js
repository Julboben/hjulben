// @ts-check
// Keyboard (remappable), on-screen buttons and gamepads, mapped to game actions.
import { clamp } from './config.js';
import { DEFAULT_BINDINGS } from './state.js';

/** Actions that matter while held. */
export const HOLD_ACTIONS = ['up', 'down', 'back', 'forward'];
/** Actions that fire once per press. */
export const PRESS_ACTIONS = ['flip', 'lights', 'restart', 'pause', 'fullscreen', 'interact'];

export const ACTION_LABELS = {
  up: 'Gas', down: 'Brake', back: 'Lean left', forward: 'Lean right',
  flip: 'Turn around', lights: 'Headlight', restart: 'Restart', pause: 'Pause', fullscreen: 'Fullscreen',
  interact: 'Interact'
};

const KEY_SYMBOLS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'SPACE', Enter: 'ENTER', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'L-CTRL', ControlRight: 'R-CTRL', AltLeft: 'L-ALT', AltRight: 'R-ALT', Backspace: 'BKSP' };

export function keyLabel(code) {
  if (KEY_SYMBOLS[code]) return KEY_SYMBOLS[code];
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'NUM ').toUpperCase();
}

/** A key code as aria-keyshortcuts names it: the key it types, or its name, without the side. */
export function shortcutName(code) {
  return code.replace(/^(Key|Digit)/, '').replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1');
}

// Standard gamepad layout (https://w3c.github.io/gamepad/#remapping).
export const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
export const STICK_DEADZONE = .25;
// Sony's pads, by their USB vendor id as Chrome ("Vendor: 054c") and Firefox
// ("054c-…", or "54c-…") write it, or by name, as Safari gives only that. A
// DualShock 4 (products 05c4 and 09cc) labels Select "Share", where the
// DualSense, and any Sony pad not recognised, has "Create".
const SONY_PAD = /\b0?54c\b|dualsense|dualshock|playstation/i;
const DUALSHOCK = /dualshock|\b0?(5c4|9cc)\b/i;

const TRIGGER_STEPS = 20;

/** @param {GamepadButton | undefined} button @param {number} index */
export function buttonPressure(button, index, previous = 0) {
  if (!button) return 0;
  if (index !== PAD.rt && index !== PAD.lt) return Number(button.pressed || button.value > .5);
  // Even the lightest braking disengages the clutch.
  const deadzone = index === PAD.lt ? .15 : .05;
  if (button.value <= deadzone) return 0;
  if (button.value >= 1) return 1;
  const travel = (button.value - deadzone) / (1 - deadzone);
  const pressure = index === PAD.rt ? travel ** 1.5 : travel;
  // Hold a step past its midpoint so a shaky finger doesn't fill the replay
  // with alternating inputs. Never delay the first press or release.
  if (previous && Math.abs(pressure - previous) < .04) return previous;
  return Math.max(1, Math.round(pressure * TRIGGER_STEPS)) / TRIGGER_STEPS;
}

/** What the player is using, which prompts name: a gamepad, the keyboard, or the on-screen buttons. @typedef {'pad' | 'keys' | 'touch'} InputDevice */

/** Typing in a text field, which says nothing about how the game is played. */
const typing = target => target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]');

/**
 * `buttons` press their `data-action`. `indicators` handle their own clicks
 * but still look pressed while their `data-shows` action is held.
 * `onDevice` runs when the player picks up another device, or a pad whose
 * buttons are labelled differently (see padLayout).
 * @param {{
 *   element: HTMLElement,
 *   buttons: HTMLElement[],
 *   indicators?: HTMLElement[],
 *   isActive: () => boolean,
 *   onPress: (action: string, source: InputDevice) => void,
 *   onDevice: (device: InputDevice) => void,
 * }} options
 */
export function createInput({ element, buttons, indicators = [], isActive, onPress, onDevice }) {
  const keys = new Set();
  /** Keys down on a held action off the ride: they press its button in but do nothing. */
  const shownKeys = new Set();
  /** Pointers holding an action, which only start while the ride is on. */
  const pointers = new Map();
  /** Every pointer down on a button, so it presses in even when it does nothing. */
  const touching = new Map();
  const pad = {
    held: /** @type {Map<string, number>} */ (new Map()), lean: 0,
    // What the pad's buttons map to, held or not, so the on-screen buttons
    // press in with them even when the press does nothing.
    shown: new Set(), previous: /** @type {number[]} */ ([]), stickX: 0, stickY: 0,
    // Which pad was read, and whose labels its buttons carry.
    index: -1, layout: /** @type {import('./ui/pad-names.js').PadLayout} */ ('xbox'),
  };
  /** What a replay's rider holds, which the ride controls show instead. @type {Set<string> | null} */
  let mirrored = null;
  /** @type {number[]} */
  let pressed = [];
  // The prompts follow what the player last used: a key, a touch, or a pad
  // button (see pollGamepad). A mouse goes with either a keyboard or a pad, so
  // it never switches them. A pad lying idle after a key or a touch never rumbles.
  const touchScreen = window.matchMedia('(hover: none) and (pointer: coarse)');
  const resting = () => touchScreen.matches ? 'touch' : 'keys';
  /** @type {InputDevice} */
  let device = resting();
  function useDevice(/** @type {InputDevice} */ next) {
    if (next === device) return;
    device = next;
    onDevice(next);
  }
  window.addEventListener('keydown', event => { if (!typing(event.target)) useDevice('keys'); }, true);
  window.addEventListener('pointerdown', event => { if (event.pointerType === 'touch') useDevice('touch'); }, true);
  /** @type {Map<string, string>} */
  const codeActions = new Map();

  /** @param {Record<string, string[]>} bindings */
  function setBindings(bindings) {
    codeActions.clear();
    for (const [action, codes] of Object.entries(bindings)) for (const code of codes) codeActions.set(code, action);
    if (keys.size || shownKeys.size) paint();
  }
  setBindings(DEFAULT_BINDINGS);

  function pressure(action) {
    for (const code of keys) if (codeActions.get(code) === action) return 1;
    for (const value of pointers.values()) if (value === action) return 1;
    return pad.held.get(action) ?? 0;
  }

  function held(action) {
    return pressure(action) > 0;
  }

  /** Only controls sampled during the ride count, not the device showing prompts.
   * @param {Set<InputDevice>} used */
  function noteRideDevices(used) {
    for (const code of keys) if (HOLD_ACTIONS.includes(codeActions.get(code))) used.add('keys');
    if (pointers.size) used.add('touch');
    if (pad.lean || HOLD_ACTIONS.some(action => pad.held.has(action))) used.add('pad');
  }

  /**
   * Whether the control for `action` is down, whether or not the game is
   * taking it (see held): a key, pad button or on-screen button pressed
   * while the rider is down is only shown, but a hand is on it all the same.
   */
  function down(action) {
    if (held(action) || pad.shown.has(action)) return true;
    for (const code of shownKeys) if (codeActions.get(code) === action) return true;
    for (const button of touching.values()) if (button.dataset.action === action) return true;
    return false;
  }

  /** Lean in screen direction: −1 left … 1 right. */
  function leanInput() {
    const digital = pressure('forward') - pressure('back');
    return digital || pad.lean;
  }

  function clear() {
    keys.clear();
    shownKeys.clear();
    clearTouches();
  }

  /**
   * Lets go of the on-screen controls, which hide as the menu opens, but not
   * of keys still held: they carry on held when the ride does, and a key let
   * go of in the menu is still heard (see keyUp). See holdKey for one
   * pressed in the menu.
   */
  function clearTouches() {
    pointers.clear();
    touching.clear();
    paint();
  }

  function paint() {
    for (const button of buttons) button.classList.toggle('held', mirrored ? mirrored.has(button.dataset.action || '') : down(button.dataset.action || ''));
    for (const button of indicators) button.classList.toggle('held', down(button.dataset.shows || ''));
  }

  /** Shows what a replay's rider holds on the ride controls, or with null, what the player does. */
  function mirror(/** @type {Set<string> | null} */ held) {
    mirrored = held;
    paint();
  }

  function pressKey(set, code) {
    if (set.has(code)) return;
    set.add(code);
    paint();
  }

  /** @returns {boolean} whether the event was a game action */
  function keyDown(event) {
    if (letGoForCmd(event)) return false;
    const action = codeActions.get(event.code);
    if (!action) return false;
    event.preventDefault();
    if (PRESS_ACTIONS.includes(action)) {
      if (!event.repeat) onPress(action, 'keys');
      pressKey(keys, event.code);
    } else pressKey(isActive() ? keys : shownKeys, event.code);
    return true;
  }

  /**
   * On macOS a key released while Cmd is down never reports its release, so
   * Cmd lets go of every key rather than leave one stuck. True for Cmd.
   */
  function letGoForCmd(event) {
    if (event.code !== 'MetaLeft' && event.code !== 'MetaRight') return false;
    keys.clear();
    shownKeys.clear();
    paint();
    return true;
  }

  /**
   * Notes a key for a held control (gas, brake, leaning) pressed while the
   * menu is open, without acting on it, so it is held when the ride carries
   * on: the ride stood still meanwhile, and nothing else tells it of a key
   * that is held now. A key held down doesn't always repeat its press: on
   * macOS another key stops it, and a letter held for its accents never does.
   */
  function holdKey(event) {
    if (letGoForCmd(event)) return;
    if (HOLD_ACTIONS.includes(codeActions.get(event.code))) pressKey(keys, event.code);
  }

  function keyUp(event) {
    const wasShown = shownKeys.delete(event.code);
    if (keys.delete(event.code) || wasShown) paint();
  }

  for (const button of buttons) {
    // A button always presses in, like a real pad's, but only acts mid-ride.
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      element.focus({ preventScroll: true });
      button.setPointerCapture(event.pointerId);
      touching.set(event.pointerId, button);
      const action = button.dataset.action || '';
      if (isActive()) {
        if (PRESS_ACTIONS.includes(action)) onPress(action, 'touch');
        else pointers.set(event.pointerId, action);
      }
      paint();
    });
    const release = event => {
      const wasDown = touching.delete(event.pointerId);
      if (pointers.delete(event.pointerId) || wasDown) paint();
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', event => event.preventDefault());
    // Safari's magnifier and double-tap zoom come with the touch, not the
    // pointer, so a quick double tap on a held control turns them off here.
    // The pointer events above still fire; these buttons need no click.
    button.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
  }

  /** Reads the first gamepad; call once per animation frame. */
  function pollGamepad() {
    const gamepad = typeof navigator.getGamepads === 'function'
      ? navigator.getGamepads().find(candidate => candidate?.connected) : null;
    if (!gamepad && pad.index < 0) return;
    pad.held.clear();
    pad.lean = 0;
    if (pad.index !== (gamepad?.index ?? -1)) {
      pad.previous.length = 0;
      pad.stickX = pad.stickY = 0;
      pad.index = gamepad?.index ?? -1;
    }
    if (!gamepad) {
      pad.shown.clear();
      if (device === 'pad') useDevice(resting());
      paint();
      return;
    }
    // Prompts name the buttons as the pad in hand labels them.
    const layout = !SONY_PAD.test(gamepad.id) ? 'xbox' : DUALSHOCK.test(gamepad.id) ? 'dualshock' : 'dualsense';
    if (layout !== pad.layout) {
      pad.layout = layout;
      onDevice(device);
    }
    // Only a new press claims the pad. A held trigger or a drifting stick
    // must not take the prompts back after the player switches to touch.
    const previous = pad.previous;
    pressed.length = gamepad.buttons.length;
    for (let i = 0; i < pressed.length; i++) {
      pressed[i] = buttonPressure(gamepad.buttons[i], i, previous[i]);
      if (pressed[i] && !previous[i]) useDevice('pad');
    }
    const edge = index => pressed[index] && !previous[index];
    const active = isActive();
    const stick = gamepad.axes[0] || 0;
    // The stick can change the lean every frame without changing the buttons on screen.
    let changed = false;
    function show(action, on) {
      if (pad.shown.has(action) === Boolean(on)) return;
      if (on) pad.shown.add(action);
      else pad.shown.delete(action);
      changed = true;
    }
    const gas = pressed[PAD.a] || pressed[PAD.rt];
    const brake = pressed[PAD.x] || pressed[PAD.lt];
    show('up', gas);
    show('down', brake);
    show('back', pressed[PAD.left] || stick < -STICK_DEADZONE);
    show('forward', pressed[PAD.right] || stick > STICK_DEADZONE);
    show('flip', pressed[PAD.b]);
    show('lights', pressed[PAD.up]);
    show('restart', pressed[PAD.y]);
    show('tab-prev', pressed[PAD.lb]);
    if (active) {
      if (gas) pad.held.set('up', gas);
      if (brake) pad.held.set('down', brake);
      if (pressed[PAD.left]) pad.held.set('back', 1);
      if (pressed[PAD.right]) pad.held.set('forward', 1);
      if (Math.abs(stick) > STICK_DEADZONE) pad.lean = clamp((stick - Math.sign(stick) * STICK_DEADZONE) / (1 - STICK_DEADZONE), -1, 1);
    }
    if (pressed[PAD.y]) pad.held.set('restart', 1);
    if (edge(PAD.b)) onPress(active ? 'flip' : 'cancel', 'pad');
    // The game decides when these do anything, the same for keys and touch.
    if (edge(PAD.up)) onPress('lights', 'pad');
    if (edge(PAD.down)) onPress('interact', 'pad');
    if (edge(PAD.y)) onPress('restart', 'pad');
    if (edge(PAD.start)) onPress('pause', 'pad');
    if (edge(PAD.select)) onPress('menu', 'pad');
    // The bumpers switch tabs in menus. A ride has no use for them, but for
    // going back while a reference run is made on the dev server.
    if (edge(PAD.lb)) onPress('tab-prev', 'pad');
    if (edge(PAD.rb)) onPress('tab-next', 'pad');
    if (!active) {
      if (edge(PAD.a)) onPress('confirm', 'pad');
      const direction = value => Math.abs(value) > .6 ? Math.sign(value) : 0;
      const stickX = direction(gamepad.axes[0] || 0), stickY = direction(gamepad.axes[1] || 0);
      const movedX = stickX !== pad.stickX ? stickX : 0, movedY = stickY !== pad.stickY ? stickY : 0;
      if (edge(PAD.up) || movedY < 0) onPress('nav-up', 'pad');
      if (edge(PAD.down) || movedY > 0) onPress('nav-down', 'pad');
      if (edge(PAD.left) || movedX < 0) onPress('nav-left', 'pad');
      if (edge(PAD.right) || movedX > 0) onPress('nav-right', 'pad');
      pad.stickX = stickX; pad.stickY = stickY;
    } else {
      pad.stickX = 0; pad.stickY = 0;
    }
    pad.previous = pressed;
    pressed = previous;
    if (changed) paint();
  }

  function connectedGamepad() {
    if (pad.index < 0 || typeof navigator.getGamepads !== 'function') return null;
    return navigator.getGamepads()[pad.index] ?? null;
  }

  return {
    held, pressure, down, leanInput, noteRideDevices, clear, clearTouches, paint, mirror, keyDown, holdKey, keyUp, pollGamepad, setBindings,
    /** The action a key is bound to, if any. @param {string} code */
    actionOf: code => codeActions.get(code),
    /** Whose labels the last pad read carries, for prompts. */
    get padLayout() { return pad.layout; },
    /** What the player is using, for prompts. */
    get device() { return device; },
    /** The gamepad being read, fresh from the browser, whatever the player last used. */
    connectedGamepad,
    /** The gamepad being played with, or null when keys or touch took over. */
    activeGamepad: () => device === 'pad' ? connectedGamepad() : null,
  };
}
