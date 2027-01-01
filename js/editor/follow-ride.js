// The route stays in world coordinates while the author edits the trail.
import { routeFrames, routeMarkers } from "../playtest-route.js";
import { distanceToSegment } from "../terrain-geometry.js";
import { fallLine } from "../terrain.js";
import { $, canvas } from "./dom.js";
import { stopEditingPreview } from "./preview.js";
import { renderView } from "./render.js";
import { clampZoom, EDGE_REACH, editor } from "./state.js";
import { showStatus } from "./status.js";
import { setTool } from "./tools.js";
import { centerOn, updateZoom, viewportSize } from "./view.js";

export function setLastRide(points) {
  const path = new Path2D();
  for (const point of points) path.lineTo(point.x, point.y);
  editor.lastRide = { path, points, markers: routeMarkers(points), fallY: fallLine(editor.trail), index: 0 };
  $("ride-time").max = String(points.length - 1);
  $("ride-time").value = "0";
  $("ride-guides").hidden = false;
  showRoute(true);
}

export function clearLastRide() {
  if (editor.lastRide?.frames) setTool("select");
  editor.lastRide = null;
  $("ride-guides").hidden = true;
  $("last-ride").setAttribute("aria-pressed", "false");
}

/** At a crossing, prefer the pass closest to the current time. */
export function routeIndexAt({ x, y }) {
  const ride = editor.lastRide;
  if (!ride?.visible) return null;
  const reach = EDGE_REACH / editor.zoom;
  let best = null;
  let nearest = reach;
  for (let i = 1; i < ride.points.length; i++) {
    const a = ride.points[i - 1], b = ride.points[i];
    if (x < Math.min(a.x, b.x) - reach || x > Math.max(a.x, b.x) + reach ||
        y < Math.min(a.y, b.y) - reach || y > Math.max(a.y, b.y) + reach) continue;
    const { distance, amount } = distanceToSegment(x, y, a.x, a.y, b.x, b.y);
    const index = amount < 0.5 ? i - 1 : i;
    if (distance > nearest || (distance === nearest && best !== null &&
        Math.abs(index - ride.index) >= Math.abs(best - ride.index))) continue;
    best = index;
    nearest = distance;
  }
  return best;
}

export function seekRoute(index) {
  const ride = editor.lastRide;
  ride.index = index;
  $("ride-time").value = String(index);
  if (!ride.frames) toggleFollow();
  else {
    updateRideClock(ride);
    centerRide(ride);
  }
}

function startFollowing() {
  const ride = editor.lastRide;
  const [w, h] = $("rider-screen").value.split("x").map(Number);
  ride.frames = routeFrames(ride.points, w, h, ride.fallY);
  $("follow-ride").setAttribute("aria-pressed", "true");
  $("ride-timeline").hidden = false;
  updateRideClock(ride);
  fitRideFrame();
}

/** Keep the whole screen between the timeline and the toolbar, even in portrait. */
export function fitRideFrame() {
  const ride = editor.lastRide;
  if (!ride?.frames) return;
  const { width, height } = viewportSize();
  const frame = ride.frames[ride.index];
  const top = Math.max($("ride-guides").offsetHeight, $("minimap").offsetHeight) + 24;
  const bottom = $("toolbar").offsetHeight + 24;
  editor.zoom = clampZoom(Math.min((width - 24) / frame.width, (height - top - bottom) / frame.height));
  ride.offsetY = (bottom - top) / 2;
  updateZoom();
  centerRide(ride);
}

function centerRide(ride) {
  const frame = ride.frames[ride.index];
  centerOn(frame.left + frame.width / 2, frame.top + frame.height / 2 + ride.offsetY / editor.zoom);
}

function updateRideClock(ride) {
  const { speed } = ride.points[ride.index];
  const time = ride.points[ride.index].time.toFixed(2);
  const duration = ride.points.at(-1).time.toFixed(2);
  $("ride-clock").textContent = `${time} / ${duration} s · speed ${speed}`;
  $("ride-time").setAttribute("aria-valuetext", `${time} of ${duration} seconds, speed ${speed}`);
}

export function stopFollowing() {
  if (!editor.lastRide?.frames) return;
  editor.lastRide.frames = null;
  $("follow-ride").setAttribute("aria-pressed", "false");
  $("ride-timeline").hidden = true;
  renderView();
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

export function bindFollowRide() {
  $("follow-ride").addEventListener("click", toggleFollow);
  $("ride-time").addEventListener("input", () => seekRoute(Number($("ride-time").value)));
  $("rider-screen").addEventListener("change", () => {
    startFollowing();
    canvas.focus({ preventScroll: true });
  });
  $("last-ride").addEventListener("click", () => {
    if (editor.lastRide.frames) setTool("select");
    showRoute(!editor.lastRide.visible);
    canvas.focus({ preventScroll: true });
  });
}
