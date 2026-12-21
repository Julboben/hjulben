// @ts-check
import { officialTrailEntries, bonusTrailEntries, customTrailEntries } from './trails.js';
import { createRide, stepRide, RIDE_VERSION } from './ride.js';
import { decodeInputs } from './replay-codec.js';
import { cleanRiderName } from './rider-name.js';
import { readGhost } from './storage.js';
import { fetchWorldGhost, fetchRiderGhost } from './online-leaderboard.js';
import { lookOf, lookParts } from './cosmetics.js';
import { $, session, currentTrailEntry, trailKey, runTimeText, trailMarker, isRankedSource, bonusUnlock, ghostMode } from './state.js';

/** Decode a run for either a replay or a ghost. Older runs have no saved look. */
function playback(data) {
  const look = data.look || data.rider ? lookOf(data) : session.look;
  return { data, inputs: decodeInputs(data.inputs), look };
}

/** Skip the idle lead-in and, for a late world ghost, the steps already ridden. */
export function startPlayback(ride, run, catchUp = 0) {
  const lead = Math.min((run.data.startStep || 0) + catchUp, run.inputs.length);
  for (let index = 0; index < lead; index++) stepRide(ride, run.inputs[index]);
  return lead;
}

export function createReplay({ entry = null, data, name }) {
  if (!data || data.physics !== RIDE_VERSION) return;
  const source = entry ? entry.source : session.activeTrail.source;
  const index = !entry ? session.activeTrail.index
    : source === 'official' ? officialTrailEntries.indexOf(entry)
      : source === 'bonus' ? bonusTrailEntries.indexOf(entry)
        : customTrailEntries.indexOf(entry);
  if (index < 0 && source !== 'playtest') return;
  return { source, index, ...playback(data), step: 0, name: name || 'Replay' };
}

export function createGhostRace({ menu, overlay, riddenSteps, startFresh, startChallenge }) {
  /**
   * The ghost riding along: the player's own best, the world's best or a rival's.
   * @type {{ ride: any, inputs: any[], index: number, data: any, look: any, kind: 'own' | 'world' | 'rival' } | null}
   */
  let ghost = null;
  /** The world rider just ahead of the last finished run, for Race on the results. @type {{ key: string, name: string, time: number } | null} */
  let chase = null;
  /**
   * A world rider the player chose to race on a trail: their ghost replaces
   * the usual one on every ride there, until the player leaves the trail.
   * @type {{ key: string, name: string, data: any } | null}
   */
  let rival = null;

  /**
   * 'on' races your own best run; 'world' the fastest of that and the world's
   * best. A rival chosen from the results is raced whatever the setting.
   */
  function loadGhost(trail, playtestBest) {
    ghost = null;
    if (rival && !(isRankedSource(session.activeTrail.source) && trailKey(currentTrailEntry()) === rival.key)) rival = null;
    if (rival) { useGhost(trail, rival.data, 'rival'); return; }
    const mode = ghostMode();
    if (mode === 'off') return;
    useGhost(trail, session.activeTrail.source === 'playtest' ? playtestBest : readGhost(trailKey(currentTrailEntry())), 'own');
    if (mode !== 'world' || !isRankedSource(session.activeTrail.source)) return;
    const ride = session.ride;
    fetchWorldGhost(trailKey(currentTrailEntry())).then(world => {
      // The player may have restarted, switched trail or changed the setting meanwhile.
      if (!world || session.ride !== ride || ghostMode() !== 'world') return;
      if (ghost && ghost.data.time <= world.time) return;
      // Steps the ghost would already have taken alongside the player.
      useGhost(trail, world, 'world', ride.started ? riddenSteps() : 0);
      overlay.setGhost(ghostLabel(), ride.started);
    });
  }

  function useGhost(trail, data, kind, catchUp = 0) {
    if (!data || data.physics !== RIDE_VERSION) return;
    const run = playback(data);
    const ride = createRide(trail, { seed: data.seed, helmet: lookParts(run.look).helmet });
    ghost = { ride, ...run, index: startPlayback(ride, run, catchUp), kind };
  }

  /** Which ghost rides along, who rode it and their time, for the HUD. */
  function ghostLabel() {
    return ghost && { kind: ghost.kind, name: ghost.data.name ?? null, time: ghost.data.time };
  }

  /** Whether the ghost is still on its way to the finish, with inputs left to play. */
  function ghostRiding() {
    return ghost !== null && ghost.ride.status === 'running' && ghost.index < ghost.inputs.length;
  }

  function stepGhost(started) {
    if (ghost && started && ghost.index < ghost.inputs.length) stepRide(ghost.ride, ghost.inputs[ghost.index++]);
    else if (ghost && ghost.index >= ghost.inputs.length && ghost.ride.status === 'crashed') stepRide(ghost.ride, {});
  }

  /** Rides the trail again against the ghost of the world rider just ahead. */
  async function raceRival() {
    const button = /** @type {HTMLButtonElement} */ ($('race-rival'));
    if (session.state !== 'won' || !chase || button.disabled) return;
    const { key, name, time } = chase;
    // While the ghost downloads the button says so, with the wheel for its flag.
    const label = [...button.childNodes];
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.dataset.iconBefore = 'wheel-spin';
    button.replaceChildren('Loading ghost');
    const data = await fetchRiderGhost(key, name, time);
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.dataset.iconBefore = 'flag';
    button.replaceChildren(...label);
    // The player may have moved on while the run was on its way.
    if (session.state !== 'won' || chase?.key !== key || chase.name !== name) return;
    if (data?.physics !== RIDE_VERSION) {
      overlay.toast('Couldn’t load ' + name + '’s run · Try again', 4000);
      return;
    }
    rival = { key, name, data };
    startFresh();
  }

  /**
   * Asks whether to race the rider a challenge link names on its trail, once
   * their run has arrived, and races their ghost as the results' Race button
   * does. A player without a rider is sent to make one: a new rider starts
   * on the first trail, so a challenge there waits on it with the ghost, and
   * one further on says the trail is locked. A trail still locked for a
   * rider stays locked.
   * @param {{ trail: string, rider: string }} link
   */
  async function openChallenge(link) {
    const shipped = [...officialTrailEntries, ...bonusTrailEntries];
    const at = shipped.findIndex(entry => entry.id === link.trail);
    const rider = cleanRiderName(link.rider);
    if (at < 0 || !rider) {
      overlay.toast('That challenge is for a trail this version of the game doesn’t have', 5000);
      return;
    }
    const entry = shipped[at];
    const key = trailKey(entry);
    // Not known until the run arrives, so nothing for the cache to compare.
    const data = await fetchRiderGhost(key, rider, 0);
    // The player may have set off on a ride meanwhile.
    if (session.state !== 'menu') return;
    const official = entry.source === 'official';
    const index = official ? at : at - officialTrailEntries.length;
    const name = data?.name ?? rider;
    const where = `${trailMarker(at)} ${entry.name}`;
    /** @param {{ text: string, confirm: string }} question */
    const ask = question => menu.askConfirm({ icon: 'flag', badge: 'CHALLENGE', title: `${name} dares you`, keep: 'Not now', ...question });
    if (data?.physics !== RIDE_VERSION) {
      const text = `Couldn’t load ${name}’s run on ${where}. Check your connection, or ask for a new link.`;
      if (await ask({ text, confirm: 'Try Again' })) openChallenge(link);
      return;
    }
    const target = `Beat ${runTimeText(data.time)} on ${where}.`;
    if (official && !session.saveGame) {
      // Any trail but the first is still locked for a new rider, and riding
      // another trail drops the ghost, so only the first can wait for them.
      const text = index === 0 ? `${target} Make a rider first, and their ghost rides with you there.`
        : `${target} Make a rider first: it opens after ${officialTrailEntries[index - 1].name} in the career.`;
      if (!await ask({ text, confirm: 'Pick a Rider' })) return;
      if (index === 0) rival = { key, name, data };
      menu.showView('riders');
      return;
    }
    const bonus = official ? null : bonusUnlock(entry);
    if (official ? index > session.unlockedTrail : !bonus.open) {
      const text = official ? `${target} It opens after ${officialTrailEntries[index - 1].name} in the career.` : `${target} It’s still locked: ${bonus.hint.toLowerCase()}.`;
      if (await ask({ text, confirm: 'See Trails' })) menu.showTrails(entry.source);
      return;
    }
    if (!await ask({ text: `${target} Their run rides beside you as a ghost.`, confirm: `Race ${name}` }) || session.state !== 'menu') return;
    rival = { key, name, data };
    // The ride belongs to this rider, as one started from the menu does, so
    // the menu offers to resume it.
    session.rideSaveId = session.saveGame?.createdAt ?? null;
    startChallenge(official, index);
  }

  return {
    loadGhost, ghostLabel, ghostRiding, stepGhost, openChallenge, raceRival,
    get ghost() { return ghost; },
    get rivalName() { return rival?.name; },
    setChase(target) { chase = target; },
    clearGhost() { ghost = null; },
  };
}
