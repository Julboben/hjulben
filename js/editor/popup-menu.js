// @ts-check
// What the editor's menus share: the undo history, More, the zoom menu and the
// tools' ▾ menus. Each is a popover right after the button that opens it, so
// the browser opens and closes it, has only one open at a time and places it
// (see .popup-menu in editor.css). What is left is filling a menu as it opens,
// the arrow keys, and closing it once something is picked.

/** The menu that is open, if any. */
export const openMenu = () => /** @type {HTMLElement | null} */ (document.querySelector(".popup-menu:popover-open"));

/** @param {HTMLElement} menu @returns {HTMLButtonElement[]} */
const itemsOf = (menu) =>
  /** @type {HTMLButtonElement[]} */ ([...menu.querySelectorAll('[role^="menuitem"]')]).filter(
    (item) => !item.hidden && !item.disabled,
  );

/**
 * @param {HTMLElement} menu
 * @param {() => void} [fill] puts the items in, for a menu whose items change
 */
export function bindPopupMenu(menu, fill) {
  menu.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    fill?.();
    // The browser moves focus to this one as the menu opens.
    const items = itemsOf(menu);
    const start = items.find((item) => item.getAttribute("aria-current")) ?? items[0];
    for (const item of items) item.autofocus = item === start;
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = itemsOf(menu);
    const index = items.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    const step = event.key === "ArrowDown" ? 1 : -1;
    items[(index + step + items.length) % items.length]?.focus();
  });
  // Closed before the item does its work, so focus is back on the button by
  // the time a dialog opens and remembers where to return it.
  menu.addEventListener(
    "click",
    (event) => {
      if (/** @type {Element} */ (event.target).closest('[role^="menuitem"]')) menu.hidePopover();
    },
    { capture: true },
  );
}
