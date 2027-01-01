// @ts-check
// Editor-only guides, selection frames and highlights in world coordinates.
import { RADIUS, WHEELBASE } from "../config.js";
import { edgeCurve } from "../terrain-geometry.js";
import { blocks, boundaryEntries, traceBoundary } from "./blocks.js";
import { ctx } from "./dom.js";
import { editingPreview, previewFrame } from "./preview.js";
import { rotateHandle, rotationAngle } from "./rotate.js";
import { scaleFrame, scaling } from "./scale.js";
import { itemPosition, selectionBox } from "./selection.js";
import { editor, waters } from "./state.js";
import { viewportSize } from "./view.js";

/** The edge glow goes under the points; the highlight ring goes over them. */
export function drawOverlays(drawHandles) {
  drawLastRide();
  drawOutlineHover();
  drawHandles();
  drawListHover();
  drawOutlineHoverRing();
  drawScaleFrame();
  drawRotateHandle();
  drawSnapGuide();
  drawSnapLines();
  drawMarquee();
  drawSizeTag();
  drawMeasurement();
  drawPreviewFrame();
}

function drawRidePoint({ x, y }) {
  ctx.beginPath();
  ctx.arc(x, y, 7 / editor.zoom, 0, Math.PI * 2);
  ctx.fillStyle = "#ff8952";
  ctx.fill();
  ctx.lineWidth = 3 / editor.zoom;
  ctx.strokeStyle = "#17262b";
  ctx.stroke();
}

/** Dim the area outside either viewfinder, with the canvas already in world coordinates. */
function drawPreviewFrame() {
  const editing = editingPreview();
  const ride = editor.lastRide;
  if (!editing && !ride?.frames) return;
  const { width, height } = viewportSize();
  const view = { x: editor.cameraX, y: editor.cameraY, width: width / editor.zoom, height: height / editor.zoom };
  const frame = editing ? previewFrame() : ride.frames[ride.index];
  ctx.save();
  ctx.beginPath();
  ctx.rect(view.x, view.y, view.width, view.height);
  ctx.rect(frame.left, frame.top, frame.width, frame.height);
  ctx.fillStyle = editing ? "#0b161acc" : "#102029a8";
  ctx.fill("evenodd");
  ctx.strokeStyle = "#fff3be";
  ctx.lineWidth = 2 / editor.zoom;
  if (editing) ctx.setLineDash([8 / editor.zoom, 5 / editor.zoom]);
  ctx.strokeRect(frame.left, frame.top, frame.width, frame.height);
  if (!editing) drawRidePoint(ride.points[ride.index]);
  else {
    ctx.fillStyle = "#fff3be";
    ctx.font = `${12 / editor.zoom}px system-ui, sans-serif`;
    ctx.textBaseline = "bottom";
    ctx.fillText("TRAIL PREVIEW", frame.left, frame.top - 5 / editor.zoom);
  }
  ctx.restore();
}

/** The bike to scale: its wheels and the line between them, with the front hub filled. */
function drawRideBike({ rear, front }, px) {
  ctx.beginPath();
  for (const { x, y } of [rear, front]) {
    ctx.moveTo(x + RADIUS, y);
    ctx.arc(x, y, RADIUS, 0, Math.PI * 2);
  }
  ctx.moveTo(rear.x, rear.y);
  ctx.lineTo(front.x, front.y);
  ctx.strokeStyle = "#17262b";
  ctx.lineWidth = 4.5 * px;
  ctx.stroke();
  ctx.strokeStyle = "#fff3be";
  ctx.lineWidth = 2 * px;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(front.x, front.y, 3 * px, 0, Math.PI * 2);
  ctx.fillStyle = "#fff3be";
  ctx.fill();
}

/** Where labels would overlap, the first of these is kept. */
const LABEL_ORDER = ["Crash", "Landing", "Takeoff", "Peak"];
/** Zoomed out further than this, the bikes and numbers would only crowd the line. */
const RIDE_DETAIL_ZOOM = 0.75;

function drawLastRide() {
  if (!editor.lastRide?.visible) return;
  const { path, markers } = editor.lastRide;
  const px = 1 / editor.zoom;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#17262b";
  ctx.lineWidth = 5 * px;
  ctx.stroke(path);
  ctx.strokeStyle = "#8df3e6";
  ctx.lineWidth = 2.5 * px;
  ctx.stroke(path);

  const detailed = editor.zoom >= RIDE_DETAIL_ZOOM;
  const { width, height } = viewportSize();
  const { cameraX, cameraY } = editor;
  const reach = WHEELBASE + 32 * px;
  const shown = markers.filter(({ label, point: { x, y } }) => (detailed || label !== "Peak") &&
    x > cameraX - reach && x < cameraX + width * px + reach &&
    y > cameraY - reach && y < cameraY + height * px + reach);
  for (const { label, point } of shown) {
    const { x, y } = point;
    if (label === "Crash") {
      const r = 7 * px;
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      ctx.strokeStyle = "#17262b";
      ctx.lineWidth = 7 * px;
      ctx.stroke();
      ctx.strokeStyle = "#ff8952";
      ctx.lineWidth = 4 * px;
      ctx.stroke();
      continue;
    }
    if (detailed) drawRideBike(point, px);
    ctx.beginPath();
    ctx.arc(x, y, 5 * px, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3be";
    ctx.fill();
    ctx.strokeStyle = "#17262b";
    ctx.lineWidth = 2 * px;
    ctx.stroke();
  }

  // The dots still show every jump where its labels have no room.
  ctx.textAlign = "center";
  ctx.font = `${12 * px}px system-ui, sans-serif`;
  const taken = [];
  for (const { label, detail, size, point } of shown.toSorted((a, b) => LABEL_ORDER.indexOf(a.label) - LABEL_ORDER.indexOf(b.label))) {
    const crash = label === "Crash";
    const lines = detailed && !crash ? [`${label} · ${detail}`, size].filter(Boolean) : [label];
    const bottom = detailed && !crash ? Math.min(point.rear.y, point.front.y) - RADIUS - 8 * px : point.y - 18 * px;
    const half = Math.max(...lines.map((line) => ctx.measureText(line).width)) / 2 + 4 * px;
    const box = { left: point.x - half, right: point.x + half, top: bottom - lines.length * 16 * px, bottom };
    if (taken.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) continue;
    taken.push(box);
    lines.forEach((line, index) =>
      drawTag(line, point.x, bottom - (lines.length - 1 - index) * 16 * px, crash ? "#ffb28b" : "#fff3be"));
  }
  ctx.restore();
}

function drawMeasurement() {
  if (!editor.measurement) return;
  const { from, to } = editor.measurement;
  const across = Math.abs(to.x - from.x);
  const rise = from.y - to.y;
  const distance = Math.hypot(across, rise);
  if (!distance) return;
  const { zoom, cameraX, cameraY } = editor;
  ctx.save();
  ctx.strokeStyle = "#fff3be";
  ctx.lineWidth = 1 / zoom;
  ctx.setLineDash([5 / zoom, 4 / zoom]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 2 / zoom;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  for (const point of [from, to]) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 7 / zoom, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bikes = distance / (WHEELBASE + 2 * RADIUS);
  const slope = Math.atan2(Math.abs(rise), across) * 180 / Math.PI;
  const length = `${Math.round(distance)} units · ${bikes.toFixed(1)} bikes · ${slope.toFixed(1)}°`;
  const vertical = Math.round(Math.abs(rise));
  const offsets = `${Math.round(across)} across · ${vertical} ${vertical === 0 ? "vertical" : rise < 0 ? "down" : "up"}`;
  const { width, height } = viewportSize();
  ctx.textAlign = "center";
  ctx.font = `${12 / zoom}px system-ui, sans-serif`;
  const pad = Math.max(ctx.measureText(length).width, ctx.measureText(offsets).width) / 2 + 8 / zoom;
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const x = Math.max(cameraX + pad, Math.min(midX, cameraX + width / zoom - pad));
  const y = Math.max(cameraY + 18 / zoom, Math.min(midY - 30 / zoom, cameraY + (height - 24) / zoom));
  drawTag(length, x, y);
  drawTag(offsets, x, y + 16 / zoom);
  ctx.restore();
}

/** The node and the edge leaving it that a hover names, or null. */
function hoveredOutline() {
  const hover = editor.hoverOutline;
  const block = blocks()[hover?.blockIndex];
  const boundary = block && boundaryEntries(block)[hover.boundaryIndex]?.boundary;
  const node = boundary?.nodes[hover.index];
  if (!node) return null;
  return { hover, node, next: boundary.nodes[(hover.index + 1) % boundary.nodes.length] };
}

/** A broad glow along the edge a press would grab, under the points. */
function drawOutlineHover() {
  const found = hoveredOutline();
  if (found?.hover.kind !== "blockEdge") return;
  const { node, next } = found;
  // A straight edge comes back as a curve with its controls on its ends.
  const [, a, b, end] = edgeCurve(node, next);
  ctx.beginPath();
  ctx.moveTo(node.x, node.y);
  ctx.bezierCurveTo(a[0], a[1], b[0], b[1], end[0], end[1]);
  ctx.strokeStyle = "#fff3becc";
  ctx.lineWidth = 7 / editor.zoom;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.lineCap = "butt";
}

/** A ring round the point or curve handle a press would grab, over its dot. */
function drawOutlineHoverRing() {
  const found = hoveredOutline();
  if (!found || found.hover.kind === "blockEdge") return;
  const { hover, node } = found;
  const at = hover.kind === "blockHandle" ? node[hover.side] : [node.x, node.y];
  if (!at) return;
  ctx.beginPath();
  ctx.arc(at[0], at[1], 9 / editor.zoom, 0, Math.PI * 2);
  ctx.strokeStyle = "#fff3be";
  ctx.lineWidth = 2 / editor.zoom;
  ctx.stroke();
}

/**
 * Outline the thing whose row the pointer is over in the Objects panel: a block
 * by its rings, water by its rectangle, and anything else by a ring round
 * where it stands, wide enough to see at any zoom.
 */
function drawListHover() {
  const item = editor.listHover;
  if (!item) return;
  ctx.save();
  ctx.strokeStyle = "#fff3be";
  ctx.fillStyle = "#fff3be33";
  ctx.lineWidth = 3 / editor.zoom;
  ctx.setLineDash([8 / editor.zoom, 5 / editor.zoom]);
  ctx.beginPath();
  const block = item.type === "block" ? blocks()[item.index] : null;
  const body = item.type === "water" ? waters()[item.index] : null;
  if (block) boundaryEntries(block).forEach(({ boundary }) => traceBoundary(boundary));
  else if (body) ctx.rect(body.x, body.y, body.width, body.depth);
  else {
    const position = itemPosition(item);
    if (!position) {
      ctx.restore();
      return;
    }
    const spike = item.type === "spike" ? editor.trail.spikes[item.index] : null;
    ctx.arc(...position, Math.max(spike?.radius ?? 0, 18 / editor.zoom) + 4 / editor.zoom, 0, Math.PI * 2);
  }
  ctx.fill("evenodd");
  ctx.stroke();
  ctx.restore();
}

/** The box around selected blocks, with the handles that scale them. */
function drawScaleFrame() {
  const shown = editor.pendingShape ? null : scaleFrame();
  if (!shown) return;
  const { frame, handles } = shown;
  ctx.save();
  ctx.strokeStyle = "#fff3be99";
  ctx.lineWidth = 1 / editor.zoom;
  ctx.setLineDash([4 / editor.zoom, 4 / editor.zoom]);
  ctx.strokeRect(frame.left, frame.top, frame.right - frame.left, frame.bottom - frame.top);
  ctx.setLineDash([]);
  const size = 8 / editor.zoom;
  ctx.lineWidth = 2 / editor.zoom;
  for (const { x, y } of handles) {
    ctx.fillStyle = "#fff3be";
    ctx.strokeStyle = "#17262b";
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
    ctx.strokeRect(x - size / 2, y - size / 2, size, size);
  }
  ctx.restore();
}

/** The round handle that rotates the selection, and the angle while it turns. */
function drawRotateHandle() {
  const handle = rotateHandle();
  if (!handle) return;
  const { from, x, y } = handle;
  const radius = 5 / editor.zoom;
  ctx.save();
  ctx.strokeStyle = "#fff3be99";
  ctx.lineWidth = 1 / editor.zoom;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#fff3be";
  ctx.strokeStyle = "#17262b";
  ctx.lineWidth = 2 / editor.zoom;
  ctx.fill();
  ctx.stroke();
  const angle = rotationAngle();
  if (angle !== null)
    drawTag(
      `${angle > 0 ? "+" : ""}${Math.round(angle * 10) / 10}\u00b0`,
      x + 12 / editor.zoom,
      y - 12 / editor.zoom,
    );
  ctx.restore();
}

/** While a Shift-drag is snapping, show the line it is locked to and its angle and length. */
function drawSnapGuide() {
  if (!editor.snapGuide) return;
  const { from, to, angle, length } = editor.snapGuide;
  ctx.save();
  ctx.setLineDash([6 / editor.zoom, 4 / editor.zoom]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.strokeStyle = "#fff3be";
  ctx.lineWidth = 1.5 / editor.zoom;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(to.x, to.y, 8 / editor.zoom, 0, Math.PI * 2);
  ctx.strokeStyle = "#fff3be";
  ctx.stroke();
  ctx.restore();
  drawTag(
    `${Math.round(angle * 10) / 10}\u00b0 \u00b7 ${Math.round(length)}`,
    to.x + 12 / editor.zoom,
    to.y - 12 / editor.zoom,
  );
}

/**
 * While a drag has lined something up with something else, a line from one to
 * the other along the edge, middle or point they share, as Figma shows it.
 */
function drawSnapLines() {
  if (!editor.snapLines.length) return;
  ctx.save();
  ctx.beginPath();
  for (const { axis, at, from, to } of editor.snapLines) {
    // Past both ends a little, so a line between two points still shows.
    const pad = 6 / editor.zoom;
    if (axis === "x") {
      ctx.moveTo(at, from - pad);
      ctx.lineTo(at, to + pad);
    } else {
      ctx.moveTo(from - pad, at);
      ctx.lineTo(to + pad, at);
    }
  }
  ctx.strokeStyle = "#fff3be";
  ctx.lineWidth = 1 / editor.zoom;
  ctx.stroke();
  ctx.restore();
}

/** A short label beside a world point, readable over any background. */
function drawTag(label, x, y, color = "#fff3be") {
  ctx.save();
  ctx.font = `${12 / editor.zoom}px system-ui, sans-serif`;
  ctx.lineWidth = 3 / editor.zoom;
  ctx.strokeStyle = "#17262b";
  ctx.strokeText(label, x, y);
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
  ctx.restore();
}

/** Width × height beside a shape being drawn, or a selection being scaled. */
function drawSizeTag() {
  const shape = editor.pendingShape;
  let box = null,
    at = null;
  if (shape?.points.length >= 2) {
    const xs = shape.points.map(([x]) => x),
      ys = shape.points.map(([, y]) => y);
    box = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
    at = shape.end;
  } else if (scaling()) {
    const frame = scaleFrame()?.frame;
    box = selectionBox();
    at = frame && [frame.right, frame.bottom];
  }
  if (!box || !at) return;
  const width = Math.round(box.right - box.left),
    height = Math.round(box.bottom - box.top);
  // Below and right of the pointer, clear of the cursor.
  drawTag(`${width} × ${height}`, at[0] + 12 / editor.zoom, at[1] + 24 / editor.zoom);
}

function drawMarquee() {
  if (!editor.marquee) return;
  const x = Math.min(editor.marquee.from.x, editor.marquee.to.x),
    y = Math.min(editor.marquee.from.y, editor.marquee.to.y);
  const w = Math.abs(editor.marquee.to.x - editor.marquee.from.x),
    h = Math.abs(editor.marquee.to.y - editor.marquee.from.y);
  ctx.fillStyle = "#fff3be22";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#fff3be";
  ctx.lineWidth = 1.5 / editor.zoom;
  ctx.setLineDash([6 / editor.zoom, 4 / editor.zoom]);
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
}
