// @ts-check
// The Settings screen: its tabs, what each setting is set to, and Reset,
// which asks for a second press. The keys are changed in key-bindings.js and
// the fullscreen switch belongs to the game's display (see game-display.js).
import { queueSaveSync } from '../account.js';
import { canRumble } from '../haptics.js';
import { $, ghostMode, sanitizePreferences, session } from '../state.js';
import { saveGhostMode, savePreferences } from '../storage.js';
import { loadTheme, onThemeChange, setTheme } from '../theme.js';
import { trails } from '../trails.js';
import { showGamepadDiagram } from './gamepad-diagram.js';
import { createKeyBindings } from './key-bindings.js';

/** Shows a setting's switch: on for its on value, which the knob spells out. */
export function showSwitch(button, value) {
  const on = value === button.dataset.on;
  button.setAttribute('aria-checked', String(on));
  /** @type {HTMLElement} */ (button.firstElementChild).textContent = on ? 'on' : 'off';
}

/** @param {string} selector @returns {NodeListOf<HTMLElement>} */
const all = selector => document.querySelectorAll(selector);

/**
 * @param {{
 *   sounds: any, input: any,
 *   showScreen: () => void,
 *   onPreferences: () => void,
 *   drawBackground: () => void
 * }} hooks `onPreferences` puts changed preferences to use in the game, and
 *   `drawBackground` draws the menu's backdrop with them
 */
export function createSettingsScreen({ sounds, input, showScreen, onPreferences, drawBackground }) {
  const volume = /** @type {HTMLInputElement} */ ($('setting-volume'));
  const resetButton = $('reset-settings');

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

  function persist() {
    savePreferences(session.preferences);
    onPreferences();
    sync();
  }

  // Vibration is offered on a phone that can vibrate, and while a gamepad that
  // can rumble is connected. Desktop browsers have navigator.vibrate too, but
  // no motor to run.
  const phoneVibrates = 'vibrate' in navigator && window.matchMedia('(pointer: coarse)').matches;
  function syncVibration() {
    const pads = typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()] : [];
    $('setting-haptics-group').hidden = !phoneVibrates && !pads.some(canRumble);
  }

  /** Shows what every setting is set to. */
  function sync() {
    syncVibration();
    all('.setting-option[data-setting]').forEach(button => {
      const { setting } = button.dataset;
      const value = setting === 'ghost' ? ghostMode() : setting === 'theme' ? loadTheme() : session.preferences[setting];
      button.setAttribute('aria-pressed', String(value === button.dataset.value));
    });
    all('.setting-switch[data-setting]').forEach(button => showSwitch(button, session.preferences[button.dataset.setting]));
    volume.value = String(session.preferences.volume);
    $('setting-volume-value').textContent = String(session.preferences.volume);
  }

  function show() {
    sync();
    showScreen();
  }

  /** @type {(() => void) | undefined} */
  let refreshBindings;
  /** The tab picked stays picked for the next visit. */
  function showTab(picked) {
    cancelReset();
    all('#menu-settings-view [role="tab"]').forEach(tab => {
      tab.setAttribute('aria-selected', String(tab === picked));
      $(tab.getAttribute('aria-controls')).hidden = tab !== picked;
    });
    if ($('settings-controls').hidden) return;
    refreshBindings ??= createKeyBindings($('key-bindings'), persist);
    // The diagram follows the connected pad itself once it has been drawn.
    const figure = $('gamepad-diagram');
    if (!figure.firstElementChild) showGamepadDiagram(figure, input.connectedGamepad);
  }

  let resetTimer = 0;
  /** Takes back the first press of Reset. */
  function cancelReset() {
    if (!resetTimer) return;
    clearTimeout(resetTimer);
    resetTimer = 0;
    resetButton.textContent = 'RESET ALL SETTINGS';
  }

  $('menu-settings').addEventListener('click', show);
  all('#menu-settings-view [role="tab"]').forEach(tab => tab.addEventListener('click', () => showTab(tab)));
  all('[data-setting]').forEach(button => {
    button.addEventListener('click', () => {
      const { setting } = button.dataset;
      // The theme is kept apart from the preferences, as the editor shares it.
      if (setting === 'theme') { setTheme(button.dataset.value); return; }
      if (setting === 'ghost') setGhostMode(button.dataset.value);
      else if (button.matches('.setting-switch')) {
        session.preferences[setting] = session.preferences[setting] === button.dataset.on ? button.dataset.off : button.dataset.on;
      } else session.preferences[setting] = button.dataset.value;
      persist();
      drawBackground();
    });
  });
  volume.addEventListener('input', () => {
    session.preferences.volume = Number(volume.value);
    $('setting-volume-value').textContent = volume.value;
    sounds.setVolume(session.preferences.volume / 100);
  });
  volume.addEventListener('change', () => { savePreferences(session.preferences); sounds.menuMove(); });
  resetButton.addEventListener('click', () => {
    if (!resetTimer) {
      resetButton.textContent = { pad: 'PRESS', touch: 'TAP', keys: 'CLICK' }[input.device] + ' AGAIN TO RESET';
      resetTimer = window.setTimeout(cancelReset, 2500);
      return;
    }
    cancelReset();
    session.preferences = sanitizePreferences({});
    refreshBindings?.();
    setGhostMode(session.preferences.ghost);
    setTheme('system');
    persist();
    drawBackground();
  });
  window.addEventListener('gamepadconnected', syncVibration);
  window.addEventListener('gamepaddisconnected', syncVibration);
  // Picked here, in the editor or, for System, by the device.
  onThemeChange(sync);

  return { show, cancelReset };
}
