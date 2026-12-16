// @ts-check
// Buttons sink into their shadow as they are pressed (see .pressed in
// css/game.css). A class rather than :active, which a quick tap would show
// for too short to see, iOS leaves out, and a key or a gamepad never sets.

// The least time a press shows, in milliseconds.
const SHORTEST_PRESS = 90;

/** When each button was pressed, and the timer that lets it up. @type {WeakMap<Element, { at: number, timer: number }>} */
const presses = new WeakMap();

/** @param {Element} button */
function press(button) {
  clearTimeout(presses.get(button)?.timer);
  presses.set(button, { at: performance.now(), timer: 0 });
  button.classList.add('pressed');
}

/** @param {Element} button */
function letUp(button) {
  const pressed = presses.get(button);
  if (!pressed) return;
  const left = SHORTEST_PRESS - (performance.now() - pressed.at);
  pressed.timer = window.setTimeout(() => button.classList.remove('pressed'), Math.max(0, left));
}

/** The button an event is on, if any. @param {Event} event */
const buttonOf = event => (event.target instanceof Element ? event.target.closest('button') : null);

/** Shows presses on every button of the page, whatever presses them. */
export function showPresses() {
  /** The button under each pointer that is down. @type {Map<number, Element>} */
  const held = new Map();
  document.addEventListener('pointerdown', event => {
    const button = buttonOf(event);
    if (!button || event.button !== 0) return;
    held.set(event.pointerId, button);
    press(button);
  });
  /** @param {PointerEvent} event */
  const release = event => {
    const button = held.get(event.pointerId);
    held.delete(event.pointerId);
    if (button) letUp(button);
  };
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
  // A click no pointer made: a key's or a gamepad's. Caught on the way down,
  // as what it opens may stop it.
  document.addEventListener('click', event => {
    const button = buttonOf(event);
    if (!button || event.detail !== 0) return;
    press(button);
    letUp(button);
  }, { capture: true });
}
