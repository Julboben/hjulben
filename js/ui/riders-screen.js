// @ts-check
// The Riders screen: the save slots, each with its rider and what can be done
// with them, and the account requests behind it: logging in, taking an
// offline rider online and deleting one for good. New riders are made on a
// screen of their own (see rider-creator.js).
import { accountErrorText, deleteRider, loginRider, passkeysSupported, queueSaveSync, registerRider } from '../account.js';
import { clamp } from '../config.js';
import { isSandbox } from '../local-store.js';
import { dropPendingRuns, flushPendingRuns, queuePendingRun, refreshMyStandings } from '../online-leaderboard.js';
import { RIDE_VERSION } from '../ride.js';
import { $, riderLook, session, trailKey, unlockedOf } from '../state.js';
import { deleteSave, linkSave, loadSaveSlots, readGhost, restoreOnlineSave, saveActiveSlot } from '../storage.js';
import { bonusTrailEntries, officialTrailEntries, trails } from '../trails.js';
import { genderBadge } from './customizer.js';
import { setStatus } from './status-line.js';

/** The pixel cross on a rider's delete button. */
function closeIcon() {
  const icon = document.createElement('span');
  icon.dataset.icon = 'close';
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

/**
 * @param {{
 *   isShown: () => boolean,
 *   select: (control: HTMLElement | null) => void,
 *   riderAvatar: (look: any) => HTMLElement,
 *   askConfirm: (question: { icon: string, badge: string, title: string, text: string, confirm: string, keep: string, danger?: boolean }) => Promise<boolean>,
 *   goHome: () => void,
 *   onNewRider: (index: number) => void,
 *   onRiderChange: () => void,
 *   onSlotFreed: () => void
 * }} hooks `isShown` is whether the screen is open, `select` moves the
 *   menu's selection, `onNewRider` makes a rider for the slot at `index`,
 *   `onRiderChange` hears that another rider is the active one, and
 *   `onSlotFreed` that one who wasn't has gone
 */
export function createRidersScreen({ isShown, select, riderAvatar, askConfirm, goHome, onNewRider, onRiderChange, onSlotFreed }) {
  // Sandbox riders are throwaway, so they never get an online account.
  const onlineAvailable = passkeysSupported() && !isSandbox();
  /** True while a passkey prompt or account request is in flight. */
  let busy = false;

  /** Holds back everything that asks for a passkey while one request is in flight. */
  function setBusy(now) {
    busy = now;
    for (const id of ['create-save', 'save-login-button', 'riders-login-button']) /** @type {HTMLButtonElement} */ ($(id)).disabled = busy;
    /** @type {NodeListOf<HTMLButtonElement>} */ ($('save-slots').querySelectorAll('.link-save')).forEach(button => { button.disabled = busy; });
  }

  /** Rides as the rider in slot `index` from now on. */
  function selectSlot(index) {
    session.activeSaveSlot = clamp(index, 0, session.saveSlots.length - 1);
    saveActiveSlot(session.activeSaveSlot);
    session.saveGame = session.saveSlots[session.activeSaveSlot];
    session.unlockedTrail = unlockedOf(session.saveGame);
    session.look = riderLook();
    onRiderChange();
    refreshMyStandings();
  }

  /** Puts a rider just created or logged in into slot `index` and rides as them. */
  function useSave(index, save) {
    session.saveSlots[index] = save;
    selectSlot(index);
    queueSaveSync(save);
  }

  /** Frees a slot on this device and moves on to another rider if it was the active one. */
  function removeSlot(index) {
    deleteSave(index, trails.length);
    session.saveSlots[index] = null;
    if (index === session.activeSaveSlot) {
      const fallback = session.saveSlots.findIndex(Boolean);
      selectSlot(fallback >= 0 ? fallback : index);
    } else onSlotFreed();
    requestAnimationFrame(() => select($('save-slots').children[index]?.querySelector('.save-slot')));
  }

  /**
   * Frees a slot, once the player says so. An online rider keeps their
   * account, so the question says what goes and what stays.
   */
  async function deleteSlot(index) {
    const save = session.saveSlots[index];
    if (!save) return;
    const account = Boolean(save.token || save.online);
    const sure = await askConfirm({
      icon: 'helmet', badge: 'RIDERS',
      title: account ? `Remove ${save.name} from this device?` : `Delete ${save.name}?`,
      text: account
        ? `${save.name} stays on the world board with every time. Log in with ${save.name}’s passkey to ride here again.`
        : `${save.name}’s progress, best times and look on this device are deleted. This can’t be undone.`,
      confirm: account ? 'Remove from device' : 'Delete rider',
      keep: `Keep ${save.name}`, danger: true,
    });
    if (sure && session.saveSlots[index] === save) removeSlot(index);
  }

  /**
   * Deletes an online rider for good: on the server (name, cloud save,
   * passkeys and world-board runs) and then from this device. The rider
   * confirms with their passkey; deleting the slot alone keeps the account.
   */
  async function deleteOnlineRider(index) {
    const save = session.saveSlots[index];
    if (!save?.token || busy) return;
    const sure = await askConfirm({
      icon: 'satellite', badge: 'WORLD BOARD',
      title: `Delete ${save.name} for good?`,
      text: `${save.name}’s name, cloud save and every world board time are deleted on all devices. The name becomes free for anyone.`,
      confirm: 'Delete for good', keep: `Keep ${save.name}`, danger: true,
    });
    if (!sure || session.saveSlots[index] !== save || busy) return;
    setBusy(true);
    setStatus('riders-status', 'Confirm with ' + save.name + '’s passkey…');
    try {
      await deleteRider(save.token);
      dropPendingRuns(save.playerId);
      removeSlot(index);
      setStatus('riders-status', save.name + ' has been deleted from the world board. The name is free again.');
    } catch (error) {
      setStatus('riders-status', accountErrorText(error), true);
    } finally {
      setBusy(false);
      build();
    }
  }

  /** Signs in with a passkey and puts that rider into a slot, with their cloud save and ghosts. */
  async function logIn(statusId) {
    if (busy) return;
    setBusy(true);
    setStatus(statusId, 'Choose your passkey…');
    try {
      const account = await loginRider();
      const index = restoreOnlineSave(trails.length, account);
      if (index < 0) {
        setStatus(statusId, 'All rider slots are full. Delete a rider, then log in again.', true);
        return;
      }
      session.saveSlots = loadSaveSlots(trails.length);
      useSave(index, session.saveSlots[index]);
      goHome();
    } catch (error) {
      setStatus(statusId, accountErrorText(error), true);
    } finally {
      setBusy(false);
    }
  }

  /** Claims an offline save's name online, then sends its best runs to the world board. */
  async function goOnline(index) {
    const save = session.saveSlots[index];
    if (!save || save.token || busy) return;
    setBusy(true);
    setStatus('riders-status', 'Confirm with your passkey…');
    try {
      const { token, player } = await registerRider(save.name, save.look);
      const linked = linkSave(index, trails.length, { playerId: player.id, token, name: player.name });
      session.saveSlots[index] = linked;
      if (index === session.activeSaveSlot) session.saveGame = linked;
      queueSaveSync(linked);
      build();
      setStatus('riders-status', `${linked.name} is online. Sending best runs…`);
      // The best runs go through the waiting queue: the server takes only so
      // many a minute, and whatever it can't take now is sent later.
      let queued = 0;
      for (const entry of [...officialTrailEntries, ...bonusTrailEntries]) {
        const key = trailKey(entry);
        const ghost = readGhost(key);
        // Ghosts are shared by every save on this device, so only send the
        // one that set this save's best time, and never one the game ran in
        // slow motion for.
        if (!ghost || ghost.physics !== RIDE_VERSION || ghost.slow || ghost.time !== linked.bestTimes[key]) continue;
        if (queuePendingRun(key, { look: linked.look, playerId: linked.playerId, time: ghost.time, run: { inputs: ghost.inputs, seed: ghost.seed, physics: ghost.physics, device: ghost.device } })) queued++;
      }
      const sent = await flushPendingRuns(id => session.saveSlots.find(save => save?.playerId === id)?.token ?? null);
      const waiting = queued - sent;
      setStatus('riders-status', `${linked.name} is online.`
        + (sent ? ` ${sent} best ${sent === 1 ? 'run is' : 'runs are'} on the world leaderboard.` : '')
        + (waiting > 0 ? ` ${waiting} more will be sent shortly.` : ''));
    } catch (error) {
      setStatus('riders-status', error.message === 'name taken'
        ? `“${save.name}” is already taken online. If it’s yours, log in below; otherwise create a new online rider.`
        : accountErrorText(error), true);
    } finally {
      setBusy(false);
    }
  }

  /** Lists the slots, while the screen is open. */
  function build() {
    if (!isShown()) return;
    const rows = session.saveSlots.map((save, index) => {
      const row = document.createElement('div');
      row.className = 'save-slot-row';
      const button = document.createElement('button');
      button.className = 'save-slot';
      button.setAttribute('aria-pressed', String(Boolean(save) && index === session.activeSaveSlot));
      const active = save && index === session.activeSaveSlot ? ' · ACTIVE' : '';
      const mode = save ? (save.token ? ' · ONLINE' : save.online ? ' · SIGNED OUT' : ' · OFFLINE') : '';
      const gender = save?.look.gender === 'female' ? 'female' : 'male';
      const copy = document.createElement('span');
      copy.className = 'save-slot-copy';
      const label = document.createElement('span');
      label.className = 'save-label';
      label.textContent = 'SLOT ' + (index + 1) + active + mode;
      const title = document.createElement('strong');
      const detail = document.createElement('small');
      if (save) {
        // The rider's gender before their name, in the creator's symbols.
        const nameLine = document.createElement('span');
        nameLine.className = 'save-slot-name';
        const genderMark = genderBadge(gender);
        const spoken = document.createElement('span');
        spoken.className = 'sr-only';
        spoken.textContent = ', ' + gender;
        title.append(save.name, spoken);
        nameLine.append(genderMark, title);
        const next = unlockedOf(save);
        detail.textContent = (next + 1) + ' / ' + trails.length + ' trails · ' + trails[next].name;
        copy.append(label, nameLine, detail);
        button.append(riderAvatar(save.look), copy);
      } else {
        const avatar = document.createElement('span');
        avatar.className = 'save-avatar empty';
        const plus = document.createElement('span');
        plus.dataset.icon = 'plus';
        plus.setAttribute('aria-hidden', 'true');
        avatar.append(plus);
        title.textContent = 'NEW RIDER';
        detail.textContent = 'Start a fresh career in this slot';
        copy.append(label, title, detail);
        button.append(avatar, copy);
      }
      button.addEventListener('click', () => {
        if (save) { selectSlot(index); goHome(); return; }
        onNewRider(index);
      });
      row.append(button);
      if (save && !save.token && onlineAvailable) {
        // A signed-out online rider logs back in; an offline one claims its name.
        const link = document.createElement('button');
        link.className = 'link-save';
        link.type = 'button';
        link.textContent = save.online ? 'LOG IN' : 'GO ONLINE';
        link.disabled = busy;
        link.setAttribute('aria-label', (save.online ? 'Log ' + save.name + ' back in' : 'Take ' + save.name + ' online') + ' with a passkey');
        link.addEventListener('click', () => (save.online ? logIn('riders-status') : goOnline(index)));
        row.classList.add('has-link');
        row.append(link);
      }
      if (save?.token && onlineAvailable) {
        // × only frees the slot; this removes the rider from the server too.
        const erase = document.createElement('button');
        erase.className = 'link-save delete-online';
        erase.type = 'button';
        erase.textContent = 'DELETE ONLINE';
        erase.disabled = busy;
        erase.setAttribute('aria-label', 'Delete ' + save.name + ' from the world board, for good');
        erase.addEventListener('click', () => deleteOnlineRider(index));
        row.classList.add('has-link');
        row.append(erase);
      }
      if (save) {
        const remove = document.createElement('button');
        remove.className = 'delete-save';
        remove.type = 'button';
        remove.append(closeIcon());
        remove.dataset.slot = String(index);
        remove.setAttribute('aria-label', 'Delete save slot ' + (index + 1));
        remove.addEventListener('click', () => deleteSlot(index));
        row.append(remove);
      }
      return row;
    });
    $('save-slots').replaceChildren(...rows);
  }

  $('save-login-button').addEventListener('click', () => logIn('save-login-status'));
  $('riders-login-button').addEventListener('click', () => logIn('riders-status'));
  $('riders-login').hidden = !onlineAvailable;
  if (onlineAvailable) {
    $('menu-first-ride').querySelector('small').textContent = 'New rider, or log in with your passkey';
    $('menu-riders').querySelector('small').textContent = 'Switch, add or log in';
  }

  return { build, useSave, setBusy, isBusy: () => busy, onlineAvailable };
}
