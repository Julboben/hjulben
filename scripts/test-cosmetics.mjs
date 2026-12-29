// Rider looks: the catalog, legacy riders, how looks are cleaned, gender and
// skin staying fixed after creation, saves migrating from 'male'/'female', and
// riding without a helmet.
import assert from 'node:assert/strict';
import {
  LOOK_SLOTS, IDENTITY_SLOTS, LOOK_PARTS, SLOT_LABELS, LOOK_ITEMS, DEFAULT_LOOK, STARTER_LOOKS, lookItem, itemsForSlot,
  isDefaultItem, starterLook, legacyLook, legacyRider, normalizeLook, keepIdentity, lookOf, isCompleteLook, lookKey,
  sameLook, isColorless, partName, randomLook, lookParts, outfitShape, wetLookParts, ownsWith, ownedLook, shownItemsForSlot, newlyUnlockedItems,
  gearCard, extraHiddenBy, RECORD_LOOK, recordLook
} from '../js/cosmetics.js';
import { createRiderAccessory, createRiderHair, freeAccessoryRestDirection, freeHairRestDirection, freeHairRoot, hasHairTail, hasTrailArt, hairRoot, riderBodyFrame } from '../js/rider-hair.js';
import { lookUnlock } from '../js/unlocks.js';
import { readFileSync } from 'node:fs';
import { createGameArt } from '../js/drawing.js';
import { BIKE_MODELS } from '../js/bike-art.js';
import { hasOutfitStyle } from '../js/rider-outfits.js';
import {
  drawBareHead, drawHelmetShell, drawMxHelmet, hasBeardArt, hasFaceWearArt, isFullHelmet, isHeadwear,
} from '../js/rider-head.js';
import { BIKE_LAMPS, RIDER_PEG, RIDER_SHIN, RIDER_THIGH, riderSeatedPose } from '../js/bike-lamps.js';
import { RIDER_FLEX, RIDER_UPPER_FLEX, createRiderFlex, riderFlex, stepRiderFlex } from '../js/rider-flex.js';
import { createEffects } from '../js/effects.js';
import { RADIUS, STEP } from '../js/config.js';
import { createRagdoll } from '../js/ragdoll.js';

let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// --- Catalog ---------------------------------------------------------------------

{
  const ids = new Set();
  for (const item of LOOK_ITEMS) {
    assert.ok(LOOK_SLOTS.includes(item.slot), `${item.id} is in a known slot`);
    assert.match(item.id, /^[a-z0-9-]+$/, `${item.slot}:${item.id} is a plain id`);
    assert.ok(!ids.has(item.slot + ':' + item.id), `${item.slot}:${item.id} is listed once`);
    ids.add(item.slot + ':' + item.id);
    assert.ok(item.name, `${item.id} has a name`);
    assert.ok(Object.isFrozen(item), `${item.id} is frozen`);
    assert.equal(isDefaultItem(item.slot, item.id), !lookUnlock(item.slot, item.id), `${item.id} is default unless a rule wins it`);
    assert.equal(lookItem(item.slot, item.id), item);
  }
  for (const slot of LOOK_SLOTS) {
    assert.ok(itemsForSlot(slot).length >= 2, `${slot} has a choice`);
    assert.ok(SLOT_LABELS[slot], `${slot} has a label`);
    for (const look of Object.values(STARTER_LOOKS)) assert.ok(isDefaultItem(slot, look[slot]), `the starter ${slot} is everyone's`);
  }
  // Every tab is a style plus its colour (and maybe an extra style, like the
  // beard, with maybe its own colour), and together with identity they cover every slot.
  const covered = new Set(IDENTITY_SLOTS);
  for (const part of LOOK_PARTS) {
    assert.ok(LOOK_SLOTS.includes(part.style) && LOOK_SLOTS.includes(part.color), `${part.id} is made of slots`);
    covered.add(part.style).add(part.color);
    if (part.extra) assert.ok(LOOK_SLOTS.includes(part.extra), `${part.id}'s extra is a slot`), covered.add(part.extra);
    if (part.extraColor) assert.ok(LOOK_SLOTS.includes(part.extraColor), `${part.id}'s extra colour is a slot`), covered.add(part.extraColor);
  }
  assert.deepEqual([...covered].sort(), [...LOOK_SLOTS].sort());
  for (const slot of [...LOOK_PARTS.flatMap(part => [part.color, part.extraColor]).filter(Boolean), 'skin']) {
    for (const item of itemsForSlot(slot)) assert.equal(item.chip?.length, 2, `${slot}:${item.id} has a colour chip`);
  }
  assert.ok(lookItem('helmet', 'none')?.colorless, 'riding without a helmet is an option, with no colour');
  assert.ok(lookItem('hair', 'bald')?.colorless);
  assert.equal(lookItem('gender', 'female').face.lips, true);
  for (const item of itemsForSlot('bike')) assert.ok(BIKE_MODELS.includes(item.model), `bike ${item.id} has a model`);
  // Every outfit has art, and every one but the starter's is won rather than given.
  for (const item of itemsForSlot('outfit')) {
    for (const gender of itemsForSlot('gender')) {
      assert.ok(hasOutfitStyle(outfitShape(item, gender.id)), `outfit ${item.id} has art for a ${gender.id} rider`);
    }
    if (item.id !== 'mx') assert.ok(lookUnlock('outfit', item.id), `outfit ${item.id} is won`);
  }
  // Beards: everyone's, drawn, only grown where the gender allows, and in the hair colour.
  for (const item of itemsForSlot('beard')) {
    assert.ok(isDefaultItem('beard', item.id), `beard ${item.id} is everyone's`);
    assert.ok(item.id === 'none' || hasBeardArt(item.shape), `beard ${item.id} has art`);
  }
  assert.equal(lookParts({ ...STARTER_LOOKS.male, beard: 'full' }).hair.beard, 'full');
  assert.equal(lookParts({ ...STARTER_LOOKS.female, beard: 'full' }).hair.beard, null, 'no beard without face.beard');
  assert.equal(lookParts(STARTER_LOOKS.male).hair.beard, null);
  const bald = LOOK_PARTS.find(part => part.id === 'hair');
  assert.ok(isColorless({ ...STARTER_LOOKS.male, hair: 'bald' }, bald));
  assert.ok(!isColorless({ ...STARTER_LOOKS.male, hair: 'bald', beard: 'goatee' }, bald), 'a beard keeps the hair colour');
  assert.equal(partName({ ...STARTER_LOOKS.male, beard: 'goatee' }, bald), 'Brown short, goatee');
  // Outfits that match one colour to another, and accessories in the panel colour.
  const suit = lookParts({ ...STARTER_LOOKS.male, outfit: 'superhero', outfitColor: 'blue' });
  assert.equal(suit.palette.trousers, suit.palette.jacket);
  assert.equal(suit.accessory.shape, 'cape');
  assert.equal(suit.accessory.fill, suit.palette.panel);
  assert.equal(lookParts(STARTER_LOOKS.male).accessory, null);
  // Swimwear is bare skin in the rider's own colour, with the suit in the
  // outfit colour: a bikini or trunks, by the rider's gender.
  const swimmer = lookParts({ ...STARTER_LOOKS.male, skin: 'deep', outfit: 'swimwear', outfitColor: 'blue' });
  const deep = lookItem('skin', 'deep').colors, blue = lookItem('outfitColor', 'blue').colors;
  for (const key of ['jacket', 'gloves', 'boots', 'socks']) assert.equal(swimmer.palette[key], deep.skin, `swimwear ${key} is skin`);
  assert.equal(swimmer.palette.trousers, blue.jacket, 'the suit is the trousers, in the outfit colour');
  assert.equal(swimmer.shapes.outfit, 'trunks');
  assert.equal(lookParts({ ...STARTER_LOOKS.female, outfit: 'swimwear' }).shapes.outfit, 'bikini');
  // Every helmet has art: a shell, or headwear drawn over the bare head, which shows under it.
  for (const item of LOOK_ITEMS.filter(item => item.slot === 'helmet' && !item.bare)) {
    assert.ok(isFullHelmet(item.shape) !== isHeadwear(item.shape), `helmet ${item.id} has art`);
    assert.equal(Boolean(item.showsHead), isHeadwear(item.shape), `helmet ${item.id} shows the head only if it is headwear`);
  }
  // Every bike model has a headlight and tail light for the lights to shine from.
  for (const model of BIKE_MODELS) {
    const lamps = BIKE_LAMPS[model];
    assert.ok(lamps?.head && lamps?.tail, `bike model ${model} has lamps`);
    assert.ok(lamps.head.rows.some(row => row.includes('h')), `bike model ${model} has a headlight lens`);
    assert.ok(lamps.tail.rows.some(row => /[tT]/.test(row)), `bike model ${model} has a tail-light lens`);
  }
  assert.equal(lookItem('helmet', 'missing'), null);

  // Every colour key the rider and bike art read is set for every item.
  const base = lookParts(DEFAULT_LOOK);
  const keys = Object.keys(base.palette), bikeKeys = Object.keys(base.bikeColors);
  for (const slot of LOOK_SLOTS) {
    for (const item of itemsForSlot(slot)) {
      for (const gender of ['male', 'female']) {
        const parts = lookParts({ ...starterLook(gender), [slot]: item.id });
        for (const key of keys) assert.match(parts.palette[key], /^#[0-9a-f]{6}$/i, `${slot}:${item.id} sets ${key}`);
        for (const key of bikeKeys) assert.match(parts.bikeColors[key], /^#[0-9a-f]{6}$/i, `${slot}:${item.id} sets bike ${key}`);
        assert.equal(parts.hair.strands.length, 3);
        assert.equal(parts.art, 'pocket');
      }
    }
  }
}

// --- Legacy riders ---------------------------------------------------------------

{
  // The palettes from before looks existed: the legacy looks must draw the
  // same riders, except that both now wear the one outfit's trousers, gloves
  // and boots.
  const OLD = {
    male: {
      jacket: '#e8e5d9', jacketLight: '#fff8e7', jacketShade: '#b5bcae', panel: '#29464e', trousers: '#29464e',
      trousersLight: '#42616a', helmet: '#f4a442', helmetLight: '#ffd078', helmetShade: '#bd7034', stripe: '#fff8e7',
      skin: '#bd7954', skinLight: '#dfa078', gloves: '#304a42', boots: '#263b36', sole: '#657a70', visor: '#234844',
      visorLight: '#83bcb6', skinShade: '#9a5c40', hair: '#3d2a24', hairLight: '#5e4334', hairShade: '#2e1d19',
      eye: '#263b36', mouth: '#87483a',
    },
    female: {
      jacket: '#d86f82', jacketLight: '#ef9aa8', jacketShade: '#a94f69', panel: '#59415c', trousers: '#29464e',
      trousersLight: '#42616a', helmet: '#63aa98', helmetLight: '#a8dfcf', helmetShade: '#3c786e', stripe: '#fff8e7',
      skin: '#bd7954', skinLight: '#dfa078', gloves: '#304a42', boots: '#263b36', sole: '#657a70', visor: '#234844',
      visorLight: '#b0dfd4', skinShade: '#9a5c40', hair: '#684438', hairLight: '#8c5d48', hairShade: '#54362d',
      eye: '#263b36', mouth: '#b0505e',
    },
  };
  for (const rider of ['male', 'female']) {
    const parts = lookParts(legacyLook(rider));
    for (const [key, color] of Object.entries(OLD[rider])) assert.equal(parts.palette[key], color, `${rider} ${key}`);
    assert.equal(legacyLook(rider).gender, rider);
    assert.equal(legacyRider(legacyLook(rider)), rider);
    assert.equal(parts.helmet, true);
    assert.equal(parts.bike, 'elasto');
  }
  assert.deepEqual(lookParts(legacyLook('female')).hair.strands, ['#54362d', '#54362d', '#684438'], 'the old ponytail');
  assert.equal(lookParts(legacyLook('male')).hair.tail, null);
  assert.deepEqual(legacyLook('robot'), legacyLook('male'));
  // Gender is who the rider is, not what they wear.
  assert.equal(legacyRider({ ...STARTER_LOOKS.male, hair: 'ponytail' }), 'male');
  assert.equal(legacyRider({ ...STARTER_LOOKS.female, hair: 'buzz' }), 'female');
}

// --- Starter looks and identity --------------------------------------------------

{
  assert.equal(DEFAULT_LOOK.skin, 'light', 'riders start light skinned');
  assert.deepEqual(DEFAULT_LOOK, STARTER_LOOKS.male);
  assert.deepEqual(starterLook('female', 'deep'), { ...STARTER_LOOKS.female, skin: 'deep' });
  assert.deepEqual(starterLook('robot', 'green'), DEFAULT_LOOK);
  assert.notDeepEqual(STARTER_LOOKS.female.hair, STARTER_LOOKS.male.hair, 'starter looks follow gender');
  assert.equal(lookParts(STARTER_LOOKS.female).face.lips, true);
  assert.equal(lookParts(STARTER_LOOKS.male).face.lips, false);
  assert.equal(lookParts(starterLook('female', 'brown')).palette.mouth, lookItem('skin', 'brown').colors.lips);

  const current = starterLook('female', 'deep');
  const next = keepIdentity({ ...STARTER_LOOKS.male, skin: 'fair', hair: 'bob' }, current);
  assert.equal(next.gender, 'female');
  assert.equal(next.skin, 'deep');
  assert.equal(next.hair, 'bob', 'everything else can change');

  // Random riders keep gender and skin, may pick anything else, and lean
  // towards the rider's gender without being limited to it.
  const female = starterLook('female', 'tan');
  const counts = { ponytail: 0, short: 0 };
  for (let index = 0; index < 400; index++) {
    const look = randomLook(female, { random });
    assert.ok(isCompleteLook(look));
    assert.equal(look.gender, 'female');
    assert.equal(look.skin, 'tan');
    if (look.hair in counts) counts[look.hair]++;
    assert.equal(look.beard, 'none', 'random riders only grow beards where the gender allows');
  }
  assert.ok(counts.ponytail > counts.short && counts.short > 0, `random hair leans female: ${JSON.stringify(counts)}`);
  const owns = (slot, id) => !(slot === 'outfitColor' && id === 'yellow');
  for (let index = 0; index < 50; index++) assert.notEqual(randomLook(female, { random, owns }).outfitColor, 'yellow');
}

// --- Unlocks --------------------------------------------------------------------

{
  // The Pocket Classic takes Career Rider; Total Eclipse, gold on The Bonny Tyler.
  const curlsTrail = 'bonus:the-bonny-tyler';
  assert.deepEqual(lookUnlock('bike', 'classic'), { achievement: 'career-rider' });
  assert.deepEqual(lookUnlock('hair', 'big-curls'), { gold: curlsTrail });
  assert.equal(lookUnlock('helmet', 'mx'), null, 'the motocross helmet is everyone\'s');

  const progress = (golds, finished = [], earned = [], held = [], golden = []) =>
    ({ trails: 0, golds, finished: id => finished.includes(id), goldOn: id => golden.includes(id), has: id => earned.includes(id), holds: title => held.includes(title) });
  const nobody = ownsWith(null);
  assert.ok(nobody('bike', 'elasto') && !nobody('bike', 'classic'), 'won items need a career');
  const fresh = ownsWith(progress(0));
  assert.ok(fresh('bike', 'elasto') && !fresh('bike', 'classic') && !fresh('hair', 'big-curls'));
  assert.ok(!fresh('bike', 'rocket'), 'unknown items are never owned');
  assert.ok(!ownsWith(progress(37))('bike', 'classic'), 'golds alone don\'t win the Classic');
  assert.ok(!ownsWith(progress(20, [curlsTrail]))('hair', 'big-curls'), 'finishing The Bonny Tyler is not enough for its curls');
  const veteran = ownsWith(progress(8, [curlsTrail], ['career-rider'], [], [curlsTrail]));
  assert.ok(veteran('bike', 'classic') && veteran('helmet', 'bike') && veteran('hair', 'big-curls'));

  // The Bonny Tyler's record holder wears the curls glimmering, as if held by
  // hairspray: an item never picked in the Garage, only shown.
  assert.equal(RECORD_LOOK.trail, curlsTrail);
  assert.ok(lookItem('hair', RECORD_LOOK.worn).hidden && lookItem('hair', RECORD_LOOK.worn).style.glimmer);
  assert.ok(!itemsForSlot('hair').some(item => item.id === RECORD_LOOK.worn));
  const curled = { ...STARTER_LOOKS.female, hair: 'big-curls' };
  const sprayed = { ...curled, hair: 'hairspray' };
  assert.equal(recordLook(curled, true).hair, 'hairspray');
  assert.equal(recordLook(curled, true), recordLook(curled, true), 'the same worn look each time it is asked for');
  assert.equal(recordLook(curled, false), curled);
  assert.equal(recordLook(sprayed, false).hair, 'big-curls', 'nobody else glimmers, whatever their look says');
  assert.equal(recordLook(sprayed, true), sprayed);
  assert.equal(recordLook(STARTER_LOOKS.female, true), STARTER_LOOKS.female, 'other hair stays as it is');

  // Each chapter's gear comes with its last trail: the cowboy hat with the desert's.
  assert.ok(!fresh('helmet', 'cowboy'));
  assert.ok(ownsWith(progress(0, ['official:mirage']))('helmet', 'cowboy'));
  assert.ok(ownsWith(progress(0, ['official:rooftops']))('bike', 'scrambler'));

  // Outfits with headwear of their own win both at once.
  for (const [outfit, helmet] of [['guard', 'bearskin'], ['astronaut', 'space'], ['knight', 'knight'], ['pirate', 'tricorn'],
    ['raincoat', 'souwester'], ['beekeeper', 'beekeeper'], ['skeleton', 'skull'], ['corgi', 'corgi-hood']])
    assert.deepEqual(lookUnlock('outfit', outfit), lookUnlock('helmet', helmet), `the ${outfit} outfit comes with its headwear`);

  // What a step of progress won, for the game's New Gear card.
  const won = newlyUnlockedItems(progress(0), progress(0, ['official:mirage'], ['career-rider']));
  assert.deepEqual(won.map(item => `${item.slot}:${item.id}`).sort(), ['bike:classic', 'faceWear:bandana', 'helmet:bike', 'helmet:cowboy', 'outfit:western']);
  assert.deepEqual(newlyUnlockedItems(progress(0), progress(0)), [], 'nothing new, nothing announced');
  assert.deepEqual(gearCard(lookItem('helmet', 'cowboy')), { name: 'Cowboy hat', blurb: 'Rides out of the desert at sundown.', icon: 'helmet' });
  assert.deepEqual(gearCard(lookItem('outfitColor', 'yellow')), { name: 'Hi-vis', blurb: 'New outfit colour in the Garage.', icon: 'jacket' });

  // Both starter looks are everyone's: a new rider can always keep theirs.
  for (const gender of ['female', 'male']) {
    for (const [slot, id] of Object.entries(starterLook(gender))) {
      assert.ok(fresh(slot, id), `the ${gender} starter's ${slot} ${id} is open from the start`);
    }
  }

  // The dunce cap is a secret: won by asking the console for a cheat, and not
  // listed in the Garage, even locked, until then.
  assert.deepEqual(lookUnlock('helmet', 'dunce'), { achievement: 'i-saw-that' });
  const caught = ownsWith({ ...progress(0), has: id => id === 'i-saw-that' });
  assert.ok(!veteran('helmet', 'dunce') && caught('helmet', 'dunce'));
  assert.ok(!shownItemsForSlot('helmet', veteran).some(item => item.id === 'dunce'));
  assert.ok(shownItemsForSlot('helmet', caught).some(item => item.id === 'dunce'));
  assert.ok(shownItemsForSlot('hair', fresh).some(item => item.id === 'big-curls'), 'locked items that aren\'t secret still show');
  // The crown is worn only while its rider holds the most world records, and
  // shows in the Garage, locked, to everyone else.
  assert.deepEqual(lookUnlock('helmet', 'crown'), { title: 'crown' });
  const crowned = ownsWith(progress(0, [], [], ['crown']));
  assert.ok(crowned('helmet', 'crown') && !veteran('helmet', 'crown'));
  assert.ok(shownItemsForSlot('helmet', fresh).some(item => item.id === 'crown'));
  assert.deepEqual(newlyUnlockedItems(progress(0), progress(0, [], [], ['crown'])).map(item => item.id), ['crown']);
  const crown = lookParts({ ...DEFAULT_LOOK, helmet: 'crown' });
  assert.ok(crown.helmet && crown.bareHead, 'the crown can be knocked off, and the head shows under it');
  const dunce = lookParts({ ...DEFAULT_LOOK, helmet: 'dunce' });
  assert.ok(dunce.helmet && dunce.bareHead, 'the cap can be knocked off, and the head shows under it');
}

// --- Cleaning looks --------------------------------------------------------------

{
  const look = {
    gender: 'female', skin: 'deep', hair: 'bob', hairColor: 'blonde', beard: 'none', helmet: 'none', helmetColor: 'teal',
    outfit: 'street', outfitColor: 'yellow', bike: 'classic', bikeColor: 'blue',
    faceWear: 'glasses', faceWearColor: 'red', trail: 'ribbon', trailColor: 'blue'
  };
  assert.deepEqual(normalizeLook(look), look);
  // A look from before extras wears none.
  const { faceWear: _face, faceWearColor: _faceColor, trail: _trail, trailColor: _trailColor, ...older } = look;
  assert.equal(normalizeLook(older).faceWear, 'none', 'looks from before extras wear nothing on the face');
  assert.equal(normalizeLook(older).trail, 'none', 'or behind');
  assert.ok(isCompleteLook(look));
  assert.ok(!isCompleteLook({ ...look, bike: 'rocket' }));
  assert.deepEqual(normalizeLook(null), DEFAULT_LOOK);
  assert.deepEqual(normalizeLook('tan'), DEFAULT_LOOK);
  assert.deepEqual(normalizeLook({ ...look, helmet: 'top-hat', bike: 5 }), { ...look, helmet: DEFAULT_LOOK.helmet, bike: DEFAULT_LOOK.bike }, 'bad items fall back per slot');
  assert.deepEqual(normalizeLook({ skin: 'fair' }, { fallback: legacyLook('female') }), { ...legacyLook('female'), skin: 'fair' });
  // Slots never borrow ids from each other.
  assert.equal(normalizeLook({ ...look, hairColor: 'teal' }).hairColor, DEFAULT_LOOK.hairColor);
  // Items the rider doesn't own are refused.
  const owns = (slot, id) => !(slot === 'bike' && id === 'classic');
  assert.equal(normalizeLook(look, { owns }).bike, DEFAULT_LOOK.bike);
  // A worn look keeps the rider's identity and swaps locked items for their starter ones.
  const worn = ownedLook({ ...look, hair: 'big-curls' }, isDefaultItem);
  const starter = STARTER_LOOKS.female;
  assert.deepEqual(worn, { ...look, hair: starter.hair, outfit: starter.outfit, outfitColor: starter.outfitColor, bike: starter.bike });
  assert.ok(!Object.hasOwn(normalizeLook({ ...look, extra: 1 }), 'extra'));

  // Face wear shows on a bare head or under headwear; a full-face helmet
  // hides it. A trail streams behind, unless the outfit trails its own cape.
  // Each takes its own colour, and both can be worn together.
  assert.equal(extraHiddenBy(look, 'faceWear'), null);
  assert.equal(extraHiddenBy({ ...look, helmet: 'cap' }, 'faceWear'), null);
  assert.equal(extraHiddenBy({ ...look, helmet: 'mx' }, 'faceWear')?.id, 'mx');
  assert.equal(extraHiddenBy({ ...look, helmet: 'mx' }, 'trail'), null, 'a helmet leaves the trail alone');
  assert.equal(lookParts(look).faceWear?.shape, 'glasses');
  assert.equal(lookParts(look).faceWear?.base, lookItem('faceWearColor', 'red').colors.base, 'face wear takes the face colour');
  assert.equal(lookParts(look).accessory?.shape, 'ribbon');
  assert.equal(lookParts(look).accessory?.fill, lookItem('trailColor', 'blue').colors.base, 'a trail takes the trailing colour');
  const scarf = { ...look, trail: 'scarf' };
  assert.ok(lookParts(scarf).accessory?.wrap, 'a worn scarf wraps the neck');
  assert.ok(!lookParts(look).accessory?.wrap, 'a ribbon does not');
  assert.equal(extraHiddenBy({ ...scarf, outfit: 'superhero' }, 'trail')?.id, 'superhero');
  assert.equal(lookParts({ ...scarf, outfit: 'superhero' }).accessory?.shape, 'cape', 'the outfit\'s cape wins');
  assert.equal(lookParts({ ...look, faceWear: 'none', trail: 'none' }).faceWear, null);
  assert.equal(lookParts({ ...scarf, outfit: 'corgi' }).accessory?.shape, 'corgi-tail', 'and so does its tail');
  assert.equal(lookParts({ ...look, faceWear: 'none', trail: 'none' }).accessory, null);
  for (const item of itemsForSlot('faceWear')) {
    if (item.id !== 'none') assert.ok(hasFaceWearArt(item.shape), `${item.id} has face art`);
  }
  for (const item of itemsForSlot('trail')) {
    if (item.id !== 'none') assert.ok(hasTrailArt(item.shape), `${item.id} has a trail`);
  }
  for (const item of itemsForSlot('hair')) {
    if (item.style.tail) assert.ok(hasHairTail(item.style.tail), `${item.id} has a tail`);
  }

  assert.deepEqual(lookOf({ rider: 'female' }), legacyLook('female'), 'old records keep their rider');
  assert.deepEqual(lookOf({ rider: 'female', look }), look, 'a look wins over the old rider');
  assert.deepEqual(lookOf({}), legacyLook('male'));

  assert.equal(lookKey(look), 'female.deep.bob.blonde.none.none.teal.street.yellow.classic.blue.glasses.red.ribbon.blue');
  assert.ok(sameLook(look, { ...look }));
  assert.ok(!sameLook(look, DEFAULT_LOOK));
  assert.equal(lookParts(look), lookParts({ ...look }), 'equal looks share their parts');
  assert.equal(lookParts(look).helmet, false);
  assert.equal(lookParts(look).bike, lookItem('bike', 'classic').model);
  assert.deepEqual(lookParts(look).bikeColors, lookItem('bikeColor', 'blue').colors);
  assert.equal(lookParts(look).bikeTrim, null, 'a plain bike colour leaves the metal alone');
  assert.equal(lookParts({ ...look, bikeColor: 'ishtar' }).bikeTrim, lookItem('bikeColor', 'ishtar').trim, 'Ishtar blue gilds it');
  assert.ok(lookParts({ ...look, helmet: 'nemes' }).tucksHair, 'the nemes tucks the ponytail away');
  assert.ok(!lookParts({ ...look, helmet: 'wreath' }).tucksHair, 'other headwear leaves it');
  const mummy = lookParts({ ...look, gender: 'male', beard: 'full', hair: 'ponytail', outfit: 'mummy' });
  assert.deepEqual([mummy.hair.cap, mummy.hair.tail, mummy.hair.beard], ['wrapped', null, null], 'the mummy wraps hair and beard');
  assert.equal(mummy.palette.skin, lookItem('outfit', 'mummy').colors.skin, 'and the face, in linen');
  assert.equal(lookParts({ ...look, trail: 'bandage' }).accessory.fill, lookItem('trail', 'bandage').fill, 'the bandage keeps its linen');

  const helmetPart = LOOK_PARTS.find(part => part.style === 'helmet');
  const hairPart = LOOK_PARTS.find(part => part.style === 'hair');
  assert.ok(isColorless(look, helmetPart));
  assert.ok(!isColorless(look, hairPart));
  assert.equal(partName(look, helmetPart), lookItem('helmet', 'none').name);
  assert.equal(partName(STARTER_LOOKS.female, hairPart), 'Auburn ponytail');
}

// What trails behind a rider going at a steady speed holds still against them,
// however the screen's frames fall between its steps, but for the flutter of
// their hair, which moves smoothly.
{
  const colors = { strands: ['#a', '#b', '#c'], outline: '#d', shine: '#e', fill: '#f', light: '#g', shade: '#h' };
  const makers = {
    ponytail: root => createRiderHair(root, freeHairRestDirection(1), 'ponytail'),
    braid: root => createRiderHair(root, freeHairRestDirection(1), 'braid'),
    scarf: root => createRiderAccessory(root, freeAccessoryRestDirection(1, 'scarf'), 'scarf'),
  };
  for (const [name, make] of Object.entries(makers)) for (const still of [true, false]) for (const rate of [60, 75, 90, 120, 144, 240]) {
    const speed = 400, trailing = make({ x: 0, y: 0 });
    const rest = name === 'scarf' ? freeAccessoryRestDirection(1, 'scarf') : freeHairRestDirection(1);
    let x = 0, least = Infinity, most = -Infinity, lowest = -Infinity, highest = Infinity, before = null, jump = 0;
    for (let frame = 0; frame < rate * 4; frame++) {
      // Never exactly on time, as on a real screen.
      const dt = (1 + .03 * Math.sin(frame * 1.7)) / rate;
      x += speed * dt;
      trailing.update(dt, { root: { x, y: 0 }, rest, still });
      if (frame < rate * 3) continue;
      let end = 0, sum = 0, drawn = 0;
      trailing.draw(points => {
        for (const [px, py] of points) { end = Math.min(end, px - x); sum += py; drawn++; }
      }, { x, y: 0, inside: { x: x + 6, y: 0 } }, colors);
      least = Math.min(least, end);
      most = Math.max(most, end);
      const height = sum / drawn;
      lowest = Math.max(lowest, height);
      highest = Math.min(highest, height);
      if (before !== null) jump = Math.max(jump, Math.abs(height - before));
      before = height;
    }
    assert.ok(least < -5, `the ${name} streams back`);
    if (!still && name !== 'scarf') {
      assert.ok(lowest - highest > 2, `the ${name} flutters at ${rate} Hz, over ${(lowest - highest).toFixed(1)} units`);
      // The braid is drawn from whole art pixels, two units wide.
      assert.ok(jump < (name === 'braid' ? 2 : 1), `the ${name} flutters smoothly at ${rate} Hz, not jumping ${jump.toFixed(1)} units`);
      continue;
    }
    assert.ok(most - least < (name === 'braid' ? 2.01 : .1), `the ${name} holds still at ${rate} Hz, not moving ${(most - least).toFixed(1)} units`);
  }
}

// The hair's tail is drawn from inside the head and leaves it at the back,
// so it never comes away from it: ridden and leaning any way, facing either
// way, or thrown with the head turned any way.
{
  const clear = (root, head, back, name) => {
    const inside = Math.hypot(root.inside.x - head.x, root.inside.y - head.y);
    assert.ok(inside < 5, `${name}: the tail starts in the head, ${inside.toFixed(1)} units from its centre`);
    const out = (root.x - head.x) * back.x + (root.y - head.y) * back.y;
    assert.ok(out > 6 && out < 9, `${name}: the tail leaves by the back of the head, ${out.toFixed(1)} units out`);
  };
  for (const shelled of [false, true]) for (let turn = 0; turn < 16; turn++) for (const facing of [-1, 1]) {
    const angle = turn * Math.PI / 8, c = Math.cos(angle), s = Math.sin(angle);
    const name = `${facing < 0 ? 'left' : 'right'} at ${turn * 22.5}°${shelled ? ' in a shell' : ''}`;
    for (const leanVisual of [-1, 0, 1]) for (const compression of [0, 14]) for (const exact of [false, true]) {
      const pose = { rear: { x: 0, y: 0, compression }, front: { x: 50 * c, y: 50 * s, compression: 0 }, facing, leanVisual };
      const head = riderBodyFrame(pose, exact).headPoint(0, 0);
      clear(hairRoot(pose, exact, shelled), head, { x: -facing * c, y: -facing * s }, `riding ${name}`);
    }
    const head = { x: 100, y: 100, drawFacing: facing };
    const shoulder = { x: 100 - facing * c - 10 * s, y: 100 - facing * s + 10 * c };
    clear(freeHairRoot({ head, shoulder }, shelled), head, { x: -facing * c, y: -facing * s }, `thrown ${name}`);
  }
}

// --- Saves -----------------------------------------------------------------------

{
  const items = new Map();
  globalThis.localStorage = /** @type {any} */ ({
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: key => items.delete(key),
  });
  const playerId = '0a1b2c3d-1111-4222-8333-444455556666';
  items.set('hjulben-saves-v2', JSON.stringify([
    { rider: 'female', createdAt: 1, trail: 0, unlocked: 0, bestTimes: {}, name: 'OLDIE', playerId },
    { rider: 'robot', createdAt: 2, trail: 0, unlocked: 0, bestTimes: {}, name: 'BROKEN', playerId },
    { look: { skin: 'deep', helmet: 'none' }, createdAt: 3, trail: 0, unlocked: 0, bestTimes: {}, name: 'NEWER', playerId },
  ]));
  const storage = await import('../js/storage.js');
  const [old, broken, newer] = storage.loadSaveSlots(9);
  assert.deepEqual(old.look, legacyLook('female'), 'old saves get their rider as a look');
  assert.equal(old.rider, 'female');
  assert.equal(broken?.name, 'BROKEN', 'a save with neither a look nor a rider is repaired, not dropped');
  assert.deepEqual(broken.look, legacyLook('male'), 'and rides in the default look');
  assert.deepEqual(newer.look, { ...legacyLook('male'), skin: 'deep', helmet: 'none' }, 'a look missing slots fills them from the old rider');

  const look = { ...starterLook('male', 'fair'), hair: 'buzz', hairColor: 'red', helmet: 'none', bike: 'classic', bikeColor: 'blue' };
  storage.deleteSave(1, 9);
  const created = storage.createSave(1, look, 9, 'NEWBIE');
  assert.deepEqual(created.look, { ...look, bike: STARTER_LOOKS.male.bike }, 'a new rider has won nothing yet');
  assert.equal(created.rider, 'male');

  const everything = () => true;
  const restyled = { ...look, hair: 'ponytail', outfitColor: 'pink' };
  assert.equal(storage.saveLook(1, 9, restyled, isDefaultItem).look.bike, STARTER_LOOKS.male.bike, 'locked items are not saved');
  const saved = storage.saveLook(1, 9, restyled, everything);
  assert.deepEqual(saved.look, restyled);
  assert.equal(saved.rider, 'male', 'a ponytail does not change who the rider is');
  assert.deepEqual(storage.saveLook(1, 9, { ...restyled, gender: 'female', skin: 'deep' }, everything).look, restyled, 'gender and skin are fixed');
  assert.deepEqual(storage.saveLook(1, 9, { ...restyled, helmet: 'top-hat' }, everything).look, restyled, 'a bad item keeps the current one');
  assert.deepEqual(JSON.parse(items.get('hjulben-saves-v2'))[1].look, restyled, 'looks are written to storage');
  saved.look.hair = 'bald';
  assert.equal(storage.loadSaveSlots(9)[1].look.hair, 'ponytail', 'loaded saves are copies');

  const oldRestyled = storage.saveLook(0, 9, { ...STARTER_LOOKS.male, hair: 'bob' }, everything);
  assert.equal(oldRestyled.look.gender, 'female', 'old riders keep their gender');
  assert.equal(oldRestyled.look.skin, 'tan', 'and their skin');
  assert.equal(oldRestyled.look.hair, 'bob');
}

// --- No helmet -------------------------------------------------------------------

{
  const wheel = (x, y) => ({ x, y, ox: x - 2, oy: y, compression: 0 });
  const counted = () => {
    let calls = 0, seed = 3;
    const random = () => { calls++; return ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; };
    return { random, calls: () => calls };
  };
  const helmeted = counted(), bare = counted();
  const withHelmet = createRagdoll(wheel(0, 0), wheel(50, 0), 1, helmeted.random);
  const without = createRagdoll(wheel(0, 0), wheel(50, 0), 1, bare.random, { helmet: false });
  assert.equal(bare.calls(), helmeted.calls(), 'the same random numbers are drawn either way');
  assert.equal(without.helmetStrap, Infinity, 'there is no helmet to knock off');
  assert.ok(Number.isFinite(withHelmet.helmetStrap));
  assert.ok(without.points.head.radius < withHelmet.points.head.radius, 'a bare head is smaller');
  for (const name of Object.keys(withHelmet.points)) {
    if (name === 'head') continue;
    assert.deepEqual(without.points[name], withHelmet.points[name], `${name} is thrown the same`);
  }
}

// --- Wet clothes -----------------------------------------------------------------

{
  const look = { ...STARTER_LOOKS.female, helmet: 'none', outfit: 'dungarees', trail: 'scarf' };
  const dry = lookParts(look);
  assert.equal(wetLookParts(dry, null), dry, 'no wetness is the dry look');
  assert.equal(wetLookParts(dry, { boots: 0, legs: 0, body: 0.01, head: 0 }), dry, 'a trace of water rounds to dry');
  const legs = wetLookParts(dry, { boots: 0, legs: 1, body: 0, head: 0 });
  assert.notEqual(legs.palette.trousers, dry.palette.trousers, 'wet trousers darken');
  for (const key of ['jacket', 'hair', 'skin', 'boots'])
    assert.equal(legs.palette[key], dry.palette[key], `wet legs leave the ${key} as it was`);
  assert.equal(wetLookParts(dry, { boots: 0, legs: 1, body: 0, head: 0 }), legs, 'the same wetness is the same object');
  const brightness = color => [1, 3, 5].reduce((sum, index) => sum + parseInt(color.slice(index, index + 2), 16), 0);
  const soaked = wetLookParts(dry, { boots: 1, legs: 1, body: 1, head: 1 });
  for (const key of ['jacket', 'denim', 'trousers', 'hair'])
    assert.ok(brightness(soaked.palette[key]) < brightness(dry.palette[key]), `soaked ${key} is darker`);
  assert.ok(brightness(soaked.hair.strands[2]) < brightness(dry.hair.strands[2]), 'and so is the hair tail');
  assert.ok(brightness(soaked.accessory.fill) < brightness(dry.accessory.fill), 'and what trails behind');
  assert.equal(soaked.palette.skin, dry.palette.skin, 'skin stays as it is');
  // The wellies are rubber: they keep their colour, and only their lit edge shines.
  assert.equal(soaked.palette.boots, dry.palette.boots);
  assert.ok(brightness(soaked.palette.bootsLight) > brightness(dry.palette.bootsLight));
  assert.deepEqual(soaked.wet, { boots: 1, legs: 1, body: 1, head: 1 });
  const balloon = lookParts({ ...STARTER_LOOKS.male, trail: 'balloon' });
  assert.equal(wetLookParts(balloon, { boots: 1, legs: 1, body: 1, head: 1 }).accessory, balloon.accessory, 'a balloon stays dry');
  // In swimwear the torso, hands and feet are bare skin, which stays as it
  // is like the face; only the suit soaks.
  const bare = lookParts({ ...STARTER_LOOKS.male, outfit: 'swimwear' });
  const bareSoaked = wetLookParts(bare, { boots: 1, legs: 1, body: 1, head: 1 });
  for (const key of ['jacket', 'jacketLight', 'jacketShade', 'gloves', 'glovesLight', 'boots', 'bootsLight', 'sole'])
    assert.equal(bareSoaked.palette[key], bare.palette[key], `bare skin (${key}) stays as it is in swimwear`);
  assert.ok(brightness(bareSoaked.palette.trousers) < brightness(bare.palette.trousers), 'a soaked suit is darker');
}

// --- Seated pose, ragdoll alignment, ponytail root and drawing ------------------

{
  const rest = riderSeatedPose({ leanVisual: 0, drop: 0 });
  assert.deepEqual(rest.hip, [-11, -26]);
  assert.deepEqual(rest.shoulder, [-4, -36]);
  assert.deepEqual(rest.elbow, [8, -32]);
  assert.equal(rest.headDX, 0);
  assert.equal(rest.headDY, 0);

  const forward = riderSeatedPose({ leanVisual: 1, drop: 0 });
  assert.ok(forward.hip[0] <= -5 && forward.hip[1] < rest.hip[1], 'leaning forward rises off the saddle clear of the tank');
  assert.ok(forward.shoulder[1] < rest.shoulder[1] && forward.elbow[1] < rest.elbow[1], 'arms tuck above the bars when leaning forward');
  assert.ok(forward.headDX > forward.torsoDX && forward.headDY === 0, 'head reaches forward over the bars');

  const back = riderSeatedPose({ leanVisual: -1, drop: 0 });
  const hand = [16, -28];
  const armLength = Math.hypot(back.elbow[0] - back.shoulder[0], back.elbow[1] - back.shoulder[1])
    + Math.hypot(hand[0] - back.elbow[0], hand[1] - back.elbow[1]);
  assert.ok(back.hip[0] < rest.hip[0] && armLength < 27, `leaning back keeps a taut arm (${armLength.toFixed(1)})`);

  const landed = riderSeatedPose({ leanVisual: 0, drop: 15 });
  assert.ok(landed.hip[1] > rest.hip[1] && landed.shoulder[1] > rest.shoulder[1], 'heavy landings flex the rider');

  // Braking, flight and follow-through move whole parts by whole art pixels.
  const onGrid = pose => [pose.hipDX, pose.hipDY, pose.torsoDX, pose.torsoDY, pose.headDX, pose.headDY].every(value => value % 2 === 0);
  const braking = riderSeatedPose({ leanVisual: 0, drop: 0, brakePressure: 1 });
  assert.ok(braking.hip[0] < rest.hip[0] && braking.shoulder[0] < rest.shoulder[0], 'braking slides the hips back');
  assert.equal(braking.heel, 1, 'braking drops the heel');
  assert.equal(riderSeatedPose({ leanVisual: -1, drop: 0, brakePressure: 1 }).hipDX, back.hipDX, 'leaning back already sits over the fender');
  const flying = riderSeatedPose({ leanVisual: 0, drop: 0, airborne: true });
  assert.equal(flying.hip[1], rest.hip[1] - 4, 'in the air the rider rises two art pixels off the seat');
  assert.equal(flying.headDY, -2, 'the head only one, staying over its hitbox');
  assert.equal(flying.heel, -1, 'toes pointed down');
  assert.equal(rest.heel, 0);
  for (const absorb of [-9, 9]) {
    for (const airborne of [false, true]) {
      const flex = riderFlex({ drop: 20, airborne, absorb });
      assert.ok(flex >= RIDER_FLEX[0] && flex <= RIDER_FLEX[1], `flex stays within its limit (${absorb}, ${airborne})`);
    }
  }
  assert.equal(riderSeatedPose({ leanVisual: 0, drop: 0, flex: 6 }).hipDY, 6, 'the renderer can set the flex');
  // Only the hips and legs move far: the head and shoulders keep within an
  // art pixel of their hitbox, which stays put.
  for (let flex = RIDER_FLEX[0]; flex <= RIDER_FLEX[1]; flex += 2) {
    for (const brakePressure of [0, 1]) {
      const pose = riderSeatedPose({ leanVisual: 0, drop: 0, brakePressure, flex });
      for (const offset of [pose.headDX, pose.headDY, pose.torsoDX, pose.torsoDY]) {
        assert.ok(offset >= RIDER_UPPER_FLEX[0] && offset <= RIDER_UPPER_FLEX[1], `head and shoulders stay over their hitbox (${flex}, ${brakePressure})`);
      }
    }
  }
  // However the suspension jitters and the wheels bounce, the drawn body moves
  // by one art pixel at a time and never turns straight back.
  {
    let seed = 3;
    const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const flex = createRiderFlex(8);
    const axes = [flex, flex.sway, flex.brace].map(axis => ({ axis, last: axis.level, at: -1, direction: 0 }));
    for (let frame = 0, time = 0; frame < 6000; frame++) {
      const dt = [1 / 60, 1 / 144, 1 / 30][frame % 3];
      time += dt;
      const drop = 8 + (noise() - 0.5) * 12 + (frame % 400 < 40 ? 10 : 0);
      stepRiderFlex(flex, { drop, airborne: noise() < 0.3, lean: noise() * 2 - 1 }, dt);
      assert.ok(flex.level >= RIDER_FLEX[0] && flex.level <= RIDER_FLEX[1]);
      assert.ok(flex.sway.level >= 0 && flex.sway.level <= 2, 'the thigh stays under the jersey');
      for (const move of axes) {
        const delta = move.axis.level - move.last;
        if (!delta) continue;
        const direction = Math.sign(delta);
        assert.equal(Math.abs(delta), 2, 'one art pixel at a time');
        const wait = direction === -move.direction ? 0.15 : 1 / 30;
        assert.ok(time - move.at >= wait - 1e-9, `no flicker at ${time.toFixed(3)} s`);
        Object.assign(move, { last: move.axis.level, at: time, direction });
      }
    }
  }
  // Landing flex changes the limbs without stretching the neck.
  for (const fps of [30, 60, 120]) {
    const bump = createRiderFlex(0);
    stepRiderFlex(bump, { drop: 15, airborne: false }, 1 / fps);
    const peak = bump.brace.eased;
    assert.ok(peak > 0 && peak < 1, 'a one-frame bump adds less than half an art pixel');
    const unbraced = () => riderSeatedPose({ flex: bump.level }).elbow;
    const drawn = () => riderSeatedPose({ flex: bump.level, limbs: bump }).elbow;
    assert.deepEqual(drawn(), unbraced(), 'a one-frame bump cannot move the drawn elbow');
    stepRiderFlex(bump, { drop: 0, airborne: false }, 1 / fps);
    assert.ok(bump.brace.eased > 0 && bump.brace.eased < peak, 'the elbow eases back rather than snapping straight');
    assert.deepEqual(drawn(), unbraced(), 'the easing tail cannot move the elbow on the next frame');

    const limbs = createRiderFlex(0);
    const step = (airborne, drop = 0) => stepRiderFlex(limbs, { drop, airborne }, 1 / fps);
    const pose = () => riderSeatedPose({ flex: limbs.level, limbs });
    for (let i = 0; i < fps / 2; i++) step(true);
    const air = pose();
    const reaching = { leanVisual: -0.6, flex: limbs.level };
    assert.deepEqual(riderSeatedPose({ ...reaching, limbs }).elbow, riderSeatedPose(reaching).elbow,
      'an outstretched arm keeps its original reach in flight');
    assert.ok(air.elbow[1] > riderSeatedPose({ flex: limbs.level }).elbow[1], 'a relaxed arm still bends in flight');
    let previous = air.elbow;
    for (let i = 1; i <= 100; i++) {
      const elbow = riderSeatedPose({ leanVisual: -i / 100, flex: limbs.level, limbs }).elbow;
      assert.ok(elbow[0] <= previous[0], 'the elbow never kicks forward while leaning back in flight');
      assert.ok(Math.abs(elbow[1] - previous[1]) < 0.1, 'the elbow does not jump at a shoulder pixel boundary');
      previous = elbow;
    }
    const soft = structuredClone(limbs);
    for (let i = 0; i < fps / 10; i++) {
      step(false, 15);
      stepRiderFlex(soft, { drop: 4, airborne: false }, 1 / fps);
    }
    assert.ok(limbs.level > soft.level && limbs.brace.eased > soft.brace.eased, 'compression determines landing strength');
    const impact = pose();
    const base = riderSeatedPose({ flex: limbs.level });
    assert.ok(impact.elbow[1] > base.elbow[1] && impact.hip[1] > air.hip[1]);
    assert.deepEqual(impact.shoulder, base.shoulder);
    assert.equal(impact.headDX, base.headDX);
    assert.equal(impact.headDY, base.headDY);
    stepRiderFlex(limbs, { drop: 0, airborne: false }, 0);
    assert.deepEqual(pose(), impact, 'pausing holds the landing pose');
    for (let i = 0; i < fps / 2; i++) step(false);
    assert.deepEqual(pose(), riderSeatedPose({ flex: limbs.level }), 'the limbs settle after landing');
    stepRiderFlex(limbs, { drop: 12, airborne: false, lean: 1 }, 1 / fps, false);
    assert.deepEqual(pose(), riderSeatedPose({ flex: limbs.level }), 'reduced motion leaves out the extra flex');
  }
  // At the highest rise, leaning forward, the legs still reach the pegs.
  const highest = riderSeatedPose({ leanVisual: 1, drop: 0, airborne: true, flex: RIDER_FLEX[0] });
  assert.ok(Math.hypot(highest.hip[0] - RIDER_PEG[0], highest.hip[1] - RIDER_PEG[1]) < RIDER_THIGH + RIDER_SHIN, 'the feet stay on the pegs');
  for (const pose of [braking, flying, landed, riderSeatedPose({ leanVisual: 0.3, drop: 9, brakePressure: 0.6, flex: 1.3 })]) {
    assert.ok(onGrid(pose), 'joints stay on the art grid');
  }

  // Ragdoll joints move by the exact offsets riderSeatedPose gives drawBike.
  const rear = { x: 100, y: 200, ox: 100, oy: 200, compression: 14 };
  const front = { x: 150, y: 200, ox: 150, oy: 200, compression: 14 };
  const neutralThrow = createRagdoll(
    { ...rear, compression: 0 },
    { ...front, compression: 0 },
    1,
    random,
    { leanVisual: 0 },
  );
  for (const visual of [{ leanVisual: -1 }, { leanVisual: 1 }, { leanVisual: 0, brakePressure: 1, airborne: true }]) {
    const expected = riderSeatedPose({ ...visual, drop: 14 });
    const thrown = createRagdoll(rear, front, 1, random, visual);
    const bodyDrop = 14;
    assert.equal(thrown.points.head.x - neutralThrow.points.head.x, expected.headDX);
    assert.equal(thrown.points.head.y - neutralThrow.points.head.y, expected.headDY + bodyDrop);
    assert.equal(thrown.points.shoulder.x - neutralThrow.points.shoulder.x, expected.torsoDX);
    assert.equal(thrown.points.shoulder.y - neutralThrow.points.shoulder.y, expected.torsoDY + bodyDrop);
    assert.equal(thrown.points.hip.x - neutralThrow.points.hip.x, expected.hipDX);
    assert.equal(thrown.points.hip.y - neutralThrow.points.hip.y, expected.hipDY + bodyDrop);
    assert.equal(thrown.points.elbow.x - neutralThrow.points.elbow.x, expected.elbowDX);
    assert.equal(thrown.points.elbow.y - neutralThrow.points.elbow.y, expected.elbowDY + bodyDrop);
  }

  const levelPose = { rear: { x: 0, y: 0, compression: 0 }, front: { x: 50, y: 0, compression: 0 }, facing: 1, flipVisual: 1, leanVisual: 0 };
  const openRoot = hairRoot(levelPose, true, false);
  const shellRoot = hairRoot(levelPose, true, true);
  assert.equal(shellRoot.x, openRoot.x);
  assert.equal(shellRoot.y - openRoot.y, 4, 'a full-shell helmet drops the ponytail root to the nape');

  const nisse = lookParts({ ...STARTER_LOOKS.male, outfit: 'nisse' }).palette;
  assert.notEqual(nisse.glovesLight, nisse.jacketLight, 'dark gloves do not take a bright jacket highlight');

  // Every outfit, helmet (bare, headwear, full-shell and secret) and bike model
  // draws on the bike across lean and landing states, dry and soaked, and
  // thrown as a ragdoll.
  const styleKeys = new Set(['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'globalCompositeOperation', 'imageSmoothingEnabled']);
  const anyContext = () => new Proxy({ getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) }, {
    get: (target, key) => (key in target ? target[key] : typeof key === 'string' && !styleKeys.has(key) ? () => {} : target[key]),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  globalThis.OffscreenCanvas = /** @type {any} */ (class {
    constructor(width, height) { Object.assign(this, { width, height }); }
    getContext() { return anyContext(); }
  });
  const art = createGameArt(/** @type {any} */ (anyContext()));
  const helmets = LOOK_ITEMS.filter(item => item.slot === 'helmet');
  const outfits = itemsForSlot('outfit');
  const bikes = itemsForSlot('bike');
  const hairs = itemsForSlot('hair');
  const beards = itemsForSlot('beard');
  const steps = Math.max(helmets.length, outfits.length, bikes.length, hairs.length, beards.length);
  for (let index = 0; index < steps; index++) {
    const helmet = helmets[index % helmets.length];
    const outfit = outfits[index % outfits.length];
    const bike = bikes[index % bikes.length];
    const hair = hairs[index % hairs.length];
    const beard = beards[index % beards.length];
    const gender = index % 2 === 0 ? 'male' : 'female';
    const look = { ...STARTER_LOOKS[gender], hair: hair.id, beard: beard.id, helmet: helmet.id, outfit: outfit.id, bike: bike.id };
    const soaked = { boots: 1, legs: 1, body: 1, head: 1 };
    for (const leanVisual of [-1, 0, 1]) {
      art.drawBike({
        rear: { x: 100, y: 200, spin: 0.4, compression: leanVisual === 0 ? 14 : 2 },
        front: { x: 150, y: 200, spin: 0.4, compression: leanVisual === 0 ? 14 : 2 },
        mx: 125, my: 200, angle: 0, length: 50, facing: 1, flipVisual: 1,
        leanVisual, look, state: 'running', foot: { crank: 0.8, kick: null, tap: null }, wet: leanVisual ? null : soaked,
        // Every boot is drawn heel down, level and toes down.
        brakePressure: leanVisual < 0 ? 1 : 0, airborne: leanVisual === 0, flex: leanVisual === 0 ? 6 : undefined,
      });
    }
    const ragdoll = createRagdoll(
      { x: 100, y: 200, ox: 98, oy: 200 },
      { x: 150, y: 200, ox: 148, oy: 200 },
      1,
      random,
      { helmet: !helmet.bare },
    );
    art.drawRagdoll(ragdoll, look);
    art.drawRagdoll(ragdoll, look, soaked);
    if (!helmet.bare) {
      ragdoll.helmet = { x: 120, y: 190, spin: 0.5, facing: 1 };
      art.drawRagdoll(ragdoll, look);
    }
  }

  // Bare head art: female vs male temple highlight/brow, matte buzz vs glossy
  // short, and outlined long hair kick-out at x = -8.
  const drawnPixels = (look, glimmer = null) => {
    const parts = lookParts(look);
    const pixels = new Map();
    drawBareHead((x, y, width, height, color) => {
      for (let px = x; px < x + width; px += 2)
        for (let py = y; py < y + height; py += 2) pixels.set(`${px},${py}`, color);
    }, parts.palette, parts.hair, parts.face, glimmer);
    return pixels;
  };
  const femaleBare = drawnPixels({ ...STARTER_LOOKS.female, hair: 'bob', helmet: 'none' });
  const maleBare = drawnPixels({ ...STARTER_LOOKS.male, hair: 'short', helmet: 'none' });
  const buzzBare = drawnPixels({ ...STARTER_LOOKS.male, hair: 'buzz', helmet: 'none' });
  assert.equal(femaleBare.get('4,-4'), lookParts(STARTER_LOOKS.female).palette.skinLight, 'female temple catches skinLight');
  assert.equal(maleBare.get('4,-4'), lookParts(STARTER_LOOKS.male).palette.skinShade, 'male temple gets a soft skinShade brow');
  assert.equal(femaleBare.get('-8,0'), '#263b36', 'long hair kicks out 1px at the back with an outline');
  assert.notEqual(buzzBare.get('-2,-6'), maleBare.get('-2,-6'), 'buzz cut differs from short hair');

  // The big curls are always the same bleached blonde, glimmering or not, and
  // so is a beard under them, whatever hair colour the rider has picked.
  const hairPart = LOOK_PARTS.find(part => part.id === 'hair');
  for (const hair of ['big-curls', 'hairspray']) {
    const bearded = { ...STARTER_LOOKS.male, hair, hairColor: 'brown', beard: 'full' };
    assert.equal(lookParts(bearded).palette.hair, '#e6c877', `${hair} is bleached blonde`);
    assert.ok(isColorless(bearded, hairPart), `${hair} has no colour to pick, even with a beard`);
    assert.equal(partName(bearded, hairPart), 'Total Eclipse, full beard');
  }

  // The glimmering curls are the big curls with a glimmer: still where nothing moves,
  // and between sweeps and sparkles exactly the curls.
  const curls = { ...STARTER_LOOKS.female, hair: 'big-curls', helmet: 'none' };
  const sprayLook = { ...curls, hair: 'hairspray' };
  const plain = drawnPixels(curls);
  const changed = pixels => [...pixels].filter(([at, color]) => plain.get(at) !== color).map(([at]) => at);
  assert.deepEqual(changed(drawnPixels(sprayLook, 1.7)), [], 'between sweeps and sparkles it is the curls');
  for (const moment of [null, 0.5, 1.2, 2.1, 3.62]) {
    const glimmering = changed(drawnPixels(sprayLook, moment));
    assert.ok(glimmering.length > 0, `it glimmers at ${moment}`);
  }
  assert.deepEqual(drawnPixels(sprayLook, 0.62), drawnPixels(sprayLook, null), 'held still at its brightest');
  assert.deepEqual(drawnPixels(sprayLook, 0.62), drawnPixels(sprayLook, 3.62), 'and the same every sweep');
  const sparkle = drawnPixels(sprayLook, null);
  assert.ok(changed(sparkle).some(at => sparkle.get(at) === '#fffdf2'), 'with a white sparkle');
  // Thrown, a glimmering head is drawn afresh each frame rather than cached.
  for (const glimmer of [null, 0.5]) {
    const ragdoll = createRagdoll({ x: 100, y: 200, ox: 98, oy: 200 }, { x: 150, y: 200, ox: 148, oy: 200 }, 1, random, { helmet: false });
    art.drawRagdoll(ragdoll, sprayLook, null, glimmer);
  }

  // The MX helmet's goggle strap wraps from the goggles round the back, a row
  // of dark art pixels, in every helmet colour.
  for (const color of itemsForSlot('helmetColor')) {
    const palette = lookParts({ ...STARTER_LOOKS.male, helmet: 'mx', helmetColor: color.id }).palette;
    const pixels = new Map();
    drawMxHelmet((x, y, width, height, fill) => {
      assert.equal(width % 2, 0, 'MX helmet rect width stays on 2-unit art grid');
      assert.equal(height % 2, 0, 'MX helmet rect height stays on 2-unit art grid');
      for (let px = x; px < x + width; px += 2)
        for (let py = y; py < y + height; py += 2) pixels.set(`${px},${py}`, fill);
    }, palette);
    // Row 4 of the helmet, from its back to the goggles.
    for (const x of [-7, -5, -3, -1, 1]) {
      assert.equal(pixels.get(`${x},-2`), '#263b36', `MX goggle strap at x=${x} for ${color.id}`);
    }
    assert.equal(pixels.get('3,-2'), palette.visorLight, `MX goggle highlight intact for ${color.id}`);
    assert.equal(pixels.get('5,-2'), palette.visor, `MX goggle lens intact for ${color.id}`);
    assert.equal(pixels.get('7,-2'), palette.visor, `MX goggle lens front intact for ${color.id}`);
    assert.equal(pixels.get('9,-2'), '#263b36', `MX goggle front outline intact for ${color.id}`);
  }

  // The full-face helmet keeps its 10×8 shell on the 2-unit art grid, with an
  // outline along the front of its brow, visor and chin bar, and all three
  // wet-helmet bead positions sitting on painted shell pixels.
  for (const color of itemsForSlot('helmetColor')) {
    const palette = lookParts({ ...STARTER_LOOKS.male, helmet: 'classic', helmetColor: color.id }).palette;
    const pixels = new Map();
    drawHelmetShell((x, y, width, height, fill) => {
      assert.equal(width % 2, 0, 'full-face helmet rect width stays on 2-unit art grid');
      assert.equal(height % 2, 0, 'full-face helmet rect height stays on 2-unit art grid');
      for (let px = x; px < x + width; px += 2)
        for (let py = y; py < y + height; py += 2) pixels.set(`${px},${py}`, fill);
    }, palette);
    // Front-right outline on every row, including brow, visor and chin bar.
    for (const [x, y] of [[5, -10], [7, -8], [11, -6], [11, -4], [11, -2], [11, 0], [11, 2], [9, 4]]) {
      assert.equal(pixels.get(`${x},${y}`), '#263b36', `full-face front outline at (${x},${y}) for ${color.id}`);
    }
    // Visor and glint pixels remain intact inside the outline.
    assert.equal(pixels.get('3,-4'), palette.visor, `full-face visor back intact for ${color.id}`);
    assert.equal(pixels.get('5,-4'), palette.visorLight, `full-face visor glint intact for ${color.id}`);
    assert.equal(pixels.get('7,-4'), palette.visorLight, `full-face visor glint right intact for ${color.id}`);
    assert.equal(pixels.get('9,-4'), palette.visor, `full-face visor front intact for ${color.id}`);
    for (const x of [3, 5, 7, 9]) {
      assert.equal(pixels.get(`${x},-2`), palette.visor, `full-face lower visor at x=${x} for ${color.id}`);
    }
    // Water beads (glint + drop) stay on painted shell pixels.
    for (const [x, y] of [[-3, -2], [-3, 0], [-1, -6], [-1, -4], [1, 0], [1, 2]]) {
      assert.ok(pixels.has(`${x},${y}`), `helmet bead pixel (${x},${y}) sits on painted shell for ${color.id}`);
    }
  }

  // At crawling speed only powered wheelspin should throw loose ground.
  {
    function spray({ facing = 1, material = 'sand', grounded = true, braking = false, throttle = 1, spin = 110 } = {}) {
      const fx = createEffects();
      const wheel = {
        grounded, material, angularVelocity: facing * spin / RADIUS,
        x: facing * 12 * STEP, y: -16 * STEP, ox: 0, oy: 0,
        contact: { nx: -facing * .8, ny: -.6, pointX: 0, pointY: 0 }
      };
      const ride = { status: 'running', facing, throttle, rear: facing > 0 ? wheel : {}, front: facing < 0 ? wheel : {} };
      for (let i = 0; i < 60; i++) fx.terrainSpray(ride, facing * 12, braking);
      return fx.particles;
    }
    const sand = spray();
    const originalRandom = Math.random;
    try {
      Math.random = () => .2;
      const stone = spray({ material: 'stone' }), snow = spray({ material: 'snow' });
      assert.ok(stone.length && sand.length > stone.length, 'sand throws more than stone');
      assert.ok(stone.every(p => p.size === 2), 'hard ground never throws chunks');
      assert.ok(snow[0].size > stone[0].size && snow[0].life > stone[0].life && snow[0].gravity < stone[0].gravity,
        'snow throws larger flakes that float longer');
      const loose = spray().at(-1), hard = stone.at(-1);
      assert.ok(loose.vx < hard.vx && loose.vy < hard.vy, 'sand flies farther back and higher than stone');
    } finally {
      Math.random = originalRandom;
    }
    assert.ok(sand.every(p => p.vx < 0));
    const reversed = spray({ facing: -1 });
    assert.ok(reversed.length && reversed.every(p => p.vx > 0), 'turning swaps the driven wheel and spray direction');
    for (const options of [{ spin: 20 }, { grounded: false }, { braking: true }, { throttle: 0 }]) {
      assert.equal(spray(options).length, 0, 'no extra spray when rolling, airborne, braking or coasting');
    }
  }

  // An idling engine's wisps of smoke: an art pixel of grey growing to two, drifting back and up.
  {
    const fx = createEffects();
    const palette = new Set(['#eceee9', '#c4c9c3', '#9aa29c']);
    fx.exhaustWisp({ x: 80, y: 180 }, 1, false);
    assert.equal(fx.particles.length, 1, 'idle emits a subtle single wisp');
    const idleWisp = fx.particles[0];
    assert.ok(palette.has(idleWisp.color), 'uses exhaust grey smoke palette');
    assert.equal(idleWisp.size, 2, 'starts at 2px');
    assert.equal(idleWisp.grow, 2, 'grows gently to 4px');
    assert.ok(idleWisp.vx < 0, 'drifts backward against facing');
    assert.ok(idleWisp.vy < 0 && idleWisp.gravity < 0, 'drifts lazily upward');
    assert.ok(idleWisp.alpha > 0 && idleWisp.alpha < 1, 'fades softly');
    fx.exhaustWisp({ x: 80, y: 180 }, -1, true);
    assert.equal(fx.particles.length, 3, 'revving emits a slightly livelier wisp');
    assert.ok(fx.particles[1].vx > 0, 'drifts backward when facing left');
  }
}

console.log('Cosmetics tests passed.');
