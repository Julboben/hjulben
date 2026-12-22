// The zoom level under the Objects panel opens a menu of the views the
// keyboard jumps to, each named with its key, so they can be found without
// knowing the shortcuts. A double-click on it goes straight back to 100%.
import { $ } from "./dom.js";
import { bindPopupMenu } from "./popup-menu.js";
import { render } from "./render.js";
import { selectionBox } from "./selection.js";
import { editor } from "./state.js";
import { showStatus } from "./status.js";
import { heading, menuItem } from "./toolbar.js";
import { fitSelection, fitTrail, focusOnStart, zoomAtCenter } from "./view.js";

export const zoomToActualSize = () => zoomAtCenter(1 / editor.zoom);

export function zoomToFit() {
  fitTrail();
  render();
}

export function zoomToSelection() {
  if (fitSelection(selectionBox())) render();
  else showStatus("info", "Select something to zoom to it.");
}

export function goToStart() {
  focusOnStart();
  render();
}

function fillZoomMenu() {
  const item = (text, key, onChoose) => menuItem(text, { key, onChoose });
  const selection = item("Zoom to selection", "⇧2", zoomToSelection);
  selection.disabled = !selectionBox();
  const rule = document.createElement("div");
  rule.className = "tool-menu-rule";
  $("zoom-menu").replaceChildren(
    heading("Zoom"),
    item("Zoom to 100%", "0", zoomToActualSize),
    item("Zoom to fit", "⇧Home", zoomToFit),
    selection,
    rule,
    item("Go to start", "Home", goToStart),
  );
}

export function bindZoomMenu() {
  bindPopupMenu($("zoom-menu"), fillZoomMenu);
  // The two clicks before it have opened and closed the menu again.
  $("zoom-menu-toggle").addEventListener("dblclick", zoomToActualSize);
}
