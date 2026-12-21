// @ts-check
// The jersey, leaning forward from the hip on the seat to the shoulder, lit
// along the sky-facing back and shaded under the chest and arm. Top left at
// (-16, -38), moved with riderSeatedPose. Its back runs straight down to the
// seat. Moving the rows above the hem a pixel right as a whole, front edge
// and all, pushes the front out into a belly: a heavier rider, or a fuller
// jacket.
const RIDER_TORSO = [
  "    OPPPPO ",
  "   OjjjjJdO",
  "   OjjJJddO",
  "  OjjJJJddO",
  " OjjJJddO  ",
  " OPPPPPO   ",
  " OPPPPO    ",
];

// How each outfit (its `shape` in js/cosmetics.js) is drawn, on the bike
// and thrown off it. Every key is optional and falls back to the street
// jacket's (OUTFIT_STYLES.jacket):
//   torso, torsoX, torsoY  the torso's pixel rows (as RIDER_TORSO), their left
//                  edge and their top
//   keys           more pixel keys for the rows, each a palette key
//   sleeve         'rolled' (bare forearm, cuff at the elbow), 'long' (cuff
//                  at the wrist) or 'short' (cuff halfway down the upper arm)
//   sleeveColor    the sleeve's palette key; armLight its lit edge's
//   cuff           the cuff's palette key, or null for none
//   armBands       { color, at }: bands across the arm, at fractions of the
//                  way from the shoulder (0) through the elbow (.5) to the hand (1)
//   legs           'trousers', 'shorts' (bare knee, `socks` below it),
//                  'briefs' (bare from the top of the thigh) or 'robe' (a
//                  skirt to the shin, in `cream` dots and a `gilt` fringe)
//   legLight       the trousers' lit edge
//   legBands       { color, at }: bands across the leg, hip (0), knee (.5), ankle (1)
//   knee           'pad', 'big', 'slider' or 'none'
//   boots          'boot', 'tall', 'welly', 'trainer', 'heel', 'snow' or
//                  'sandal' (a bare foot, strapped in the boots' colour)
//   bootStrap      whether tall boots have a strap across, in the sole colour
//   bootRim        the palette key of a snow boot's rim
//   hem            the ragdoll's hem colour; bands { color, at } across its torso
//   pack           the palette key of the pack on the ragdoll's back (on the
//                  bike it is part of the torso's rows), or null for none
const OUTFIT_STYLES = {
  jacket: {
    torso: RIDER_TORSO,
    torsoX: -16,
    torsoY: -38,
    keys: {},
    sleeve: "rolled",
    sleeveColor: "jacket",
    armLight: "jacketLight",
    cuff: "panel",
    armBands: null,
    legs: "trousers",
    legLight: "trousersLight",
    legBands: null,
    knee: "pad",
    boots: "boot",
    bootRim: null,
    bootStrap: false,
    hem: "panel",
    bands: null,
    pack: null,
  },
  // A hood bunched up behind the neck, a front pocket and a ribbed hem.
  hoodie: {
    torso: [
      "  OOOO     ",
      " OjjjJO    ",
      " OjjJdOPPO ",
      " OJJdOjjJdO",
      "  OjjjJJddO",
      "  OjjJJJddO",
      " OjjJdddO  ",
      " OdddddO   ",
      " OddddO    ",
    ],
    torsoY: -42,
    sleeve: "long",
    cuff: "jacketShade",
    knee: "none",
    boots: "trainer",
    hem: "jacketShade",
  },
  // A race jersey with a side panel, worn loose over matching pants with a
  // knee guard in the panel colour.
  mx: {
    torso: [
      "    OPPPPO ",
      "   OjjjjJdO",
      "   OjjJJddO",
      "  OPPPPPPdO",
      " OjjJJddO  ",
      " OJJJddO   ",
      " OddddO    ",
    ],
    sleeve: "long",
    cuff: "jacketShade",
    knee: "big",
    boots: "tall",
    bootStrap: true,
    hem: "jacket",
  },
  // Zipped to the chin, with a stripe down the sleeves and legs.
  tracksuit: {
    torso: [
      "    OJJJJO ",
      "   OjjjjJPO",
      "   OjjJJdPO",
      "  OjjJJJdPO",
      " OjjJJdPO  ",
      " OdddddO   ",
      " OddddO    ",
    ],
    sleeve: "long",
    armLight: "panel",
    cuff: "jacketShade",
    legLight: "panel",
    knee: "none",
    boots: "trainer",
    hem: "jacketShade",
  },
  // A denim bib and strap over the shirt, its sleeves rolled up.
  dungarees: {
    torso: [
      "    OjjjjO ",
      "   OjjjjJdO",
      "   OjjBbBkO",
      "  OjbBBBBkO",
      " OjbBBBkO  ",
      " OkkkkkO   ",
      " OkkkkO    ",
    ],
    keys: { B: "denim", b: "denimLight", k: "denimShade" },
    cuff: "jacketLight",
    knee: "none",
    boots: "welly",
    hem: "denimShade",
    bands: { color: "denim", at: [0.3, 0.6] },
  },
  // A checked shirt, its sleeves rolled up, over cargo shorts and long socks.
  flannel: {
    torso: [
      "    OddddO ",
      "   OjdjjdJO",
      "   OddddddO",
      "  OJdJJdJJO",
      " OJdJJdJO  ",
      " OdddddO   ",
      " OJdJJO    ",
    ],
    cuff: "jacketShade",
    legs: "shorts",
    knee: "none",
    hem: "jacketShade",
    bands: { color: "jacketShade", at: [0.4, 0.7] },
  },
  // A yoke across the chest, and leather fringe down the back and under the hem.
  western: {
    torso: [
      "    OPPPPO ",
      "   OPPjPPPO",
      "  dOjjJPJdO",
      " d OjjJJddO",
      "d OjjJJdO  ",
      " OdJdJdO   ",
      " d d d     ",
    ],
    sleeve: "long",
    knee: "none",
    boots: "heel",
  },
  // Black neoprene with a side panel in the outfit colour.
  wetsuit: {
    torso: [
      "    OKKKKO ",
      "   OkkkkkKO",
      "   OJkkKKKO",
      "  OJJKKKKKO",
      " OJJKKKKO  ",
      " OKKKKKO   ",
      " OKKKKO    ",
    ],
    keys: { K: "rubber", k: "rubberLight" },
    sleeve: "long",
    sleeveColor: "rubber",
    armLight: "jacket",
    cuff: "rubber",
    legLight: "jacket",
    knee: "none",
    boots: "trainer",
    hem: "rubber",
  },
  // A one-piece with reflective bands round the chest, arms and legs.
  coveralls: {
    torso: [
      "    OddddO ",
      "   OjjjjJdO",
      "   OjjJJddO",
      "  ORRRRRRRO",
      " OjjJJddO  ",
      " OdddddO   ",
      " OJJJJO    ",
    ],
    keys: { R: "reflect" },
    sleeve: "long",
    armBands: { color: "reflect", at: [0.75] },
    legBands: { color: "reflect", at: [0.75] },
    hem: "jacketShade",
    bands: { color: "reflect", at: [0.65] },
  },
  // A one-piece suit with a hump behind the helmet and a stripe down the side.
  leathers: {
    torso: [
      "   OOPPPPO ",
      "  OjjjjjJdO",
      "  OjjjjJddO",
      "  OjjPJJddO",
      " OjjPJddO  ",
      " OJPJJdO   ",
      " OJJJJO    ",
    ],
    sleeve: "long",
    legLight: "panel",
    knee: "slider",
    boots: "tall",
    bootStrap: true,
    hem: "jacket",
  },
  // A quilted jacket, puffed out, with a high collar.
  puffer: {
    torso: [
      "   OJJJJdO ",
      "  OjjjjjJdO",
      " OjjjjJJddO",
      " OddddddddO",
      "OjjJJJddO  ",
      "OdddddddO  ",
      " OJJJJJO   ",
    ],
    sleeve: "long",
    cuff: "jacketShade",
    armBands: { color: "jacketShade", at: [0.25, 0.75] },
    knee: "none",
    boots: "snow",
    bootRim: "fur",
    hem: "jacketShade",
    bands: { color: "jacketShade", at: [0.4, 0.7] },
  },
  // A suit in the outfit colour with an emblem on the chest and a belt.
  superhero: {
    torso: [
      "    OJJJJO ",
      "   OjjjjJdO",
      "   OjjJJPdO",
      "  OjjJPPPdO",
      " OjjJJPdO  ",
      " OPPPPPO   ",
      " OJJJJO    ",
    ],
    sleeve: "long",
    cuff: null,
    knee: "none",
    boots: "tall",
  },
  // Yellow with the black and yellow target on the back, and black bands.
  dummy: {
    torso: [
      "    OPPPPO ",
      "   OPPjjJdO",
      "   OPPJJJdO",
      "  OjjJPPJdO",
      " OjjJPPO   ",
      " OJJJJdO   ",
      " OPPPPO    ",
    ],
    sleeve: "long",
    cuff: null,
    armBands: { color: "panel", at: [0.5] },
    legBands: { color: "panel", at: [0.5] },
    knee: "none",
    hem: "jacket",
    bands: { color: "panel", at: [0.5] },
  },
  // A black jacket open over a white shirt front, and a bow tie.
  tuxedo: {
    torso: [
      "    ObbbbO ",
      "   OjjJPPdO",
      "   OjjJJPdO",
      "  OjjJJJPdO",
      " OjjJJJPO  ",
      " OJJJJdO   ",
      " OJJJJO    ",
    ],
    keys: { b: "bow" },
    sleeve: "long",
    legLight: "jacketLight",
    knee: "none",
    boots: "trainer",
    hem: "jacket",
  },
  // Black and white stripes, head to toe.
  prisoner: {
    torso: [
      "    OPPPPO ",
      "   OjjjjJdO",
      "   OPPPPPPO",
      "  OjjJJJddO",
      " OPPPPPPO  ",
      " OJJJJdO   ",
      " OPPPPO    ",
    ],
    sleeve: "long",
    cuff: null,
    armBands: { color: "panel", at: [0.25, 0.5, 0.75] },
    legBands: { color: "panel", at: [0.2, 0.45, 0.7] },
    knee: "none",
    bands: { color: "panel", at: [0.35, 0.6, 0.85] },
  },
  // Red wool with white trim, and a black belt with a gold buckle.
  nisse: {
    torso: [
      "    OPPPPO ",
      "   OjjjjJdO",
      "   OjjJJddO",
      "  OjjJJPJdO",
      " OBBBBYBO  ",
      " OPPPPPO   ",
      " OJJJJO    ",
    ],
    keys: { B: "belt", Y: "buckle" },
    sleeve: "long",
    knee: "none",
    boots: "tall",
    bands: { color: "belt", at: [0.3] },
  },
  // A tunic with a big fur collar and a belt, bare forearms and wrapped legs.
  viking: {
    torso: [
      "   OPPPPPPO",
      "  OPpPPpPPO",
      "   OPjjJJdO",
      "  OjjJJJddO",
      " OBBBBYBO  ",
      " OJJJJdO   ",
      " OJdJJO    ",
    ],
    keys: { p: "furShade", B: "belt", Y: "buckle" },
    legBands: { color: "wrap", at: [0.6, 0.8] },
    knee: "none",
    boots: "snow",
    bootRim: "panel",
    hem: "jacketShade",
    bands: { color: "belt", at: [0.3] },
  },
  // A scarlet tunic under white crossbelts, with a white stripe down the leg.
  guard: {
    torso: [
      "    OYYYYO ",
      "   OWjjjWdO",
      "   OjWJWJdO",
      "  OjjJWJJdO",
      " OjjWJWdO  ",
      " OWWWWYO   ",
      " OJJJJO    ",
    ],
    keys: { W: "belts", Y: "brass" },
    sleeve: "long",
    cuff: "belts",
    knee: "none",
    hem: "jacket",
    bands: { color: "belts", at: [0.3] },
  },
  // A Babylonian robe: a gold-edged wrap across the chest, a gold sash and a
  // fringed skirt, with a bracelet on the bare arm.
  robe: {
    torso: [
      "    OYYYYO ",
      "   OjjjYYdO",
      "   OjjYYJdO",
      "  OjjYYJJdO",
      " OjYYJJJdO ",
      " OyYYYYO   ",
      "OjjJJJJdO  ",
      "OjWJJWJdO  ",
      "OYYYYYYYO  ",
      " F F F F   ",
    ],
    keys: { Y: "gilt", y: "giltLight", F: "giltShade", W: "cream" },
    sleeve: "short",
    cuff: "gilt",
    armBands: { color: "gilt", at: [0.86] },
    legs: "robe",
    knee: "none",
    boots: "sandal",
    hem: "gilt",
    bands: { color: "gilt", at: [0.3, 0.7] },
  },
  // A puffy white suit with its life support on the back and a patch on the chest.
  astronaut: {
    torso: [
      " OOOOOPPPPPO ",
      " OgGGOjjjjJdO",
      " OgGGOjjJRJdO",
      "OgGGOjjJBBBdO",
      "OgGOjjJJJdO  ",
      "OOOOPPPPPO   ",
      "   OJJJJO    ",
    ],
    torsoX: -20,
    keys: { G: "pack", g: "packLight", R: "band", B: "patch" },
    sleeve: "long",
    armBands: { color: "band", at: [0.3] },
    legBands: { color: "band", at: [0.3] },
    knee: "none",
    boots: "snow",
    bootRim: "panel",
    bands: { color: "panel", at: [0.3] },
    pack: "pack",
  },
  // A tabard with a gold cross over plate armour, belted, its skirt over the hip.
  knight: {
    torso: [
      "    OmMMMO ",
      "   OjjjjJMO",
      "   OjYJJJdO",
      "  OjYYYJJdO",
      " OjjYJJdO  ",
      " OBBBBYO   ",
      "OjjJJJdO   ",
      "OjJJJJdO   ",
      "OYYYYYYO   ",
    ],
    keys: { M: "steel", m: "steelLight", Y: "gold", B: "belt" },
    sleeve: "long",
    sleeveColor: "steel",
    armLight: "steelLight",
    cuff: "steelShade",
    armBands: { color: "steelShade", at: [0.5] },
    boots: "tall",
    bootStrap: true,
    hem: "gold",
    bands: { color: "belt", at: [0.3] },
  },
  // A pale zipped one-piece with a honey-coloured belt.
  beekeeper: {
    torso: [
      "    OddddO ",
      "   OjjjjJdO",
      "   OjjJJZdO",
      "  OjjJJJZdO",
      " OjjJJZdO  ",
      " OYYYYYO   ",
      " OJJJJdO   ",
    ],
    keys: { Z: "zip", Y: "belt" },
    sleeve: "long",
    cuff: "gloves",
    knee: "none",
    boots: "welly",
    hem: "jacketShade",
    bands: { color: "belt", at: [0.3] },
  },
  // A long coat with gold trim, open over a striped shirt, and a sash.
  pirate: {
    torso: [
      "    OPPPPO ",
      "   OjjjJWWO",
      "   OjjJPKKO",
      "  OjjJJPWWO",
      " OjjJJPKO  ",
      "OjJRRRRO   ",
      "OJJJddO    ",
    ],
    keys: { W: "shirt", K: "stripe", R: "sash" },
    sleeve: "long",
    knee: "none",
    boots: "welly",
    hem: "jacketShade",
    bands: { color: "sash", at: [0.3] },
  },
  // A long oilskin with a row of poppers, out over the seat.
  raincoat: {
    torso: [
      "    OddddO ",
      "   OjjjjJPO",
      "   OjjJJJdO",
      "  OjjJJJPdO",
      " OjjJJJdO  ",
      "OjjJJJPdO  ",
      "OJJJJJddO  ",
      "OddddddO   ",
    ],
    sleeve: "long",
    cuff: "jacketShade",
    knee: "none",
    boots: "welly",
    hem: "jacketShade",
  },
  // Ribs, spine and limb bones on black.
  skeleton: {
    torso: [
      "    OJPPJO ",
      "   OJJJJPJO",
      "   OPPPPPJO",
      "  OJJJJJPJO",
      " OPPPPPJO  ",
      " OJJJPJO   ",
      " OPPPPO    ",
    ],
    sleeve: "long",
    armLight: "panel",
    cuff: null,
    armBands: { color: "jacket", at: [0.5] },
    boots: "trainer",
    hem: "jacket",
    bands: { color: "panel", at: [0.4, 0.75] },
  },
  // Ginger fleece with a white front and white paws.
  corgi: {
    torso: [
      "    OWWWWO ",
      "   OjjjJWWO",
      "   OjjJJWWO",
      "  OjjJJWWwO",
      " OjjJJWwO  ",
      " OJJJWwO   ",
      " OddddO    ",
    ],
    keys: { W: "belly", w: "bellyShade" },
    sleeve: "long",
    cuff: "belly",
    knee: "none",
    boots: "trainer",
    hem: "jacketShade",
  },
  // A knitted yoke and a patterned hem, over jeans.
  sweater: {
    torso: [
      "    OPPPPO ",
      "   OPjPjPdO",
      "   OjPjPJPO",
      "  OPPPPPPPO",
      " OjjJJddO  ",
      " OPjPJPO   ",
      " OddddO    ",
    ],
    sleeve: "long",
    armBands: { color: "panel", at: [0.3] },
    knee: "none",
    bands: { color: "panel", at: [0.5, 0.75] },
  },
  // White leathers with a starred sash edged in red, and red piping.
  stunt: {
    torso: [
      "   OOPPPPO ",
      "   OjjjPWPO",
      "   OjjRPPRO",
      "  OjRPWPRdO",
      " OjRPPRdO  ",
      " OPYYYPO   ",
      " OJJJJO    ",
    ],
    keys: { W: "star", R: "piping", Y: "buckle" },
    sleeve: "long",
    armLight: "piping",
    knee: "none",
    boots: "tall",
    bootStrap: true,
    hem: "jacket",
    bands: { color: "piping", at: [0.5] },
  },
  // Swimwear, bare skin (the outfit's jacket, gloves and boots are the
  // skin's colours) with the suit in the trousers' colour. The body is shaded
  // a step darker than the near arm, so the arm stands out against it. The
  // arm hides most of the chest, so the bikini's top sits low on it, with
  // bare skin between it and low bottoms to read as two pieces; across the
  // ragdoll's back it is a band.
  bikini: {
    torso: [
      "    OJJJdO ",
      "   OBBJJddO",
      "   OjBBdddO",
      "  OBBBBBbbO",
      " OjjJJJJO  ",
      " OjJJJdO   ",
      " OBBbbO    ",
    ],
    keys: { B: "trousers", b: "briefsShade" },
    sleeve: "long",
    cuff: null,
    legs: "briefs",
    knee: "none",
    boots: "trainer",
    hem: "trousers",
    bands: { color: "trousers", at: [0.7] },
  },
  // Linen bandages wound round and round, a seam showing between the turns.
  mummy: {
    torso: [
      "    OjjJdO ",
      "   OjwwJJdO",
      "   OjjJwwdO",
      "  OwwJJJdwO",
      " OjjwwJddO ",
      " OjJJJwwO  ",
      " OwwjjdO   ",
    ],
    keys: { w: "seam" },
    sleeve: "long",
    cuff: null,
    armBands: { color: "seam", at: [0.2, 0.45, 0.7, 0.9] },
    legBands: { color: "seam", at: [0.15, 0.35, 0.55, 0.75, 0.92] },
    knee: "none",
    boots: "trainer",
    hem: "jacketShade",
    bands: { color: "seam", at: [0.25, 0.5, 0.75] },
  },
  // Swim trunks to mid-thigh, with a white waistband and a stripe down the side.
  trunks: {
    torso: [
      "    OJJJdO ",
      "   OjJJJddO",
      "   OjJJdddO",
      "  OjJJddddO",
      " OjJJdddO  ",
      " OWWWWwO   ",
      " OBBBbbO   ",
    ],
    keys: { B: "trousers", b: "briefsShade", W: "trim", w: "trimShade" },
    sleeve: "long",
    cuff: null,
    legs: "shorts",
    legBands: { color: "trim", at: [0.3] },
    knee: "none",
    boots: "trainer",
    hem: "trousers",
    bands: { color: "trim", at: [0.2] },
  },
};

/** Whether an outfit shape has its own drawing style (see OUTFIT_STYLES). */
export const hasOutfitStyle = (shape) => Object.hasOwn(OUTFIT_STYLES, shape);

/** The drawing style of an outfit shape, every key filled in from the street jacket's. */
export const outfitStyle = (shape) => ({ ...OUTFIT_STYLES.jacket, ...OUTFIT_STYLES[shape] });
