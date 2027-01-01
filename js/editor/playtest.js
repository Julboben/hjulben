// @ts-check
// The in-editor playtest overlay.
import { store } from "../local-store.js";
import { PLAYTEST_RIDE_GLOBAL } from "../playtest-route.js";
import { encodeInputs } from "../replay-codec.js";
import { RIDE_VERSION } from "../ride.js";
import { PLAYTEST_EXIT_MESSAGE, PLAYTEST_TRAIL_GLOBAL, PLAYTEST_TRAIL_KEY } from "../trails.js";
import { offerUpdate } from "../update-prompt.js";
import { $, canvas } from "./dom.js";
import { cancelPendingShape, endPointer } from "./input.js";
import { setLastRide } from "./follow-ride.js";
import { openMenu } from "./popup-menu.js";
import { editor } from "./state.js";
import { showStatus, validFor } from "./status.js";
import { setTool } from "./tools.js";
import { followTrailFile } from "./trails.js";

const playtestFrame = /** @type {HTMLIFrameElement} */ ($("playtest-frame"));

export const playtestOpen = () => !$("playtest").hidden;

/**
 * Ride the trail as it is now. With `spawn`, the bike starts there instead of
 * at the trail's start; the trail itself keeps its start.
 * @param {{ x: number, y: number } | null} [spawn]
 */
export async function openPlaytest(spawn = null) {
  await followTrailFile();
  const trail = spawn
    ? { ...editor.trail, start: { ...editor.trail.start, x: spawn.x, y: spawn.y } }
    : editor.trail;
  if (!validFor("playtesting", trail)) return;
  if (editor.lastRide?.frames) setTool("select");
  window[PLAYTEST_TRAIL_GLOBAL] = JSON.stringify(trail);
  cancelPendingShape();
  endPointer();
  // A menu left open would show on top of the ride.
  openMenu()?.hidePopover();
  editor.spaceHeld = false;
  $("playtest-name").textContent = editor.trail.name.toUpperCase();
  $("playtest").hidden = false;
  // Debug mode follows the editor's own ?debug=1 into the playtest.
  const debug = new URLSearchParams(window.location.search).get("debug") === "1";
  playtestFrame.src = `./index.html?playtest=1${debug ? "&debug=1" : ""}`;
  playtestFrame.focus();
}

/**
 * Leaves the ride in the project folder, finished or not, with the trail as
 * it was ridden, so the command-line tools can play it again exactly.
 */
async function saveLastRide({ seed, startStep, inputs }) {
  const body = `{"trail":${window[PLAYTEST_TRAIL_GLOBAL]},"run":${JSON.stringify({
    seed, startStep, physics: RIDE_VERSION, inputs: encodeInputs(inputs),
  })}}`;
  try {
    const response = await fetch(new URL("../../api/last-ride", import.meta.url), {
      method: "POST", headers: { "Content-Type": "application/json" }, body,
    });
    if (!response.ok) throw new Error((await response.json()).error);
  } catch (error) {
    showStatus("warning", `Your last ride could not be saved for the command-line tools: ${error.message}`);
  }
}

export function closePlaytest() {
  if (!playtestOpen()) return;
  const recorded = playtestFrame.contentWindow[PLAYTEST_RIDE_GLOBAL];
  if (recorded?.points.length) {
    // Copy the samples so the editor doesn't keep the discarded frame alive.
    setLastRide(structuredClone(recorded.points));
    if (editor.devServer) saveLastRide(recorded);
  }
  $("playtest").hidden = true;
  playtestFrame.src = "about:blank";
  canvas.focus({ preventScroll: true });
  // A release that came in during the playtest asks now.
  offerUpdate();
}

export function bindPlaytest() {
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
