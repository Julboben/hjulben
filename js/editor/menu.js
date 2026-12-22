// The header's "more" menu, the import/export dialog, and the validation badge.
import { $ } from "./dom.js";
import { fillTrailJson } from "./inspector.js";
import { bindPopupMenu } from "./popup-menu.js";
import { loadTheme, onThemeChange, setTheme } from "../theme.js";

/** Point at the validation list, opening the menu it lives in. */
export function showValidation() {
  const dialog = /** @type {HTMLDialogElement} */ ($("data-dialog"));
  if (dialog.open) dialog.close?.();
  $("more-menu").showPopover();
  const section = $("validation");
  section.classList.add("attention");
  setTimeout(() => section.classList.remove("attention"), 4000);
}

/** Show the error or warning count on the menu button and above the list. */
export function updateValidationBadge(messages) {
  const errors = messages.filter((message) => message.type === "error").length;
  const warnings = messages.filter((message) => message.type === "warning").length;
  const badge = $("more-badge");
  badge.hidden = !errors && !warnings;
  badge.textContent = String(errors || warnings);
  badge.classList.toggle("warning", !errors && warnings > 0);
  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "S"}`;
  const summary = [
    errors && plural(errors, "ERROR"),
    warnings && plural(warnings, "WARNING"),
  ].filter(Boolean);
  $("validation-summary").textContent = summary.length ? `· ${summary.join(" · ")}` : "";
  // Export refuses an invalid trail, so the dialog says so before it is tried.
  $("data-errors").hidden = !errors;
  $("data-errors-text").textContent = errors
    ? `${plural(errors, "ERROR")} · fix ${errors === 1 ? "it" : "them"} before exporting`
    : "";
  for (const id of ["export-json", "share-trail"]) $(id).classList.toggle("blocked", errors > 0);
  $("more-toggle").setAttribute(
    "aria-label",
    summary.length ? `More actions (${summary.join(", ").toLowerCase()})` : "More actions",
  );
}

export function bindMenu() {
  const dialog = /** @type {HTMLDialogElement} */ ($("data-dialog"));

  // The validation list below the actions can be read and scrolled without closing it.
  bindPopupMenu($("more-menu"));

  $("open-data").addEventListener("click", () => {
    fillTrailJson();
    dialog.showModal();
  });
  $("data-errors-show").addEventListener("click", showValidation);

  // The theme is shared with the game, which may change it meanwhile.
  const theme = /** @type {HTMLSelectElement} */ ($("editor-theme"));
  theme.value = loadTheme();
  theme.addEventListener("change", () => setTheme(theme.value));
  onThemeChange(() => (theme.value = loadTheme()));
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}
