// @ts-check
import { createTurnUpright } from './ui/turn-upright.js';
import { showSwitch } from './ui/settings-screen.js';
import { $, session } from './state.js';

export function createGameDisplay({ game, menu, sounds, pauseGame, showMainMenu, resize }) {
  let wakeLock = null;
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
        if (session.activeTrail.source === 'playtest') pauseGame();
        else { sounds.escape(); showMainMenu(); }
      }
    }
    lockOrientation();
    requestAnimationFrame(() => { resize(); menu.drawBackground(); });
  }

  const turnUpright = createTurnUpright({ onOpen: pauseGame, onControllerChange: lockOrientation });
  $('setting-fullscreen').addEventListener('click', toggleFullscreen);
  $('setting-fullscreen-group').hidden = !document.fullscreenEnabled;
  syncFullscreenSetting();
  document.addEventListener('fullscreenchange', handleFullscreenChange);
  return { holdWakeLock, toggleFullscreen, handleFullscreenChange, turnUpright };
}
