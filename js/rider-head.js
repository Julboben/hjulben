// @ts-check
import { drawPixelRows, mixHex } from "./drawing-tools.js";
import { WATER_COLORS } from "./water.js";

const RIDER_OUTLINE = "#263b36";

// Motocross helmet facing right: a long peak over the goggles, a dark goggle
// strap wrapping around the back, a chin bar jutting forward, and a stripe
// over the crown, its back rounded. Top left at (-7, -10), so it sits a pixel
// above the bare head and barely past its back, and its chin bar clears the
// shoulder.
const MX_HELMET = [
  "  OOOO    ",
  " OLsLHOOOO",
  "OLHsHHHLLO",
  "OHHSOOOOO ",
  "OOOOOvVVO ",
  "OSHHHOOHHO",
  " OSHHHSSO ",
  "  OOOOOO  ",
];

/** The motocross helmet, centred on (0, 0) and facing right, like drawHelmetShell. */
export function drawMxHelmet(rect, colors) {
  drawPixelRows(rect, -7, -10, MX_HELMET, {
    O: RIDER_OUTLINE,
    H: colors.helmet,
    L: colors.helmetLight,
    S: colors.helmetShade,
    s: colors.stripe,
    V: colors.visor,
    v: colors.visorLight,
  });
}

// Headwear worn over the bare head, so the face (and some hair) shows
// under it: pixel rows as in drawPixelRows, facing right, with their top
// left in art pixels from the head's centre. H / L / S are the helmet colour
// (base, light, shade), s its stripe and V / v its visor; the other keys are
// HEADWEAR_COLORS, or the hat's own `colors`.
const HEADWEAR = {
  // A paper cone, its brim over the top of the hair.
  dunce: {
    x: -4,
    y: -11,
    rows: [
      "    O    ",
      "   OWO   ",
      "   OwO   ",
      "  OWwgO  ",
      "  OWwgO  ",
      " OWwwwgO ",
      " OWwwwgO ",
      "OWwwwwwgO",
      "OgggggggO",
      " OOOOOOO ",
    ],
  },
  // A baseball cap, peak forward.
  cap: {
    x: -3,
    y: -6,
    rows: [
      "  OOOO    ",
      " OLLHHO   ",
      "OLHHHHSOOO",
      "OSSSSSSHHO",
      "      OOOO",
    ],
  },
  // The same cap, peak backward.
  "cap-back": {
    x: -6,
    y: -6,
    rows: [
      "    OOOO  ",
      "   OLLHHO ",
      "OOOLHHHHSO",
      "OHHSSSSSSO",
      "OOOO      ",
    ],
  },
  // A knitted beanie with a folded cuff.
  beanie: {
    x: -3,
    y: -6,
    rows: [
      "  OOO  ",
      " OLHHO ",
      "OHLHLSO",
      "OsssssO",
    ],
  },
  // A spotted bandana knotted at the back, its tails hanging down.
  bandana: {
    x: -5,
    y: -5,
    rows: [
      "   OOOOO ",
      " OOHsHsHO",
      "OHOSSSSSO",
      "OHHO     ",
      " OHO     ",
      "  O      ",
    ],
  },
  // A cowboy hat: a creased crown with a band, and a brim curled up at the ends.
  cowboy: {
    x: -6,
    y: -7,
    rows: [
      "    OOOOO   ",
      "   OLHOHSO  ",
      "   OLHHHSO  ",
      "O  OsssssO O",
      "OLHHHHHHHHSO",
      " OO      OO ",
    ],
  },
  // A vented bicycle helmet with a short peak.
  bike: {
    x: -4,
    y: -6,
    rows: [
      "  OOOOO  ",
      " OLVLVHO ",
      "OLHHVHVHO",
      "OHSSSSSOO",
      "OSO      ",
      " O       ",
    ],
  },
  // An open-face helmet, goggles up on its front, down over the ears.
  "open-face": {
    x: -4,
    y: -6,
    rows: [
      "  OOOOO  ",
      " OLLHsHO ",
      "OLHHHsHHO",
      "OHHOvVVVO",
      "OHO      ",
      "OHO      ",
      "OSO      ",
      " O       ",
    ],
  },
  // A gold circlet with three points, a jewel at the front.
  crown: {
    x: -4,
    y: -7,
    rows: [
      " O  O  O ",
      "OyOOyOOyO",
      "OYYYYYYRO",
      "OGGGGGGGO",
      " OOOOOOO ",
    ],
  },
  // A nissehue, its tip flopped back to the bobble behind the head.
  nissehue: {
    x: -7,
    y: -8,
    rows: [
      "  OOOOOO  ",
      " OdRRRRrO ",
      "OWWOdRRRrO",
      "OWgOOdRRRO",
      " OO OWWWWWO",
      "    OgwwwgO",
    ],
  },
  // The top half of a speckled eggshell, broken along the rim.
  eggshell: {
    x: -4,
    y: -9,
    rows: [
      "   OOO   ",
      "  OWWwO  ",
      " OWWiWwO ",
      "OWWWWWwgO",
      "OWiWgWWgO",
      "OWWWWgwgO",
      "OWOWWOwOO",
      " O OO O  ",
    ],
  },
  // A wreath of the palace garden's flowers, a sprig hanging at the back.
  wreath: {
    x: -5,
    y: -6,
    colors: { l: "#7a9a5c", t: "#a3b96e", D: "#2c4a3e", k: "#3d6452", P: "#d86f82", p: "#f7b3bd", q: "#a8465f", U: "#8562b4", u: "#c3a6e6", W: "#fffdf4", w: "#cfcbb4", y: "#ffd35a" },
    rows: [
      "   p   W ",
      "  pyPuWyW",
      " lqPUyUwtl",
      "tkDlkUklkD",
      "lD",
      " k",
    ],
  },
  // A pharaoh's nemes: a striped headcloth, a gold band over the brow, and a
  // lappet falling behind the ear to the shoulder.
  nemes: {
    x: -5,
    y: -6,
    colors: { B: "#2b59ad", b: "#1c3c7c", Y: "#e0b040", y: "#f7d878", G: "#a8822a" },
    rows: [
      "   OOOOO  ",
      "  OYYYYyO ",
      " ObBBBBBBO",
      "OGYYYYYYyO",
      "ObBBBO    ",
      "OGYYYO    ",
      "ObBBBO    ",
      " OGYYYO   ",
      " ObBBBO   ",
      "  OOOO    ",
    ],
  },
  // A bearskin, its brass chin chain under the lip.
  bearskin: {
    x: -4,
    y: -11,
    colors: { B: "#1d2023", b: "#3f474a", Y: "#e0b040" },
    rows: [
      "  OOOOO  ",
      " ObbBBBO ",
      "ObbBBBBBO",
      "ObBBbBBBO",
      "ObBBBBbBO",
      "OBBbBBBBO",
      "ObBBBBBBO",
      "OBBBbBBBO",
      "OBBBBBBBO",
      " OOOOOOO ",
      "   Y",
      "    Y",
      "     Y",
    ],
  },
  // A straw hat with a net hung from its brim, held clear of the face.
  beekeeper: {
    x: -6,
    y: -7,
    colors: { W: "#fff0c4", w: "#e2c98c", g: "#b89a5c", Y: "#e8a33a", v: "#7d8c7c" },
    rows: [
      "    OOOOO   ",
      "   OWWWwwO  ",
      "   OYYYYYO  ",
      " OOWWWWwwOO ",
      "OggggggggggO",
      " Ov v     vO",
      " O v      vO",
      " Ov v     vO",
      " O v v v v O",
      "  OOOOOOOOO ",
    ],
  },
  // A tricorn edged in gold, with a skull on the front.
  tricorn: {
    x: -6,
    y: -7,
    colors: { B: "#2c3034", b: "#4a5056", Y: "#e0b040" },
    rows: [
      "    OOOO    ",
      "  OObBBBOO  ",
      "OObbBBBBBBOO",
      "OYbBBWBWBBYO",
      "OBYYBBWBYYBO",
      " OOOYYYYOOO ",
    ],
  },
  // A sou'wester, its brim long down the neck.
  souwester: {
    x: -6,
    y: -6,
    rows: [
      "    OOOO   ",
      "   OLLHHO  ",
      "  OLLHHHHO ",
      " OLHSSSSSSOO",
      "OLHHOOOOOHHO",
      "OHSO     OO",
      "OOO        ",
    ],
  },
  // The hood of the corgi onesie: big ears, and his own eye, white blaze and
  // nose for a peak.
  "corgi-hood": {
    x: -5,
    y: -9,
    colors: { F: "#d9783a", f: "#f2a066", D: "#9c4f24", P: "#f7b0a0" },
    rows: [
      " OO    OO   ",
      "OfFO  OfFO  ",
      "OFPFOOFPFO  ",
      "OfFFFFFWFO  ",
      "OfFFFFKWWOO ",
      "OFFFFFFWWWKO",
      "OFFFOOOOOOO ",
      "OFFO",
      "OFFO",
      "ODFO",
      " OO",
    ],
  },
  // A riveted steel helmet with a horn either side.
  viking: {
    x: -6,
    y: -9,
    rows: [
      " O        O ",
      "OIO      OIO",
      "OIO      OIO",
      "OiIO OOOOIiO",
      " OiIOmmMOiO ",
      "  OOmMMMnO  ",
      "  OMMKMKMnO ",
      "  OnnnnnnnO ",
    ],
  },
};

// Helmets that cover the whole head, in pixel rows with the same placing and
// keys as HEADWEAR.
const FULL_HELMETS = {
  // A round white shell with a gold visor.
  space: {
    x: -5,
    y: -6,
    colors: { Y: "#e8a33a", y: "#ffe39a", G: "#b4701f" },
    rows: [
      "   OOOOO   ",
      " OOWWWWwOO ",
      " OWWWOOOOO ",
      "OWWWOYyyYGO",
      "ORRwOYyYYGO",
      "OWwwOYYYGGO",
      "OwwwOGGGGOO",
      " OwwgOOOOO ",
      " OOgggggO  ",
      "   OOOOO   ",
    ],
  },
  // A great helm with a dark sight and breaths, its plume in the helmet colour.
  knight: {
    x: -7,
    y: -8,
    rows: [
      "  OOOO     ",
      " OLHHHO    ",
      "OLHHHHOOO  ",
      "OHHSOmMMMO ",
      "OHSOmMMMMMO",
      "OSO OmOOOOOO",
      "OO  OmMMMMMO",
      "    OmMOMOMO",
      "    OnMMMMnO",
      "     OOOOOO ",
    ],
  },
  // A bare skull.
  skull: {
    x: -4,
    y: -5,
    rows: [
      "  OOOOO  ",
      " OWWWWWO ",
      "OWWWWWWWO",
      "OWWWKKWKO",
      "OwWWKKWKO",
      "OgwWWWKWO",
      " OOwKWKWO",
      "   OOOOO ",
    ],
  },
};

// The colours headwear has whatever the helmet colour: paper, steel, horn, felt, gold.
const HEADWEAR_COLORS = {
  O: RIDER_OUTLINE,
  K: RIDER_OUTLINE,
  W: "#fff8e7",
  w: "#e8e5d9",
  g: "#b5bcae",
  M: "#b5bcae",
  m: "#e8e5d9",
  n: "#727c80",
  I: "#fff8e7",
  i: "#d9cfae",
  R: "#d64a3a",
  r: "#f2836a",
  d: "#9c2f26",
  Y: "#f2cf3c",
  y: "#fff4b0",
  G: "#b8862a",
};

// Hair that still shows whole under headwear, or only as much as shows
// under headwear that comes down over the back of the head (HAIR_CUTS, null
// for none), or lifted clear of a wreath; the rest is tucked under it, or spills out below it (HAIR_SPILLS).
// Headwear that tucks all the hair (lookParts().tucksHair) shows none of it.
const HAIR_UNDER_HEADWEAR = new Set(["afro", "mullet"]);
const HAIR_CUTS = { "open-face": { mullet: "mullet-tail" }, "corgi-hood": { afro: null, mullet: null }, wreath: { bun: "bun-high", buns: "buns-high" } };

/** Whether a helmet shape is headwear worn over the bare head (see HEADWEAR). */
export const isHeadwear = (shape) => Object.hasOwn(HEADWEAR, shape);

/** Whether a helmet shape covers the whole head (see FULL_HELMETS; the motocross and full-face ones have their own art). */
export const isFullHelmet = (shape) => shape === "mx" || shape === "classic" || Object.hasOwn(FULL_HELMETS, shape);

/** A hat or helmet of HEADWEAR or FULL_HELMETS on its own, centred on (0, 0). */
function drawHeadwear(rect, wear, colors) {
  drawPixelRows(rect, wear.x * 2, wear.y * 2, wear.rows, {
    ...HEADWEAR_COLORS,
    H: colors.helmet,
    L: colors.helmetLight,
    S: colors.helmetShade,
    s: colors.stripe,
    V: colors.visor,
    v: colors.visorLight,
    ...wear.colors,
  });
}

/**
 * The rider's head as `parts` (lookParts) wears it, centred on (0, 0) and
 * facing right: bare, or under its helmet. `loose` draws a knocked-off
 * helmet on its own, without the head headwear sits on. `glimmer` is the
 * moment of a glimmering cut (see drawBareHead).
 */
export function drawRiderHead(rect, parts, colors, { bare = !parts.helmet, loose = false, glimmer = null } = {}) {
  const shape = parts.shapes.helmet;
  if (bare) {
    drawBareHead(rect, colors, parts.hair, parts.face, glimmer);
    drawFaceWear(rect, parts.faceWear);
  } else if (isHeadwear(shape)) {
    if (!loose) {
      const { extra } = parts.hair;
      const cut = parts.tucksHair ? null : HAIR_CUTS[shape]?.[extra];
      const shown = cut !== undefined ? cut : HAIR_UNDER_HEADWEAR.has(extra) ? extra : HAIR_SPILLS[extra];
      const hair = extra && shown !== extra ? { ...parts.hair, extra: shown ?? null } : parts.hair;
      drawBareHead(rect, colors, hair, parts.face, glimmer);
      drawFaceWear(rect, parts.faceWear);
    }
    drawHeadwear(rect, HEADWEAR[shape], colors);
  } else {
    if (!loose) drawHairSpill(rect, colors, parts.hair, glimmer);
    if (shape === "mx") drawMxHelmet(rect, colors);
    else if (FULL_HELMETS[shape]) drawHeadwear(rect, FULL_HELMETS[shape], colors);
    else drawHelmetShell(rect, colors);
    drawHelmetBeads(rect, parts.wet?.head);
  }
}

// Beads of water left on a helmet shell, more the wetter the head, each a
// glint over a drop: on the crown, the side and the chin, where the motocross
// helmet and the full-face shell are both painted.
const HELMET_BEADS = [
  { x: -3, y: -2, from: 0.4 },
  { x: -1, y: -6, from: 0.7 },
  { x: 1, y: 0, from: 1 },
];
function drawHelmetBeads(rect, wet = 0) {
  for (const bead of HELMET_BEADS) {
    if (wet < bead.from) continue;
    rect(bead.x, bead.y, 2, 2, WATER_COLORS.splash[0]);
    rect(bead.x, bead.y + 2, 2, 2, WATER_COLORS.splash[1]);
  }
}

// The full-face helmet facing right: a shell with a stripe over the crown, a
// tinted visor with a glint, and a chin bar, outlined all round, its lower
// edge where the bare head's jaw line is. Top left at (-7, -10), a pixel
// above the bare head, so it clears the collar.
const HELMET_SHELL = [
  "  OOOOO   ",
  " OLLsLLO  ",
  "OLLHsHLLHO",
  "OSSSSVvvVO",
  "OHHHHVVVVO",
  "OSSSSOOHHO",
  " OOOOSSSSO",
  "  OOOOOOO ",
];

/** The full-face helmet, centred on (0, 0) and facing right, like the bare head. */
export function drawHelmetShell(rect, colors) {
  drawPixelRows(rect, -7, -10, HELMET_SHELL, {
    O: RIDER_OUTLINE,
    H: colors.helmet,
    L: colors.helmetLight,
    S: colors.helmetShade,
    s: colors.stripe,
    V: colors.visor,
    v: colors.visorLight,
  });
}

// More hair drawn over a bare head (a cut's `extra`), facing right: top left
// in art pixels from the head's centre, and rows as in drawPixelRows, with
// h the hair, L its highlight and d its shade.
const HAIR_EXTRAS = {
  // A knot on the back of the crown.
  bun: { x: -4, y: -6, rows: [" OO ", "OLhO", "OhdO"] },
  // One knot at the back of the crown and one at the front.
  buns: { x: -4, y: -6, rows: [" OO  OO ", "OLhOOLhO", "OhdOOhdO"] },
  // The same knots standing up out of a flower wreath.
  "bun-high": { x: -4, y: -8, rows: [" OO ", "OLhO", "OhdO"] },
  "buns-high": { x: -4, y: -8, rows: [" OO  OO ", "OLhOOLhO", "OhdOOhdO"] },
  // A crest along the crown over shaved sides.
  mohawk: { x: -2, y: -6, rows: [" OOO ", "OhLhO", "OhhdO", " hhd "] },
  // A round cloud over the crown and down the back, clear of the face.
  afro: {
    x: -5,
    y: -6,
    rows: [
      "  OOOOO  ",
      " OhLLhhO ",
      "OhLhhhhhO",
      "OhhhhhhdO",
      "Ohhhd    ",
      "Ohhd     ",
      " Od      ",
    ],
  },
  // A big curly mane, as worn on the Bonny Tyler trail: piled high on the
  // crown, bangs over the brow, and down past the shoulders.
  mane: {
    x: -8,
    y: -8,
    rows: [
      "    OO OOO OO",
      "   OhdOhdhOdhO",
      "  OhhLhhLhhLhO",
      " OhdhhdhhdhhdhO",
      " OhLhhLhhLhhLhO",
      "OdhhdhhdhhdhhO",
      "OLhhLhhLhOOOO",
      "OhdhhdhhO",
      "OhLhhLhhO",
      "OhhdhhdhO",
      "OhhhhhhO",
      " OhhdhhO",
      " OhhhhOO",
      "  OhhOhhO",
      "   OO OO",
    ],
  },
  // Short on top, long at the back, down over the collar.
  mullet: { x: -4, y: -2, rows: ["Oh ", "Ohh", "Ohh", "Ohd", "Odd", " OO"] },
  // The mullet's tail, all that shows of it below an open-face helmet.
  "mullet-tail": { x: -4, y: 1, rows: ["Ohd", "Odd", " OO"] },
  // The mane's curls as they spill out under a helmet or hat: falling from
  // under its back to the shoulders, the top climbing to it in two curls.
  "mane-spill": {
    x: -8,
    y: -4,
    rows: [
      "    OO",
      "   OdO",
      "   OLhOOOOOOO",
      " OOhhdhhO",
      "OhLhhLhhO",
      "OhhdhhdhO",
      "OhhhhhhO",
      " OhhdhhO",
      " OhhhhOO",
      "  OhhOhhO",
      "   OO OO",
    ],
  },
};

// What of a cut's extra still shows under any helmet or hat (see
// HAIR_EXTRAS); without one, it is tucked under. Headwear leaves the afro
// and the mullet whole (HAIR_UNDER_HEADWEAR).
const HAIR_SPILLS = { mane: "mane-spill" };

// The rider's bare head facing right: the face with its outline, ear, eye,
// nose, mouth, a soft temple brow (`B`, skinShade or skinLight by face.lips),
// and nape shade. Top left at (-6, -8), so it is centred on (0, 0).
const BARE_HEAD = [
  " OOOOO ",
  "OsssssO",
  "OssssBO",
  "OsdselO",
  "Osslsss",
  "OdsssmO",
  " OOOOO ",
];

// Hair over the bare head, as rows over BARE_HEAD: H the hair, h its shine,
// b its shade, and O its outline. A 'short' cap stops above the ear, a 'long'
// one has bangs and kicks out outlined to the nape, a 'tied' one keeps the
// bangs but is pulled back off the nape (into a ponytail, a braid or buns), a 'buzz'
// is a matte clipped hairline, and a 'bald' head catches the light. A
// 'wrapped' head is no cut but a mummy's linen, wound round in seams (w)
// with a gap for the eye (see `wrapsHead` in lookParts).
const HAIR_CAPS = {
  short: { x: -6, rows: ["", " HhhHH ", " HHH", " H"] },
  long: { x: -8, rows: ["", "  HhhHH ", "  HHHH", "  H", "OHb", "OHb", " O"] },
  tied: { x: -8, rows: ["", "  HhhHH ", "  HHHH", "  H"] },
  buzz: { x: -6, rows: ["", " bHHHb ", " b"] },
  bald: { x: -6, rows: ["", "  ll"] },
  wrapped: { x: -6, rows: ["", " w  w ", "  w  w", " w", "  w  w", " w  w"] },
};

// Beards, as rows over BARE_HEAD: H the hair colour, h its shine, b its
// shade, and m keeps the mouth showing. The longer ones hang below the jaw.
const BEARDS = {
  stubble: ["", "", "", "", "   b   ", "  b b  "],
  moustache: ["", "", "", "", "", "    HH "],
  goatee: ["", "", "", "", "", "    H  ", "    HHO", "    OO "],
  full: ["", "", "", "", "  Hh   ", "  HHHmH", " OHHbHHO", "  OOOOO "],
  lumberjack: ["", "", "", "", "  Hh   ", "  HHHmH", " OHhHHH", "  OHHbHO", "   OHHO", "    OO "],
};

// Face wear over BARE_HEAD, as rows over it, moved `x` and `y` art pixels
// from its top left where it reaches past the head: F the piece in its
// colour, f its highlight, S its shade, L a clear lens, D a dark one, g a
// glint, o a ski lens, r and c the 3D glasses' red and cyan, W white and N
// a clown's red. Glasses leave the eye showing behind the lens; a patch
// covers it, its strap running up over the crown.
const FACE_WEAR = {
  glasses: { rows: ["", "", "", "  SF L"] },
  sunglasses: { rows: ["", "", "", "  SFDg"] },
  "ski-goggles": { rows: ["", "", "    FFF", "SSSSoog", "    FFF"] },
  bandana: { rows: ["", "", "", "", "SFFfFFF", "SFFFFfF", " SFFFS"] },
  monocle: { rows: ["", "", "", "   FLF", "   f", "  f", "  f"] },
  "3d-glasses": { rows: ["", "", "", "  WWcr"] },
  headphones: { rows: [" SFFFS", "F", "FF", "Ff", "SF"] },
  snorkel: { x: -1, y: -3, rows: ["f", "F", "F", "F", "F", "F   FLF", "F", "F", "FFFFFF"] },
  "clown-nose": { rows: ["", "", "", "", "      NW", "      NN"] },
  eyepatch: { rows: ["", " S", "  S", "   Ff", "    S"] },
};

/** Face wear from lookParts().faceWear over the bare head, in drawBareHead's units. */
function drawFaceWear(rect, wear) {
  const art = wear && FACE_WEAR[wear.shape];
  if (!art) return;
  drawPixelRows(rect, -6 + (art.x ?? 0) * 2, -8 + (art.y ?? 0) * 2, art.rows, {
    F: wear.base,
    f: wear.light,
    S: wear.shade,
    L: "#c4e2dc",
    D: "#1d2023",
    g: "#5d6468",
    o: "#e8a33a",
    r: "#d64a3a",
    c: "#4fc3d0",
    W: "#fff8e7",
    N: "#d63b2c",
  });
}

/** Whether a face wear shape has art (see FACE_WEAR). */
export const hasFaceWearArt = (shape) => Object.hasOwn(FACE_WEAR, shape);

/** Whether a beard shape has art (see BEARDS). */
export const hasBeardArt = (shape) => Object.hasOwn(BEARDS, shape);

/**
 * The rider's bare head, without a helmet or once it has come off, centred
 * where the helmet's centre is and facing right, in the same units as
 * drawHelmetShell. `hair` is the cut from lookParts: its cap (HAIR_CAPS),
 * any extra hair over it (HAIR_EXTRAS) and its beard (BEARDS); `face` sets
 * whether the temple catches a highlight (`lips: true`) or a soft brow shade.
 * A cut with `glimmer` glimmers at `glimmer` seconds (see drawGlimmer), or
 * at a still moment of it when that is null.
 */
export function drawBareHead(rect, colors, hair, face = null, glimmer = null) {
  const { cap = "short", extra = null, beard = null } = hair ?? {};
  const palette = {
    O: RIDER_OUTLINE,
    s: colors.skin,
    l: colors.skinLight,
    d: colors.skinShade,
    B: face?.lips ? colors.skinLight : colors.skinShade,
    e: colors.eye,
    m: colors.mouth,
    H: colors.hair,
    h: colors.hairLight,
    b: colors.hairShade,
    w: colors.seam,
  };
  drawPixelRows(rect, -6, -8, BARE_HEAD, palette);
  const hairCap = HAIR_CAPS[cap];
  if (hairCap) drawPixelRows(rect, hairCap.x, -8, hairCap.rows, palette);
  if (BEARDS[beard]) drawPixelRows(rect, -6, -8, BEARDS[beard], palette);

  drawHairExtra(rect, colors, extra);
  if (hair?.glimmer) drawGlimmer(rect, colors, hairPixels(cap, extra, beard), glimmer ?? GLIMMER_STILL);
}

/** More hair over the head (HAIR_EXTRAS), in drawBareHead's units. */
function drawHairExtra(rect, colors, extra) {
  const more = HAIR_EXTRAS[extra];
  if (!more) return;
  drawPixelRows(rect, more.x * 2, more.y * 2, more.rows, {
    O: RIDER_OUTLINE,
    h: colors.hair,
    L: colors.hairLight,
    d: colors.hairShade,
  });
}

/**
 * The curls of `hair`'s extra that spill out under a helmet (HAIR_SPILLS),
 * drawn before it, glimmering as drawBareHead's do.
 */
function drawHairSpill(rect, colors, hair, glimmer) {
  const spill = HAIR_SPILLS[hair.extra];
  if (!spill) return;
  drawHairExtra(rect, colors, spill);
  if (hair.glimmer) drawGlimmer(rect, colors, hairPixels(null, spill, null), glimmer ?? GLIMMER_STILL);
}

// Hair held in place by a world record's worth of hairspray (a cut's
// `glimmer`): every GLIMMER_SWEEP + GLIMMER_REST seconds a shine sweeps over
// it from the front of the crown to the ends, stepping each hair pixel up a
// tone, with a sparkle on the crown as it leaves, one at the ends after it,
// and one somewhere between sweeps. GLIMMER_STILL is the moment shown where
// nothing moves: the shine on the crown and its sparkle at its brightest.
const GLIMMER_SWEEP = 1.1;
const GLIMMER_REST = 1.9;
const GLIMMER_STILL = 0.62;
const GLIMMER_SPARKLE = 0.55;
const GLIMMER_WHITE = "#fffdf2";

const hairPixelCache = new Map();

/**
 * The hair pixels of a bare head with this cut, as drawBareHead layers it,
 * in art pixels from the head's centre: each with its tone (0 shade, 1 hair,
 * 2 highlight), in rows from the top. Whatever a later layer draws over a
 * pixel (an outline, a face) takes it out of the hair.
 */
function hairPixels(cap, extra, beard) {
  const key = `${cap}|${extra}|${beard}`;
  if (hairPixelCache.has(key)) return hairPixelCache.get(key);
  const grid = new Map();
  const layer = (x, y, rows, tones) =>
    rows.forEach((row, r) => {
      [...row].forEach((char, c) => {
        if (char !== " ") grid.set(`${x + c},${y + r}`, tones[char] ?? null);
      });
    });
  const capTones = { H: 1, h: 2, b: 0 };
  const hairCap = HAIR_CAPS[cap];
  if (hairCap) layer(hairCap.x / 2, -4, hairCap.rows, capTones);
  if (BEARDS[beard]) layer(-3, -4, BEARDS[beard], capTones);
  const more = HAIR_EXTRAS[extra];
  if (more) layer(more.x, more.y, more.rows, { h: 1, L: 2, d: 0 });
  const pixels = [...grid]
    .filter(([, tone]) => tone !== null)
    .map(([at, tone]) => {
      const [x, y] = at.split(",").map(Number);
      return { x, y, tone };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);
  hairPixelCache.set(key, pixels);
  return pixels;
}

/** The glimmer over `pixels` (see hairPixels) at `seconds`, in drawBareHead's units. */
function drawGlimmer(rect, colors, pixels, seconds) {
  const cycle = GLIMMER_SWEEP + GLIMMER_REST;
  const phase = seconds % cycle;
  const dot = (x, y, color) => rect(x * 2, y * 2, 2, 2, color);
  if (phase <= GLIMMER_SWEEP) {
    // A band along x - y/2, so it slants with the mane as it falls back.
    const front = 20 - (phase / GLIMMER_SWEEP) * 34;
    const lifted = [colors.hair, colors.hairLight, mixHex(colors.hairLight, GLIMMER_WHITE, 0.55)];
    for (const pixel of pixels) {
      if (Math.abs(pixel.x - pixel.y / 2 - front) < 1.5) dot(pixel.x, pixel.y, lifted[pixel.tone]);
    }
  }
  const spots = pixels.filter((pixel) => pixel.tone === 2);
  if (!spots.length) return;
  const crown = spots.reduce((best, spot) => (spot.y < best.y || (spot.y === best.y && spot.x > best.x) ? spot : best));
  const ends = spots.reduce((best, spot) => (spot.y > best.y ? spot : best));
  // Between sweeps the sparkle moves on each cycle, by a hash of its number.
  const between = spots[((Math.floor(seconds / cycle) * 5 + 2) * 2654435761 >>> 0) % spots.length];
  const glow = mixHex(colors.hairLight, GLIMMER_WHITE, 0.6);
  for (const [spot, start] of [[crown, 0.35], [ends, 1], [between, 1.9]]) {
    const age = (phase - start) / GLIMMER_SPARKLE;
    if (age < 0 || age >= 1) continue;
    // A dot, a four-point star at its height, and a dot again.
    dot(spot.x, spot.y, glow);
    if (age < 0.25 || age >= 0.75) continue;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) dot(spot.x + dx, spot.y + dy, glow);
    if (age >= 0.4 && age < 0.6) {
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) dot(spot.x + dx, spot.y + dy, glow);
    }
    dot(spot.x, spot.y, GLIMMER_WHITE);
  }
}
