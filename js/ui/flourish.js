// @ts-check
// Little flourishes for the moments that reward the rider: a CSS animation
// played again from its start, and a burst of pixel sparkles. Like the rest
// of the game's art they move in whole steps, play once, and stay still
// with reduced motion.
import { reducedMotion } from "../state.js";

/** A four-pointed sparkle at `x`, `y`, `size` 0 (a dot) to 2. @param {CanvasRenderingContext2D} context */
export function drawSparkle(context, x, y, size, colour) {
  context.fillStyle = colour;
  context.fillRect(x, y, 1, 1);
  for (let k = 1; k <= size; k++) {
    context.fillRect(x - k, y, 1, 1);
    context.fillRect(x + k, y, 1, 1);
    context.fillRect(x, y - k, 1, 1);
    context.fillRect(x, y + k, 1, 1);
  }
}

/** A sparkle's size through its life: it grows to a star and shrinks back. */
export const SPARKLE_SIZES = [0, 1, 2, 1, 0];

/**
 * Plays the animation `className` gives `element` from its start, even if
 * it is already playing.
 * @param {Element} element
 * @param {string} className
 */
export function playAgain(element, className) {
  element.classList.remove(className);
  // Reading the layout ends the old run, so adding the class starts a new one.
  void (/** @type {HTMLElement} */ (element).offsetWidth);
  element.classList.add(className);
}

/**
 * Shows `item`, just opened, still locked a moment: a lock on it springs
 * open and hops off (lock-spring in css/game/base.css), and `opened` runs once it has
 * gone. While the lock is on, `item` has the class unlocking, for it to look
 * locked. With reduced motion `opened` simply runs.
 * @param {HTMLElement} item
 * @param {() => void} opened
 */
export function springLock(item, opened) {
  if (reducedMotion) {
    opened();
    return;
  }
  const lock = document.createElement("span");
  lock.dataset.icon = "lock";
  lock.className = "springing";
  lock.setAttribute("aria-hidden", "true");
  item.classList.add("unlocking");
  item.append(lock);
  lock.addEventListener("animationend", () => {
    lock.remove();
    item.classList.remove("unlocking");
    opened();
  }, { once: true });
}

// The burst's canvas, in its own pixels, and how long each sparkle lives.
const BURST_SIZE = 25;
const BURST_LIFE = 420;

/**
 * Sparkles in the medals' gold shine round `anchor`, on a canvas laid over
 * `host`, which `anchor` is placed in (or is) and which must be positioned.
 * @param {HTMLElement} host
 * @param {HTMLElement} anchor
 * @param {{ cell: number, spots: [number, number, number][] }} burst
 *   cell: the size of the sparkles' pixels; spots: where each goes off, in
 *   those pixels from the anchor's middle, and how many ms in
 */
export function sparkleBurst(host, anchor, { cell, spots }) {
  if (reducedMotion) return;
  const canvas = document.createElement("canvas");
  canvas.className = "sparkle-burst";
  canvas.width = canvas.height = BURST_SIZE;
  canvas.setAttribute("aria-hidden", "true");
  const x = anchor === host ? host.clientWidth / 2 : anchor.offsetLeft + anchor.offsetWidth / 2;
  const y = anchor === host ? host.clientHeight / 2 : anchor.offsetTop + anchor.offsetHeight / 2;
  const size = BURST_SIZE * cell;
  canvas.style.width = canvas.style.height = size + "px";
  canvas.style.left = Math.round(x - size / 2) + "px";
  canvas.style.top = Math.round(y - size / 2) + "px";
  host.append(canvas);
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const colour = getComputedStyle(document.documentElement).getPropertyValue("--color-medal-gold-shine");
  const middle = Math.floor(BURST_SIZE / 2);
  const start = performance.now();
  const frame = (/** @type {number} */ now) => {
    context.clearRect(0, 0, BURST_SIZE, BURST_SIZE);
    let alive = false;
    for (const [dx, dy, delay] of spots) {
      const age = now - start - delay;
      if (age >= BURST_LIFE) continue;
      alive = true;
      if (age < 0) continue;
      drawSparkle(context, middle + dx, middle + dy, SPARKLE_SIZES[Math.floor((age / BURST_LIFE) * SPARKLE_SIZES.length)], colour);
    }
    if (alive && canvas.isConnected) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
