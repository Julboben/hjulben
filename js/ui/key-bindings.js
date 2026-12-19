// @ts-check
import { ACTION_LABELS, keyLabel } from '../input.js';
import { DEFAULT_BINDINGS, session } from '../state.js';

/** Build the list once so refreshing Settings never interrupts a key change.
 * @param {HTMLElement} list
 * @param {() => void} persist
 */
export function createKeyBindings(list, persist) {
  const rows = Object.entries(ACTION_LABELS).map(([action, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'key-binding';
    const name = document.createElement('span');
    name.textContent = label;
    const keys = document.createElement('kbd');
    button.append(name, keys);

    function showBinding() {
      const shortcuts = session.preferences.bindings[action].map(keyLabel).join(' / ') || '—';
      button.classList.remove('listening');
      keys.textContent = shortcuts;
      button.setAttribute('aria-label', label + ': ' + shortcuts + '. Select to change.');
    }
    button.addEventListener('click', () => {
      button.focus({ preventScroll: true });
      button.classList.add('listening');
      keys.textContent = 'PRESS A KEY';
      button.setAttribute('aria-label', label + ': Press a key. Escape cancels.');
    });
    button.addEventListener('blur', () => {
      if (button.classList.contains('listening')) showBinding();
    });
    button.addEventListener('keydown', event => {
      if (!button.classList.contains('listening')) return;
      event.stopPropagation();
      if (event.code === 'Tab') return;
      event.preventDefault();
      if (event.repeat || !event.code) return;
      if (event.code === 'Escape') return showBinding();
      const { bindings } = session.preferences;
      for (const [other, codes] of Object.entries(bindings)) {
        if (codes.includes(event.code)) bindings[other] = codes.filter(code => code !== event.code);
      }
      bindings[action] = [event.code];
      refresh();
      persist();
    });
    return { button, showBinding };
  });

  function refresh() {
    for (const row of rows) row.showBinding();
  }
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'menu-back key-reset';
  reset.textContent = 'RESET KEYS';
  reset.dataset.iconBefore = 'undo';
  reset.addEventListener('click', () => {
    reset.focus({ preventScroll: true });
    session.preferences.bindings = structuredClone(DEFAULT_BINDINGS);
    refresh();
    persist();
  });
  refresh();
  list.replaceChildren(...rows.map(row => row.button), reset);
  return refresh;
}
