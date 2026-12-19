// The in-editor playtest overlay.
import { store } from "../local-store.js";
import { PLAYTEST_ROUTE_GLOBAL, routeMarkers } from "../playtest-route.js";
import { PLAYTEST_EXIT_MESSAGE, PLAYTEST_TRAIL_GLOBAL, PLAYTEST_TRAIL_KEY } from "../trails.js";
import { offerUpdate } from "../update-prompt.js";
import { $, canvas } from "./dom.js";
import { cancelPendingShape, endPointer } from "./input.js";
import { renderView } from "./render.js";
import { editor } from "./state.js";
import { validFor } from "./status.js";

const playtestFrame = /** @type {HTMLIFrameElement} */ ($("playtest-frame"));

export const playtestOpen = () => !$("playtest").hidden;

/**
 * Ride the trail as it is now. With `spawn`, the bike starts there instead of
 * at the trail's start; the trail itself keeps its start.
 * @param {{ x: number, y: number } | null} [spawn]
 */
export function openPlaytest(spawn = null) {
  const trail = spawn
    ? { ...editor.trail, start: { ...editor.trail.start, x: spawn.x, y: spawn.y } }
    : editor.trail;
  if (!validFor("playtesting", trail)) return;
  window[PLAYTEST_TRAIL_GLOBAL] = JSON.stringify(trail);
  cancelPendingShape();
  endPointer();
  editor.spaceHeld = false;
  $("playtest-name").textContent = editor.trail.name.toUpperCase();
  $("playtest").hidden = false;
  // Debug mode follows the editor's own ?debug=1 into the playtest.
  const debug = new URLSearchParams(window.location.search).get("debug") === "1";
  playtestFrame.src = `./index.html?playtest=1${debug ? "&debug=1" : ""}`;
  playtestFrame.focus();
}

export function closePlaytest() {
  if (!playtestOpen()) return;
  const points = playtestFrame.contentWindow[PLAYTEST_ROUTE_GLOBAL];
  if (points?.length) {
    // Keep only editor-owned drawing data, not the discarded frame's objects.
    const path = new Path2D();
    for (const point of points) path.lineTo(point.x, point.y);
    editor.lastRide = { path, markers: routeMarkers(points), visible: true };
    $("last-ride").hidden = false;
    $("last-ride").setAttribute("aria-pressed", "true");
    renderView();
  }
  $("playtest").hidden = true;
  playtestFrame.src = "about:blank";
  canvas.focus({ preventScroll: true });
  // A release that came in during the playtest asks now.
  offerUpdate();
}

export function bindPlaytest() {
  $("last-ride").addEventListener("click", () => {
    const ride = editor.lastRide;
    ride.visible = !ride.visible;
    $("last-ride").setAttribute("aria-pressed", String(ride.visible));
    canvas.focus({ preventScroll: true });
    renderView();
  });
  // Playtests used to hand the trail over in storage; a copy may be left there.
  try {
    store().removeItem(PLAYTEST_TRAIL_KEY);
  } catch (_) {}
  playtestFrame.addEventListener("load", () => {
    if (playtestOpen()) playtestFrame.focus();
  });

  window.addEventListener("message", (event) => {
    if (
      event.origin === window.location.origin &&
      event.source === playtestFrame.contentWindow &&
      event.data?.type === PLAYTEST_EXIT_MESSAGE
    )
      closePlaytest();
  });

  $("playtest-button").addEventListener("click", () => openPlaytest());

  $("close-playtest").addEventListener("click", closePlaytest);
}
