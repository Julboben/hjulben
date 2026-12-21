// @ts-check
// The line on a screen that says how something the player asked for went.
import { $ } from '../state.js';

/** A live region, so only its text changes: hiding it would mute it (.account-status:empty hides an empty one). */
export function setStatus(id, text, isError = false) {
  const status = $(id);
  status.textContent = text;
  status.classList.toggle('error', isError);
}
