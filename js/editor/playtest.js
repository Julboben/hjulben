// The in-editor playtest overlay.
import { store } from "../local-store.js";
import { PLAYTEST_ROUTE_GLOBAL, routeMarkers } from "../playtest-route.js";
import { fallLine } from "../terrain.js";
import { PLAYTEST_EXIT_MESSAGE, PLAYTEST_TRAIL_GLOBAL, PLAYTEST_TRAIL_KEY } from "../trails.js";
import { offerUpdate } from "../update-prompt.js";
import { $, canvas } from "./dom.js";
import { cancelPendingShape, endPointer } from "./input.js";
import { seekRide, startFollowing, stopEditingPreview } from "./preview.js";
import { renderView } from "./render.js";
import { editor } from "./state.js";
import { showStatus, validFor } from "./status.js";
import { setTool } from "./tools.js";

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
  if (editor.lastRide?.frames) setTool("select");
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
  const recorded = playtestFrame.contentWindow[PLAYTEST_ROUTE_GLOBAL];
  if (recorded?.length) {
    // Copy the samples so the editor doesn't keep the discarded frame alive.
    const points = structuredClone(recorded);
    const path = new Path2D();
    for (const point of points) path.lineTo(point.x, point.y);
    editor.lastRide = { path, points, markers: routeMarkers(points), fallY: fallLine(editor.trail), index: 0 };
    $("ride-time").max = String(points.length - 1);
    $("ride-time").value = "0";
    $("ride-guides").hidden = false;
    showRoute(true);
  }
  $("playtest").hidden = true;
  playtestFrame.src = "about:blank";
  canvas.focus({ preventScroll: true });
  // A release that came in during the playtest asks now.
  offerUpdate();
}

function showRoute(visible) {
  editor.lastRide.visible = visible;
  $("last-ride").setAttribute("aria-pressed", String(visible));
  renderView();
}

export function toggleFollow() {
  if (!editor.lastRide) {
    showStatus("info", "Playtest the trail first, then press K to follow your ride.");
    return;
  }
  if (editor.lastRide.frames) setTool("select");
  else {
    stopEditingPreview();
    setTool("pan");
    showRoute(true);
    startFollowing();
  }
  canvas.focus({ preventScroll: true });
}

export function bindPlaytest() {
  $("follow-ride").addEventListener("click", toggleFollow);
  $("ride-time").addEventListener("input", seekRide);
  $("rider-screen").addEventListener("change", () => {
    startFollowing();
    canvas.focus({ preventScroll: true });
  });
  $("last-ride").addEventListener("click", () => {
    if (editor.lastRide.frames) setTool("select");
    showRoute(!editor.lastRide.visible);
    canvas.focus({ preventScroll: true });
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
