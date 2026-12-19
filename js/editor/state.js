// Editor state shared across modules. Everything else lives in the module
// that owns it.
import { gridSpacing } from "./snap.js";

// How far the view can zoom out and in.
export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 6;

/** Keep a zoom level within the editor's range. */
export function clampZoom(zoom) {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
}

/** How near, in screen pixels, the pointer must be to grab a point or handle. */
export const HIT_REACH = 13;
/**
 * Edges are only grabbed when the pointer is on them, so a click a little
 * inside a block, even zoomed out, picks the block.
 */
export const EDGE_REACH = 7;
/** Inside a selected block, a point is only grabbed on its drawn dot. */
export const DOT_REACH = 7;

export const editor = {
  devServer: false,
  trailIndex: null,
  trail: null,
  // A trail this editor can't save (official, bonus or file trails without
  // the dev server) can be looked at, played and duplicated, but not edited.
  readOnly: false,
  tool: "select",
  selection: null,
  cameraX: 0,
  cameraY: 0,
  zoom: 1,
  spaceHeld: false,
  // The version the author opened: { kind: "saved" | "draft", at, base, edited },
  // where base is its pretty JSON, so edits since then can be told apart.
  version: null,
  history: [],
  future: [],
  // Whether undo has dropped its oldest steps, so the list can't say it goes
  // back to where the session started.
  historyTrimmed: false,
  snapGuide: null,
  // Measure uses both ends of the drag; Rider view follows its tip.
  guide: null,
  lastRide: null,
  // The lines a drag has snapped along, drawn between what lined up.
  snapLines: [],
  gameArt: null,
  // Whether the grid is drawn, and so whether things snap to it (⌘').
  grid: true,
  // The Block or Cut drag currently in progress, drawn live so the author sees the
  // shape before committing it.
  pendingShape: null,
  // The Select tool's selection box while it is being dragged.
  marquee: null,
  hoverPoint: null,
  // The point, curve handle or edge a press would grab, highlighted.
  hoverOutline: null,
  // The thing whose row the pointer is over in the Objects panel, outlined on
  // the canvas so a row can be told apart from its lookalikes.
  listHover: null,
  // The group the author has gone into to work on its members one at a time.
  openGroup: null,
  // The editor opens on the start, placed a little below the middle so the
  // ground and the sky above it are both in view.
  focusPending: true,
  pointerClient: null,
};

/** The trail's water bodies, created on first use for a trail saved without any. */
export function waters() {
  if (!Array.isArray(editor.trail.water)) editor.trail.water = [];
  return editor.trail.water;
}

/** The nisse selects and locks like an apple, but there can only be one. */
export const OBJECT_LISTS = () => ({
  apple: editor.trail.apples,
  prop: editor.trail.props,
  spike: editor.trail.spikes,
  water: waters(),
  nisse: editor.trail.nisse ? [editor.trail.nisse] : [],
});

/**
 * The spacing of the grid that dragged things snap to: the drawn grid's, or 0
 * while it is hidden, since snapping to lines that can't be seen would only
 * puzzle. They still snap to each other.
 */
export const snapGridSpacing = () => (editor.grid ? gridSpacing(editor.zoom) : 0);
