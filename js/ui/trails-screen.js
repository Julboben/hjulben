// @ts-check
// The Trails screen: a card for every trail, the career's under their
// worlds, the bonus trails and the custom ones each on a tab of their own,
// and the import of a trail file. The menu shows the screen and starts the
// ride a card leads to.
import {
  $, bonusUnlock, markTrailsSeen, nisseKey, progressOf, runTimeText, session, trailKey, trailMarker, unseenTrails
} from '../state.js';
import { drawTrailPreview } from '../scene-preview.js';
import { hasNisse, readBest } from '../storage.js';
import { normalizeAuthor, normalizeTrail, validateTrail } from '../trail-schema.js';
import { bonusTrailEntries, browserTrailSaved, customTrailEntries, officialTrailEntries, saveBrowserTrail, trails } from '../trails.js';
import { playAgain, sparkleBurst, springLock } from './flourish.js';
import { topTime } from './leaderboard.js';
import { markMedal, medalLadder } from './medals.js';
import { sceneKey, sceneOptions } from './menu-previews.js';
import { menuSection } from './menu-section.js';
import { setStatus } from './status-line.js';

/** @typedef {'official' | 'bonus' | 'custom'} TrailsTab */

/** Whether the active rider has found a trail's nisse; never, without a rider. */
const nisseFound = entry => Boolean(session.saveGame) && hasNisse(session.activeSaveSlot, nisseKey(entry), trails.length);

/**
 * @param {{
 *   paint: import('./customizer.js').PaintHooks['paint'],
 *   showScreen: () => void,
 *   onRide: (index: number) => void,
 *   onImported: () => void
 * }} hooks `paint` draws a preview (see menu-previews.js), `showScreen`
 *   brings the screen up, `onRide` rides the trail at `index` in
 *   leaderboardTrails(), and `onImported` hears that there is a new trail
 */
export function createTrailsScreen({ paint, showScreen, onRide, onImported }) {
  // The tab shown, kept while the game is open so Trails comes back to it.
  /** @type {TrailsTab} */
  let trailsTab = 'official';
  /** @type {NodeListOf<HTMLElement>} */
  const tabButtons = document.querySelectorAll('[data-trails-tab]');

  /** The card of the trail at `index` in leaderboardTrails(), with its status and the best time to show. */
  function trailCard(entry, index, { status, best, locked = false, current = false }) {
    const { trail } = entry;
    const button = document.createElement('button');
    button.className = `trail-card${entry.source === 'official' ? '' : ` ${entry.source}-trail-card`}`;
    button.dataset.trailId = entry.id;
    button.disabled = locked;
    // The career's next trail, where Trails opens.
    if (current) button.setAttribute('aria-current', 'true');
    const preview = trailPreview(entry);
    preview.className = 'trail-preview';
    const numberLabel = document.createElement('span');
    numberLabel.className = 'trail-number';
    numberLabel.textContent = trailMarker(index);
    const copy = document.createElement('span');
    copy.className = 'trail-copy';
    const name = document.createElement('strong');
    name.textContent = trail.name.toUpperCase();
    const detail = document.createElement('small');
    const author = normalizeAuthor(trail.author);
    detail.textContent = author ? status + ' · BY ' + author.toUpperCase() : status;
    copy.append(name, detail);
    const bestLabel = document.createElement('span');
    bestLabel.className = 'trail-best';
    bestLabel.textContent = best === null ? '—' : runTimeText(best);
    if (best !== null) markMedal(bestLabel, trail.medals, best, { coin: true });
    if (trail.medals) copy.append(medalLadder(trail.medals, best));
    button.append(preview, numberLabel, copy, bestLabel);
    // Which trails hide a nisse is a secret: the badge only shows once this
    // rider has found it.
    if (trail.nisse && nisseFound(entry)) {
      const badge = document.createElement('span');
      badge.className = 'trail-nisse';
      // The icon paints its own background, so it sits inside the badge's frame.
      const icon = document.createElement('span');
      icon.dataset.icon = 'nisse';
      icon.setAttribute('aria-hidden', 'true');
      badge.append(icon);
      badge.title = 'Nisse found';
      badge.setAttribute('aria-label', badge.title);
      button.append(badge);
    }
    if (!locked) button.addEventListener('click', () => onRide(index));
    return button;
  }

  // Where the author framed it, else its most eventful stretch; zoomed out,
  // without a rider. Official and bonus trails come with it drawn (see
  // scripts/lib/thumbnails.mjs), so the Trails screen opens without drawing
  // them; others are drawn here. The framing is in the cache key, as it
  // doesn't change the trail's hash.
  function trailPreview(entry) {
    if (entry.thumbnail) {
      const image = document.createElement('img');
      image.alt = '';
      image.decoding = 'async';
      image.loading = 'lazy';
      image.src = `trails/${entry.thumbnail}`;
      return image;
    }
    const { trail } = entry;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const framing = trail.preview ? `${trail.preview.x},${trail.preview.y}` : 'auto';
    paint(canvas, sceneKey('trail', trailKey(entry), framing), image => drawTrailPreview(image, trail, sceneOptions()));
    return canvas;
  }

  /**
   * The career, a heading for each world: how many of its trails the rider has
   * finished and how many nisse they've found there. Nisse not yet found
   * aren't counted, so which trails hide one stays a secret.
   */
  function officialTrailCards() {
    const cards = [];
    const progress = progressOf(session.saveGame);
    let world;
    officialTrailEntries.forEach((entry, index) => {
      const locked = !session.saveGame || index > session.unlockedTrail;
      if (entry.trail.world !== world) {
        world = entry.trail.world;
        const group = officialTrailEntries.filter(other => other.trail.world === world);
        // Finished under any version of the trail, as the career counts it.
        const finished = progress ? group.filter(other => progress.finished(other.id)).length : 0;
        const found = group.filter(nisseFound).length;
        cards.push(menuSection((world ?? 'More trails').toUpperCase(), locked ? 'LOCKED'
          : `${finished} / ${group.length} FINISHED${found ? ` · ${found} NISSE` : ''}`));
      }
      cards.push(trailCard(entry, index, {
        status: locked ? 'LOCKED' : (index === session.unlockedTrail ? 'CURRENT TRAIL' : 'UNLOCKED'),
        current: !locked && index === session.unlockedTrail,
        best: readBest(session.activeSaveSlot, trailKey(entry), trails.length),
        locked
      }));
    });
    return cards;
  }

  function bonusTrailCards() {
    return [
      menuSection('BONUS TRAILS', 'Outside the career, opened by medals, with best times and world boards'),
      ...bonusTrailEntries.map((entry, index) => {
        const key = trailKey(entry);
        const { open, hint } = bonusUnlock(entry);
        return trailCard(entry, officialTrailEntries.length + index, {
          status: open ? 'BONUS TRAIL' : hint,
          best: session.saveGame ? readBest(session.activeSaveSlot, key, trails.length) : topTime(key),
          locked: !open
        });
      }),
    ];
  }

  function customTrailCards() {
    if (!customTrailEntries.length) {
      const empty = document.createElement('p');
      empty.className = 'trail-grid-empty';
      empty.textContent = 'No custom trails yet. Import one, open a share link, or build one in the editor.';
      return [empty];
    }
    return [
      menuSection('CUSTOM TRAILS', 'Your own and shared trails, outside the career'),
      ...customTrailEntries.map((entry, index) => trailCard(entry, officialTrailEntries.length + bonusTrailEntries.length + index, {
        status: entry.storage === 'browser' ? 'CUSTOM · SAVED IN BROWSER' : 'CUSTOM TRAIL',
        best: topTime(trailKey(entry))
      })),
    ];
  }

  /** Shows the trail cards of `tab`, or of the tab already shown. */
  function build(tab = trailsTab) {
    trailsTab = tab === 'bonus' && !bonusTrailEntries.length ? 'official' : tab;
    $('trails-tab-bonus').hidden = !bonusTrailEntries.length;
    tabButtons.forEach(button =>
      button.setAttribute('aria-selected', String(button.dataset.trailsTab === trailsTab)));
    $('menu-trail-panel').setAttribute('aria-labelledby', `trails-tab-${trailsTab}`);
    $('trail-import').hidden = trailsTab !== 'custom';
    if (trailsTab !== 'custom') setStatus('import-trail-status', '');
    const cards = trailsTab === 'official' ? officialTrailCards() : trailsTab === 'bonus' ? bonusTrailCards() : customTrailCards();
    $('menu-trail-grid').replaceChildren(...cards);
  }

  /**
   * The trails shown that the rider has opened since Trails last showed
   * them: each is locked a moment longer, then its lock springs open and the
   * card lights up, with a few sparkles.
   */
  function openNewTrails() {
    const fresh = unseenTrails(session.saveGame);
    const cards = [.../** @type {NodeListOf<HTMLElement>} */ ($('menu-trail-grid').querySelectorAll('.trail-card'))]
      .filter(card => fresh.includes(card.dataset.trailId));
    for (const card of cards) springLock(card, () => {
      playAgain(card, 'lighting');
      sparkleBurst(card, /** @type {HTMLElement} */ (card.querySelector('.trail-preview')),
        { cell: 3, spots: [[-9, -5, 0], [9, -6, 60], [8, 6, 120], [-8, 6, 90]] });
    });
    markTrailsSeen(session.saveGame, cards.map(card => card.dataset.trailId));
  }

  /** Opens Trails on `tab`, or on the tab it was left on. */
  function show(tab = trailsTab) {
    build(tab);
    showScreen();
    openNewTrails();
  }

  $('import-trail').addEventListener('click', () => $('import-trail-file').click());
  tabButtons.forEach(button => button.addEventListener('click', () => {
    build(/** @type {TrailsTab} */ (button.dataset.trailsTab));
    openNewTrails();
  }));
  $('import-trail-file').addEventListener('change', async event => {
    const input = /** @type {HTMLInputElement} */ (event.target);
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const trail = normalizeTrail(JSON.parse(await file.text()));
      const errors = validateTrail(trail).filter(message => message.type === 'error');
      if (errors.length) throw new Error(errors[0].text);
      saveBrowserTrail(trail);
      onImported();
      show('custom');
      const kept = await browserTrailSaved();
      setStatus('import-trail-status', kept
        ? `Imported “${trail.name}”. It is saved in this browser.`
        : `Imported “${trail.name}” for now, but browser storage is full or blocked, so it will be gone after a reload.`, !kept);
    } catch (error) {
      setStatus('import-trail-status', `Could not import ${file.name}: ${error.message}`, true);
    }
  });

  return {
    build, show,
    /** Opens the custom trails with a message by Import trail, such as why a share link failed. */
    showStatus(text, isError = false) {
      show('custom');
      setStatus('import-trail-status', text, isError);
    },
  };
}
