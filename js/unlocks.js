// @ts-check
// What wins each reward in the game: the bonus trails and rider items that
// aren't everyone's from the start. Shared by the game, the editor and the
// server, so it stays free of the DOM.
//
// Rewards are keyed 'trail:<catalog id>' or 'look:<slot>:<item id>', and
// anything not listed is open to everyone. A rule asks for any of:
//   trails       official trails finished
//   golds        gold medals won on official trails
//   trail        a trail (by catalog id) finished
//   gold         a trail (by catalog id) won with a gold medal
//   achievement  an achievement (see achievements.js) earned
//   title        a title (see TITLES) held online right now: the reward is
//                only worn while it is held, and locks again once it is lost
// Every part given must be met. A rule can also name a trail that is gone:
//   keptFrom     finishing it won the reward before, and whoever did keeps it
// Keeping every rule here shows the whole progression in one place;
// scripts/test-achievements.mjs checks that each key and rule points at
// something that exists.
import { achievement } from './achievements.js';

export const UNLOCKS = Object.freeze({
  'trail:bonus:the-bonny-tyler': { golds: 2 },
  'trail:bonus:the-mining-cave': { golds: 4 },

  // A piece of gear for each chapter of the career, won by finishing its last
  // trail: the career opens them in order, so that is the whole chapter.
  'look:helmet:cap-back': { trail: 'official:barnstormer', keptFrom: 'official:windmill-hill' }, // Orchard
  'look:helmet:bandana': { trail: 'official:switchback' }, // Forest, its flannel won on the finale
  'look:helmet:cowboy': { trail: 'official:mirage' }, // Desert
  'look:helmet:open-face': { trail: 'official:out-and-back' }, // Hills and coast
  'look:outfitColor:yellow': { trail: 'official:the-ring' }, // Mine: hi-vis, its coveralls won on the finale
  'look:bike:scrambler': { trail: 'official:rooftops' }, // City
  'look:helmet:beanie': { trail: 'official:long-way-up' }, // The first snow

  // The big goals. Achievements rather than counts, so new trails don't move them.
  'look:bike:classic': { achievement: 'career-rider' },
  'look:helmet:bike': { achievement: 'career-rider' }, // Made for the Pocket Classic
  'look:helmet:viking': { achievement: 'gold-rush' },
  'look:bikeColor:black': { achievement: 'night-owl' },

  // Outfits. Each chapter's last trail wins one to go with its headwear; the
  // rest are achievements, picked to suit the outfit.
  'look:outfit:flannel': { trail: 'official:wildwood' }, // Forest: the finale, with Switchback's bandana
  'look:outfit:western': { trail: 'official:mirage' }, // Desert, with the cowboy hat
  'look:outfit:wetsuit': { trail: 'official:out-and-back' }, // Hills and coast
  'look:outfit:coveralls': { trail: 'official:underground-spirals' }, // Mine: the finale, with The Ring's hi-vis
  'look:outfit:leathers': { trail: 'official:rooftops' }, // City
  'look:outfit:puffer': { trail: 'official:long-way-up' }, // The first snow, with the beanie
  'look:outfit:hoodie': { achievement: 'first-steps' },
  'look:outfit:street': { achievement: 'head-over-heels' },
  'look:outfit:tracksuit': { achievement: 'leaps-and-bounds' },
  'look:outfit:dungarees': { achievement: 'an-apple-a-day' },
  'look:outfit:superhero': { achievement: 'hang-time' },
  'look:outfit:tuxedo': { achievement: 'black-tie' },
  'look:outfit:dummy': { achievement: 'crash-test-dummy' },
  'look:outfit:nisse': { achievement: 'nisse-hunter' },
  'look:outfit:viking': { achievement: 'gold-rush' }, // With the Viking helmet
  'look:outfit:prisoner': { achievement: 'never-give-up' }, // Secret: doing time
  'look:outfit:stunt': { achievement: 'frequent-flyer' },
  'look:outfit:sweater': { achievement: 'cold-snap' },

  // Outfits with headwear of their own, won together.
  // The royal guard is the city's own, first won on the trail that is now Over the Rooftops.
  'look:outfit:guard': { trail: 'official:copenhagen', keptFrom: 'official:copenhagen-rooftops' },
  'look:helmet:bearskin': { trail: 'official:copenhagen', keptFrom: 'official:copenhagen-rooftops' },
  'look:outfit:raincoat': { trail: 'official:thunderhead' }, // The career's worst weather
  'look:helmet:souwester': { trail: 'official:thunderhead' },
  'look:outfit:astronaut': { achievement: 'satellite' },
  'look:helmet:space': { achievement: 'satellite' },
  'look:outfit:knight': { achievement: 'king-of-the-castle' },
  'look:helmet:knight': { achievement: 'king-of-the-castle' },
  'look:outfit:beekeeper': { achievement: 'orchard-keeper' },
  'look:helmet:beekeeper': { achievement: 'orchard-keeper' },
  'look:outfit:skeleton': { achievement: 'bag-of-bones' },
  'look:helmet:skull': { achievement: 'bag-of-bones' },
  'look:outfit:corgi': { achievement: 'best-friends' },
  'look:helmet:corgi-hood': { achievement: 'best-friends' },
  'look:outfit:pirate': { achievement: 'here-be-kraken' }, // Secret, with the eye patch
  'look:helmet:tricorn': { achievement: 'here-be-kraken' },

  'look:outfit:swimwear': { trail: 'official:sandcastle' }, // The beach and its moat

  'look:hair:big-curls': { gold: 'bonus:the-bonny-tyler' },
  // Lakeland's finale, its longest ride: finishing it wins two things to go
  // with anything, and gold the robe and the vine.
  'look:helmet:wreath': { trail: 'official:hanging-gardens' },
  'look:bikeColor:ishtar': { trail: 'official:hanging-gardens' },
  'look:outfit:robe': { gold: 'official:hanging-gardens' },
  'look:trail:vine': { gold: 'official:hanging-gardens' },
  // The Desert's finale, at Giza: finishing it wins the nemes and the gilded
  // bike colour, and gold the mummy from the tombs and its loose bandage.
  'look:helmet:nemes': { trail: 'official:the-great-pyramids' },
  'look:bikeColor:capstone': { trail: 'official:the-great-pyramids' },
  'look:outfit:mummy': { gold: 'official:the-great-pyramids' },
  'look:trail:bandage': { gold: 'official:the-great-pyramids' },

  'look:helmet:dunce': { achievement: 'i-saw-that' },
  'look:helmet:nissehue': { achievement: 'jul-paa-hjul' }, // A trail finished at Christmas
  'look:helmet:eggshell': { achievement: 'paaskeaeg' }, // A trail finished at Easter
  'look:helmet:crown': { title: 'crown' },

  // Extras, each with the chapter or achievement it suits.
  'look:faceWear:sunglasses': { achievement: 'show-off' },
  'look:faceWear:ski-goggles': { trail: 'official:long-way-up' }, // The first snow, with the beanie
  'look:faceWear:bandana': { trail: 'official:mirage' }, // Desert, with the cowboy hat
  'look:faceWear:snorkel': { trail: 'official:out-and-back' }, // Hills and coast, with the wetsuit
  'look:faceWear:monocle': { achievement: 'black-tie' }, // With the tuxedo
  'look:faceWear:clown-nose': { achievement: 'crash-test-dummy' },
  'look:faceWear:eyepatch': { achievement: 'here-be-kraken' }, // Secret: a pirate's
  'look:trail:balloon': { achievement: 'hang-time' },
  'look:trail:corgi-tail': { achievement: 'pet-coda' },
});

/**
 * The titles held online, each by one rider at a time, with what holds it in
 * the words the menus use. The server decides who holds each one (see
 * netlify/lib/looks.mjs), and the device keeps what it last heard.
 *   crown  the most world records over the shipped trails: the top of the
 *          riders ranking by records, with points to break a tie
 */
export const TITLES = Object.freeze({
  crown: 'HOLD THE MOST WORLD RECORDS',
});

/**
 * @typedef {{ trails?: number, golds?: number, trail?: string, gold?: string, achievement?: string, title?: string, keptFrom?: string }} UnlockRule
 * @typedef {{
 *   trails: number, golds: number,
 *   finished: (trailId: string) => boolean,
 *   goldOn: (trailId: string) => boolean,
 *   has: (achievementId: string) => boolean,
 *   holds: (title: string) => boolean
 * }} UnlockProgress what a career has done: official trails finished, gold
 *   medals won on them, whether a trail (by catalog id) has been finished or
 *   won with gold, whether an achievement has been earned, and whether a title is held
 */

/** @returns {UnlockRule | null} what opens a bonus or official trail, by catalog id */
export const trailUnlock = trailId => UNLOCKS['trail:' + trailId] ?? null;

/** @returns {UnlockRule | null} what wins a rider item */
export const lookUnlock = (slot, id) => UNLOCKS[`look:${slot}:${id}`] ?? null;

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 'S'}`;

/**
 * Whether a career with `progress` has met `rule`, and what the rule asks
 * for in the words the menus use. No rule is open to everyone, even without
 * a career (null); any rule keeps it shut.
 * @param {UnlockRule | null} rule
 * @param {UnlockProgress | null} progress
 * @param {(trailId: string) => string} [trailName] a trail's name, for hints
 * @returns {{ open: boolean, hint: string }}
 */
export function unlockStatus(rule, progress, trailName = () => 'a trail') {
  if (!rule) return { open: true, hint: '' };
  const parts = [];
  if (rule.trails) parts.push('FINISH ' + plural(rule.trails, 'TRAIL'));
  if (rule.golds) parts.push('WIN ' + plural(rule.golds, 'GOLD MEDAL'));
  if (rule.trail) parts.push('FINISH ' + trailName(rule.trail).toUpperCase());
  if (rule.gold) parts.push('WIN GOLD ON ' + trailName(rule.gold).toUpperCase());
  if (rule.achievement) {
    const wanted = achievement(rule.achievement);
    parts.push(wanted && !wanted.secret ? `EARN “${wanted.name.toUpperCase()}”` : 'EARN A SECRET ACHIEVEMENT');
  }
  if (rule.title) parts.push(TITLES[rule.title]);
  const kept = Boolean(rule.keptFrom && progress?.finished(rule.keptFrom));
  const open = kept || Boolean(progress
    && progress.trails >= (rule.trails || 0)
    && progress.golds >= (rule.golds || 0)
    && (!rule.trail || progress.finished(rule.trail))
    && (!rule.gold || progress.goldOn(rule.gold))
    && (!rule.achievement || progress.has(rule.achievement))
    && (!rule.title || progress.holds(rule.title)));
  // A title's reward is only worn while it is held, never kept.
  return { open, hint: parts.join(' & ') + (rule.title ? ' TO WEAR' : ' TO UNLOCK') };
}
