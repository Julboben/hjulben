// @ts-check
// The credits: who made the game, rolling up through a frame that fades out
// at both ends. The menu shows their screen and decides where Back leads.
import { createGameArt } from '../drawing.js';
import { $, reducedMotion } from '../state.js';
import { bonusTrailEntries } from '../trails.js';

const PIXELS_PER_SECOND = 40;

/** Bonus trail makers with their trails' names, from the trails' own author credit, so a new maker is listed automatically. */
function bonusTrailMakers() {
  const authorOf = entry => entry.trail.author?.trim();
  const makers = Map.groupBy(bonusTrailEntries.filter(authorOf), authorOf);
  return [...makers].map(([author, entries]) => ({ author, names: entries.map(entry => entry.trail.name) }));
}

/** Coda as the game draws him in the woods, for his line in the credits. */
function codaPortrait() {
  const canvasElement = document.createElement('canvas');
  canvasElement.className = 'credits-coda';
  canvasElement.width = 72;
  canvasElement.height = 44;
  canvasElement.setAttribute('aria-hidden', 'true');
  const context = canvasElement.getContext('2d');
  context.imageSmoothingEnabled = false;
  createGameArt(context).drawProp('corgi', 36, 40);
  return canvasElement;
}

export function createCredits() {
  /** @type {Animation | null} */
  let rolling = null;
  /** @type {HTMLCanvasElement | null} */
  let coda = null;

  /** Fills the credits in. */
  function build() {
    const block = (role, ...lines) => {
      const section = document.createElement('section');
      section.className = 'credits-block';
      if (role) {
        const heading = document.createElement('h4');
        heading.textContent = role;
        section.append(heading);
      }
      for (const line of lines) section.append(line);
      return section;
    };
    const text = (tag, content, className = '') => {
      const node = document.createElement(tag);
      node.textContent = content;
      if (className) node.className = className;
      return node;
    };
    const logo = document.createElement('span');
    logo.className = 'credits-logo';
    logo.dataset.icon = 'logo';
    logo.setAttribute('aria-hidden', 'true');
    const makers = bonusTrailMakers();
    coda ??= codaPortrait();
    $('credits-roll').replaceChildren(
      block('', logo, text('strong', 'Hjulben', 'credits-title')),
      block('A GAME BY', text('strong', 'Julian Bo Bendtsen'),
        text('p', 'Design, code, physics, pixel art, sound and trails')),
      ...(makers.length ? [block('BONUS TRAILS', ...makers.flatMap(({ author, names }) => [
        text('strong', author), text('p', names.join(' · '))
      ]))] : []),
      block('CHIEF MORALE OFFICER', coda, text('strong', 'Coda the corgi'),
        text('p', 'For the company on every late night, and for riding along on the trails')),
      block('WITH LOVE AND THANKS TO', text('strong', 'Emilie'),
        text('p', 'For the patience with all the late nights and “just one more trail”')),
      block('BUILT WITH THE HELP OF', text('strong', 'AI tools'),
        text('p', 'Including Claude by Anthropic, as a coding partner')),
      block('TYPE', text('strong', 'Jersey 10'),
        text('p', 'By The Soft Type Project, under the SIL Open Font License')),
      block('', text('strong', 'Thanks for riding', 'credits-end')),
    );
  }

  /** Rolls the credits up through the frame, ending on "Thanks for riding". */
  function play() {
    stop();
    const frame = $('credits');
    const roll = $('credits-roll');
    // Still motion off: the list simply scrolls.
    frame.classList.toggle('credits-still', reducedMotion);
    $('credits-hint').textContent = reducedMotion ? 'Scroll to read · Back to leave' : 'Hold to pause · Back to leave';
    if (reducedMotion) return;
    const height = frame.clientHeight;
    // From just below the frame to the last line resting in its middle.
    const from = height;
    const to = height / 2 - roll.scrollHeight + (/** @type {HTMLElement} */ (roll.lastElementChild)?.offsetHeight ?? 0) / 2;
    rolling = roll.animate(
      [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }],
      { duration: ((from - to) / PIXELS_PER_SECOND) * 1000, easing: 'linear', fill: 'forwards' }
    );
  }

  function stop() {
    rolling?.cancel();
    rolling = null;
  }

  // Holding the pointer (or a finger) on the credits pauses them.
  const hold = () => rolling?.pause();
  const release = () => { if (rolling?.playState === 'paused') rolling.play(); };
  $('credits').addEventListener('pointerdown', hold);
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) $('credits').addEventListener(type, release);

  return { build, play, stop };
}
