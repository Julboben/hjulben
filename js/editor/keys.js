// @ts-check
// Shortcuts go by the character a key types, not by where the key sits, so
// they match what is printed on the keyboard whatever its layout: ⌘' is the
// key marked ' on a Danish keyboard too, and Z the one marked Z on a German.

/**
 * The character a key types, for matching shortcuts: letters in lower case,
 * whatever Shift does. A layout without Latin letters, such as Russian, types
 * none, so there a letter key counts as the Latin letter in its place, as in
 * most apps. Not with Option or Alt held, which on a Mac types a symbol
 * that should not count as the letter on the key.
 * @param {KeyboardEvent} event
 */
export function shortcutKey(event) {
  if (event.key.length === 1 && event.key.charCodeAt(0) < 128) return event.key.toLowerCase();
  if (!event.altKey && /^Key[A-Z]$/.test(event.code)) return event.code.slice(3).toLowerCase();
  return event.key;
}

/**
 * Whether ⌘ (Ctrl off a Mac) is held. AltGr, which many layouts need for
 * characters such as [ and \, reports Ctrl as held on Windows, so it does not
 * count.
 * @param {KeyboardEvent} event
 */
export const commandHeld = (event) =>
  event.metaKey || (event.ctrlKey && !event.getModifierState("AltGraph"));
