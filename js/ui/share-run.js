// @ts-check
// Sharing a finished run: a picture of the result, drawn on a canvas in the
// game's look, and a link to the game. On phones and tablets the picture and
// the link go to the system's share sheet; on desktops, and where files can't
// be shared, a small menu copies or saves them. A desktop's share sheet would
// copy the picture alone, without the link.
import { $, runTimeText } from "../state.js";
import { drawScene, parkedRide, replayedRide } from "../scene-preview.js";
import { trailPreviewCentre } from "../trail-preview.js";
import { MEDALS, medalFor } from "../trail-schema.js";
import { MEDAL_RADIUS, drawMedal, medalShades } from "./medal-art.js";

/** The card's size: what chat apps and Discord show whole. */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
// The trail's scene across the top: a view of the trail in world units, at
// two device pixels per art pixel, as its thumbnail is drawn.
const SCENE = { width: CARD_WIDTH / 2, height: 150, scale: 2 };
const SCENE_HEIGHT = SCENE.height * SCENE.scale;
// Zoomed out to show a rider beaten by a long way: twice the trail at half the detail.
const WIDE_SCENE = { width: CARD_WIDTH, height: CARD_WIDTH / 4, scale: 1 };
// How long the card waits for the beaten rider's run before showing the rider alone.
const RIVAL_WAIT = 3000;
// How far above a bike's axles its name tag points, in world units; how
// close two riders' tags may come, in card pixels, before one goes above the
// other, and by how much.
const TAG_LIFT = 38;
const TAG_ROOM = 280;
const TAG_STACK = 46;
const MARGIN = 40;
// The medal after the time: card pixels a medal pixel, and the diagonal its
// glint is caught on, up by the top left of its rim.
const MEDAL_CELL = 5;
const MEDAL_GLINT = -9;

/**
 * What the card shows.
 * @typedef {{
 *   trail: any, name: string, marker: string | null,
 *   story: import("../share-story.js").Story,
 *   time: number, medals: import("./medals.js").MedalTimes | null,
 *   details: string[], url: Promise<string>, finish: Finish | null
 * }} Card  `marker` the trail's number ("01", "B02"), none for custom
 *   trails; `details` the small line under the time; `url` the link sent
 *   with the picture; `finish` the run, to show the moment it finished.
 */

/**
 * A recorded run, as a ghost keeps it.
 * @typedef {{ seed: number, startStep: number, inputs: number[][] }} Run
 */

/**
 * The finished run and who rode it, and the rider it beat, if the story
 * is about one: `rival` resolves to their run, or null when it can't be had.
 * @typedef {{
 *   run: Run, look: import("../cosmetics.js").Look, rider: string | null,
 *   rival: Promise<{ run: Run, look: import("../cosmetics.js").Look, name: string | null, time: number } | null> | null
 * }} Finish
 */

/**
 * The game's colours and fonts, read from its tokens so the card follows
 * them. The card keeps the game's dark look in both themes.
 */
function palette() {
  const probe = document.createElement("span");
  probe.style.colorScheme = "dark";
  probe.hidden = true;
  document.body.append(probe);
  const colour = (/** @type {string} */ name) => {
    probe.style.color = `var(--${name})`;
    return getComputedStyle(probe).color;
  };
  const tokens = {
    modal: colour("color-modal"), row: colour("color-row"), border: colour("color-border"),
    text: colour("color-text"), soft: colour("color-text-soft"), muted: colour("color-text-muted"),
    accent: colour("color-accent"), ahead: colour("color-ahead"), shadow: colour("color-shadow"),
    display: getComputedStyle(probe).getPropertyValue("--font-display").trim(),
    ui: getComputedStyle(probe).getPropertyValue("--font-ui").trim(),
    medals: Object.fromEntries(MEDALS.map((medal) => {
      probe.dataset.medal = medal;
      return [medal, medalShades(probe)];
    })),
  };
  probe.remove();
  return tokens;
}

/**
 * Text cut short with an ellipsis to fit `width`.
 * @param {CanvasRenderingContext2D} context
 */
function fitText(context, text, width) {
  if (context.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 1 && context.measureText(text.slice(0, end) + "…").width > width) end--;
  return text.slice(0, end) + "…";
}

/**
 * Draws the card onto a new canvas.
 * @param {Card} card
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function drawShareCard(card) {
  const look = palette();
  // The display font may not have been needed yet.
  await document.fonts.load(`64px ${look.display}`);
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  context.fillStyle = look.modal;
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // The moment the run finished, or else the trail's scene, framed as its
  // thumbnail is, under an accent line.
  const scene = document.createElement("canvas");
  const tags = card.finish && await drawFinish(scene, card);
  if (!tags) drawScene(scene, { trail: card.trail, ride: parkedRide(card.trail), focus: trailPreviewCentre(card.trail), ...SCENE, anchor: [0.5, 0.5] });
  context.imageSmoothingEnabled = false;
  context.drawImage(scene, 0, 0, CARD_WIDTH, SCENE_HEIGHT);
  context.fillStyle = look.accent;
  context.fillRect(0, SCENE_HEIGHT, CARD_WIDTH, 6);

  // Over the scene, in a hard shadow to stay readable on any sky.
  const shadowed = (/** @type {() => void} */ draw) => {
    context.save();
    context.shadowColor = "rgb(23 40 32 / 0.7)";
    context.shadowOffsetX = context.shadowOffsetY = 4;
    draw();
    context.restore();
  };
  context.textBaseline = "alphabetic";
  shadowed(() => {
    let x = MARGIN;
    if (card.marker) {
      context.font = `84px ${look.display}`;
      context.fillStyle = look.accent;
      context.fillText(card.marker, x, SCENE_HEIGHT - 26);
      x += context.measureText(card.marker).width + 20;
    }
    context.font = `64px ${look.display}`;
    context.fillStyle = "#fff";
    context.fillText(fitText(context, card.name.toUpperCase(), CARD_WIDTH - MARGIN - x - 220), x, SCENE_HEIGHT - 26);
    context.textAlign = "right";
    context.font = `44px ${look.display}`;
    context.fillText("HJULBEN", CARD_WIDTH - 28, 58);
  });
  context.textAlign = "left";
  for (const tag of tags ?? []) drawTag(context, look, tag);

  // The riders compared, on the right, as the results' ladder draws them.
  const { rows } = card.story;
  const panelWidth = rows.length ? 440 : 0;
  const panelX = CARD_WIDTH - MARGIN - panelWidth;
  const rowHeight = 60, rowGap = 8;
  // A beaten ghost's rider has no known rank: then no row shows one.
  const ranked = rows.some(row => row.rank);
  const nameX = ranked ? 82 : 22;
  const panelTop = SCENE_HEIGHT + 6 + (CARD_HEIGHT - SCENE_HEIGHT - 6 - 70 - rows.length * (rowHeight + rowGap) + rowGap) / 2;
  rows.forEach((row, index) => {
    const y = panelTop + index * (rowHeight + rowGap);
    context.fillStyle = look.row;
    context.fillRect(panelX, y, panelWidth, rowHeight);
    // The player's row in one thicker border, as on the boards.
    const border = row.own ? 4 : 2;
    context.lineWidth = border;
    context.strokeStyle = row.own ? look.accent : look.border;
    context.strokeRect(panelX + border / 2, y + border / 2, panelWidth - border, rowHeight - border);
    context.font = `900 24px ${look.ui}`;
    context.letterSpacing = "2px";
    const middle = y + rowHeight / 2 + 8;
    context.fillStyle = row.own ? look.accent : look.muted;
    if (ranked) context.fillText(row.rank ? String(row.rank).padStart(2, "0") : "", panelX + 22, middle);
    const time = runTimeText(row.time);
    context.textAlign = "right";
    context.fillStyle = row.own ? look.text : look.soft;
    context.fillText(time, panelX + panelWidth - 22, middle);
    const timeWidth = context.measureText(time).width;
    context.textAlign = "left";
    context.fillStyle = look.text;
    context.fillText(fitText(context, row.name || "Rider", panelWidth - nameX - timeWidth - 44), panelX + nameX, middle);
  });
  context.letterSpacing = "0px";

  // The story, the time with the medal it won, and the details under them.
  const textWidth = (rows.length ? panelX - 32 : CARD_WIDTH - MARGIN) - MARGIN;
  let headlineSize = 72;
  context.font = `${headlineSize}px ${look.display}`;
  while (headlineSize > 40 && context.measureText(card.story.headline).width > textWidth) {
    context.font = `${--headlineSize}px ${look.display}`;
  }
  context.fillStyle = card.story.notable ? look.ahead : look.text;
  context.fillText(card.story.headline, MARGIN, SCENE_HEIGHT + 96);
  context.font = `900 84px ${look.ui}`;
  context.letterSpacing = "-3px";
  context.fillStyle = look.text;
  const time = runTimeText(card.time);
  context.fillText(time, MARGIN, SCENE_HEIGHT + 190);
  const medal = medalFor(card.medals, card.time);
  if (medal) {
    // Its middle level with the digits' middle, over a hard shadow of
    // itself; whole pixels, so its cells meet without seams.
    const x = Math.round(MARGIN + context.measureText(time).width + 22) + MEDAL_RADIUS * MEDAL_CELL;
    const y = SCENE_HEIGHT + 190 - 30;
    const shadow = look.shadow;
    const silhouette = { deep: shadow, shade: shadow, base: shadow, light: shadow, shine: shadow };
    drawMedal(context, silhouette, { x: x + MEDAL_CELL, y: y + MEDAL_CELL, cell: MEDAL_CELL });
    drawMedal(context, look.medals[medal], { x, y, cell: MEDAL_CELL, glint: MEDAL_GLINT });
  }
  context.font = `900 20px ${look.ui}`;
  context.letterSpacing = "3px";
  context.fillStyle = look.muted;
  context.fillText(fitText(context, card.details.join(" · "), textWidth), MARGIN, SCENE_HEIGHT + 240);

  // Where to ride it, bottom right.
  const host = window.location.host.toUpperCase();
  context.textAlign = "right";
  context.fillStyle = look.soft;
  context.fillText(host, CARD_WIDTH - MARGIN, CARD_HEIGHT - 32);
  const hostWidth = context.measureText(host).width;
  context.fillStyle = look.accent;
  context.fillText("RIDE IT AT ", CARD_WIDTH - MARGIN - hostWidth, CARD_HEIGHT - 32);
  return canvas;
}

/**
 * A name tag over a rider in the scene, in card pixels; `edge` points off
 * the card's left (-1) or right (1) edge to a rider out of view.
 * @typedef {{ x: number, y: number, text: string, own: boolean, edge?: -1 | 1 }} Tag
 */

/** The midpoint of a ride's axles. */
const middle = (/** @type {any} */ ride) => ({ x: (ride.rear.x + ride.front.x) / 2, y: (ride.rear.y + ride.front.y) / 2 });

/**
 * Draws the moment the run crossed the finish onto `scene`, with the rider it
 * beat where they were then: both in view, zoomed out if need be, or else the
 * rider alone and a tag at the edge saying how far behind the other was.
 * Null, drawing nothing, when the run doesn't replay to the finish.
 * @param {HTMLCanvasElement} scene
 * @param {Card} card
 * @returns {Promise<Tag[] | null>}
 */
async function drawFinish(scene, card) {
  const { trail } = card;
  const finish = /** @type {Finish} */ (card.finish);
  const own = replayedRide(trail, finish.run, finish.look);
  if (own.ride.status !== "won") return null;
  const rival = finish.rival && await Promise.race([finish.rival, new Promise(resolve => setTimeout(resolve, RIVAL_WAIT, null))]);
  // Where the rival was when the player crossed the line: as long under way.
  const theirs = rival ? { ride: replayedRide(trail, rival.run, rival.look, own.steps).ride, look: rival.look } : null;
  const at = middle(own.ride), them = theirs ? middle(theirs.ride) : at;
  const gap = Math.abs(at.x - them.x);
  // Zoomed out only when that brings the rival into view.
  const view = gap < SCENE.width * 0.7 || gap > WIDE_SCENE.width * 0.8 ? SCENE : WIDE_SCENE;
  const together = gap < view.width * 0.8;
  const focus = together ? { x: (at.x + them.x) / 2, y: (at.y + them.y) / 2 } : { x: at.x - own.ride.facing * view.width * 0.15, y: at.y };
  const camera = drawScene(scene, { trail, ride: own.ride, look: finish.look, rival: theirs, focus, ...view, anchor: [0.5, 0.6] });
  const toCard = camera.worldToDevice * (CARD_WIDTH / scene.width);
  const point = (/** @type {{ x: number, y: number }} */ p) => ({ x: (p.x - camera.x) * toCard, y: (p.y - TAG_LIFT - camera.y) * toCard });
  /** @type {Tag[]} */
  const tags = [{ ...point(at), text: (finish.rider || "You").toUpperCase(), own: true }];
  if (rival) {
    const name = (rival.name || "Rider").toUpperCase(), behind = (rival.time - card.time).toFixed(3) + "s";
    const where = point(them);
    // Riders close together would hide each other's tags: the rival's goes above.
    if (Math.abs(where.x - tags[0].x) < TAG_ROOM) where.y = Math.min(where.y, tags[0].y) - TAG_STACK;
    tags.unshift(together
      ? { ...where, text: `${name} · +${behind}`, own: false }
      : { x: 0, y: point(at).y, text: `${name} · ${behind} BEHIND`, own: false, edge: them.x < at.x ? -1 : 1 });
  }
  return tags;
}

/**
 * A name tag: a dark box underlined in the player's accent or a muted grey,
 * pointing down at its rider, or with an arrow to the card's edge.
 * @param {CanvasRenderingContext2D} context
 * @param {ReturnType<typeof palette>} look
 * @param {Tag} tag
 */
function drawTag(context, look, { x, y, text, own, edge }) {
  context.save();
  context.font = `900 20px ${look.ui}`;
  context.letterSpacing = "2px";
  context.textAlign = "left";
  context.textBaseline = "middle";
  const label = edge === -1 ? "← " + text : edge === 1 ? text + " →" : text;
  const width = Math.round(context.measureText(label).width + 24), height = 34, inset = 16;
  const left = edge === -1 ? inset : edge === 1 ? CARD_WIDTH - inset - width
    : Math.max(inset, Math.min(CARD_WIDTH - inset - width, Math.round(x - width / 2)));
  const top = Math.round(y - height - 10);
  context.fillStyle = look.shadow;
  context.globalAlpha = 0.9;
  context.fillRect(left, top, width, height);
  if (!edge) {
    context.beginPath();
    context.moveTo(x - 8, top + height);
    context.lineTo(x + 8, top + height);
    context.lineTo(x, top + height + 9);
    context.fill();
  }
  context.globalAlpha = 1;
  context.fillStyle = own ? look.accent : look.muted;
  context.fillRect(left, top + height - 4, width, 4);
  context.fillStyle = look.text;
  context.fillText(label, left + 12, top + height / 2 - 1);
  context.restore();
}

/** A file name for the picture: hjulben-the-orchard.png. */
const fileName = (/** @type {string} */ name) =>
  "hjulben-" + (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "run") + ".png";

/**
 * The Share button's behaviour: the card drawn while the results are up, so a
 * tap shares it at once (browsers only open the share sheet straight after a
 * tap), then the share sheet on a touch screen, or else the menu.
 * @param {{ toast: (message: string, duration?: number, icon?: string) => void }} hooks
 */
export function createRunSharing({ toast }) {
  const menu = $("share-menu");
  /** The card on show and its picture and link, once ready (null if the picture couldn't be drawn). @type {{ card: Card, ready: Promise<{ file: File, url: string } | null> } | null} */
  let current = null;
  let anchor = /** @type {HTMLElement | null} */ (null);

  /**
   * Draws the card for a results screen, or drops it (`card` null). The
   * drawing waits for the results to come on screen, so it never holds up
   * the finish.
   * @param {Card | null} card
   */
  function prepare(card) {
    if (menu.matches(":popover-open")) menu.hidePopover();
    if (!card) { current = null; return; }
    const file = new Promise(resolve => setTimeout(resolve, 400))
      .then(() => drawShareCard(card))
      .then(canvas => new Promise(resolve => canvas.toBlob(resolve, "image/png")))
      .then(blob => new File([/** @type {Blob} */ (blob)], fileName(card.name), { type: "image/png" }));
    const ready = Promise.all([file, card.url]).then(([file, url]) => ({ file, url })).catch(() => null);
    current = { card, ready };
  }

  /** The words sent with the picture: "Passed Sofie · The Orchard in 0:09.700". */
  const message = (/** @type {Card} */ card) => `${card.story.headline} · ${card.name} in ${runTimeText(card.time)}`;

  /** @param {HTMLElement} button the Share button, which the menu opens under */
  async function share(button) {
    if (!current) return;
    const { card } = current;
    const ready = await current.ready;
    // The player may have moved on to another run meanwhile.
    if (current?.card !== card) return;
    if (!ready) { toast("Couldn’t draw the picture", 4000); return; }
    const { file, url } = ready;
    // The link goes in the text rather than as a url: share targets given a
    // url add their own preview of it, a second picture beside the card.
    const data = { files: [file], title: "Hjulben", text: `${message(card)}\n${url}` };
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.(data)) {
      try {
        await navigator.share(data);
      } catch (error) {
        // Closing the share sheet isn't a failure.
        if (/** @type {Error} */ (error).name !== "AbortError") toast("Couldn’t share the run", 4000);
      }
      return;
    }
    anchor = button;
    $("share-link-note").textContent = url.length < 60 ? url.replace(/^https?:\/\//, "").replace(/\/$/, "") : "Opens " + card.name;
    $("share-file-name").textContent = file.name;
    menu.showPopover();
    placeMenu();
    /** @type {HTMLElement} */ (menu.querySelector("button")).focus();
  }

  /** Under the Share button, or over it when there is no room below, and inside the window. */
  function placeMenu() {
    if (!anchor) return;
    const button = anchor.getBoundingClientRect();
    const { width, height } = menu.getBoundingClientRect();
    const below = button.bottom + 6 + height <= window.innerHeight;
    menu.style.top = (below ? button.bottom + 6 : Math.max(6, button.top - 6 - height)) + "px";
    menu.style.left = Math.max(6, Math.min(button.right - width, window.innerWidth - 6 - width)) + "px";
  }
  window.addEventListener("resize", () => { if (menu.matches(":popover-open")) placeMenu(); });

  /** @param {"picture" | "link" | "save"} action */
  async function act(action) {
    const shown = current;
    const ready = await shown?.ready;
    menu.hidePopover();
    anchor?.focus();
    if (!shown || !ready) return;
    const { file, url } = ready;
    try {
      if (action === "picture") {
        // The words and the link go along as text: chats like Slack paste
        // both, so the picture arrives with something to tap.
        const text = new Blob([`${message(shown.card)}\n${url}`], { type: "text/plain" });
        await navigator.clipboard.write([new ClipboardItem({ "image/png": file, "text/plain": text })]);
        toast("Picture and link copied", 2600, "share");
      } else if (action === "link") {
        await navigator.clipboard.writeText(url);
        toast("Link copied", 2600, "share");
      } else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
    } catch {
      toast(action === "picture" ? "Couldn’t copy the picture · Try Save Picture" : "Couldn’t copy the link", 4000);
    }
  }

  for (const option of menu.querySelectorAll("button")) {
    option.addEventListener("click", () => act(/** @type {"picture" | "link" | "save"} */ (option.dataset.share)));
  }
  // Keys stay in the menu: the game would take Space as a flip and cancel
  // the button's press, and Escape as a call for its own menu. Escape closes
  // this one instead.
  menu.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.code !== "Escape") return;
    event.preventDefault();
    menu.hidePopover();
    anchor?.focus();
  });

  return { prepare, share };
}
