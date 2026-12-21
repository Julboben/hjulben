// @ts-check
// The new rider's screen: who they are first (name, gender, skin, and online
// or offline), then their style. The Garage changes the style later.
import { accountErrorText, registerRider } from '../account.js';
import { DEFAULT_LOOK, itemsForSlot, keepIdentity, randomLook, sameLook, starterLook } from '../cosmetics.js';
import { NAME_HINT, disallowedNameChars } from '../rider-name.js';
import { $, DEFAULT_PREFERENCES } from '../state.js';
import { cleanRiderName, createSave } from '../storage.js';
import { trails } from '../trails.js';
import { createCustomizer, createIdentityPicker } from './customizer.js';
import { setStatus } from './status-line.js';

/**
 * @param {{
 *   customizerHooks: import('./customizer.js').PaintHooks & { hint: (item: any) => string },
 *   riders: ReturnType<typeof import('./riders-screen.js').createRidersScreen>,
 *   select: (control: HTMLElement | null, options?: { scroll?: boolean }) => void,
 *   showRiders: () => void,
 *   onCreated: () => void
 * }} hooks `riders` takes the new rider in, `select` moves the menu's
 *   selection, `showRiders` goes back to the slots when this one was taken
 *   meanwhile, and `onCreated` starts the career
 */
export function createRiderCreator({ customizerHooks, riders, select, showRiders, onCreated }) {
  const { onlineAvailable, isBusy, setBusy, useSave } = riders;
  /** The slot the rider goes in. */
  let slot = 0;
  /** @type {'online' | 'offline'} */
  let saveMode = onlineAvailable ? 'online' : 'offline';
  // The ghost a new online rider races, picked under Online.
  let ghost = DEFAULT_PREFERENCES.ghost;
  /** @type {NodeListOf<HTMLElement>} */
  const modeButtons = document.querySelectorAll('[data-save-mode]');
  /** @type {NodeListOf<HTMLElement>} */
  const ghostButtons = document.querySelectorAll('[data-save-ghost]');

  // Typing a name must not reach the game's key handlers (W/A/S/D, R, Esc).
  // Escape is left alone so it still closes the menu.
  const nameInput = /** @type {HTMLInputElement} */ ($('new-save-name'));
  for (const type of /** @type {const} */ (['keydown', 'keyup', 'keypress'])) {
    nameInput.addEventListener(type, event => { if (event.key !== 'Escape') event.stopPropagation(); });
  }
  nameInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); $('new-save-next').click(); }
  });
  // Says which characters won't be kept, instead of dropping them silently.
  function showNameFeedback() {
    const bad = disallowedNameChars(nameInput.value);
    nameInput.ariaInvalid = String(bad.length > 0);
    setStatus('save-status', bad.length ? `Can’t use ${bad.join(' ')} in names. ${NAME_HINT}.` : '', bad.length > 0);
  }
  nameInput.addEventListener('input', showNameFeedback);

  // A new rider starts in their gender's starter gear with a random hair
  // cut, colour and beard, leaning to the gender picked. Until the style is
  // changed by hand, picking another gender rolls new hair; a new skin tone
  // keeps it.
  let creatorStart = DEFAULT_LOOK;
  let creatorTouched = false;
  const rollCreatorLook = (identity, options) => {
    const { hair, hairColor, beard } = randomLook(identity);
    creatorStart = { ...starterLook(identity.gender, identity.skin), hair, hairColor, beard };
    creator.setLook(creatorStart, options);
  };
  const identityPicker = createIdentityPicker($('new-save-identity'), {
    ...customizerHooks,
    onChange: identity => {
      if (!creatorTouched && identity.gender !== creatorStart.gender) rollCreatorLook(identity);
      else {
        const look = keepIdentity(creator.look(), identity);
        if (!creatorTouched) creatorStart = look;
        creator.setLook(look);
      }
    }
  });
  const creator = createCustomizer($('new-save-look'), {
    ...customizerHooks,
    onChange: look => { creatorTouched = !sameLook(look, creatorStart); }
  });
  creator.actions.append($('create-save'));

  function showStep(step) {
    $('new-save-identity-step').hidden = step !== 1;
    $('new-save-style-step').hidden = step !== 2;
    creator.actions.hidden = step !== 2;
    $('new-save-next-bar').hidden = step !== 1;
    for (const shown of [1, 2]) {
      const tab = $('new-save-step-' + shown);
      if (step === shown) tab.setAttribute('aria-current', 'step');
      else tab.removeAttribute('aria-current');
    }
    $('new-save-title').textContent = step === 1 ? 'Who are you?' : 'Pick your style';
    if (step === 2) creator.refresh();
  }

  /** The rider's name, checked before moving on; null (and a marked field) if it won't do. */
  function checkName() {
    const name = cleanRiderName(nameInput.value);
    // Characters that won't do are named as they are typed (see the name's input listener).
    const bad = disallowedNameChars(nameInput.value).length > 0;
    if (name && !bad) return name;
    if (!bad) setStatus('save-status', 'Name your rider first.', true);
    showStep(1);
    nameInput.ariaInvalid = 'true';
    nameInput.focus();
    return null;
  }

  function setSaveMode(mode) {
    saveMode = onlineAvailable ? mode : 'offline';
    const online = saveMode === 'online';
    modeButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.saveMode === saveMode));
    });
    $('save-mode').hidden = !onlineAvailable;
    $('save-login').hidden = !onlineAvailable;
    // Only online riders are asked: the world's best is what they signed up to chase.
    $('save-ghost').hidden = !online;
    $('save-mode-help').textContent = online
      ? 'Your name is yours alone on the world leaderboard. Sign in with a passkey (fingerprint, face or device PIN) to back up your progress.'
      : 'Stays in this browser only: no world leaderboard, and clearing site data deletes it. You can take it online later from Riders.';
  }

  function setGhost(mode) {
    ghost = mode;
    ghostButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.saveGhost === mode));
    });
  }

  /** Starts a new rider for the slot at `index`, before the screen is shown. */
  function start(index) {
    slot = index;
    $('new-save-slot-label').textContent = 'SAVE SLOT ' + (index + 1);
    nameInput.value = '';
    showNameFeedback();
    setStatus('save-login-status', '');
    // A new rider starts online, on the world leaderboard with their progress
    // backed up; setSaveMode falls back to offline where passkeys aren't
    // available.
    setSaveMode('online');
    setGhost(DEFAULT_PREFERENCES.ghost);
    // The skin tone starts random too; the player can pick another.
    const skins = itemsForSlot('skin');
    const identity = { gender: DEFAULT_LOOK.gender, skin: skins[Math.floor(Math.random() * skins.length)].id };
    identityPicker.setIdentity(identity);
    creatorTouched = false;
    rollCreatorLook(identity, { tab: 'hair' });
    showStep(1);
  }

  async function createOnlineSave(name) {
    setBusy(true);
    setStatus('save-status', 'Confirm with your passkey…');
    try {
      const look = creator.look();
      const { token, player } = await registerRider(name, look);
      const save = createSave(slot, look, trails.length, player.name, { playerId: player.id, token }, ghost);
      if (!save) {
        // The passkey exists now, so the rider is not lost: it logs in like any other.
        showRiders();
        setStatus('riders-status', `Rider “${player.name}” was created, but slot ${slot + 1} is full. Log in with your passkey to use it.`, true);
        return;
      }
      useSave(slot, save);
      onCreated();
    } catch (error) {
      setStatus('save-status', accountErrorText(error), true);
      if (error.message === 'name taken' || error.message === 'name not allowed' || error.message === 'invalid name') {
        showStep(1);
        nameInput.ariaInvalid = 'true';
        nameInput.focus();
      }
    } finally {
      setBusy(false);
    }
  }

  modeButtons.forEach(button => button.addEventListener('click', () => {
    setSaveMode(button.dataset.saveMode);
    showNameFeedback();
  }));
  ghostButtons.forEach(button => button.addEventListener('click', () => setGhost(button.dataset.saveGhost)));
  function showStyleStep() {
    if (!checkName()) return;
    setStatus('save-status', '');
    showStep(2);
    select($('new-save-look').querySelector('.look-tab[aria-selected="true"]'), { scroll: false });
    $('menu-save-view').scrollIntoView?.({ block: 'start' });
  }
  $('new-save-next').addEventListener('click', showStyleStep);
  $('new-save-step-2').addEventListener('click', showStyleStep);
  $('new-save-step-1').addEventListener('click', () => showStep(1));
  $('create-save').addEventListener('click', () => {
    if (isBusy()) return;
    const name = checkName();
    if (!name) return;
    if (saveMode === 'online') { createOnlineSave(name); return; }
    const save = createSave(slot, creator.look(), trails.length, name);
    if (!save) { showRiders(); return; }
    useSave(slot, save);
    onCreated();
  });

  return { start, actions: creator.actions };
}
