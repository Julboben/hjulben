// @ts-check
// In-game DOM: HUD pills, toast, pause screen and the results screen.
import { $, timeText, runTimeText, deltaText, pointsText, reducedMotion } from "../state.js";
import { MEDALS, medalWon, normalizeAuthor } from "../trail-schema.js";
import { markMedal, medalItems } from "./medals.js";
import { createMedalSeal } from "./medal-seal.js";
import { playAgain, sparkleBurst } from "./flourish.js";
import { keyTextNodes, keyTextWords } from "./key-text.js";
import { createRunSharing } from "./share-run.js";
import { passedRider, runStory } from "../share-story.js";
import { WORLD_TOP, rankingNews } from "../online-leaderboard.js";

// The world rank counts up in at most this many steps, each this many seconds.
const RANK_TICKS = 8;
const RANK_TICK = 0.08;
// The rider's row climbing past another (ladder-climb in css/game/results.css), in ms:
// when it is half way, where the two swap ranks, when it is in place, and the
// pause before the world rank takes its turn.
const CLIMB_HALF = 470;
const CLIMB_DONE = 710;
const CLIMB_REST = 300;

/**
 * @param {{ onDismiss?: () => void, onCard?: (card: { opens: string }) => void }} [hooks]
 *   onDismiss: the results were closed by the browser (a second Escape, or a
 *   phone's back gesture) rather than by the game; without it they are simply
 *   shown again. onCard: an achievement or gear card came on screen.
 */
export function createOverlay({ onDismiss, onCard } = {}) {
  const dialog = /** @type {HTMLDialogElement} */ ($("overlay"));
  const toasts = /** @type {HTMLElement} */ (document.querySelector(".toast-stack"));
  const toastHome = /** @type {HTMLElement} */ (toasts.parentElement);
  const toastNext = toasts.nextSibling;
  // The menu button, which stays usable over the results as over the pause screen.
  const actions = /** @type {HTMLElement} */ (document.querySelector(".game-actions"));
  const actionsHome = /** @type {HTMLElement} */ (actions.parentElement);
  const actionsNext = actions.nextSibling;
  // Escape opens the menu (handled by the game), never just the dialog.
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  // Browsers honour that once; a close request after it closes the dialog
  // anyway, which would leave the game on its results with nothing on screen.
  let wantOpen = false;
  dialog.addEventListener("close", () => {
    if (!wantOpen) return;
    if (onDismiss) { wantOpen = false; onDismiss(); return; }
    requestAnimationFrame(() => { if (wantOpen && !dialog.open) dialog.showModal(); });
  });

  /**
   * The modal sits in the top layer and makes the rest of the page inert;
   * toasts move in with it to stay visible, and the menu button to stay
   * usable, pinned to the game's corner (see .overlay > .game-actions).
   */
  function openDialog() {
    wantOpen = true;
    if (!dialog.open) dialog.showModal();
    pinToGame(dialog);
    dialog.append(toasts, actions);
    raiseAchievement();
  }

  function closeDialog() {
    wantOpen = false;
    if (dialog.open) dialog.close();
    if (toasts.parentElement !== toastHome) toastHome.insertBefore(toasts, toastNext);
    if (actions.parentElement !== actionsHome) actionsHome.insertBefore(actions, actionsNext);
  }

  /** The top layer is the whole window, so what sits on it is pinned to the game's corner. */
  function pinToGame(/** @type {HTMLElement} */ element) {
    const game = $("game").getBoundingClientRect();
    element.style.setProperty("--game-top", game.top + "px");
    element.style.setProperty("--game-right", window.innerWidth - game.right + "px");
  }
  window.addEventListener("resize", () => { if (dialog.open) pinToGame(dialog); });

  const sharing = createRunSharing({ toast });
  const seal = createMedalSeal(/** @type {HTMLCanvasElement} */ ($("medal-seal")));
  $("share-run").addEventListener("click", () => sharing.share($("share-run")));

  /** @type {{ gold: number, silver: number, bronze: number } | null} */
  let medalTimes = null;
  /** The trail being ridden, for the share card: its name and its number, none for a custom trail. */
  let trailName = "";
  /** @type {string | null} */
  let trailMarker = null;
  let shownMedal = "";
  // The next medal waiting to show while the one before turns over.
  let medalTurn = 0;
  // The next step of the world rank counting up (see showRanking).
  let rankTick = 0;
  // The next step of the rider's row climbing the ladder (see climbLadder).
  let climbStep = 0;
  let lastSeconds = -1,
    lastTimer = "",
    lastFacing = 0,
    toastUntil = 0,
    splitUntil = 0,
    achievementUntil = 0;
  // When the ghost's label fades: Infinity while it waits for the rider to
  // set off, 0 when nothing is due.
  let ghostFadeAt = 0;
  /** @type {{ label: string, name: string, blurb: string, icon: string, opens: string }[]} cards waiting for their turn on screen */
  const achievementQueue = [];

  /**
   * @param {{ gold: number, silver: number, bronze: number } | null} [medals]
   *   the trail's medal times; the HUD shows the best one still in reach
   */
  function setTrail(name, marker, total, medals = null) {
    medalTimes = medals;
    shownMedal = "";
    clearTimeout(medalTurn);
    trailName = name;
    trailMarker = /^C/.test(marker) ? null : marker;
    $("scene-label").textContent = name.toUpperCase();
    $("scene-label").dataset.trailNumber = marker;
    setApples(0, total);
    $("toast").classList.remove("visible");
    toastUntil = 0;
    splitUntil = 0;
    syncTimerDetail();
    lastSeconds = -1;
  }

  /** Marks the HUD while a recorded run plays back; null clears it. */
  function setReplay(name) {
    const label = $("replay-label");
    label.hidden = !name;
    $("replay-name").textContent = name ? "Replay · " + name : "";
  }

  /**
   * Names the ghost being raced under the apple count, or clears it for none:
   * "You" for the player's own best, and the crown for the world's. The label
   * stays until the rider sets off; one for a ghost that arrives when they
   * already have stays a moment, then fades. It is read aloud once.
   * @param {{ kind: "own" | "world" | "rival", name: string | null, time: number } | null} ghost
   */
  function setGhost(ghost, riding = false) {
    const label = $("ghost-label");
    label.hidden = !ghost;
    label.classList.remove("gone");
    ghostFadeAt = !ghost ? 0 : riding ? performance.now() + 2000 : Infinity;
    if (!ghost) return;
    const time = timeText(ghost.time);
    label.dataset.kind = ghost.kind;
    $("ghost-icon").dataset.icon = ghost.kind === "world" ? "crown" : "ghost";
    $("ghost-name").textContent = ghost.kind === "own" ? "You" : riderName(ghost.name);
    $("ghost-time").textContent = time;
    announce(ghost.kind === "own" ? "Racing your best, " + time + "."
      : (ghost.kind === "world" ? "Racing the world best, " : "Racing ") + riderName(ghost.name) + ", " + time + ".");
  }

  /** The rider has set off, so the ghost's label, if still waiting for that, fades. */
  function setOff() {
    if (ghostFadeAt === Infinity) fadeGhost();
  }

  function fadeGhost() {
    ghostFadeAt = 0;
    $("ghost-label").classList.add("gone");
  }

  function setApples(collected, total) {
    const count = $("apple-count");
    const text = collected + " / " + total;
    if (count.textContent !== text) count.textContent = text;
  }

  /** An apple just picked up: the count goes up and its apple hops, and the last one sparkles. */
  function collectApple(collected, total) {
    setApples(collected, total);
    const apple = $("apple-icon");
    playAgain(apple, "hop");
    if (collected === total) sparkleBurst($("apple-pill"), apple, { cell: 2, spots: [[-7, -5, 0], [7, -6, 60], [-6, 6, 120], [8, 5, 40]] });
  }

  function setTimer(seconds) {
    if (seconds === lastSeconds) return;
    lastSeconds = seconds;
    const text = timeText(seconds);
    if (text !== lastTimer) {
      $("timer").textContent = text;
      lastTimer = text;
    }
    setMedalTarget(seconds);
  }

  /**
   * As the clock passes a medal's time, the medal shown turns over, like
   * the medals elsewhere, and comes up as the next one with its time.
   */
  function setMedalTarget(seconds) {
    const medal = medalTimes ? MEDALS.find((name) => seconds <= medalTimes[name]) ?? "none" : "none";
    if (medal === shownMedal) return;
    const target = $("medal-target");
    const turning = MEDALS.includes(shownMedal) && medal !== "none" && !target.hidden && !reducedMotion;
    shownMedal = medal;
    clearTimeout(medalTurn);
    target.classList.remove("turning");
    if (turning) {
      playAgain(target, "turning");
      // Edge on, halfway through medal-target-turn in css/game/ride.css.
      medalTurn = setTimeout(() => showMedalTarget(medal), 120);
    } else if (medal !== "none") showMedalTarget(medal);
    syncTimerDetail();
  }

  function showMedalTarget(medal) {
    const target = $("medal-target");
    const time = timeText(medalTimes[medal]);
    target.dataset.medal = medal;
    target.textContent = time;
    target.setAttribute("aria-label", medal + " medal time " + time);
  }

  /**
   * The slot after the timer holds one thing: a fresh split against the ghost,
   * otherwise the next medal in reach. It hides when there is neither.
   */
  function syncTimerDetail() {
    const splitting = splitUntil > 0;
    $("split").hidden = !splitting;
    $("medal-target").hidden = splitting || shownMedal === "none";
    $("timer-detail").hidden = !splitting && shownMedal === "none";
  }

  /** A toast that names keys, worked out again when the player picks up another device (see refreshToast). @type {(() => import("./key-text.js").KeyText) | null} */
  let toastText = null;
  /** The pixel icon after the toast's message, or none. @type {HTMLElement | null} */
  let toastIcon = null;

  /**
   * @param {import("./key-text.js").KeyText | (() => import("./key-text.js").KeyText)} message
   *   a function for one that names keys, so it can follow the device in use
   * @param {number} [duration]
   * @param {string} [icon] a pixel icon after the message, which arrives with
   *   its own flourish (see .toast-icon in css/game/ride.css)
   * @param {{ sparkle?: boolean }} [options] sparkle: sparkles go off round the icon
   */
  function toast(message, duration = 2600, icon, { sparkle = false } = {}) {
    toastText = typeof message === "function" ? message : null;
    toastIcon = null;
    if (icon) {
      toastIcon = document.createElement("span");
      toastIcon.className = "toast-icon";
      toastIcon.dataset.icon = icon;
      toastIcon.setAttribute("aria-hidden", "true");
    }
    fillToast(typeof message === "function" ? message() : message);
    toastUntil =
      duration === Infinity ? Infinity : performance.now() + duration;
    $("toast").classList.add("visible");
    if (toastIcon && sparkle) sparkleBurst($("toast"), toastIcon, { cell: 2, spots: [[-8, -6, 250], [8, -7, 310], [-7, 6, 370], [9, 5, 280]] });
  }

  /** @param {import("./key-text.js").KeyText} text */
  function fillToast(text) {
    $("toast").replaceChildren(...keyTextNodes(text), ...(toastIcon ? [toastIcon] : []));
  }

  function clearToast() {
    $("toast").classList.remove("visible");
    toastUntil = 0;
    toastText = null;
  }

  /** Names the keys of the device in use in a toast that is still up. */
  function refreshToast() {
    if (toastText && $("toast").classList.contains("visible")) fillToast(toastText());
  }

  const popover = $("achievement-popover");

  /**
   * Announces an earned achievement on its own card, a popover on the top
   * layer, so it shows over the ride, the results and the menu alike and never
   * hides the game's own messages. Several in a row take turns.
   * @param {{ name: string, blurb: import("./key-text.js").KeyText, icon: string }} earned
   */
  function achievement(earned) {
    queueCard({ ...earned, label: "ACHIEVEMENT UNLOCKED", opens: "achievements" });
  }

  /**
   * Announces a rider item won for the Garage, on the same card.
   * @param {{ name: string, blurb: string, icon: string }} item see gearCard in cosmetics.js
   */
  function gear(item) {
    queueCard({ ...item, label: "NEW GEAR", opens: "garage" });
  }

  function queueCard(card) {
    achievementQueue.push(card);
    if (!achievementUntil) nextAchievement(performance.now());
  }

  function nextAchievement(now) {
    const earned = achievementQueue.shift();
    if (earned === undefined) {
      if (popover.matches(":popover-open")) popover.hidePopover();
      achievementUntil = 0;
      return;
    }
    // Which menu view the card opens when tapped there: see game.js.
    popover.dataset.opens = earned.opens;
    $("achievement-popover-label").textContent = earned.label;
    const icon = $("achievement-popover-icon");
    icon.dataset.icon = earned.icon;
    $("achievement-popover-name").textContent = earned.name;
    $("achievement-popover-blurb").replaceChildren(...keyTextNodes(earned.blurb));
    // Shown again for each one, so it slides in again.
    if (popover.matches(":popover-open")) popover.hidePopover();
    placeAchievement();
    popover.showPopover();
    // Its icon pops up as the card slides in, with a few sparkles.
    playAgain(icon, "popping");
    sparkleBurst(popover, icon, { cell: parseFloat(getComputedStyle(icon).getPropertyValue("--px")), spots: [[-7, -5, 180], [7, -6, 240], [-6, 6, 300], [8, 5, 210]] });
    achievementUntil = now + 4000;
    onCard?.(earned);
    announce((earned.opens === "garage" ? "New gear: " : "Achievement earned: ") + earned.name + ". " + keyTextWords(earned.blurb));
  }

  const placeAchievement = () => pinToGame(popover);

  /** A modal opened after the card goes above it on the top layer; this lifts the card back up. */
  function raiseAchievement() {
    if (!popover.matches(":popover-open")) return;
    popover.hidePopover();
    popover.showPopover();
  }

  /** Split against the ghost at an apple: negative is ahead. */
  function split(delta) {
    const split = $("split");
    split.textContent = deltaText(delta);
    split.classList.toggle("ahead", delta <= 0);
    split.classList.toggle("behind", delta > 0);
    splitUntil = performance.now() + 2500;
    syncTimerDetail();
  }

  function tick(now) {
    if (toastUntil && now > toastUntil) clearToast();
    if (achievementUntil && now > achievementUntil) nextAchievement(now);
    if (ghostFadeAt && now > ghostFadeAt) fadeGhost();
    if (splitUntil && now > splitUntil) {
      splitUntil = 0;
      syncTimerDetail();
    }
  }

  function announce(text) {
    $("announcer").textContent = text;
  }

  function setDirection(facing) {
    if (facing === lastFacing) return;
    lastFacing = facing;
    const left = $("left-control"),
      right = $("right-control");
    const facingRight = facing > 0;
    /** @type {HTMLElement} */ (left.querySelector(".caption")).textContent =
      facingRight ? "LEAN BACK" : "LEAN FWD";
    /** @type {HTMLElement} */ (right.querySelector(".caption")).textContent =
      facingRight ? "LEAN FWD" : "LEAN BACK";
    left.setAttribute("aria-label", facingRight ? "Lean back" : "Lean forward");
    right.setAttribute("aria-label", facingRight ? "Lean forward" : "Lean back");
  }

  /** @param {import("./key-text.js").KeyText} [hint] how to resume */
  function showPause(visible, hint = "") {
    $("pause-overlay").hidden = !visible;
    if (!visible) return;
    setPauseHint(hint);
    announce("Paused. " + keyTextWords(hint));
  }

  /** How to resume, for the device in use, without announcing the pause again. */
  function setPauseHint(hint) {
    $("pause-hint").replaceChildren(...keyTextNodes(hint));
  }

  /**
   * The badges on the results' buttons, for the device in use: a key, a
   * gamepad button coloured like it, or none on a touch screen.
   * @param {{ confirm: import("./key-text.js").KeyPart | null, restart: import("./key-text.js").KeyPart | null }} keys
   */
  function setResultKeys(keys) {
    const show = (/** @type {string} */ id, /** @type {import("./key-text.js").KeyPart | null} */ part) => {
      $(id).hidden = !part;
      $(id).replaceChildren(...(part ? keyTextNodes([part]) : []));
    };
    show("primary-key", keys.confirm);
    show("retry-key", keys.restart);
  }

  function hide() {
    closeDialog();
    $("pause-overlay").hidden = true;
  }

  /** Shows the results modal again without recomputing it. */
  function reopen() {
    openDialog();
  }

  /**
   * @param {{
   *   official: boolean, bonus?: boolean, time: number, previousBest: number | null, standing: Standing | null,
   *   rider?: string | null,
   *   worldPending?: boolean,
   *   medals?: { gold: number, silver: number, bronze: number }, medal: string | null,
   *   apples: number, primaryLabel: string, author?: string,
   *   keys: { confirm: import("./key-text.js").KeyPart | null, restart: import("./key-text.js").KeyPart | null },
   *   share?: RunShare
   * }} result keys: the badges on the buttons, null for none; share: what
   *   the Share button needs, none to leave it out
   */
  function showResults(result) {
    const { time, previousBest, standing, medals, medal } = result;
    resultsId++;
    clearTimeout(climbStep);
    runMedals = medals ?? null;
    localStanding = standing;
    runTime = time;
    runBest = previousBest;
    ownName = result.rider ?? null;
    runShare = result.share ?? null;
    worldStanding = null;
    updateShare();
    const record = previousBest === null || time < previousBest;
    $("overlay-badge").textContent = result.official
      ? "TRAIL COMPLETED"
      : result.bonus
        ? "BONUS TRAIL COMPLETED"
        : "CUSTOM TRAIL COMPLETED";
    $("overlay-title").textContent =
      previousBest === null ? "First Finish!" : record ? "New Best!" : "Goal Reached!";
    const author = normalizeAuthor(result.author);
    $("results-credit").textContent = author ? "TRAIL BY " + author.toUpperCase() : "";
    $("results-credit").hidden = !author;
    $("results").hidden = false;
    $("results-time").textContent = runTimeText(time);
    // How the run compares with the best before it. A first finish has
    // nothing to compare with, and the title says so, so the time stands alone.
    const delta = $("results-delta");
    delta.hidden = previousBest === null;
    delta.textContent = previousBest === null ? "" : deltaText(time - previousBest);
    delta.className =
      "results-delta " + (previousBest === null ? "" : time <= previousBest ? "ahead" : "behind");
    // The world board replaces this device's once the server has timed the run.
    if (result.worldPending) showLadderLoading();
    else showLadder(standing, "local");
    // A new best here is most likely one on the world board too, so the
    // ranking line holds its room while the server times the run.
    showRanking(result.worldPending && record ? "loading" : null);
    $("race-rival").hidden = true;
    // One ladder: the medal won is filled in, the others show their target times.
    $("results-medals").replaceChildren(...(medals ? medalItems(medals, time) : []));
    // A medal the rider's best didn't have yet lands on the card's edge, and
    // its rung fills in as it lands.
    const won = medalWon(medals, time, previousBest);
    if (won) {
      const rung = /** @type {HTMLElement} */ ($("results-medals").querySelector(".won"));
      rung.classList.remove("won");
      seal.play(won, () => rung.classList.add("won"));
    } else {
      seal.hide();
    }
    const next =
      medals && !medal
        ? "bronze"
        : medals && medal !== "gold"
          ? MEDALS[MEDALS.indexOf(medal) - 1]
          : null;
    // Under the medal times: how far the run was from the next medal, rounded
    // up so shaving that much is sure to win it.
    const gap = next ? (Math.ceil((time - medals[next]) * 10 - 1e-9) / 10).toFixed(1) + "s" : "";
    const gapText = $("results-medal-gap");
    gapText.hidden = !next;
    if (next) {
      const seconds = document.createElement("b");
      seconds.dataset.medal = next;
      seconds.textContent = gap;
      gapText.replaceChildren(seconds, " FROM " + next.toUpperCase());
    }
    $("overlay-description").hidden = true;
    $("primary-label").textContent = result.primaryLabel;
    setResultKeys(result.keys);
    $("pause-overlay").hidden = true;
    openDialog();
    announce(
      "Trail complete in " +
        runTimeText(time) +
        ". All " +
        result.apples +
        " apples collected." +
        (record ? " New best time." : "") +
        (standing && !result.worldPending ? " " + standingSpeech(standing, "local") : "") +
        (medal ? " " + medal + " medal." : "") +
        (next ? " " + gap + " from " + next + "." : "") +
        (author ? " Trail by " + author + "." : ""),
    );
  }

  /** Bumped by every results screen, so a late world rank can't land on the next one. */
  let resultsId = 0;
  /** Where the run left the rider on this device's board, shown when the world's can't be. @type {Standing | null} */
  let localStanding = null;
  let runTime = 0;
  /** The finished trail's medal times, which the ladder's rows are marked with. @type {import("./medals.js").MedalTimes | null} */
  let runMedals = null;
  /** The rider's best before this run, null for a first finish. @type {number | null} */
  let runBest = null;
  /** The rider's name, on their own row. @type {string | null} */
  let ownName = null;
  /** @type {RunShare | null} */
  let runShare = null;
  /** Where the run left the rider on the world board, once the server has timed it. @type {WorldStanding | null} */
  let worldStanding = null;

  /**
   * What the Share button needs from the game: the trail, the link sent with
   * the picture, the rider whose ghost the run raced, if not the player's own,
   * the challenge link (see js/challenge-link.js) sent instead once the
   * world board has the run, for an online rider on an official or bonus
   * trail, and for the picture the run itself and a way to fetch a world
   * rider's run (`riderRun`, on official and bonus trails).
   * @typedef {import("./share-run.js").Run & { look: import("../cosmetics.js").Look }} LookedRun
   * @typedef {{
   *   trail: any, url: Promise<string>, challenge: string | null,
   *   raced: { name: string | null, time: number, run: LookedRun, look: import("../cosmetics.js").Look } | null,
   *   run: LookedRun,
   *   riderRun: ((name: string, time: number) => Promise<(LookedRun & { name: string | null, time: number }) | null>) | null
   * }} RunShare
   */

  /**
   * Picks the run's story and draws its card for the Share button, which
   * stands out when the run is worth bragging about. Again when the world
   * board's answer changes the story.
   */
  function updateShare() {
    const button = $("share-run");
    button.hidden = !runShare;
    if (!runShare) { sharing.prepare(null); return; }
    const story = runStory({ time: runTime, previousBest: runBest, rider: ownName, medals: runMedals, world: worldStanding, raced: runShare.raced });
    button.classList.toggle("notable", story.notable);
    const newBest = runBest !== null && runTime < runBest;
    const details = [
      ownName?.toUpperCase(),
      newBest && story.kind !== "best" ? "NEW BEST" : null,
      worldStanding ? `WORLD #${worldStanding.rank} OF ${worldStanding.total}` : null,
    ].filter(part => typeof part === "string");
    sharing.prepare({
      trail: runShare.trail, name: trailName, marker: trailMarker, story,
      time: runTime, medals: runMedals, details,
      url: worldStanding && runShare.challenge ? Promise.resolve(runShare.challenge) : runShare.url,
      finish: { run: runShare.run, look: runShare.run.look, rider: ownName, rival: rivalRun(story) },
    });
  }

  /**
   * The run of the rider a story is about, for the card's picture: the ghost
   * the run raced and beat, or else the world rider it passed or leads,
   * fetched. Null for a story about the player alone.
   * @param {import("../share-story.js").Story} story
   */
  function rivalRun(story) {
    const { raced, riderRun } = /** @type {RunShare} */ (runShare);
    const other = story.rows.find(row => !row.own);
    if (!other || (story.kind !== "took" && story.kind !== "record" && story.kind !== "beat")) return null;
    if (raced && raced.name === other.name && raced.time === other.time) return Promise.resolve({ run: raced.run, look: raced.look, name: raced.name, time: raced.time });
    if (!other.name || !riderRun) return null;
    return riderRun(other.name, other.time).then(run => run && { run, look: run.look, name: run.name, time: run.time });
  }

  /** The id of the results screen on show, for showWorldStanding. */
  const currentResults = () => resultsId;

  /**
   * Where the rider's best stands on a board: `ahead` is the nearest rider
   * faster than it, `behind` the nearest at or behind it. The world board's
   * `ahead` also says whether its run can be raced.
   * @typedef {{ name: string | null, time: number, rank: number }} Neighbour
   * @typedef {{ rank: number, total: number, best: number,
   *   ahead?: (Neighbour & { replay?: boolean }) | null,
   *   behind?: Neighbour | null }} Standing
   * @typedef {Standing & { improved: boolean, ranking?: import("../online-leaderboard.js").RankingMove | null }} WorldStanding
   *   the world board's, which also says whether the run bettered the
   *   rider's best there and, when it did, how it moved them in the ranking
   */

  const riderName = (/** @type {string | null} */ name) => name || "Rider";
  const gapText = (/** @type {Standing} */ standing, /** @type {number} */ other) =>
    Math.abs(other - standing.best).toFixed(3) + "s";

  /**
   * The board under the ladder, "WORLD · 120 RIDERS", which the rows leave
   * out: whose board it is and how many ride it.
   * @param {Standing} standing
   * @param {"world" | "local"} scope
   */
  const boardText = ({ total }, scope) =>
    (scope === "world" ? "WORLD" : "THIS DEVICE") + " · " + total + (total === 1 ? " RIDER" : " RIDERS");

  /**
   * Beside the board: the gap to the rider ahead, the leader's margin, or a
   * cheer when the rider is alone at the top.
   * @param {Standing} standing
   */
  function gapNote(standing) {
    const { ahead, behind, best } = standing;
    if (ahead) return gapText(standing, ahead.time) + " TO PASS";
    if (behind) return behind.time === best ? "TIED FOR #1" : "LEADING BY " + gapText(standing, behind.time);
    return "FIRST PLACE!";
  }

  /**
   * The ladder read aloud, with the names the rows show.
   * @param {Standing} standing
   * @param {"world" | "local"} scope
   */
  function standingSpeech(standing, scope) {
    const { rank, total, ahead, behind, best } = standing;
    const where = (scope === "world" ? "World rank " : "Rank on this device ") + rank + " of " + total + ". ";
    if (ahead) return where + gapText(standing, ahead.time) + " to pass " + riderName(ahead.name) + ".";
    if (behind) {
      return where + (behind.time === best
        ? "Tied with " + riderName(behind.name) + " for first."
        : "Leading " + riderName(behind.name) + " by " + gapText(standing, behind.time) + ".");
    }
    return where + (scope === "world" ? "First place in the world!" : "First place on this device!");
  }

  /**
   * One board row, written as the menu's leaderboard writes it: the rank as
   * "04", the name as typed, the leader in their colour and the medal the
   * time wins. The rider's own row is outlined, with "· YOU" after their
   * name, and has their best, which is what the board ranks, so after a
   * slower run it is marked BEST. A rider the run just passed is marked
   * PASSED.
   * @param {string | null} name
   * @param {{ time: number, rank: number }} row
   * @param {{ own?: boolean, markBest?: boolean, passed?: boolean }} [options]
   */
  function ladderRow(name, { time, rank }, { own = false, markBest = false, passed = false } = {}) {
    const item = document.createElement("li");
    item.classList.toggle("podium-1", rank === 1);
    item.classList.toggle("mine", own);
    const cell = (/** @type {string} */ part, /** @type {string} */ text) => {
      const span = document.createElement("span");
      span.className = "results-row-" + part;
      span.textContent = text;
      return span;
    };
    // Outside the name, so a long name is cut short and the tag stays whole.
    const nameLine = cell("who", "");
    nameLine.append(cell("name", riderName(name)));
    if (own) {
      const you = cell("you", "· YOU");
      you.className = "leaderboard-you";
      nameLine.append(you);
    }
    if (passed) {
      item.classList.add("passed");
      nameLine.append(cell("passed", "PASSED"));
    }
    const timeCell = cell("time", runTimeText(time));
    if (markBest) timeCell.prepend(cell("best", "BEST"));
    markMedal(timeCell, runMedals, time);
    item.append(cell("rank", String(rank).padStart(2, "0")), nameLine, timeCell);
    return item;
  }

  /**
   * The rider to chase above the rider's own row, or the rider on top above
   * the one they lead, with the gap between them underneath. Hidden for runs
   * with no place on a board: playtests and runs off this device's top ten.
   * @param {Standing | null} standing
   * @param {"world" | "local"} scope
   */
  function showLadder(standing, scope) {
    $("results-ladder").hidden = !standing;
    $("results-rows").classList.remove("climbing");
    if (!standing) return;
    const { ahead, behind, best } = standing;
    // At the board's precision: the server keeps whole milliseconds, so a new
    // best can come back a fraction below this run's own time.
    const slower = Math.round(best * 1000) < Math.round(runTime * 1000);
    const own = ladderRow(ownName, { time: best, rank: standing.rank }, { own: true, markBest: slower });
    // A new best that passed a rider on the world board shows them under it.
    const passed = scope === "world" ? passedRider(worldStanding, runTime, runBest) : null;
    $("results-rows").replaceChildren(
      ...(passed
        ? [...(ahead ? [ladderRow(ahead.name, ahead)] : []), own, ladderRow(passed.name, passed, { passed: true })]
        : ahead ? [ladderRow(ahead.name, ahead), own] : behind ? [own, ladderRow(behind.name, behind)] : [own]),
    );
    $("results-board").textContent = boardText(standing, scope);
    $("results-gap").textContent = passed ? "PASSED " + riderName(passed.name).toUpperCase() : gapNote(standing);
    $("results-gap").dataset.tone = passed ? "ahead" : ahead ? "behind" : behind && behind.time !== best ? "ahead" : "leader";
  }

  /**
   * The world's ladder for a run that passed a rider: the two rows start as
   * they stood before it, and the rider's own climbs over the other's. The
   * world rank waits its turn, so one thing moves at a time.
   * @param {WorldStanding} standing
   */
  function climbLadder(standing) {
    showLadder(standing, "world");
    if (!standing.ranking) showRanking(null);
    const rows = $("results-rows");
    const own = /** @type {HTMLElement} */ (rows.querySelector(".mine"));
    const passed = /** @type {HTMLElement} */ (rows.querySelector(".passed"));
    const ranks = [own, passed].map((row) => /** @type {HTMLElement} */ (row.querySelector(".results-row-rank")));
    const swapRanks = () => {
      [ranks[0].textContent, ranks[1].textContent] = [ranks[1].textContent, ranks[0].textContent];
    };
    swapRanks();
    rows.style.setProperty("--climb", passed.offsetTop - own.offsetTop + "px");
    rows.classList.add("climbing");
    climbStep = setTimeout(() => {
      swapRanks();
      climbStep = setTimeout(() => {
        rows.classList.remove("climbing");
        if (standing.ranking) climbStep = setTimeout(() => showRanking(standing.ranking ?? null), CLIMB_REST);
      }, CLIMB_DONE - CLIMB_HALF);
    }, CLIMB_HALF);
  }

  /**
   * Two rows in the shape of the ladder's hold its room while the server
   * times the run, so nothing jumps, and the note says what is going on.
   */
  function showLadderLoading() {
    $("results-ladder").hidden = false;
    $("results-rows").classList.remove("climbing");
    const skeleton = (index) => {
      const item = document.createElement("li");
      item.className = "skeleton";
      item.setAttribute("aria-hidden", "true");
      item.style.setProperty("--row", String(index));
      for (const part of ["rank", "name", "time"]) {
        const span = document.createElement("span");
        span.className = "results-skeleton-" + part;
        item.append(span);
      }
      return item;
    };
    $("results-rows").replaceChildren(skeleton(0), skeleton(1));
    const wheel = document.createElement("span");
    wheel.dataset.icon = "wheel-spin";
    wheel.setAttribute("aria-hidden", "true");
    $("results-board").replaceChildren(wheel, "TIMING YOUR RUN ON THE WORLD BOARD");
    $("results-gap").textContent = "";
  }

  /**
   * The line under the ladder after a new best on the world board: the points
   * it gained and the trail's score out of 100, drawn as a bar along its
   * edge with what the run added, and the rider's rank in the world ranking
   * by points, and how far it moved them. Gold in the top ten, cheering when
   * the run took them there or to first place. "loading" while the server
   * times the run; null for a run that moved nothing.
   * @param {import("../online-leaderboard.js").RankingMove | "loading" | null} move
   */
  function showRanking(move) {
    clearTimeout(rankTick);
    const line = $("results-ranking");
    line.hidden = !move;
    if (!move) return;
    const change = $("results-ranking-change");
    const bar = $("results-ranking-bar");
    bar.style.animationDelay = "";
    if (move === "loading") {
      bar.hidden = true;
      line.classList.remove("top");
      $("results-ranking-title").textContent = "WORLD RANKING";
      $("results-ranking-points").textContent = "COUNTING POINTS";
      $("results-ranking-rank").textContent = "··";
      change.textContent = "";
      return;
    }
    const { gained, rank, was, trailPoints, trailWas } = move;
    const news = rankingNews(move);
    const gain = document.createElement("span");
    gain.className = "results-ranking-gain";
    gain.textContent = "+" + pointsText(gained) + (gained === 1 ? " POINT" : " POINTS");
    const score = document.createElement("b");
    score.textContent = String(trailPoints);
    $("results-ranking-points").replaceChildren(gain, " · TRAIL ", score, "/100");
    bar.hidden = false;
    bar.style.setProperty("--trail-was", (trailWas ?? 0) + "%");
    bar.style.setProperty("--trail-now", trailPoints + "%");
    const places = was === null ? 0 : was - rank;
    const moved = () => {
      change.textContent = was === null ? "NEW" : places ? "▲ " + places + (places === 1 ? " PLACE" : " PLACES") : "SAME PLACE";
      change.classList.toggle("held", !places && was !== null);
    };
    // A better rank counts up to it place by place, in at most RANK_TICKS
    // steps, the line turning gold as it passes into the top 10; then the
    // places gained show and the trail's bar fills.
    const ticks = reducedMotion || places <= 0 ? [] : Array.from({ length: Math.min(places, RANK_TICKS) },
      (_, step) => Math.round(was - (places * (step + 1)) / Math.min(places, RANK_TICKS)));
    showRank(was !== null && ticks.length ? was : rank, news);
    change.textContent = "";
    if (!ticks.length) { moved(); return; }
    bar.style.animationDelay = (ticks.length * RANK_TICK + 0.2) + "s";
    const next = () => {
      showRank(/** @type {number} */ (ticks.shift()), news);
      playAgain($("results-ranking-rank"), "ticking");
      rankTick = ticks.length ? setTimeout(next, RANK_TICK * 1000) : 0;
      if (!ticks.length) moved();
    };
    rankTick = setTimeout(next, RANK_TICK * 1000);
  }

  /** The ranking line at `rank`: gold in the top ten, with its title. */
  function showRank(rank, news) {
    $("results-ranking").classList.toggle("top", rank <= WORLD_TOP);
    $("results-ranking-title").textContent =
      rank === 1 ? (news ? "WORLD NO. 1!" : "WORLD NO. 1")
        : rank <= WORLD_TOP ? (news ? "WORLD TOP 10!" : "WORLD TOP 10")
          : "WORLD RANKING";
    $("results-ranking-rank").textContent = "#" + rank;
  }

  /** The ranking line read aloud. @param {import("../online-leaderboard.js").RankingMove} move */
  function rankingSpeech({ gained, rank, was, trailPoints }) {
    const moved = was === null ? "New in the world ranking at " + rank + "."
      : was > rank ? "Up " + (was - rank) + " in the world ranking, to " + rank + "."
        : "Still " + rank + " in the world ranking.";
    return moved + " " + gained + " points gained, " + trailPoints + " of 100 on this trail.";
  }

  /**
   * Swaps this device's ladder for the world's once the server has timed the
   * run, or back to this device's when it couldn't (`standing` null). Returns
   * false when the player has already left that results screen.
   * @param {number} id from currentResults() when the results were shown
   * @param {WorldStanding | null} standing
   * @param {string | null} [race] the rider the Race button offers, or none
   */
  function showWorldStanding(id, standing, race = null) {
    if (id !== resultsId) return false;
    clearTimeout(climbStep);
    if (!standing) {
      showLadder(localStanding, "local");
      showRanking(null);
      return dialog.open;
    }
    worldStanding = standing;
    if (passedRider(standing, runTime, runBest) && !reducedMotion) {
      climbStep = setTimeout(() => climbLadder(standing), seal.restsIn());
    } else {
      showLadder(standing, "world");
      showRanking(standing.ranking ?? null);
    }
    updateShare();
    $("race-rival-name").textContent = race ?? "";
    $("race-rival").hidden = !race;
    announce(standingSpeech(standing, "world") + (standing.ranking ? " " + rankingSpeech(standing.ranking) : ""));
    return dialog.open;
  }

  return {
    setTrail,
    setReplay,
    setGhost,
    setOff,
    setApples,
    collectApple,
    setTimer,
    toast,
    clearToast,
    refreshToast,
    achievement,
    gear,
    split,
    tick,
    announce,
    setDirection,
    showPause,
    setPauseHint,
    setResultKeys,
    hide,
    reopen,
    showResults,
    currentResults,
    showWorldStanding,
  };
}
