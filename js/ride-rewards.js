// @ts-check
import { trails, takeEditorFeats } from './trails.js';
import { recordAchievements, recordNisse } from './storage.js';
import { editorProgress, eggAchievements, eventAchievements, newlyEarned, statGains } from './achievements.js';
import { queueSaveSync } from './account.js';
import { gearCard, newlyUnlockedItems } from './cosmetics.js';
import { session, currentTrailEntry, nisseKey, progressOf, newlyOpenedBonusTrails } from './state.js';
import { notify } from './notifications.js';

export function createRideRewards({ menu, overlay, playtestTrail, canEarn }) {
  /** Achievements from an easter egg (see easter-eggs.js). */
  function egg(name) {
    earn(eggAchievements(name));
  }

  /**
   * Gives the active rider the Trail Maker achievements for what the editor
   * did since. They wait for a rider, and playtests leave them for the game.
   */
  function claimEditorFeats() {
    if (!session.saveGame || playtestTrail) return;
    const { ids, gains } = editorProgress(takeEditorFeats());
    earn(ids, gains);
  }

  /** Lifetime stats and achievements from a ride event or feat. */
  function trackAchievements(event) {
    const gains = statGains(event), ids = eventAchievements(event);
    if (gains || ids.length) earn(ids, gains ?? {});
  }

  /**
   * Gives the active save the achievements in `ids` and adds `gains` to its
   * lifetime stats, then announces every achievement that is new since
   * `before`, including career and stat ones the change completed, and the
   * gear the run or those achievements won. Without a
   * save nothing is kept: achievements belong to a rider. Editor playtests
   * never count, like their times.
   * @param {string[]} ids
   * @param {Record<string, number>} [gains]
   */
  function earn(ids, gains = {}, before = progressOf(session.saveGame)) {
    const { saveGame } = session;
    if (!saveGame || !before || !canEarn()) return;
    const fresh = ids.filter(id => !before.has(id));
    if (fresh.length || Object.keys(gains).length) {
      const updated = recordAchievements(session.activeSaveSlot, trails.length, fresh, gains);
      if (updated) Object.assign(saveGame, updated);
    }
    const after = progressOf(saveGame);
    const earned = newlyEarned(before, after);
    const { playerId } = saveGame;
    for (const achievement of earned) {
      overlay.achievement(achievement);
      notify({
        key: `achievement:${playerId}:${achievement.id}`, playerId, label: 'ACHIEVEMENT UNLOCKED',
        title: achievement.name, text: achievement.blurb, icon: achievement.icon, opens: { view: 'achievements' },
      });
    }
    // The gear the run or those achievements won (see unlocks.js), for the Garage.
    const won = newlyUnlockedItems(before, after);
    for (const item of won) {
      const card = gearCard(item);
      overlay.gear(card);
      notify({
        key: `gear:${playerId}:${item.slot}:${item.id}`, playerId, label: 'NEW GEAR',
        title: card.name, text: card.blurb, icon: card.icon, opens: { view: 'garage' },
      });
    }
    // Bonus trails have no card of their own; the trail list shows them open.
    for (const entry of newlyOpenedBonusTrails(before, after)) {
      notify({
        key: `bonus:${playerId}:${entry.id}`, playerId, label: 'BONUS TRAIL OPEN',
        title: entry.name, text: 'Ride it from the Bonus tab in Trails.', icon: 'unlock', opens: { view: 'trails', tab: 'bonus' },
      });
    }
    // Earned in the menu: its "earned" count is on screen.
    if ((earned.length || won.length) && menu.isOpen()) menu.updateDashboard();
    if (fresh.length || Object.keys(gains).length || earned.length) queueSaveSync(saveGame);
  }

  /** Whether the active rider has already found this trail's nisse. A playtest always shows it. */
  function nisseFound() {
    if (session.activeTrail.source === 'playtest') return false;
    const entry = currentTrailEntry();
    return Boolean(entry && session.saveGame?.nisse?.[nisseKey(entry)]);
  }

  /**
   * Remembers that the rider found this trail's nisse, then gives them any
   * career achievement that completes (finding every official one). Like
   * achievements it belongs to a rider, and playtests and replays don't count.
   */
  function findNisse() {
    const { saveGame } = session;
    if (!saveGame || !canEarn()) return;
    const entry = currentTrailEntry();
    if (!entry) return;
    const before = progressOf(saveGame);
    const key = nisseKey(entry);
    if (!recordNisse(session.activeSaveSlot, trails.length, key)) return;
    saveGame.nisse = { ...saveGame.nisse, [key]: Date.now() };
    notify({
      key: `nisse:${saveGame.playerId}:${key}`, playerId: saveGame.playerId, label: 'NISSE FOUND',
      title: entry.name, text: `You found the nisse hiding on ${entry.name}.`, icon: 'nisse', opens: { view: 'trails', tab: entry.source },
    });
    earn([], {}, before);
    queueSaveSync(saveGame);
  }

  return { egg, claimEditorFeats, trackAchievements, earn, nisseFound, findNisse };
}
