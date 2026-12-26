// @ts-check
// First, so it listens for a new release while the trails load.
import './update-prompt.js';
import { startGame } from './game.js';
import { readSharedTrail, trailLinkFromHash } from './trail-link.js';
import { challengeFromHash } from './challenge-link.js';
import { saveSharedTrail } from './trails.js';
import { showDevDot } from './dev-dot.js';
import { showPresses } from './ui/press.js';

// A share link (#trail=…) rides its trail straight away and keeps it under
// Custom Trails.
let shared = null;
try {
  const trail = await readSharedTrail(window.location.hash);
  if (trail) shared = { entry: saveSharedTrail(trail) };
} catch (error) {
  shared = { error };
}
// A challenge link (#race=…, see challenge-link.js) dares the player to race
// a rider's best.
const challenge = shared ? null : challengeFromHash(window.location.hash);
// So a reload doesn't open the link again, and the address bar stays short.
if (shared || challenge) history.replaceState(null, '', window.location.pathname + window.location.search);

startGame({ shared, challenge });
showPresses();
showDevDot(/** @type {HTMLElement} */ (document.getElementById('game')), 'run npm run dev');

// A link opened in a tab that already has the game only changes the hash.
window.addEventListener('hashchange', () => {
  if (trailLinkFromHash(window.location.hash) !== null || challengeFromHash(window.location.hash)) window.location.reload();
});
