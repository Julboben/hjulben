// @ts-check
// Selection movement and snapping. Input owns the pointer and undo gesture.
import { isCurvedEdge } from "../terrain-geometry.js";
import { blocks, boundaryAt, selectedBlocks } from "./blocks.js";
import { selectedPosition, syncInspector, updateSelectedPosition } from "./inspector.js";
import { snapLines, snapMove, snappingOn } from "./magnet.js";
import { render, startY } from "./render.js";
import { blockNodes, itemPosition } from "./selection.js";
import { lockDirection, snapToAngleAndGrid } from "./snap.js";
import { editor, snapGridSpacing } from "./state.js";
import { pointerWorld } from "./view.js";

/**
 * The points a Shift-drag measures its angle from: the neighbours of a dragged
 * point along its ring, or the point a curve handle belongs to.
 */
function snapAnchors() {
  if (editor.selection?.kind !== "blockPoint" && editor.selection?.kind !== "blockHandle")
    return null;
  const boundary = boundaryAt(editor.selection);
  const node = boundary?.nodes[editor.selection.index];
  if (!boundary || !node) return null;
  if (editor.selection.kind === "blockHandle") return [node];
  const count = boundary.nodes.length;
  return [
    boundary.nodes[(editor.selection.index + count - 1) % count],
    boundary.nodes[(editor.selection.index + 1) % count],
  ].filter((other) => other !== node);
}

/**
 * Where a Shift-drag's direction guide starts: the point of the moving
 * selection nearest where it was grabbed, so the guide runs from the corner
 * you hold. A curved edge bends instead of moving its points, so it starts at
 * the grabbed spot itself.
 */
function snapReference(pointer, position) {
  const selection = editor.selection;
  let candidates = [];
  if (selection?.kind === "block")
    candidates = selectedBlocks().flatMap((index) =>
      blocks()[index] ? blockNodes(blocks()[index]) : [],
    );
  else if (selection?.kind === "blockBoundary")
    candidates = boundaryAt(selection)?.nodes || [];
  else if (selection?.kind === "blockEdge") {
    const boundary = boundaryAt(selection);
    const node = boundary?.nodes[selection.index];
    const next = boundary?.nodes[(selection.index + 1) % boundary.nodes.length];
    if (node && next && !isCurvedEdge(node, next)) candidates = [node, next];
  } else if (selection?.kind === "items")
    candidates = selection.items.flatMap((item) => {
      if (item.type === "block")
        return blocks()[item.index] ? blockNodes(blocks()[item.index]) : [];
      const at = itemPosition(item);
      return at ? [{ x: at[0], y: at[1] }] : [];
    });
  let best = position ? { x: position[0], y: position[1] } : null;
  let nearest = Infinity;
  for (const { x, y } of candidates) {
    const distance = Math.hypot(x - pointer.x, y - pointer.y);
    if (distance < nearest) {
      nearest = distance;
      best = { x, y };
    }
  }
  return best;
}

export function startDragOrigin(pointer) {
  const position = selectedPosition();
  return { pointer, position, reference: snapReference(pointer, position) };
}

/**
 * Move the dragged selection to where the pointer is. It snaps to other things
 * and to the grid as it comes close, unless snapping is off or Cmd/Ctrl is
 * held. Shift locks a point or curve handle to 15° steps from a neighbour and
 * to the grid, and anything else to moving across, up and down, or at 45°.
 */
export function dragSelectionTo(dragOrigin, pointer, shift, dragFree) {
  // The selection moves by as much as the pointer has, so grabbing a block
  // away from its centre does not make it jump.
  const point = pointerWorld(pointer);
  const origin = dragOrigin?.position;
  let x = point.x,
    y = point.y;
  editor.snapGuide = null;
  editor.snapLines = [];
  const anchors = shift ? snapAnchors() : null;
  if (anchors) {
    const snapped = snapToAngleAndGrid(
      { x: origin[0] + point.x - dragOrigin.pointer.x, y: origin[1] + point.y - dragOrigin.pointer.y },
      anchors,
      // With the grid hidden, the angle steps still hold, on whole units.
      snapGridSpacing() || 1,
    );
    x = snapped.x;
    y = snapped.y;
    if (snapped.anchor)
      editor.snapGuide = {
        from: snapped.anchor,
        to: { x, y },
        angle: snapped.angle,
        length: snapped.length,
      };
  } else if (origin) {
    let dx = point.x - dragOrigin.pointer.x,
      dy = point.y - dragOrigin.pointer.y;
    const locked = shift && Math.hypot(dx, dy) > 1e-6 ? lockDirection(dx, dy) : null;
    if (locked) ({ dx, dy } = locked);
    // Along a diagonal the move snaps across, and goes up or down as far.
    const diagonal = Boolean(locked?.dx && locked?.dy);
    if (snappingOn() && !dragFree) {
      dragOrigin.lines ??= snapLines();
      const axes = locked ? { x: locked.dx !== 0, y: locked.dx === 0 } : { x: true, y: true };
      const snapped = snapMove(dragOrigin.lines, dx, dy, axes);
      dy = diagonal ? Math.sign(dy) * Math.abs(snapped.dx) : snapped.dy;
      dx = snapped.dx;
      editor.snapLines = diagonal ? [] : snapped.guides;
    }
    const reference = dragOrigin.reference;
    if (locked && reference)
      editor.snapGuide = {
        from: reference,
        to: { x: reference.x + dx, y: reference.y + dy },
        angle: locked.angle,
        length: Math.hypot(dx, dy),
      };
    x = origin[0] + dx;
    y = origin[1] + dy;
  }
  // A start dragged close to the ground lands on it, unless Shift holds it level.
  if (editor.selection?.kind === "start" && !shift) y = startY(x, y);
  updateSelectedPosition(x, y);
  syncInspector({ live: true });
  render();
}
