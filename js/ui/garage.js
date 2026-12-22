// @ts-check
// The Garage: the active rider's gear, tried on in the customizer and saved
// with them, and the question before an unsaved look is left behind.
import { queueSaveSync } from '../account.js';
import { lookParts, newlyUnlockedItems, ownedLook, sameLook } from '../cosmetics.js';
import { refreshMyStandings } from '../online-leaderboard.js';
import {
  $, garageRoom, lookItemHint, lookItemProgress, lookOwner, markGearSeen, progressOf, session, unseenGear, wornLook
} from '../state.js';
import { saveLook } from '../storage.js';
import { trails } from '../trails.js';
import { createCustomizer, genderBadge } from './customizer.js';

/**
 * @param {{
 *   customizerHooks: any, sounds: any,
 *   select: (control: HTMLElement | null) => void,
 *   showScreen: () => void,
 *   onLeave: () => void,
 *   onPetCoda: () => void
 * }} hooks `customizerHooks` are the ones the new rider's customizer shares
 *   (see rider-creator.js), `select` moves the menu's selection, `onLeave`
 *   hears that the look was saved or given up, and `onPetCoda` that Coda was
 *   petted, before the Garage looks for gear that won
 */
export function createGarage({ customizerHooks, sounds, select, showScreen, onLeave, onPetCoda }) {
  const saveButton = /** @type {HTMLButtonElement} */ ($('save-look'));
  const question = /** @type {HTMLDialogElement} */ ($('look-confirm'));
  const isShown = () => !$('menu-look-view').hidden;

  // The Garage offers what the active rider has unlocked, checked when it opens,
  // with what they have won since they last looked tagged NEW for the visit.
  let owns = lookOwner(null);
  /** @type {any} */
  let progress = null;
  let fresh = new Set();
  function readGear() {
    owns = lookOwner(session.saveGame);
    progress = progressOf(session.saveGame);
    fresh = new Set(unseenGear(session.saveGame));
  }

  // The bike on show, so a newly picked one can be heard.
  let bike = null;
  const customizer = createCustomizer($('garage-look'), {
    ...customizerHooks, onChange: changeLook, owns: (slot, id) => owns(slot, id),
    // A locked item says how close the rider is, too.
    hint: item => [lookItemHint(item), lookItemProgress(item, progress)].filter(Boolean).join(' · '),
    isNew: (slot, id) => fresh.has(slot + ':' + id),
    onSeen: keys => markGearSeen(session.saveGame, keys),
    worn: look => wornLook(look),
    room: () => garageRoom(session.saveGame),
    onPet: calm => { sounds.woof(); if (calm) petCoda(); }
  });
  customizer.actions.append(saveButton);

  function syncSave() {
    saveButton.disabled = !session.saveGame || sameLook(customizer.look(), session.look);
  }

  /** A change in the Garage: a different bike revs, or rings its bell. */
  function changeLook(look) {
    if (look.bike !== bike) {
      bike = look.bike;
      sounds.revBike(lookParts(look).bike);
    }
    syncSave();
  }

  function show() {
    if (!session.saveGame) return;
    // The rider's name, then their gender, in the rider list's symbols.
    const gender = session.look.gender === 'female' ? 'female' : 'male';
    const genderText = document.createElement('span');
    genderText.className = 'sr-only';
    genderText.textContent = ', ' + gender;
    const name = document.createElement('span');
    name.className = 'garage-rider-name';
    name.textContent = session.saveGame.name;
    $('garage-rider').replaceChildren(name, genderText, genderBadge(gender));
    $('garage-slot').textContent = 'SAVE SLOT ' + (session.activeSaveSlot + 1);
    readGear();
    // Whether the rider still holds the world records and titles that change their look.
    refreshMyStandings();
    // Opens on the tab the rider was last on.
    customizer.setLook(session.look);
    customizer.refresh();
    bike = session.look.bike;
    syncSave();
    showScreen();
  }

  /**
   * Gear won or lost while the Garage is open, such as the crown: a look left
   * as it was follows the saved one, now drawn as `before` wasn't, and an
   * edited look keeps its edits but gives back what the rider no longer owns.
   * The save is left alone, so a crown saved on stays on for when it is won back.
   */
  function regear(before) {
    readGear();
    const draft = customizer.look();
    const next = sameLook(draft, before) ? session.look : ownedLook(draft, owns);
    // A new look starts the Garage's undo afresh, so undo can't bring back what was lost.
    if (!sameLook(next, draft)) customizer.setLook(next);
    customizer.refresh();
    syncSave();
  }

  /** Coda petted in the Garage, which counts as on the trail: gear it wins is there to try on at once. */
  function petCoda() {
    const before = progress;
    onPetCoda();
    progress = progressOf(session.saveGame);
    if (newlyUnlockedItems(before, progress).length) regear(session.look);
  }

  /** True while the Garage shows a look that differs from the saved one. */
  const isUnsaved = () => isShown() && Boolean(session.saveGame) && !sameLook(customizer.look(), session.look);

  /** Asks what to do with an unsaved look, so leaving never silently drops it. */
  function askToSave() {
    if (!question.open) question.showModal();
    requestAnimationFrame(() => {
      if (question.open) select($('look-confirm-save'));
    });
  }

  /** Takes the question back; the look stays as it is. */
  const closeQuestion = () => question.close();

  /** Back to editing from the question. False when it isn't open. */
  function keepEditing() {
    if (!question.open) return false;
    closeQuestion();
    select(saveButton);
    return true;
  }

  function save() {
    if (!session.saveGame) return;
    const saved = saveLook(session.activeSaveSlot, trails.length, customizer.look(), owns);
    closeQuestion();
    if (!saved) return;
    session.saveSlots[session.activeSaveSlot] = saved;
    session.saveGame = saved;
    session.look = saved.look;
    queueSaveSync(saved);
    onLeave();
  }

  $('menu-garage').addEventListener('click', show);
  saveButton.addEventListener('click', save);
  $('look-confirm-save').addEventListener('click', save);
  $('look-confirm-discard').addEventListener('click', () => { closeQuestion(); onLeave(); });
  $('look-confirm-cancel').addEventListener('click', keepEditing);
  // Escape is handled by the game; other close requests (such as a phone's
  // back gesture) mean Keep Editing too.
  question.addEventListener('cancel', event => { event.preventDefault(); keepEditing(); });
  // Browsers honour that once; a second request closes the dialog anyway, so
  // the selection goes back to Save as if Keep Editing had been pressed.
  question.addEventListener('close', () => { if (isShown()) select(saveButton); });

  return { show, regear, isUnsaved, askToSave, keepEditing, closeQuestion, question, actions: customizer.actions };
}
