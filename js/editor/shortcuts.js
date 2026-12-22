// Editor commands and the shortcuts dialog. Drag modifiers stay with the gesture.
import { updatePromptOpen } from "../update-prompt.js";
import { mirrorSelection, orderSelection } from "./arrange.js";
import { typingInField } from "./clipboard.js";
import { $, canvas } from "./dom.js";
import { groupSelection, leaveGroup, removeFromGroup, ungroupSelection } from "./groups.js";
import { redo, undo } from "./history.js";
import { cancelDrag, cancelPendingShape } from "./input.js";
import { lockSelection, syncInspector } from "./inspector.js";
import { commandHeld, shortcutKey } from "./keys.js";
import { setSnapping, snappingOn } from "./magnet.js";
import { toggleMinimap } from "./minimap.js";
import { toggleFollow } from "./follow-ride.js";
import { closePlaytest, openPlaytest, playtestOpen } from "./playtest.js";
import { openMenu } from "./popup-menu.js";
import { editingPreview, stopEditingPreview } from "./preview.js";
import { openQuickPick } from "./quick-pick.js";
import { render } from "./render.js";
import { ROTATE_STEP, rotateSelection } from "./rotate.js";
import { cyclePropType, deleteSelection, nudgeSelection, selectAll, toggleFlip } from "./selection.js";
import { editor } from "./state.js";
import { NOTICE_TIME, refuseReadOnly, showStatus, statusShowing } from "./status.js";
import { TOOL_KEYS, setTool } from "./tools.js";
import { canSave, saveDraft, saveTrail } from "./trails.js";
import { pointerWorld, toggleGameArt, toggleGrid, toggleSidePanels, zoomAtCenter } from "./view.js";
import { goToStart, zoomToActualSize, zoomToFit, zoomToSelection } from "./zoom-menu.js";

// An Escape this soon after the one before is part of a run of presses.
const ESCAPE_RUN = 500;
let lastEscape = -Infinity;
// When Escape last asked to leave the editor, and what it asked.
let leaveAsked = -Infinity;
const LEAVE_QUESTION = "Press Esc again to leave the editor.";

/** Back out one step: an unfinished shape, then the group, then the selection, then the tool. */
function backOut() {
  if (cancelPendingShape()) return true;
  if (editor.tool !== "select") setTool("select");
  else if (leaveGroup()) syncInspector({ selectionOnly: true });
  else if (editor.selection) {
    editor.selection = null;
    syncInspector({ selectionOnly: true });
  } else return false;
  render();
  return true;
}

/**
 * Escape backs out one step. With nothing left to back out of it asks, and
 * another press while the question shows leaves the editor; the trail is
 * autosaved, so leaving loses nothing but the undo history. A press in a run
 * of them never asks, so pressing Escape a few times to deselect stays here.
 * Once another message has taken the question's place, it asks again.
 */
function escape() {
  const now = performance.now();
  const inRun = now - lastEscape < ESCAPE_RUN;
  lastEscape = now;
  if (backOut()) {
    leaveAsked = -Infinity;
    return;
  }
  if (now - leaveAsked < NOTICE_TIME && statusShowing(LEAVE_QUESTION)) {
    /** @type {HTMLAnchorElement} */ (document.querySelector(".back-game")).click();
    return;
  }
  if (inRun) return;
  leaveAsked = now;
  showStatus("info", LEAVE_QUESTION);
}

const shortcuts = /** @type {HTMLDialogElement} */ ($("shortcuts"));

/**
 * Whether the canvas shortcuts should answer a key. Besides the canvas itself,
 * that is after a click on one of the editor's buttons, such as a tool or a
 * group's lock, which keeps focus and would otherwise swallow V, C and the
 * rest. Text fields, selects and open dialogs and menus keep their keys.
 */
function shortcutsReach() {
  const active = document.activeElement;
  if (!active || active === canvas || active === document.body) return true;
  return active.tagName === "BUTTON" && !active.closest("dialog, [role=menu]");
}

export function bindShortcuts() {
  // The shortcuts list names only the modifier this machine uses: ⌘ on an
  // Apple device, as written in the markup, and Ctrl everywhere else. Some
  // browsers report an empty platform, so the user agent is asked as well.
  const nav = /** @type {any} */ (globalThis.navigator);
  const device = [nav?.userAgentData?.platform, nav?.platform, nav?.userAgent].join(" ");
  if (!/Mac|iPhone|iPad/.test(device))
    for (const key of document.querySelectorAll("kbd[data-mod]")) key.textContent = "Ctrl";
  $("show-shortcuts").addEventListener("click", () => shortcuts.showModal());
  $("open-quick-pick").addEventListener("click", openQuickPick);

  // Clicking the backdrop closes the list too.
  shortcuts.addEventListener("click", (event) => {
    if (event.target === shortcuts) shortcuts.close();
  });

  shortcuts.addEventListener("close", () => canvas.focus({ preventScroll: true }));

  window.addEventListener("keydown", (event) => {
    // The reload for a new release comes first; the trail is kept for it.
    if (updatePromptOpen()) return;
    const key = shortcutKey(event);
    const command = commandHeld(event);
    if (event.key === "Escape" && cancelDrag()) {
      event.preventDefault();
      return;
    }
    // The browser closes an open menu on Escape, and that is all the press does.
    if (event.key === "Escape" && openMenu()) {
      lastEscape = performance.now();
      leaveAsked = -Infinity;
      return;
    }
    // Cmd/Ctrl+P opens the quick pick in place of printing, which the editor has no use for.
    if (command && key === "p" && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (!playtestOpen() && !document.querySelector("dialog[open]")) {
        /** @type {HTMLElement} */ (document.activeElement)?.blur?.();
        openQuickPick();
      }
      return;
    }
    if (shortcuts.open) return;
    if (event.key === "?" && !typingInField() && !playtestOpen()) {
      event.preventDefault();
      shortcuts.showModal();
      return;
    }
    if (playtestOpen()) {
      if (event.key === "Escape") {
        event.preventDefault();
        closePlaytest();
      }
      return;
    }
    const onTimeline = document.activeElement === $("ride-time");
    if ((key === "k" && !command && !event.altKey && !event.shiftKey && (shortcutsReach() || onTimeline)) ||
        (onTimeline && event.key === "Escape")) {
      event.preventDefault();
      if (!event.repeat) toggleFollow();
      return;
    }
    if (event.key === "Escape" && editingPreview() && !typingInField()) {
      event.preventDefault();
      stopEditingPreview();
      return;
    }
    if (command && event.key === "Enter") {
      // Blurring commits a field that is still being typed in through its change handler.
      event.preventDefault();
      /** @type {HTMLElement} */ (document.activeElement)?.blur?.();
      if (!event.shiftKey) openPlaytest();
      else {
        // Shift spawns the bike where the mouse is.
        const pointer = editor.pointerClient;
        const bounds = canvas.getBoundingClientRect();
        if (
          pointer &&
          pointer.clientX >= bounds.left &&
          pointer.clientX <= bounds.right &&
          pointer.clientY >= bounds.top &&
          pointer.clientY <= bounds.bottom
        )
          openPlaytest(pointerWorld(pointer));
        else showStatus("warning", "Point at the trail to choose where the bike starts.");
      }
      return;
    }
    // Undo and redo in a text field belong to the field.
    if (command && key === "z" && !typingInField()) {
      event.preventDefault();
      event.shiftKey ? redo() : undo();
      return;
    }
    if (command && key === "s") {
      event.preventDefault();
      /** @type {HTMLElement} */ (document.activeElement)?.blur?.();
      if (!event.shiftKey) saveDraft();
      else if (canSave()) saveTrail();
      else refuseReadOnly();
      return;
    }
    if (command && key === "y" && !typingInField()) {
      event.preventDefault();
      redo();
      return;
    }
    if (command && (key === "a" || key === "d") && !typingInField()) {
      event.preventDefault();
      if (key === "a") selectAll();
      else if (editor.selection) {
        editor.selection = null;
        syncInspector({ selectionOnly: true });
        render();
      }
      return;
    }

    // As in Figma, ⌘\ hides both side panels for room to draw, and brings them back.
    if (command && key === "\\") {
      event.preventDefault();
      toggleSidePanels();
      return;
    }

    // ⌘', as in Photoshop and Illustrator, shows or hides the grid.
    if (command && key === "'") {
      event.preventDefault();
      toggleGrid();
      showStatus("info", editor.grid ? "Grid shown" : "Grid hidden: things snap only to each other");
      return;
    }

    if (command && key === "g" && shortcutsReach()) {
      event.preventDefault();
      if (!event.shiftKey) groupSelection();
      else if (!ungroupSelection()) removeFromGroup();
      return;
    }
    // Shift turns the brackets into braces on most layouts.
    if (command && event.shiftKey && "[]{}".includes(key) && shortcutsReach()) {
      event.preventDefault();
      orderSelection(key === "]" || key === "}");
      return;
    }
    if (
      (event.key === "Delete" || event.key === "Backspace") &&
      shortcutsReach()
    ) {
      event.preventDefault();
      deleteSelection();
      return;
    }
    if (event.code === "Space" && document.activeElement === canvas) {
      event.preventDefault();
      editor.spaceHeld = true;
    }
    // Option, or AltGr, is how many layouts type characters such as [, so it
    // may be held for a character but not for a key such as an arrow.
    if (!shortcutsReach() || command || (event.altKey && key.length !== 1)) return;
    if (event.key === "Escape") {
      // A held key repeats, which would answer the question it just asked.
      if (!event.repeat) escape();
      return;
    }
    if (TOOL_KEYS[key] && !event.shiftKey) {
      setTool(TOOL_KEYS[key]);
      render();
      return;
    }
    // Like search on many sites: / goes straight to the Objects filter.
    if (event.key === "/") {
      event.preventDefault();
      $("objects-filter").focus();
      $("objects-filter").select();
      return;
    }
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      nudgeSelection(event.key, event.shiftKey);
      return;
    }
    if (event.key === "[" || event.key === "]") {
      cyclePropType(event.key === "]" ? 1 : -1);
      return;
    }
    // X flips a selection with blocks in it, Shift+X upside down; props alone
    // flip where they stand.
    if (key === "x") {
      if (!mirrorSelection(!event.shiftKey) && !event.shiftKey) toggleFlip();
      return;
    }
    if (key === "y") {
      toggleGameArt();
      return;
    }
    if (key === "l") {
      lockSelection();
      return;
    }
    if (key === "m") {
      toggleMinimap();
      return;
    }
    if (key === "n") {
      const snapping = setSnapping(!snappingOn());
      showStatus("info", snapping ? "Snapping on" : "Snapping off: N turns it back on");
      return;
    }
    if (key === "r") {
      rotateSelection(event.shiftKey ? -ROTATE_STEP : ROTATE_STEP);
      return;
    }
    if (event.key === "=" || event.key === "+") {
      zoomAtCenter(1.2);
      return;
    }
    if (event.key === "-") {
      zoomAtCenter(1 / 1.2);
      return;
    }
    if (event.key === "0") {
      zoomToActualSize();
      return;
    }
    // By the key's place, as Shift+2 types a different character on each
    // layout, while the digit row is in the same place on all of them.
    if (event.shiftKey && event.code === "Digit2") {
      zoomToSelection();
      return;
    }
    if (event.key === "Home") {
      // Shift fits the whole trail in the view; plain Home goes back to the start.
      if (event.shiftKey) zoomToFit();
      else goToStart();
      return;
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.code === "Space") editor.spaceHeld = false;
  });
}
