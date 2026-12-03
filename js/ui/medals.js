// @ts-check
// Medals as every screen shows them: the pixel medal in its medal's colour,
// with the medal's name for screen readers. game.css colours anything marked
// with data-medal.
import { timeText } from "../state.js";
import { MEDALS, medalFor } from "../trail-schema.js";

/** @typedef {{ gold: number, silver: number, bronze: number }} MedalTimes */

/**
 * A trail's medal times, gold first, as list items for a medal ladder: the
 * medal `time` won is marked won, those it beat too are reached, and with no
 * time yet all are dimmed.
 * @param {MedalTimes} medals
 * @param {number | null} time
 */
export function medalItems(medals, time) {
  const won = time === null ? null : medalFor(medals, time);
  return MEDALS.map((name) => {
    const item = document.createElement("li");
    item.dataset.medal = name;
    item.dataset.iconBefore = "medal";
    item.classList.toggle("reached", time !== null && time <= medals[/** @type {keyof MedalTimes} */ (name)]);
    item.classList.toggle("won", name === won);
    const spoken = document.createElement("span");
    spoken.className = "sr-only";
    spoken.textContent = name + (name === won ? " medal, won: " : " medal: ");
    item.append(spoken, timeText(medals[/** @type {keyof MedalTimes} */ (name)]));
    return item;
  });
}

/**
 * Marks `element`, which shows a run's `time`, with the medal the time wins
 * on a trail with these `medals`: the medal after the time, and its name for
 * screen readers. A time that wins none is left as it is.
 * @param {HTMLElement} element
 * @param {MedalTimes | null | undefined} medals
 * @param {number} time
 */
export function markMedal(element, medals, time) {
  const medal = medals ? medalFor(medals, time) : null;
  if (!medal) return;
  element.dataset.medal = medal;
  element.dataset.iconAfter = "medal";
  element.title = medal + " medal";
  const spoken = document.createElement("span");
  spoken.className = "sr-only";
  spoken.textContent = ", " + medal + " medal";
  element.append(spoken);
}
