// Pointer gestures and their keyboard modifiers on the canvas.
import {
  addAt,
  commitShape,
  insertBlockNode,
  updateShapePoints,
} from "./blocks.js";
import { canvas } from "./dom.js";
import { dragSelectionTo, startDragOrigin } from "./drag.js";
import { routeIndexAt, seekRoute } from "./follow-ride.js";
import { editTrail, pushHistory, restore, snapshot, updateHistoryButtons } from "./history.js";
import { hitStack, hitTest, sameHit } from "./hit-test.js";
import {
  endScale,
  scaleCursor,
  scaleHandleAt,
  scaling,
  startScale,
  updateScale,
} from "./scale.js";
import {
  endRotate,
  rotateHandleAt,
  rotating,
  startRotate,
  updateRotate,
} from "./rotate.js";
import { flushInspector, syncInspector } from "./inspector.js";
import { render, renderView } from "./render.js";
import {
  duplicateTarget,
  finishMarquee,
  inGroup,
  itemFromHit,
  makeSelection,
  sameItem,
  selectionItems,
} from "./selection.js";
import { snappingOn } from "./magnet.js";
import {
  enterGroup,
  groupOf,
  insideGroup,
  selectionForHit,
  withWholeGroups,
} from "./groups.js";
import { clampZoom, editor } from "./state.js";
import { refuseEdit, showStatus } from "./status.js";
import { PLACING_TOOLS, toolSettings } from "./tools.js";
import { groupLabel, isGroupHidden, isGroupLocked, toolGroup } from "./locks.js";
import { commitWater } from "./water.js";
import {
  beginPreviewDrag,
  draggingPreview,
  editingPreview,
  endPreviewDrag,
  movePreviewDrag,
} from "./preview.js";
import { clampCamera, pointerWorld, updateZoom } from "./view.js";

let dragging = false;

let panning = false;

let pointerStart = null;

// A route click waits for release so a drag can still pan or draw a marquee.
let routePress = null;

function rememberRoutePress(event, point) {
  if (event.button !== 0 || editor.spaceHeld || event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return;
  const index = routeIndexAt(point);
  if (index !== null) routePress = { index, clientX: event.clientX, clientY: event.clientY };
}

function checkRoutePress(event) {
  if (routePress && Math.hypot(event.clientX - routePress.clientX, event.clientY - routePress.clientY) >= DRAG_SLOP)
    routePress = null;
}

let gestureStartZoom = 1;

let gestureAnchor = null;

// Every pointer that is down on the canvas, by id, so a second finger can be
// told from the first: only the primary pointer draws, drags or selects, and
// two fingers together pinch to zoom and pan instead.
const pointers = new Map();

// The pinch in progress: the fingers' starting distance, the zoom then, and
// the world point under their midpoint, which stays under it as they move.
let pinch = null;

// Once a pinch ends, the finger still down must not start a drag or a shape.
let pinchEnded = false;

/** Both fingers' midpoint and distance, in client pixels. */
function pinchGeometry() {
  const [a, b] = [...pointers.values()];
  return {
    clientX: (a.clientX + b.clientX) / 2,
    clientY: (a.clientY + b.clientY) / 2,
    distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  };
}

function startPinch() {
  const geometry = pinchGeometry();
  pinch = {
    distance: geometry.distance,
    zoom: editor.zoom,
    anchor: pointerWorld(geometry),
  };
}

/** Zoom by how far the fingers have spread, keeping the midpoint's world point under them. */
function movePinch() {
  if (!pinch || pointers.size < 2) return;
  const geometry = pinchGeometry();
  editor.zoom = clampZoom((pinch.zoom * geometry.distance) / pinch.distance);
  const bounds = canvas.getBoundingClientRect();
  editor.cameraX = pinch.anchor.x - (geometry.clientX - bounds.left) / editor.zoom;
  editor.cameraY = pinch.anchor.y - (geometry.clientY - bounds.top) / editor.zoom;
  updateZoom();
}

let dragOrigin = null;

let lastDragPointer = null;
// Cmd/Ctrl held mid-drag: the selection follows the pointer without snapping.
let dragFree = false;

// A drag of something that can be copied, so Alt can switch it between moving
// the original and moving a copy at any point in the drag: what was grabbed
// and where, what the original drag moves, and whether a copy is following
// the mouse now. Null for drags that can't be.
let dragCopyable = null;

let pendingKind = null;
// Pressing a selected item that shares its spot with others: a click without
// a drag moves the selection on to this next one.
let cycleNext = null;

// How far, in screen pixels, a press must move before it drags or scales, so
// the wobble of a click or double-click moves nothing.
const DRAG_SLOP = 3;

// Where a press that may become a drag or scale began, until it has moved
// further than DRAG_SLOP.
let pressClient = null;

/** Has the pointer moved far enough from the press to start dragging? */
function pastSlop(event) {
  if (!pressClient) return true;
  if (
    Math.hypot(event.clientX - pressClient.clientX, event.clientY - pressClient.clientY) <
    DRAG_SLOP
  )
    return false;
  pressClient = null;
  return true;
}

// Where the pointer is while a scale handle is dragged, so Alt, Shift and
// Cmd/Ctrl can re-apply the scale without the pointer moving.
let scalePoint = null;

function applyScale(event) {
  const before = updateScale(scalePoint, {
    alt: event.altKey,
    shift: event.shiftKey,
    snap: snappingOn() && !event.metaKey && !event.ctrlKey,
  });
  if (before) pushHistory(before);
  syncInspector({ live: true });
  render();
}

// Where the pointer is while the rotate handle is dragged, so Shift can
// re-apply the turn without the pointer moving.
let rotatePoint = null;

function applyRotate(event) {
  const before = updateRotate(rotatePoint, { shift: event.shiftKey });
  if (before) pushHistory(before);
  syncInspector({ live: true });
  render();
}

// An Alt press that becomes a duplicate once the mouse moves.
let altPress = null;

// The trail, selection and undo history as a drag found them, so Escape can
// put everything back as if the drag never happened.
let dragStart = null;

function rememberDragStart(state) {
  dragStart = {
    state,
    history: editor.history.slice(),
    future: editor.future.slice(),
    trimmed: editor.historyTrimmed,
  };
}

/**
 * Escape mid-drag: the trail goes back to how it was when the press began,
 * and the drag leaves no undo step. The button is still held, but nothing
 * follows the mouse until the next press.
 */
export function cancelDrag() {
  if (!dragging || editor.pendingShape) return false;
  const start = dragStart;
  resetPointerState();
  if (!start) return true;
  editor.history = start.history;
  editor.future = start.future;
  editor.historyTrimmed = start.trimmed;
  restore(start.state);
  updateHistoryButtons();
  return true;
}

// Whether Alt, Cmd or Ctrl is held, which change what a press grabs, so the
// outline under the pointer isn't highlighted.
let hoverModifiers = false;
let hoverFrame = null;

/**
 * Highlight the point, curve handle or edge a press would grab right now, so
 * an outline is never reshaped by surprise. Worked out once a frame, from the
 * last pointer position, with the same hit test a press uses.
 */
function updateOutlineHover(event) {
  if (event) hoverModifiers = event.altKey || event.metaKey || event.ctrlKey;
  hoverFrame ??= requestAnimationFrame(() => {
    hoverFrame = null;
    const next = outlineUnderPointer();
    if (!next && !editor.hoverOutline) return;
    if (sameHit(next, editor.hoverOutline)) return;
    editor.hoverOutline = next;
    renderView();
  });
}

function outlineUnderPointer() {
  if (
    editor.tool !== "select" ||
    editor.readOnly ||
    hoverModifiers ||
    dragging ||
    panning ||
    altPress ||
    editor.marquee ||
    editor.pendingShape ||
    editor.spaceHeld ||
    editingPreview() ||
    !editor.pointerClient
  )
    return null;
  const point = pointerWorld(editor.pointerClient);
  // The scale and rotate handles take a press before any outline does.
  if (rotateHandleAt(point) || scaleHandleAt(point)) return null;
  const hit = hitTest(point);
  return ["blockPoint", "blockHandle", "blockEdge"].includes(hit?.kind) ? hit : null;
}

// A press on a read-only trail, which would have been a drag: if it moves, the
// author is told why nothing follows the mouse.
let readOnlyPress = null;

/**
 * Alt pressed or released mid-drag, as in Illustrator or Figma: the trail goes
 * back to how it was before the drag, and then either a copy follows the mouse
 * while the original stays put, or the copy is gone and the original follows
 * the mouse again. The drag's single undo step covers it all.
 */
function setDragCopying(copying, shift) {
  const copyable = dragCopyable;
  if (!copyable || copyable.copying === copying || !dragging || scaling() || rotating())
    return;
  // A modifier alone must not make a copy or an undo step on a plain click.
  if (!lastDragPointer) return;
  restore(dragStart.state, { live: true });
  editor.selection = copyable.original;
  const copy = copying && duplicateTarget(copyable.hit);
  // Nothing to copy after all: the original goes on following the mouse.
  if (copy) editor.selection = copy;
  copyable.copying = Boolean(copy);
  dragOrigin = startDragOrigin(copyable.point);
  dragSelectionTo(dragOrigin, lastDragPointer, shift, dragFree);
}

// Pressing or releasing Shift or Cmd/Ctrl mid-drag changes the snapping
// straight away, without waiting for the pointer to move.
const onShiftChange = (event) => {
  if (scaling() && scalePoint && ["Shift", "Alt", "Meta", "Control"].includes(event.key)) {
    event.preventDefault();
    applyScale(event);
    return;
  }
  if (rotating() && rotatePoint && event.key === "Shift") {
    event.preventDefault();
    applyRotate(event);
    return;
  }
  const free = event.key === "Meta" || event.key === "Control";
  if (
    (event.key !== "Shift" && !free) ||
    !dragging ||
    !editor.selection ||
    editor.pendingShape ||
    !lastDragPointer
  )
    return;
  if (free) dragFree = event.type === "keydown";
  dragSelectionTo(dragOrigin, lastDragPointer, event.shiftKey, dragFree);
};

const SHAPE_KEYS = new Set(["Alt", "Shift", "Meta", "Control"]);

// Modifier keys change a Block or Cut drag straight away, without moving the mouse.
const onShapeModifier = (event) => {
  if (!editor.pendingShape || !SHAPE_KEYS.has(event.key)) return;
  event.preventDefault();
  editor.pendingShape.circle = event.metaKey || event.ctrlKey;
  editor.pendingShape.alt = event.altKey;
  editor.pendingShape.shift = event.shiftKey;
  updateShapePoints(editor.pendingShape);
  render();
};

/** Forget everything about the current press, so nothing keeps following the mouse. */
function resetPointerState() {
  dragging = false;
  panning = false;
  pointerStart = null;
  routePress = null;
  dragOrigin = null;
  lastDragPointer = null;
  dragFree = false;
  editor.snapLines = [];
  dragCopyable = null;
  editor.snapGuide = null;
  editor.marquee = null;
  altPress = null;
  readOnlyPress = null;
  scalePoint = null;
  rotatePoint = null;
  pressClient = null;
  cycleNext = null;
  dragStart = null;
  endScale();
  endRotate();
}

export const endPointer = () => {
  if (endPreviewDrag()) {
    resetPointerState();
    return;
  }
  if (editor.pendingShape) {
    const shape = editor.pendingShape;
    const kind = pendingKind;
    editor.pendingShape = null;
    pendingKind = null;
    resetPointerState();
    // Only a shape that changed something becomes an undo step, so a missed
    // cut neither leaves an empty step nor clears the redo history.
    const before = snapshot();
    if (kind === "water") {
      if (commitWater(shape)) pushHistory(before);
      else showStatus("warning", "Drag a rectangle to add water.");
    } else if (
      commitShape(kind, shape.points, shape.closed, shape.alt, shape.circleShape)
    )
      pushHistory(before);
    else if (kind === "block")
      showStatus(
        "warning",
        "That was too small to be a block. Drag a larger shape.",
      );
    syncInspector();
    render();
    return;
  }
  if (scaling() || rotating()) {
    resetPointerState();
    flushInspector();
    render();
    return;
  }
  if (editor.marquee) {
    finishMarquee();
    resetPointerState();
    syncInspector({ selectionOnly: true });
    render();
    return;
  }
  if (altPress) {
    // Alt-click without a drag keeps its old meaning: select the whole ring.
    editor.selection = hitTest(altPress.point, { wholeBoundary: true });
    resetPointerState();
    syncInspector({ selectionOnly: true });
    render();
    return;
  }
  if (cycleNext && !lastDragPointer) {
    editor.selection = cycleNext;
    resetPointerState();
    syncInspector({ selectionOnly: true });
    render();
    return;
  }
  const hadGuide = editor.snapGuide !== null || editor.snapLines.length > 0;
  resetPointerState();
  flushInspector();
  if (hadGuide) render();
};

/** Drop a Block or Cut drag that is still being drawn, without applying it. */
export function cancelPendingShape() {
  if (!editor.pendingShape && !editor.marquee) return false;
  editor.pendingShape = null;
  pendingKind = null;
  resetPointerState();
  render();
  return true;
}

export function bindInput() {
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        // Browsers expose trackpad pinch as a wheel event with Ctrl held.
        const before = pointerWorld(event);
        editor.zoom = clampZoom(editor.zoom * Math.exp(-event.deltaY * 0.01));
        const bounds = canvas.getBoundingClientRect();
        editor.cameraX = before.x - (event.clientX - bounds.left) / editor.zoom;
        editor.cameraY = before.y - (event.clientY - bounds.top) / editor.zoom;
        updateZoom();
        return;
      }
      // A normal two-finger trackpad gesture pans in both axes.
      const deltaScale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      editor.cameraX += (event.deltaX * deltaScale) / editor.zoom;
      editor.cameraY += (event.deltaY * deltaScale) / editor.zoom;
      clampCamera();
      renderView();
    },
    { passive: false },
  );

  canvas.addEventListener("gesturestart", (event) => {
    event.preventDefault();
    gestureStartZoom = editor.zoom;
    gestureAnchor = pointerWorld(event);
  });

  canvas.addEventListener("gesturechange", (event) => {
    event.preventDefault();
    if (!gestureAnchor) return;
    editor.zoom = clampZoom(gestureStartZoom * event.scale);
    const bounds = canvas.getBoundingClientRect();
    editor.cameraX = gestureAnchor.x - (event.clientX - bounds.left) / editor.zoom;
    editor.cameraY = gestureAnchor.y - (event.clientY - bounds.top) / editor.zoom;
    updateZoom();
  });

  canvas.addEventListener("gestureend", (event) => {
    event.preventDefault();
    gestureAnchor = null;
  });

  // Ctrl-click opens the context menu on a Mac; while drawing it means a circle.
  canvas.addEventListener("contextmenu", (event) => {
    if (editor.pendingShape) event.preventDefault();
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button === 2) return;
    pointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
    // A second finger turns the touch into a pinch: whatever the first was
    // drawing is dropped, and from here the two zoom and pan together. (Safari
    // reports trackpad pinches as gesture events, handled above.)
    if (pointers.size === 2) {
      if (editor.measurement?.pointerId != null) {
        editor.measurement = null;
        renderView();
      }
      cancelPendingShape();
      resetPointerState();
      startPinch();
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (pointers.size > 2 || pinch || pinchEnded) return;
    // Only the primary pointer (the first finger, or the mouse) edits.
    if (event.isPrimary === false) return;
    canvas.focus({ preventScroll: true });
    editor.hoverOutline = null;
    const point = pointerWorld(event);
    if (event.button === 1 || editor.tool === "pan" || editor.spaceHeld) {
      if (editor.lastRide?.frames) rememberRoutePress(event, point);
      panning = true;
      pointerStart = {
        clientX: event.clientX,
        clientY: event.clientY,
        cameraX: editor.cameraX,
        cameraY: editor.cameraY,
      };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    // Editing the preview: the canvas only moves its frame (panning still works).
    if (editingPreview()) {
      beginPreviewDrag(point);
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (editor.tool === "measure") {
      editor.measurement = { from: point, to: point, pointerId: event.pointerId };
      canvas.setPointerCapture(event.pointerId);
      renderView();
      return;
    }
    // A tool that adds to, or cuts, a locked or hidden group does nothing until
    // it is unlocked or shown: what it drew couldn't be seen or changed.
    const group = toolGroup(editor.tool, toolSettings);
    if (!editor.readOnly && group && (isGroupLocked(group) || isGroupHidden(group))) {
      const [state, undo] = isGroupLocked(group) ? ["locked", "Unlock"] : ["hidden", "Show"];
      showStatus("warning", `The ${groupLabel(group).toLowerCase()} group is ${state}. ${undo} it in OBJECTS.`);
      return;
    }
    if (editor.tool === "block" || editor.tool === "cut" || editor.tool === "water") {
      // These tools draw a shape: start the drag and show it as it grows.
      pendingKind = editor.tool;
      const color = { block: "#83d1ce", cut: "#ff8952", water: "#8fd6e8" }[editor.tool];
      editor.hoverPoint = null;
      editor.pendingShape = {
        raw: [[point.x, point.y]],
        end: [point.x, point.y],
        points: [],
        circle: event.metaKey || event.ctrlKey,
        alt: event.altKey,
        shift: event.shiftKey,
        closed: true,
        water: editor.tool === "water",
        color,
        fill: `${color}26`,
      };
      updateShapePoints(editor.pendingShape);
      dragging = true;
      canvas.setPointerCapture(event.pointerId);
      render();
      return;
    }
    if (editor.tool !== "select") {
      addAt(point);
      return;
    }
    const rotateHandle = rotateHandleAt(point);
    const scaleHandle = !rotateHandle && scaleHandleAt(point);
    if (rotateHandle || scaleHandle) {
      const before = snapshot();
      if (rotateHandle ? startRotate(point, before) : startScale(scaleHandle, point, before)) {
        rememberDragStart(before);
        pressClient = { clientX: event.clientX, clientY: event.clientY };
        dragging = true;
        if (rotateHandle) canvas.style.cursor = "grabbing";
        canvas.setPointerCapture(event.pointerId);
        return;
      }
    }
    // Alt-press: a drag duplicates what's under the cursor; a plain click
    // (decided on release) still selects the whole ring.
    if (
      event.altKey &&
      !event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey
    ) {
      altPress = {
        point,
        clientX: event.clientX,
        clientY: event.clientY,
        hit: hitTest(point),
      };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    const { hit, stack } = hitStack(point, event.altKey);
    const hitItem = itemFromHit(hit);
    // Dragging from empty space (or anywhere with Cmd/Ctrl) draws a selection box.
    if (!event.altKey && (!hit || event.metaKey || event.ctrlKey)) {
      rememberRoutePress(event, point);
      editor.marquee = {
        from: point,
        to: point,
        base: event.shiftKey ? selectionItems() : [],
      };
      if (!event.shiftKey && !routePress) editor.selection = null;
      canvas.setPointerCapture(event.pointerId);
      syncInspector({ selectionOnly: true });
      render();
      return;
    }
    // Shift-clicking a ring adds or removes its block.
    const toggled =
      hit?.kind === "blockBoundary"
        ? { type: "block", index: hit.blockIndex }
        : hitItem;
    if (event.shiftKey && toggled) {
      // Shift-click adds a block, point, apple, prop or spike, or takes it
      // back out; a member of a named group brings or takes its whole group.
      const items = selectionItems();
      const group = withWholeGroups([toggled]);
      if (items.some((item) => sameItem(item, toggled)))
        editor.selection = makeSelection(
          items.filter((item) => !group.some((member) => sameItem(member, item))),
        );
      else editor.selection = makeSelection([...items, ...group]);
      syncInspector({ selectionOnly: true });
      render();
      return;
    }
    // Several things share this spot and one of them is selected: keep it
    // (so a drag moves it), and a plain click picks the next one.
    const current = stack.findIndex((entry) => sameHit(entry, editor.selection));
    if (stack.length > 1 && current >= 0) {
      cycleNext = stack[(current + 1) % stack.length];
    } else if (!(hitItem && inGroup(hitItem))) {
      // Pressing something that's part of the selection drags all of it;
      // anything else selects what was hit, or the named group it is in.
      editor.selection = selectionForHit(hit);
      if (stack.length > 1 && sameHit(stack[0], hit))
        showStatus("info", `${stack.length} things here. Click again to select the next one.`);
    }
    if (editor.selection && editor.readOnly) {
      // Pressing selects, so the inspector shows it; dragging says why it
      // doesn't move.
      readOnlyPress = { clientX: event.clientX, clientY: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    } else if (editor.selection) {
      pressClient = { clientX: event.clientX, clientY: event.clientY };
      dragOrigin = startDragOrigin(point);
      dragging = true;
      // What is really being dragged: the selection, which may be the next
      // one down a stack, or the grabbed member of a group.
      const dragged = editor.selection.kind === "items" ? hit : editor.selection;
      const draggedItem = dragged?.kind === "blockEdge" ? { type: "block" } : itemFromHit(dragged);
      // Start, finish and curve handles can't be duplicated, so Alt leaves their drag alone.
      if (draggedItem && draggedItem.type !== "start" && draggedItem.type !== "finish")
        dragCopyable = {
          hit: dragged,
          point,
          original: editor.selection,
          copying: false,
        };
      canvas.setPointerCapture(event.pointerId);
    }
    syncInspector({ selectionOnly: true });
    render();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (pointers.has(event.pointerId))
      pointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
    if (pinch) {
      movePinch();
      return;
    }
    if (event.isPrimary === false || pinchEnded) return;
    checkRoutePress(event);
    editor.pointerClient = { clientX: event.clientX, clientY: event.clientY };
    updateOutlineHover(event);
    // No button held: the release was missed, so end the drag here.
    if (
      (dragging || panning || editor.marquee || altPress || readOnlyPress || draggingPreview()) &&
      event.buttons === 0
    ) {
      endPointer();
      return;
    }
    if (panning && pointerStart) {
      editor.cameraX =
        pointerStart.cameraX - (event.clientX - pointerStart.clientX) / editor.zoom;
      editor.cameraY =
        pointerStart.cameraY - (event.clientY - pointerStart.clientY) / editor.zoom;
      clampCamera();
      renderView();
      return;
    }
    if (draggingPreview()) {
      movePreviewDrag(pointerWorld(event));
      return;
    }
    // The frame is all a press does while editing the preview.
    if (editingPreview()) return;
    if (editor.measurement?.pointerId === event.pointerId) {
      editor.measurement.to = pointerWorld(event);
      if (event.buttons === 0) editor.measurement.pointerId = null;
      renderView();
      return;
    }
    if (PLACING_TOOLS.has(editor.tool) && !dragging) {
      editor.hoverPoint = pointerWorld(event);
      renderView();
    }
    if (editor.pendingShape) {
      const point = pointerWorld(event);
      const last = editor.pendingShape.raw.at(-1);
      // Sampled often enough to follow a curve, but not thousands of points.
      if (Math.hypot(point.x - last[0], point.y - last[1]) > 6 / editor.zoom)
        editor.pendingShape.raw.push([point.x, point.y]);
      editor.pendingShape.end = [point.x, point.y];
      editor.pendingShape.circle = event.metaKey || event.ctrlKey;
      editor.pendingShape.alt = event.altKey;
      editor.pendingShape.shift = event.shiftKey;
      updateShapePoints(editor.pendingShape);
      render();
      return;
    }
    if (editor.marquee) {
      editor.marquee.to = pointerWorld(event);
      renderView();
      return;
    }
    if (readOnlyPress) {
      if (
        Math.hypot(
          event.clientX - readOnlyPress.clientX,
          event.clientY - readOnlyPress.clientY,
        ) < 4
      )
        return;
      readOnlyPress = null;
      refuseEdit();
      return;
    }
    if (altPress) {
      // Wait for a real drag, so an Alt-click stays a click.
      if (
        Math.hypot(
          event.clientX - altPress.clientX,
          event.clientY - altPress.clientY,
        ) < 4
      )
        return;
      const press = altPress;
      altPress = null;
      if (refuseEdit()) return;
      // One undo step covers both the copy and the move.
      const before = snapshot();
      // What a plain drag from here would have moved, for when Alt is let go.
      const pressed = itemFromHit(press.hit);
      const original = pressed && inGroup(pressed) ? editor.selection : press.hit;
      const copy = duplicateTarget(press.hit);
      if (!copy) return;
      dragCopyable = { hit: press.hit, point: press.point, original, copying: true };
      rememberDragStart(before);
      editor.selection = copy;
      pushHistory(before);
      dragOrigin = startDragOrigin(press.point);
      dragging = true;
      lastDragPointer = { clientX: event.clientX, clientY: event.clientY };
      dragFree = event.metaKey || event.ctrlKey;
      dragSelectionTo(dragOrigin, lastDragPointer, event.shiftKey, dragFree);
      return;
    }
    if (scaling()) {
      if (!pastSlop(event)) return;
      scalePoint = pointerWorld(event);
      applyScale(event);
      return;
    }
    if (rotating()) {
      if (!pastSlop(event)) return;
      rotatePoint = pointerWorld(event);
      applyRotate(event);
      return;
    }
    if (editor.tool === "select" && !dragging && !panning) {
      const point = pointerWorld(event);
      const handle = scaleHandleAt(point);
      canvas.style.cursor = rotateHandleAt(point)
        ? "grab"
        : handle
          ? scaleCursor(handle)
          : "default";
    }
    if (!dragging || !editor.selection || !pastSlop(event)) return;
    // A click selects without ever serializing the trail for undo.
    if (!dragStart) {
      const before = snapshot();
      rememberDragStart(before);
      pushHistory(before);
    }
    lastDragPointer = { clientX: event.clientX, clientY: event.clientY };
    dragFree = event.metaKey || event.ctrlKey;
    // Alt went down or up while the window didn't have the key events (or
    // before the first move): catch up now.
    if (dragCopyable && Boolean(event.altKey) !== dragCopyable.copying) {
      setDragCopying(Boolean(event.altKey), event.shiftKey);
      return;
    }
    dragSelectionTo(dragOrigin, lastDragPointer, event.shiftKey, dragFree);
  });

  for (const type of ["keydown", "keyup"])
    window.addEventListener(type, (event) => {
      if (event.key !== "Alt" || event.repeat || !dragCopyable) return;
      event.preventDefault();
      setDragCopying(type === "keydown", event.shiftKey);
    });

  window.addEventListener("keydown", onShiftChange);

  window.addEventListener("keyup", onShiftChange);

  window.addEventListener("keydown", onShapeModifier);

  window.addEventListener("keyup", onShapeModifier);

  // On Windows a lone Alt press can move focus to the browser's menu bar;
  // keep it on the canvas.
  for (const type of ["keydown", "keyup"])
    window.addEventListener(type, (event) => {
      if (event.key === "Alt" && document.activeElement === canvas)
        event.preventDefault();
    });

  canvas.addEventListener("dblclick", (event) => {
    if (editor.tool !== "select") return;
    const point = pointerWorld(event);
    const hit = hitTest(point, { preferEdges: true });
    // A double-click on a group goes into it, selecting the part clicked.
    if (hit && groupOf(hit) && !insideGroup(groupOf(hit))) {
      enterGroup(hit);
      syncInspector({ selectionOnly: true });
      render();
      return;
    }
    // A double-click on an edge adds a point to it, keeping the edge's shape.
    if (hit?.kind === "blockEdge") {
      if (refuseEdit()) return;
      editTrail(() => insertBlockNode(hit.boundaryIndex, hit.index, hit.t, hit.blockIndex));
    }
  });

  /**
   * A pointer lifted or lost. Lifting one of two pinching fingers ends the
   * pinch; the other finger does nothing more until it lifts too.
   * @returns whether the primary pointer's press is over
   */
  function releasePointer(event) {
    pointers.delete(event.pointerId);
    if (pinch) {
      pinch = null;
      pinchEnded = pointers.size > 0;
      return false;
    }
    if (pinchEnded) {
      pinchEnded = pointers.size > 0;
      return false;
    }
    return event.isPrimary !== false;
  }

  canvas.addEventListener("pointerup", (event) => {
    if (!releasePointer(event)) return;
    checkRoutePress(event);
    if (routePress && editor.lastRide?.visible) {
      const { index } = routePress;
      resetPointerState();
      seekRoute(index);
      return;
    }
    if (editor.measurement?.pointerId === event.pointerId) {
      editor.measurement.to = pointerWorld(event);
      editor.measurement.pointerId = null;
      renderView();
      return;
    }
    endPointer();
    // What a press would grab may have changed with the selection.
    updateOutlineHover(event);
  });

  // A cancelled gesture discards a half-drawn shape instead of applying it.
  canvas.addEventListener("pointercancel", (event) => {
    if (!releasePointer(event)) return;
    if (editor.measurement?.pointerId === event.pointerId) {
      editor.measurement = null;
      renderView();
      return;
    }
    if (!cancelPendingShape()) endPointer();
  });

  canvas.addEventListener("pointerleave", () => {
    editor.pointerClient = null;
    if (!editor.hoverPoint && !editor.hoverOutline) return;
    editor.hoverPoint = null;
    editor.hoverOutline = null;
    renderView();
  });

  // A key can change what a press would grab: a modifier, or Escape or
  // undo changing the selection under a pointer that hasn't moved.
  for (const type of ["keydown", "keyup"])
    window.addEventListener(type, (event) => updateOutlineHover(event));
}
