// @ts-check
// Text that names keys, such as ["Press ", { key: "R" }, " to retry"]: shown
// with each key in a <kbd> badge, and read out as plain words. Gamepad
// buttons, { pad: "A" }, get a chip coloured like the button, as in the
// gamepad diagram, named as on the pad in hand (see pad-names.js).

import { padFamily, padName, padSymbol } from './pad-names.js';

const SVG = 'http://www.w3.org/2000/svg';

/** A key, or a gamepad button. @typedef {{ key: string } | { pad: string }} KeyPart */
/** @typedef {string | (string | KeyPart)[]} KeyText */

/**
 * The text's nodes, for replaceChildren.
 * @param {KeyText} text
 * @returns {(string | HTMLElement)[]}
 */
export function keyTextNodes(text) {
  return [text].flat().map(part => {
    if (typeof part === 'string') return part;
    if ('pad' in part) {
      const chip = document.createElement('span');
      chip.className = 'gamepad-chip';
      chip.dataset.family = padFamily();
      if (/^[ABXY]$/.test(part.pad)) chip.dataset.face = part.pad.toLowerCase();
      const symbol = padSymbol(part.pad);
      if (!symbol) {
        chip.textContent = padName(part.pad);
        return chip;
      }
      // The symbol is drawn; its name is there for screen readers.
      const drawing = document.createElementNS(SVG, 'svg');
      drawing.setAttribute('viewBox', '0 0 7 7');
      drawing.setAttribute('aria-hidden', 'true');
      for (const [x, y, width] of symbol) {
        const pixel = document.createElementNS(SVG, 'rect');
        for (const [key, value] of Object.entries({ x, y, width, height: 1 })) pixel.setAttribute(key, String(value));
        drawing.append(pixel);
      }
      const name = document.createElement('span');
      name.className = 'sr-only';
      name.textContent = padName(part.pad);
      chip.append(drawing, name);
      return chip;
    }
    const badge = document.createElement('kbd');
    badge.textContent = part.key;
    return badge;
  });
}

/**
 * The text as words, for announcements and labels.
 * @param {KeyText} text
 */
export function keyTextWords(text) {
  return [text].flat().map(part => typeof part === 'string' ? part : 'pad' in part ? padName(part.pad) : part.key).join('');
}

/**
 * Keys as alternatives: [{ key: "P" }, " or ", { key: "Esc" }].
 * @param {KeyPart[]} keys
 * @returns {(string | KeyPart)[]}
 */
export function keyChoices(keys) {
  return keys.flatMap((key, index) => index ? [' or ', key] : [key]);
}
