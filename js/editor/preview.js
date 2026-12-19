// Two viewfinders: Edit preview changes the trail list thumbnail, while
// Rider view only shows the area the game camera would cover.
import { createCamera, gameViewport } from "../camera.js";
import { ART_PIXEL } from "../drawing-tools.js";
import { fallLine } from "../terrain.js";
import { TRAIL_PREVIEW, trailPreviewCentre } from "../trail-preview.js";
import { $, canvas, ctx } from "./dom.js";
import { editTrail, pushHistory, snapshot } from "./history.js";
import { syncInspector } from "./inspector.js";
import { render, renderView } from "./render.js";
import { editor } from "./state.js";
import { refuseEdit, showStatus } from "./status.js";
import { centerOn, viewportSize } from "./view.js";

let editing = false;

// The automatic framing, worked out once when editing starts: it walks the
// whole trail, too slow to repeat for every frame drawn.
let automatic = null;

// A drag of the frame: where it was grabbed, relative to the frame's middle,
// and the trail before it, which becomes an undo step once the frame moves.
let drag = null;

let thumbnailTimer = 0;

export const editingPreview = () => editing;

function centre() {
  if (editor.trail.preview) return editor.trail.preview;
  automatic ??= trailPreviewCentre(editor.trail);
  return automatic;
}

/** The area the thumbnail shows, in world units. */
export function previewFrame() {
  const { x, y } = centre();
  const { width, height } = TRAIL_PREVIEW;
  return { left: x - width / 2, top: y - height / 2, width, height };
}

/** Redraws the trail settings' thumbnail soon, once a run of changes settles. */
export function schedulePreviewThumbnail() {
  clearTimeout(thumbnailTimer);
  thumbnailTimer = setTimeout(drawThumbnail, drag ? 60 : 150);
}

async function drawThumbnail() {
  const target = /** @type {HTMLCanvasElement} */ ($("trail-preview"));
  // Only while it can be seen: nothing is selected, so the trail settings show.
  if (!target || $("trail-settings").hidden) return;
  try {
    // The game's renderer is big, so it loads the first time a thumbnail is drawn.
    const { drawTrailPreview } = await import("../scene-preview.js");
    drawTrailPreview(target, editor.trail);
  } catch (_) {
    // A trail half-way through an edit may not draw; the next change redraws it.
  }
}

/** The preview's buttons and note, for the trail as it is. */
export function syncPreviewControls() {
  const framed = Boolean(editor.trail.preview);
  $("edit-preview").textContent = editing ? "DONE" : "EDIT PREVIEW";
  $("edit-preview").dataset.iconBefore = editing ? "check" : "camera";
  $("edit-preview").classList.toggle("active", editing);
  $("reset-preview").disabled = !framed;
  $("preview-note").textContent = editing
    ? "Drag the frame on the canvas to choose what the trail list shows. Esc when done."
    : framed
      ? "Framed by you."
      : "Automatic: the trail's most eventful stretch.";
  schedulePreviewThumbnail();
}

export function startEditingPreview() {
  if (refuseEdit()) return;
  editing = true;
  automatic = null;
  // Start where the thumbnail looks now, in view.
  const { x, y } = centre();
  centerOn(x, y);
  canvas.style.cursor = "move";
  syncPreviewControls();
}

export function stopEditingPreview() {
  if (!editing) return;
  editing = false;
  drag = null;
  canvas.style.cursor = editor.tool === "pan" ? "grab" : editor.tool === "select" ? "default" : "crosshair";
  syncPreviewControls();
  renderLater();
}

/** Back to the automatic framing. */
export function resetPreview() {
  if (!editor.trail.preview || refuseEdit()) return;
  editTrail(() => {
    delete editor.trail.preview;
    // The trail may have changed since the automatic framing was last worked out.
    automatic = null;
  });
  showStatus("info", "The preview is automatic again.");
}

/**
 * A press on the canvas while editing: grabbing the frame drags it from
 * where it was held; a press outside brings its middle there.
 */
export function beginPreviewDrag(point) {
  const frame = previewFrame();
  const inside = point.x >= frame.left && point.x <= frame.left + frame.width
    && point.y >= frame.top && point.y <= frame.top + frame.height;
  const middle = centre();
  drag = {
    offset: inside ? { x: point.x - middle.x, y: point.y - middle.y } : { x: 0, y: 0 },
    before: snapshot(),
  };
  if (!inside) movePreviewDrag(point);
}

/** @returns {boolean} whether a frame drag took the move */
export function movePreviewDrag(point) {
  if (!drag) return false;
  if (drag.before) {
    pushHistory(drag.before);
    drag.before = null;
  }
  editor.trail.preview = {
    x: Math.round(point.x - drag.offset.x),
    y: Math.round(point.y - drag.offset.y),
  };
  // Like any edit, so Save sees the change; live, as the rest waits for the drag to end.
  syncInspector({ live: true });
  renderLater();
  return true;
}

/** @returns {boolean} whether a frame drag ended */
export function endPreviewDrag() {
  if (!drag) return false;
  const moved = drag.before === null;
  drag = null;
  if (moved) syncInspector();
  else schedulePreviewThumbnail();
  return true;
}

export const draggingPreview = () => drag !== null;

const renderLater = () => render();

const riderCamera = createCamera();
let facing = 1;

export function bindRiderView() {
  const turn = $("rider-facing");
  turn.addEventListener("click", () => {
    facing = -facing;
    turn.textContent = facing > 0 ? "Facing →" : "Facing ←";
    canvas.focus({ preventScroll: true });
    renderView();
  });
  $("rider-screen").addEventListener("change", () => {
    canvas.focus({ preventScroll: true });
    renderView();
  });
}

function riderFrame(focus) {
  const [w, h] = $("rider-screen").value.split("x").map(Number);
  // Presets use a fixed pixel density so the same screen previews identically on every monitor.
  const { width, height, pixelScale } = gameViewport(w, h, 2);
  riderCamera.reset();
  riderCamera.follow(focus, { facing, loose: false, width, height, dt: 0, fallY: fallLine(editor.trail) });
  const scale = pixelScale / ART_PIXEL;
  return {
    left: Math.round(riderCamera.x * scale) / scale,
    top: Math.round(riderCamera.y * scale) / scale,
    width, height,
  };
}

function drawFocus({ x, y }) {
  const r = 10 / editor.zoom;
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.lineWidth = 4 / editor.zoom;
  ctx.strokeStyle = "#17262b";
  ctx.stroke();
  ctx.lineWidth = 2 / editor.zoom;
  ctx.strokeStyle = "#fff3be";
  ctx.stroke();
}

/** Dim the area outside either viewfinder, with the canvas already in world coordinates. */
export function drawPreviewFrame() {
  const rider = editor.tool === "rider";
  if (!editing && !rider) return;
  const { width, height } = viewportSize();
  const view = { x: editor.cameraX, y: editor.cameraY, width: width / editor.zoom, height: height / editor.zoom };
  if (rider && !editor.guide) {
    const point = { x: view.x + view.width * (facing > 0 ? 0.3 : 0.7), y: view.y + view.height * 0.67 };
    editor.guide = { from: point, to: point, pointerId: null };
  }
  const frame = rider ? riderFrame(editor.guide.to) : previewFrame();
  ctx.save();
  ctx.beginPath();
  ctx.rect(view.x, view.y, view.width, view.height);
  ctx.rect(frame.left, frame.top, frame.width, frame.height);
  ctx.fillStyle = rider ? "#102029a8" : "#0b161acc";
  ctx.fill("evenodd");
  ctx.strokeStyle = "#fff3be";
  ctx.lineWidth = 2 / editor.zoom;
  if (!rider) ctx.setLineDash([8 / editor.zoom, 5 / editor.zoom]);
  ctx.strokeRect(frame.left, frame.top, frame.width, frame.height);
  if (rider) drawFocus(editor.guide.to);
  else {
    ctx.fillStyle = "#fff3be";
    ctx.font = `${12 / editor.zoom}px system-ui, sans-serif`;
    ctx.textBaseline = "bottom";
    ctx.fillText("TRAIL PREVIEW", frame.left, frame.top - 5 / editor.zoom);
  }
  ctx.restore();
}
