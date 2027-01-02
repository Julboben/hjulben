// The selection and trail panels on the right.
import { TEXT_PROPS, canRotate } from "../prop-rules.js";
import {
  cubicPoint,
  edgeCurve,
  isCurvedEdge,
  moveBlock,
  scaleBlock,
  setBoundaryEdge,
  setNodeMode,
} from "../terrain-geometry.js";
import {
  SPIKE_RADIUS,
  normalizeRotation,
  validateTrail,
} from "../trail-schema.js";
import { bindTrailSlider, syncTrailFields } from "./trail-fields.js";
import { terrainGeometry } from "../terrain.js";
import { isLava, waterBodies } from "../water.js";
import {
  blocks,
  boundariesOf,
  boundaryAt,
  fillCavesWithBackWalls,
  insertBlockNode,
  isBackWall,
  mergeSelectedBlocks,
  realignSmooth,
  replaceBlock,
  replaceBoundary,
  selectedBlocks,
  selectedCaves,
} from "./blocks.js";
import { $, canvas } from "./dom.js";
import { canRotateSelection, rotateSelected } from "./rotate.js";
import {
  canGroupSelection,
  canRemoveFromGroup,
  canUngroupSelection,
  groupOf,
  groupSelection,
  insideGroup,
  renameSelectedGroup,
  selectedGroup,
  removeFromGroup,
  ungroupSelection,
} from "./groups.js";
import { arrangeItems, canMirrorSelection, canOrderSelection, layoutUnits, mirrorSelection, orderSelection } from "./arrange.js";
import { editTrail, pushHistory, updateHistoryButtons } from "./history.js";
import { scheduleAutosave } from "./autosave.js";
import { updateVersionChip } from "./drafts.js";
import { updateValidationBadge } from "./menu.js";
import { setItemsHidden, setItemsLocked } from "./locks.js";
import { objectName, renderObjects } from "./objects.js";
import { refuseEdit, showStatus } from "./status.js";
import {
  finishY,
  groundY,
  objectY,
  render,
  syncTerrain,
} from "./render.js";
import {
  deleteSelection,
  groupTitle,
  itemsCentre,
  moveItems,
  releaseLocked,
  revealItem,
  selectedOf,
  selectionBox,
  setSelectedPropType,
  faceProps,
  faceStart,
  flippableProps,
  selectionItems,
} from "./selection.js";
import { editor, waters } from "./state.js";
import { rememberToolSetting } from "./tools.js";
import { addFireball, canAddFireball, fireballHint, moveWaterTo, removeFireball, setFireball, setWaterKind, setWaterRise, setWaterSpill, toggleWaterRise, toggleWaterSpill, waterDepthHint, waterEndHint, waterFlowHint, waterHandle, waterRiseHint, waterSize } from "./water.js";
import { NISSE_GROUND_LIFT } from "../nisse.js";
import { stopEditingPreview } from "./preview.js";
import { setMinimapIssues } from "./minimap.js";

export function selectedPosition() {
  if (!editor.selection) return null;
  // Whole blocks are placed by the top-left of their box, the corner their
  // Width and Height grow from, so typed values line blocks up.
  const corner = blocksCorner();
  if (corner) return corner;
  if (editor.selection.kind === "items") return itemsCentre(editor.selection.items);
  if (
    editor.selection.kind === "blockPoint" ||
    editor.selection.kind === "blockHandle" ||
    editor.selection.kind === "blockEdge"
  ) {
    const boundary = boundaryAt(editor.selection);
    if (!boundary) return null;
    const node = boundary.nodes[editor.selection.index];
    if (editor.selection.kind === "blockHandle") {
      const handle = node[editor.selection.side];
      return handle ? [handle[0], handle[1]] : [node.x, node.y];
    }
    if (editor.selection.kind === "blockEdge") {
      const next =
        boundary.nodes[(editor.selection.index + 1) % boundary.nodes.length];
      const [p0, c1, c2, p1] = edgeCurve(node, next);
      return cubicPoint(p0, c1, c2, p1, editor.selection.t);
    }
    return [node.x, node.y];
  }
  if (editor.selection.kind === "block" || editor.selection.kind === "blockBoundary") {
    const chosen = selectedBlocks()
      .map((index) => blocks()[index])
      .filter(Boolean);
    if (!chosen.length) return null;
    // A lone outline or cave is placed by the centre of its points.
    const nodes =
      editor.selection.kind === "blockBoundary"
        ? boundariesOf(chosen[0])[editor.selection.boundaryIndex]?.nodes || []
        : chosen.flatMap((block) =>
            boundariesOf(block).flatMap((boundary) => boundary.nodes),
          );
    if (!nodes.length) return null;
    return [
      nodes.reduce((sum, node) => sum + node.x, 0) / nodes.length,
      nodes.reduce((sum, node) => sum + node.y, 0) / nodes.length,
    ];
  }
  if (editor.selection.kind === "apple") {
    const apple = editor.trail.apples[editor.selection.index];
    return [apple.x, objectY(apple, 60)];
  }
  if (editor.selection.kind === "prop") {
    const prop = editor.trail.props[editor.selection.index];
    return [prop.x, objectY(prop)];
  }
  if (editor.selection.kind === "nisse")
    return editor.trail.nisse ? [editor.trail.nisse.x, objectY(editor.trail.nisse, NISSE_GROUND_LIFT)] : null;
  if (editor.selection.kind === "spike") {
    const spike = editor.trail.spikes[editor.selection.index];
    return [spike.x, spike.y];
  }
  if (editor.selection.kind === "water") {
    const body = waters()[editor.selection.index];
    return body ? waterHandle(body) : null;
  }
  if (editor.selection.kind === "start")
    return [
      editor.trail.start.x,
      Number.isFinite(editor.trail.start.y)
        ? editor.trail.start.y
        : groundY(editor.trail.start.x) - 12,
    ];
  if (editor.selection.kind === "finish") return [editor.trail.finish.x, finishY()];
  return null;
}

const BLOCK_KINDS = [
  "block",
  "blockPoint",
  "blockHandle",
  "blockEdge",
  "blockBoundary",
];

/**
 * A block selection's title, numbered as validation numbers blocks and their
 * points, so a warning and the selection it is about read alike.
 */
function blockTitle({ kind, blockIndex, boundaryIndex, index }) {
  const block = blocks()[blockIndex];
  if (!block) return "";
  const name = `BLOCK ${blockIndex + 1}`;
  if (kind === "block")
    return `${name} · ${isBackWall(block) ? "BACK WALL" : block.material.toUpperCase()}`;
  // Point and edge numbers count round the ring they belong to, a cave's own.
  const ring = boundaryIndex > 0 ? `CAVE ${boundaryIndex} · ${name}` : name;
  if (kind === "blockBoundary") return boundaryIndex > 0 ? ring : `OUTLINE · ${name}`;
  if (kind === "blockEdge") {
    const count = boundaryAt({ blockIndex, boundaryIndex })?.nodes.length || 1;
    return `EDGE ${index + 1}–${((index + 1) % count) + 1} · ${ring}`;
  }
  return `${kind === "blockHandle" ? "CURVE HANDLE" : "POINT"} ${index + 1} · ${ring}`;
}

/** What the delete button removes, in its own words. */
function deleteLabel(selection) {
  const kind = selection?.kind;
  if (kind === "blockPoint") return "DELETE POINT";
  if (kind === "blockHandle") return "STRAIGHTEN THIS SIDE";
  if (kind === "blockBoundary") return selection.boundaryIndex > 0 ? "FILL IN CAVE" : "DELETE BLOCK";
  if (kind === "block") return "DELETE BLOCK";
  // A lone thing is named, as its title is: DELETE RABBIT.
  const name = kind === "items" ? null : objectName(kind, selection?.index);
  return name ? `DELETE ${name.toUpperCase()}` : "DELETE SELECTION";
}

/** A point, edge or handle shares its block's flags and validation issues. */
function selectionTargets() {
  const targets = selectionItems().map((item) =>
    item.type === "point" ? { type: "block", index: item.blockIndex } : item,
  );
  if (Number.isInteger(editor.selection?.blockIndex))
    targets.push({ type: "block", index: editor.selection.blockIndex });
  return targets;
}

const lockTargets = () => selectionTargets().filter((item) => item.type !== "start" && item.type !== "finish");

/**
 * Lock or hide everything selected that can be. Either lets go of what it
 * takes, as locking or hiding a row in Objects does.
 */
function flagSelection(setFlag, message) {
  const targets = lockTargets();
  if (!targets.length) return;
  pushHistory();
  setFlag(targets, true);
  showStatus("info", message);
  syncInspector({ selectionOnly: true });
  render();
}

export const lockSelection = () =>
  flagSelection(setItemsLocked, "Locked the selection. Unlock it in OBJECTS.");
const hideSelection = () =>
  flagSelection(setItemsHidden, "Hid the selection. Show it again in OBJECTS.");

/** The selected blocks when only whole blocks are selected, which can be resized. */
function resizableBlocks() {
  const kind = editor.selection?.kind;
  const whole =
    kind === "block" ||
    (kind === "items" && editor.selection.items.every((item) => item.type === "block"));
  return whole ? selectedBlocks().filter((index) => blocks()[index]) : [];
}

/** The top-left of the box around a selection of whole blocks, or null. */
function blocksCorner() {
  const box = resizableBlocks().length ? selectionBox() : null;
  return box && [box.left, box.top];
}

// The smallest width or height typed in, as the scale handles allow.
const MIN_BLOCK_SIZE = 8;

/**
 * Stretch the selected blocks so their outline's box is `size` wide or high,
 * keeping its left or top edge where it is, as one undo step.
 */
function resizeBlocks(axis, size) {
  const chosen = resizableBlocks();
  const box = selectionBox();
  if (!chosen.length || !box) return;
  const from = axis === 0 ? box.right - box.left : box.bottom - box.top;
  if (from < 1e-6) return;
  const factor = Math.max(MIN_BLOCK_SIZE, size) / from;
  if (Math.abs(factor - 1) < 1e-9) return;
  pushHistory();
  for (const index of chosen)
    replaceBlock(
      index,
      scaleBlock(blocks()[index], box.left, box.top, axis === 0 ? factor : 1, axis === 1 ? factor : 1),
    );
}

/**
 * Bring the side panel up to date with the trail. `live` is for a drag in
 * progress: everything that follows from the trail as a whole (the version
 * chip, validation, the Objects list and autosave) waits until the drag is
 * released, so a drag counts as one edit and doesn't stutter on a big trail.
 * Selection and visibility changes reuse the last validation results.
 */
export function syncInspector({ live = false, selectionOnly = false } = {}) {
  releaseLocked();
  syncTerrain();
  // With nothing selected the panel holds the trail's own settings, as Figma
  // shows the page's. The preview frame belongs to them, so selecting ends it.
  if (editor.selection) stopEditingPreview();
  $("trail-settings").hidden = Boolean(editor.selection);
  $("inspector-kind").textContent = editor.selection ? "INSPECTOR" : "TRAIL";
  if (!editor.selection) syncTrailFields();
  const position = selectedPosition();
  const group = selectedGroup();
  syncGroupFields(group);
  $("selection-fields").hidden = !editor.selection;
  $("selection-title").textContent = !editor.selection
    ? (editor.trail.name || "Untitled").toUpperCase()
    : group && !insideGroup(group)
      ? `${group.toUpperCase()} · GROUP`
      : editor.selection.kind === "items"
        ? groupTitle(editor.selection.items)
        : BLOCK_KINDS.includes(editor.selection.kind)
          ? blockTitle(editor.selection)
          : (objectName(editor.selection.kind, editor.selection.index) || editor.selection.kind).toUpperCase();
  $("lock-selection").hidden = $("hide-selection").hidden = !lockTargets().length;
  if (position) {
    $("selection-x").value = Math.round(position[0]);
    $("selection-y").value = Math.round(position[1]);
  }
  // How big the selection is, or how far apart a group's things stand. Water
  // on its own has its own Width and Depth fields.
  const box = editor.selection?.kind === "water" ? null : selectionBox();
  const size = box && [box.right - box.left, box.bottom - box.top].map(Math.round);
  // Whole blocks can be given a size; anything else just shows its own.
  const resizable = Boolean(size) && resizableBlocks().length > 0;
  $("selection-size-row").hidden = resizable || !size || !(size[0] || size[1]);
  if (size) $("selection-size").textContent = `${size[0]} × ${size[1]}`;
  for (const [axis, id] of [[0, "selection-width"], [1, "selection-height"]]) {
    $(`${id}-row`).hidden = !resizable;
    if (resizable && document.activeElement !== $(id)) $(id).value = size[axis];
  }
  // A group with blocks in it can change their material together.
  const isBlock =
    BLOCK_KINDS.includes(editor.selection?.kind) || selectedBlocks().length > 0;
  // The finish can be moved in y, so its Y row is shown. Every other object
  // with a fixed height is left as it was.
  $("selection-y-row").hidden = !editor.selection;
  // An apple, prop or finish with a height of its own can be put back on the ground.
  const lifted = groundable();
  $("selection-on-ground").hidden = !lifted || !Number.isFinite(lifted.y);
  $("selection-material-row").hidden = !isBlock;
  $("selection-block-layer-row").hidden = !isBlock;
  $("fill-back-walls").hidden = !selectedCaves().length;
  $("merge-blocks").hidden = selectedBlocks().length < 2;
  // A point has its own kind, and an edge its own shape: an edge has two
  // points, so it doesn't show either one's kind.
  $("selection-node-row").hidden = editor.selection?.kind !== "blockPoint";
  $("selection-edge-row").hidden = editor.selection?.kind !== "blockEdge";
  $("split-edge").hidden = editor.selection?.kind !== "blockEdge";
  // A group's props and spikes share their type, layer, flip, radius and spin
  // fields. Where they differ the field shows Mixed, and a new value sets them all.
  const props = selectedOf("prop").map((index) => editor.trail.props[index]);
  const flippable = flippableProps();
  $("selection-prop-type-row").hidden = !props.length;
  $("selection-layer-row").hidden = !props.length;
  if (props.length) {
    $("selection-prop-type").value = shared(props.map((prop) => prop.type));
    $("selection-layer").value = shared(props.map(propLayer));
  }
  $("selection-prop-text-row").hidden =
    editor.selection?.kind !== "prop" || !TEXT_PROPS.has(editor.trail.props[editor.selection.index]?.type);
  const selectedProp = editor.selection?.kind === "prop" ? editor.trail.props[editor.selection.index] : null;
  $("selection-rotation-row").hidden = !selectedProp || !canRotate(selectedProp.type);
  if (selectedProp && document.activeElement !== $("selection-rotation"))
    $("selection-rotation").value = selectedProp.rotation || 0;
  // Arrange shows the buttons that apply. A lone prop has its own Rotation
  // field; blocks and groups turn by a quarter.
  $("arrange-rotate").hidden = Boolean(selectedProp) || !canRotateSelection();
  $("arrange-mirror").hidden = !canMirrorSelection();
  // The start, and props that face a way, face left or right, lit for the
  // way they all face. With blocks, flipping turns props round instead.
  const start = editor.selection?.kind === "start";
  $("arrange-facing").hidden = !start && (!flippable.length || canMirrorSelection());
  for (const [id, left] of [["face-left", true], ["face-right", false]]) {
    const on = start
      ? editor.trail.start.facing < 0 === left
      : flippable.length > 0 && flippable.every((prop) => Boolean(prop.flip) === left);
    $(id).classList.toggle("active", on);
    $(id).setAttribute("aria-pressed", String(on));
  }
  $("arrange-order").hidden = !canOrderSelection();
  $("selection-arrange-row").hidden = ["rotate", "mirror", "facing", "order"].every((group) => $(`arrange-${group}`).hidden);
  const units = layoutUnits().length;
  $("selection-align-row").hidden = units < 2;
  $("selection-space-row").hidden = units < 3;
  const spikes = selectedOf("spike").map((index) => editor.trail.spikes[index]);
  for (const key of ["radius", "spin"]) {
    $(`selection-${key}-row`).hidden = !spikes.length;
    if (!spikes.length) continue;
    const value = shared(spikes.map((spike) => spike[key]));
    $(`selection-${key}`).value = value;
    $(`selection-${key}`).placeholder = value === "" ? "Mixed" : "";
  }
  const selectedWater =
    editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
  $("selection-water-width-row").hidden = !selectedWater;
  $("selection-water-depth-row").hidden = !selectedWater;
  $("selection-water-kind-row").hidden = !selectedWater;
  $("selection-water-rising").hidden = !selectedWater;
  $("selection-water-falls").hidden = !selectedWater;
  $("selection-water-fireballs").hidden = !selectedWater || !isLava(selectedWater);
  $("selection-water-hint").hidden = !selectedWater;
  $("selection-nisse-hint").hidden = editor.selection?.kind !== "nisse";
  if (selectedWater) {
    $("selection-water-width").value = Math.round(selectedWater.width);
    $("selection-water-depth").value = Math.round(selectedWater.depth);
    $("selection-water-kind").value = selectedWater.kind ?? "water";
    const { rise } = selectedWater;
    $("selection-water-rises").checked = Boolean(rise);
    $("selection-water-rise").hidden = !rise;
    for (const key of ["height", "speed", "delay"]) $(`selection-water-rise-${key}`).value = rise ? String(rise[key]) : "";
    $("selection-water-rise-hint").textContent = waterRiseHint(selectedWater);
    syncFireballs(selectedWater);
    $("selection-water-pour-front").checked = Boolean(selectedWater.spill);
    $("selection-water-spill").hidden = !selectedWater.spill;
    $("selection-water-spill-width").value = selectedWater.spill ? Math.round(selectedWater.spill.width) : "";
    $("selection-water-spill-position").value = String(selectedWater.spill?.position ?? 50);
    showSpillPosition();
    $("selection-water-hint").textContent = waterDepthHint(selectedWater);
    const bodies = waterBodies(editor.trail), compiled = terrainGeometry(editor.trail);
    const own = bodies[editor.selection.index];
    $("selection-water-pour-left").checked = Boolean(own.pourLeft);
    $("selection-water-pour-right").checked = Boolean(own.pourRight);
    for (const [id, side] of [["left", -1], ["right", 1]]) {
      const hint = $(`selection-water-${id}-hint`);
      hint.textContent = waterEndHint(compiled, bodies, own, side);
      hint.hidden = !hint.textContent;
    }
    // Only water that pours somewhere has anywhere to flow on from.
    $("selection-water-flow").hidden = !own.pourLeft && !own.pourRight && !own.spill;
    $("selection-water-flows-on").checked = Boolean(own.flowsOn);
    const flowHint = $("selection-water-flow-hint");
    flowHint.textContent = waterFlowHint(compiled, bodies, own);
    flowHint.hidden = !flowHint.textContent;
  }
  // Delete on an edge removes the point it starts from, which the button
  // couldn't say plainly, so an edge offers Split Edge instead; the key still works.
  $("delete-selection").hidden =
    !editor.selection || ["start", "finish", "blockEdge"].includes(editor.selection.kind);
  $("delete-selection").textContent = deleteLabel(editor.selection);
  if (isBlock) {
    const first = blocks()[selectedBlocks()[0]];
    $("selection-material").value = first?.material || "grass";
    $("selection-block-layer").value = isBackWall(first) ? "back" : "terrain";
    const boundary = boundaryAt(editor.selection);
    const node = boundary?.nodes[editor.selection.index];
    if (node && editor.selection.kind !== "blockHandle") {
      $("selection-edge").value = isCurvedEdge(
        node,
        boundary.nodes[(editor.selection.index + 1) % boundary.nodes.length],
      )
        ? "curve"
        : "straight";
      $("selection-node").value = node.mode;
    }
  }
  if (editor.selection?.kind === "prop") {
    $("selection-prop-text").value = editor.trail.props[editor.selection.index].text || "";
  }
  if (live) deferDetails();
  else if (selectionOnly && !waiting) {
    renderObjects();
    syncSelectionIssues(validationMessages);
  } else syncDetails();
  updateHistoryButtons();
}

let waiting = false;
let validationMessages = [];

/** The name of a group selected whole, or a hint for a member of one selected alone. */
function syncGroupFields(group) {
  const named = group && !insideGroup(group) ? group : null;
  $("selection-group-row").hidden = !named;
  if (named && document.activeElement !== $("selection-group")) $("selection-group").value = named;
  const member = !named && editor.selection ? groupOf(editor.selection) || selectionItems().map(groupOf).find(Boolean) : null;
  $("selection-group-hint").hidden = !member;
  if (member) $("selection-group-hint").textContent = `Part of ${member}. Esc selects the whole group; ⌘⇧G takes this out of it.`;
  $("group-selection").hidden = !canGroupSelection();
  $("ungroup-selection").hidden = !canUngroupSelection();
  $("remove-from-group").hidden = !canRemoveFromGroup();
}

const propLayer = (prop) => (prop.layer === "front" ? "front" : "back");

/** The value every one of `values` has, or "" when they differ. */
const shared = (values) => (new Set(values).size === 1 ? values[0] : "");

function syncDetails() {
  waiting = false;
  const json = JSON.stringify(editor.trail, null, 2);
  // Filling the box is slow on a large trail (a 5 MB one takes over 0.1 s,
  // hidden or not), so it is only kept up to date while its dialog is open.
  if (/** @type {HTMLDialogElement} */ ($("data-dialog")).open) $("trail-json").value = json;
  updateVersionChip(json);
  renderObjects();
  scheduleAutosave(json);
  const messages = validateTrail(editor.trail);
  validationMessages = messages;
  $("validation-list").replaceChildren(
    ...messages.map((message) => {
      const item = document.createElement("li");
      item.className = message.type;
      if (!message.target) {
        item.textContent = message.text;
        return item;
      }
      // A message about one item takes the author to it.
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = message.text;
      button.title = "Select it and show it on the canvas";
      button.addEventListener("click", () => {
        $("more-menu").hidePopover();
        revealItem(message.target);
      });
      item.append(button);
      return item;
    }),
  );
  updateValidationBadge(messages);
  setMinimapIssues(messages);
  syncSelectionIssues(messages);
}

/** The errors and warnings about the selected items, shown above their fields. */
function syncSelectionIssues(messages) {
  const targets = new Set(selectionTargets().map((item) => `${item.type}:${item.index}`));
  const issues = messages.filter(
    ({ target }) => target && targets.has(`${target.type}:${target.index}`),
  );
  $("selection-issues").hidden = !issues.length;
  $("selection-issues").replaceChildren(
    ...issues.map((message) => {
      const item = document.createElement("li");
      item.className = message.type;
      item.textContent = message.text;
      return item;
    }),
  );
}

/** Fill the import and export box with the trail, as its dialog opens. */
export function fillTrailJson() {
  flushInspector();
  $("trail-json").value = JSON.stringify(editor.trail, null, 2);
}

/** Live inputs mutate the trail before their change event, invalidating cached JSON. */
export function deferDetails() {
  waiting = true;
}

/** Finish any JSON and validation a live edit left waiting. */
export function flushInspector() {
  if (waiting) syncDetails();
}

/** Is a live edit holding back the JSON and validation? */
export const detailsWaiting = () => waiting;

export function updateSelectedPosition(x, y) {
  if (!editor.selection) return;
  const kind = editor.selection.kind;
  if (kind === "items") {
    const corner = blocksCorner();
    const centre = corner && itemsCentre(editor.selection.items);
    if (centre) moveItems(centre[0] + x - corner[0], centre[1] + y - corner[1]);
    else moveItems(x, y);
    return;
  }
  if (kind === "blockPoint" || kind === "blockHandle") {
    const boundary = boundaryAt(editor.selection);
    if (!boundary) return;
    const node = boundary.nodes[editor.selection.index];
    if (!node) return;
    if (kind === "blockHandle") {
      node[editor.selection.side] = [x, y];
      if (node.mode === "smooth") realignSmooth(boundary, editor.selection.index, editor.selection.side);
    } else {
      const dx = x - node.x,
        dy = y - node.y;
      node.x = x;
      node.y = y;
      // Handles are absolute points, so they have to travel with their point
      // or the curve changes shape as the point is dragged.
      if (node.in) node.in = [node.in[0] + dx, node.in[1] + dy];
      if (node.out) node.out = [node.out[0] + dx, node.out[1] + dy];
    }
  } else if (kind === "blockEdge") {
    // Dragging an edge stretches it: the handles follow so the curve keeps its
    // shape rather than collapsing into its chord.
    const boundary = boundaryAt(editor.selection);
    if (!boundary) return;
    const node = boundary.nodes[editor.selection.index];
    const next = boundary.nodes[(editor.selection.index + 1) % boundary.nodes.length];
    const before = selectedPosition();
    const dx = x - before[0],
      dy = y - before[1];
    if (isCurvedEdge(node, next)) {
      node.out = [node.out[0] + dx, node.out[1] + dy];
      next.in = [next.in[0] + dx, next.in[1] + dy];
    } else {
      // A straight edge moves as a whole, carrying any handles of its ends.
      for (const end of [node, next]) {
        end.x += dx;
        end.y += dy;
        if (end.in) end.in = [end.in[0] + dx, end.in[1] + dy];
        if (end.out) end.out = [end.out[0] + dx, end.out[1] + dy];
      }
    }
  } else if (kind === "block") {
    const current = selectedPosition();
    if (!current) return;
    for (const index of selectedBlocks()) {
      if (blocks()[index])
        replaceBlock(
          index,
          moveBlock(blocks()[index], x - current[0], y - current[1]),
        );
    }
  } else if (kind === "blockBoundary") {
    // Dragging a whole ring moves just that ring. For a cave, its old place
    // fills in and its new place opens up; for an outer boundary, the solid
    // moves while its caves stay where they are.
    const current = selectedPosition();
    const boundary = boundaryAt(editor.selection);
    if (!current || !boundary) return;
    const dx = x - current[0],
      dy = y - current[1];
    replaceBoundary(editor.selection.blockIndex, editor.selection.boundaryIndex, {
      ...boundary,
      nodes: boundary.nodes.map((node) => ({
        ...node,
        x: node.x + dx,
        y: node.y + dy,
        in: node.in ? [node.in[0] + dx, node.in[1] + dy] : null,
        out: node.out ? [node.out[0] + dx, node.out[1] + dy] : null,
      })),
    });
  } else if (kind === "apple") {
    editor.trail.apples[editor.selection.index].x = x;
    editor.trail.apples[editor.selection.index].y = y;
  } else if (kind === "nisse") {
    if (editor.trail.nisse) Object.assign(editor.trail.nisse, { x, y });
  } else if (kind === "prop") {
    editor.trail.props[editor.selection.index].x = x;
    editor.trail.props[editor.selection.index].y = y;
  } else if (kind === "spike") {
    editor.trail.spikes[editor.selection.index].x = x;
    editor.trail.spikes[editor.selection.index].y = y;
  } else if (kind === "water") {
    const body = waters()[editor.selection.index];
    if (body) moveWaterTo(body, x, y);
  } else if (kind === "start") {
    editor.trail.start.x = x;
    editor.trail.start.y = y;
  } else if (kind === "finish") {
    // The finish is a point: it can be moved in y as well as x, so a flag can
    // stand on a floating block or hang above a cave instead of being pinned to the
    // surface. Dragging it sets an explicit height; the inspector's "On the
    // ground" button (putOnGround) sends it back to the surface below.
    editor.trail.finish.x = x;
    editor.trail.finish.y = y;
  }
}

/** The selected object whose height can be a number or "on the ground", if any. */
function groundable() {
  const kind = editor.selection?.kind;
  if (kind === "apple") return editor.trail.apples[editor.selection.index];
  if (kind === "prop") return editor.trail.props[editor.selection.index];
  if (kind === "nisse") return editor.trail.nisse;
  if (kind === "finish") return editor.trail.finish;
  return null;
}

/**
 * Forget the selected object's height, so it stands on whatever surface is
 * under it again, and follows the ground when the terrain changes.
 */
function putOnGround() {
  const object = groundable();
  if (!object || !Number.isFinite(object.y)) return;
  if (refuseEdit()) return;
  editTrail(() => {
    object.y = null;
  });
}

/** Say where along the pool something is, as its slider stands. */
function showPositionAlong(id) {
  const position = Math.round(Number($(id).value));
  $(`${id}-value`).textContent = { 0: "Left", 50: "Middle", 100: "Right" }[position] ?? `${position}%`;
}
const showSpillPosition = () => showPositionAlong("selection-water-spill-position");
const showFireballPosition = () => showPositionAlong("selection-water-fireball-position");

// Which of the selected lava's fireballs the inspector shows.
let fireballShown = 0;

function syncFireballs({ fireballs = [] }) {
  fireballShown = Math.max(0, Math.min(fireballShown, fireballs.length - 1));
  const shown = fireballs[fireballShown];
  $("selection-water-fireball-settings").hidden = !shown;
  $("selection-water-fireball-add").disabled = !canAddFireball({ fireballs });
  $("selection-water-fireball-remove").disabled = !shown;
  if (!shown) return;
  const select = $("selection-water-fireball");
  select.replaceChildren(...fireballs.map((_, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = `${index + 1} of ${fireballs.length}`;
    return option;
  }));
  select.value = String(fireballShown);
  for (const key of ["position", "height", "every", "delay"]) $(`selection-water-fireball-${key}`).value = String(shown[key]);
  showFireballPosition();
  $("selection-water-fireball-hint").textContent = fireballHint(shown);
}

let propTextPending = false;
const SIGN_ARROW_KEYS = { "<": "←", ">": "→", "^": "↑" };

export function bindInspector() {
  // A cleared or unreadable coordinate leaves the selection where it is:
  // Number("") is 0, which would send it to the edge of the world.
  for (const [axis, id] of [[0, "selection-x"], [1, "selection-y"]])
    $(id).addEventListener("change", (event) => {
      const position = selectedPosition();
      if (!position) return;
      const value = Number(event.target.value);
      if (event.target.value.trim() === "" || !Number.isFinite(value)) {
        syncInspector();
        return;
      }
      editTrail(() => updateSelectedPosition(axis === 0 ? value : position[0], axis === 1 ? value : position[1]));
    });

  for (const [axis, id] of [[0, "selection-width"], [1, "selection-height"]])
    $(id).addEventListener("change", (event) => {
      const value = Number(event.target.value);
      if (event.target.value.trim() !== "" && Number.isFinite(value)) resizeBlocks(axis, value);
      syncInspector();
      render();
    });

  $("selection-on-ground").addEventListener("click", putOnGround);

  $("lock-selection").addEventListener("click", lockSelection);
  $("hide-selection").addEventListener("click", hideSelection);

  $("selection-material").addEventListener("change", (event) => {
    const material = event.target.value;
    if (BLOCK_KINDS.includes(editor.selection?.kind) || editor.selection?.kind === "items") {
      const chosen = selectedBlocks().filter((index) => blocks()[index]);
      if (!chosen.length) return;
      pushHistory();
      for (const index of chosen)
        replaceBlock(index, { ...blocks()[index], material });
      rememberToolSetting("block", "material", material);
    }
    syncInspector();
    render();
  });

  // Moving blocks between the terrain and the back walls; the next block drawn
  // goes on the layer last chosen.
  $("selection-block-layer").addEventListener("change", (event) => {
    const back = event.target.value === "back";
    const chosen = selectedBlocks().filter(
      (index) => blocks()[index] && isBackWall(blocks()[index]) !== back,
    );
    if (chosen.length) {
      pushHistory();
      for (const index of chosen) {
        const { layer, ...block } = blocks()[index];
        replaceBlock(index, back ? { ...block, layer: "back" } : block);
      }
      rememberToolSetting("block", "layer", back ? "back" : "terrain");
    }
    syncInspector();
    render();
  });

  $("fill-back-walls").addEventListener("click", () => {
    const added = fillCavesWithBackWalls();
    if (added)
      showStatus(
        "info",
        `Added ${added === 1 ? "a back wall" : `${added} back walls`}; ${added === 1 ? "the cave stays" : "the caves stay"} dark.`,
      );
    syncInspector();
    render();
  });

  $("selection-group").addEventListener("change", (event) => {
    if (!renameSelectedGroup(event.target.value)) syncInspector({ selectionOnly: true });
  });
  for (const [id, action] of [
    ["group-selection", groupSelection],
    ["ungroup-selection", ungroupSelection],
    ["remove-from-group", removeFromGroup],
  ])
    $(id).addEventListener("click", action);

  $("merge-blocks").addEventListener("click", () => {
    mergeSelectedBlocks();
    syncInspector();
    render();
  });

  for (const [id, update] of [
    ["selection-edge", (boundary, index, value) => setBoundaryEdge(boundary, index, value === "curve")],
    ["selection-node", setNodeMode],
  ])
    $(id).addEventListener("change", (event) => {
      if (!["blockPoint", "blockEdge"].includes(editor.selection?.kind)) return;
      const boundary = boundaryAt(editor.selection);
      if (!boundary) return;
      const { blockIndex, boundaryIndex, index } = editor.selection;
      editTrail(() => {
        const updated = update(boundary, index, event.target.value);
        replaceBoundary(blockIndex, boundaryIndex, { ...updated, id: boundary.id });
      });
    });

  // Splitting an edge adds a point halfway along it, as a double-click on it does.
  $("split-edge").addEventListener("click", () => {
    if (editor.selection?.kind !== "blockEdge" || refuseEdit()) return;
    const { blockIndex, boundaryIndex, index } = editor.selection;
    if (!boundaryAt(editor.selection)) return;
    editTrail(() => insertBlockNode(boundaryIndex, index, 0.5, blockIndex));
  });

  for (const [id, flip] of [["face-left", true], ["face-right", false]])
    $(id).addEventListener("click", () => {
      const chosen = flippableProps().filter((prop) => Boolean(prop.flip) !== flip);
      if (editor.selection?.kind === "start") faceStart(flip ? -1 : 1);
      else if (chosen.length) {
        faceProps(chosen, flip);
        rememberToolSetting("prop", "flip", flip);
      }
      // Hand focus back so the canvas shortcuts keep working.
      canvas.focus({ preventScroll: true });
    });

  $("selection-rotation").addEventListener("change", (event) => {
    if (editor.selection?.kind !== "prop") return;
    const prop = editor.trail.props[editor.selection.index];
    if (!canRotate(prop.type)) return;
    const rotation = normalizeRotation(event.target.value);
    if (rotation === prop.rotation) {
      syncInspector({ selectionOnly: true });
      return;
    }
    editTrail(() => {
      if (rotation === undefined) delete prop.rotation;
      else prop.rotation = rotation;
      rememberToolSetting("prop", "rotation", rotation ?? 0);
    });
  });

  $("mirror-horizontal").addEventListener("click", () => mirrorSelection(true));
  $("mirror-vertical").addEventListener("click", () => mirrorSelection(false));
  $("order-back").addEventListener("click", () => orderSelection(false));
  $("order-front").addEventListener("click", () => orderSelection(true));
  for (const [id, degrees] of [["rotate-ccw", -90], ["rotate-cw", 90]])
    $(id).addEventListener("click", () => {
      rotateSelected(degrees);
      // Hand focus back so the canvas shortcuts keep working.
      canvas.focus({ preventScroll: true });
    });

  for (const [id, axis, distribute] of [
    ["align-row", 1, false],
    ["align-column", 0, false],
    ["space-across", 0, true],
    ["space-down", 1, true],
  ])
    $(id).addEventListener("click", () => {
      arrangeItems(axis, distribute);
      canvas.focus({ preventScroll: true });
    });

  $("selection-prop-type").addEventListener("change", (event) => {
    const type = event.target.value;
    if (setSelectedPropType(type)) rememberToolSetting("prop", "type", type);
    else syncInspector({ selectionOnly: true });
  });

  $("selection-layer").addEventListener("change", (event) => {
    const layer = event.target.value === "front" ? "front" : "back";
    const chosen = selectedOf("prop")
      .map((index) => editor.trail.props[index])
      .filter((prop) => propLayer(prop) !== layer);
    if (!chosen.length) return;
    editTrail(() => {
      for (const prop of chosen) prop.layer = layer;
      rememberToolSetting("prop", "layer", layer);
    });
  });

  $("selection-prop-text").addEventListener("focus", () => {
    if (editor.selection?.kind === "prop") propTextPending = true;
  });

  $("selection-prop-text").addEventListener("input", (event) => {
    if (editor.selection?.kind !== "prop") return;
    if (propTextPending) {
      pushHistory();
      propTextPending = false;
    }
    // The pixel font has no < > ^, so they stand in for the arrows it does have.
    const field = event.target;
    const value = field.value.replace(/[<>^]/g, (key) => SIGN_ARROW_KEYS[key]);
    if (value !== field.value) {
      const caret = field.selectionStart;
      field.value = value;
      field.setSelectionRange(caret, caret);
    }
    editor.trail.props[editor.selection.index].text = value;
    deferDetails();
    render();
  });

  $("selection-prop-text").addEventListener("change", () => syncInspector());

  // Clearing a Mixed field leaves the spikes as they were.
  for (const key of ["radius", "spin"])
    $(`selection-${key}`).addEventListener("change", (event) => {
      const spikes = selectedOf("spike").map((index) => editor.trail.spikes[index]);
      if (!spikes.length || event.target.value === "") {
        syncInspector({ selectionOnly: true });
        return;
      }
      const number = Number(event.target.value);
      const value = key === "radius"
        ? Math.max(SPIKE_RADIUS.min, Math.min(SPIKE_RADIUS.max, number || SPIKE_RADIUS.default))
        : Number.isFinite(number) ? number : 0;
      editTrail(() => {
        for (const spike of spikes) spike[key] = value;
        rememberToolSetting("spike", key, value);
      });
    });

  for (const key of ["width", "depth"])
    $(`selection-water-${key}`).addEventListener("change", (event) => {
      const body =
        editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
      if (!body) return;
      editTrail(() => {
        // A new width keeps the body centred where it was; a new depth keeps
        // its surface and moves the bottom.
        const centre = body.x + body.width / 2;
        body[key] = waterSize(event.target.value, key);
        if (key === "width") body.x = centre - body.width / 2;
      });
    });

  const flag = (key) => (body, on) => { if (on) body[key] = true; else delete body[key]; };
  for (const [id, set] of [
    ["pour-left", flag("pourLeft")],
    ["pour-right", flag("pourRight")],
    ["pour-front", toggleWaterSpill],
    ["flows-on", flag("flowsOn")],
    ["rises", toggleWaterRise],
  ])
    $(`selection-water-${id}`).addEventListener("change", (event) => {
      const body =
        editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
      if (!body) return;
      editTrail(() => set(body, event.target.checked));
    });

  $("selection-water-kind").addEventListener("change", (event) => {
    const body =
      editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
    if (!body) return;
    editTrail(() => setWaterKind(body, event.target.value));
  });
  for (const key of ["height", "speed", "delay"])
    $(`selection-water-rise-${key}`).addEventListener("change", (event) => {
      const body =
        editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
      if (!body?.rise) return;
      editTrail(() => setWaterRise(body, key, event.target.value));
    });

  $("selection-water-fireball").addEventListener("change", (event) => {
    fireballShown = Number(event.target.value);
    syncInspector({ selectionOnly: true });
  });
  $("selection-water-fireball-add").addEventListener("click", () => {
    const body =
      editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
    if (body) editTrail(() => { fireballShown = addFireball(body); });
  });
  $("selection-water-fireball-remove").addEventListener("click", () => {
    const body =
      editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
    if (body?.fireballs) editTrail(() => removeFireball(body, fireballShown));
  });
  for (const key of ["height", "every", "delay"])
    $(`selection-water-fireball-${key}`).addEventListener("change", (event) => {
      const body =
        editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
      if (!body?.fireballs) return;
      editTrail(() => setFireball(body, fireballShown, key, event.target.value));
    });
  bindTrailSlider("selection-water-fireball-position", (value) => {
    const body =
      editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
    if (body?.fireballs) setFireball(body, fireballShown, "position", value);
  }, showFireballPosition);

  $("selection-water-spill-width").addEventListener("change", (event) => {
    const body =
      editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
    if (!body) return;
    editTrail(() => setWaterSpill(body, "width", event.target.value));
  });

  bindTrailSlider("selection-water-spill-position", (value) => {
    const body =
      editor.selection?.kind === "water" ? waters()[editor.selection.index] : null;
    if (body?.spill) setWaterSpill(body, "position", value);
  }, showSpillPosition);

  $("delete-selection").addEventListener("click", deleteSelection);
}
