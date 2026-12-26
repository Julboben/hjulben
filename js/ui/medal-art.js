// @ts-check
// The big pixel medal: a coin with a wheel on its face and an engraved ring
// on its back, lit from the top left, that can be drawn turned any way round
// its upright axis. The medal that lands on the results, the share card's,
// the trail cards' and the achievements' are all this one.

/** The medal's radius and thickness, in its own pixels. */
export const MEDAL_RADIUS = 7;
const THICKNESS = 2.6;
/** How many pixels across and down the medal is. */
export const MEDAL_SIZE = 2 * MEDAL_RADIUS + 1;
/** The frames of one turn in medalSprite's strip; css/game/medals.css's .medal-coin steps through as many. */
export const MEDAL_FRAMES = 48;

/** @typedef {"deep" | "shade" | "base" | "light" | "shine"} MedalTone */
/** @typedef {Record<MedalTone, string>} MedalShades */

/**
 * The tone of the pixel `dx`, `dy` from the face's centre, or null off the
 * medal.
 * @returns {MedalTone | null}
 */
function faceTone(dx, dy, front) {
  const r = Math.hypot(dx, dy);
  if (r > MEDAL_RADIUS + 0.25) return null;
  if (r > MEDAL_RADIUS - 0.8) return dx + dy < -2 ? "light" : dx + dy > 3 ? "deep" : "shade";
  if (r > MEDAL_RADIUS - 1.7 && dx + dy > 3) return "shade";
  if (front) {
    if (r > 2.5 && r <= 3.9) return "shade";
    if (r < 1) return "light";
    if (Math.abs(dx) === Math.abs(dy) && r < 2.5) return "shade";
  } else {
    if (r > 3.6 && r <= 4.6) return "shade";
    if (r < 1) return "shade";
  }
  if (dx + dy <= -6 && r <= MEDAL_RADIUS - 1.7) return "light";
  return "base";
}

/** How far each row of the face reaches either side of its centre. */
const HALF_WIDTHS = Array.from({ length: MEDAL_SIZE }, (_, row) => {
  let reach = -1;
  for (let dx = -MEDAL_RADIUS; dx <= MEDAL_RADIUS; dx++) if (faceTone(dx, row - MEDAL_RADIUS, true)) reach = Math.abs(dx);
  return reach + 0.5;
});

/**
 * The shades of the medal `element` is marked with by its data-medal, which
 * css/game/medals.css gives as --medal-* properties.
 * @param {Element} element
 * @returns {MedalShades}
 */
export function medalShades(element) {
  const style = getComputedStyle(element);
  const shade = (/** @type {string} */ name) => style.getPropertyValue(name).trim();
  return {
    deep: shade("--medal-deep"), shade: shade("--medal-shade"), base: shade("--medal-color"),
    light: shade("--medal-light"), shine: shade("--medal-shine"),
  };
}

/**
 * Draws the medal with its centre pixel's corner at `x`, `y`, each of its
 * pixels `cell` square, turned `turn` radians round its upright axis: the
 * face it shows, narrowed by the turn, and its reeded edge beside it.
 * `glint` is the diagonal a glint lies across, or null.
 * @param {CanvasRenderingContext2D} context
 * @param {MedalShades} shades
 * @param {{ x: number, y: number, cell?: number, turn?: number, glint?: number | null }} where
 */
export function drawMedal(context, shades, { x, y, cell = 1, turn = 0, glint = null }) {
  const sin = Math.sin(turn), cos = Math.cos(turn);
  const front = cos >= 0;
  // The faces sit half the thickness either side of the middle.
  const near = (front ? 1 : -1) * (THICKNESS / 2) * sin;
  const far = (THICKNESS / 2) * Math.abs(sin);
  for (let dy = -MEDAL_RADIUS; dy <= MEDAL_RADIUS; dy++) {
    const reach = HALF_WIDTHS[dy + MEDAL_RADIUS] * Math.abs(cos);
    for (let dx = Math.ceil(-far - reach); dx <= Math.floor(far + reach); dx++) {
      /** @type {MedalTone | null} */
      let tone = null;
      // Edge on, the face is too thin to show anything but the edge.
      if (Math.abs(cos) > 0.12) {
        const u = Math.round((dx - near) / cos);
        tone = faceTone(u, dy, front);
        // Turned away, the face catches less light.
        if (tone === "light" && Math.abs(cos) < 0.55) tone = "base";
        if (tone && tone !== "deep" && glint !== null) {
          const across = u + dy - glint;
          if (across === 0 || across === 1) tone = "shine";
          else if (across === -1 || across === 2) tone = tone === "shade" ? "base" : "light";
        }
      }
      tone ??= dy & 1 ? "deep" : "shade";
      context.fillStyle = shades[tone];
      context.fillRect(x + dx * cell, y + dy * cell, cell, cell);
    }
  }
}

/** @type {Map<string, string>} */
const sprites = new Map();

/**
 * One full turn of `medal`, face first, as a strip of MEDAL_FRAMES frames
 * side by side in an image URL, for CSS to step through.
 * @param {string} medal
 */
export function medalSprite(medal) {
  let sprite = sprites.get(medal);
  if (sprite) return sprite;
  const probe = document.createElement("span");
  probe.dataset.medal = medal;
  probe.hidden = true;
  document.body.append(probe);
  const shades = medalShades(probe);
  probe.remove();
  const canvas = document.createElement("canvas");
  canvas.width = MEDAL_SIZE * MEDAL_FRAMES;
  canvas.height = MEDAL_SIZE;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  for (let frame = 0; frame < MEDAL_FRAMES; frame++) {
    drawMedal(context, shades, {
      x: frame * MEDAL_SIZE + MEDAL_RADIUS, y: MEDAL_RADIUS, turn: (frame / MEDAL_FRAMES) * 2 * Math.PI,
    });
  }
  sprite = canvas.toDataURL();
  sprites.set(medal, sprite);
  return sprite;
}
