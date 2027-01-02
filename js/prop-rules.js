// @ts-check
import { GRAFFITI_PIECES } from "./graffiti-props.js";
import { HANGING_FLOWERS, PERGOLAS } from "./garden-props.js";
import { POSTS, SCAFFOLDS, TRESTLES } from "./scaffold-props.js";
import { NEON_SIGNS } from "./neon-props.js";
import { MEADOW_PLANTS } from "./meadow-props.js";
import { FARM_ANIMALS } from "./farm-animal-props.js";
import { WATER_PROPS } from "./water-props.js";
import { pixelTextWidth } from "./drawing-tools.js";

// Props that attach to a wall face or cliff edge rather than stand on the ground.
export const WALL_PROPS = new Set(["vines", "roots", "moss", "goblins-gold", "ivy"]);
/** Glazed decoration laid in a wall: on a back wall when its middle is on one, and on the rock otherwise. */
export const WALL_TILES = new Set(["rosette", "glazed-lion"]);
// Graffiti, tally marks and gold veins are on the rock itself rather than stood
// in front of it or behind it, so they are drawn just after the terrain whatever their layer.
export const PAINTED_PROPS = new Set(["graffiti", "tutorial-lean", "tutorial-lean-forward", "tutorial-flip", "tutorial-rotate", "tutorial-light", "tutorial-restart", "tutorial-ledge", "tutorial-gas", "tutorial-brake", "tally-marks", "gold-vein", ...WALL_TILES, ...Object.keys(GRAFFITI_PIECES)]);
/** Painted props that are only ever on the rock itself: a gold vein and wall tiles can be on a back wall, as back-layer props. */
export const isPaintOnly = (type) => PAINTED_PROPS.has(type) && type !== "gold-vein" && !WALL_TILES.has(type);
/** Props that hang in front of the terrain and its waterfalls but behind the rider, whatever their layer, so they never hide the bike. */
export const OVERHANGING_PROPS = new Set([...Object.keys(HANGING_FLOWERS), "rainbow"]);

export const TEXT_PROPS = new Set(["sign", "banner", "pit-board", "stall"]);
// Props that hang from a cave ceiling. Each looks up from its anchor for the
// nearest roof; see propWallFit.
export const CEILING_PROPS = new Set([
  "hanging-roots",
  "stalactites",
  "long-stalactites",
  "glow-worms",
  "light-shaft",
  "drip",
  "falling-dirt",
  "lantern",
  "bats",
  "icicles",
  "spiderweb",
  "cobweb",
  "spider",
  "cocoon",
  "portcullis",
  "hanging-chains",
  "gibbet",
  "strip-light",
]);
// Loose stones take the colour of the ground they lie on, but tip with it and
// turn by hand like any other prop.
export const LOOSE_STONES = new Set(["rock", "boulder"]);
// Props that fit themselves to the rock around them: support beams and dungeon
// bars reach up to the roof, as both kinds of column, a trestle and a post do, a
// scaffold rises to the planks laid across it or the wall behind it, a mine cart's rails
// and bare track run along the floor to the walls, a lift cage hangs from the roof and a
// winding tower's rope runs down the shaft under it, stalagmites and rubble take the colours of
// the floor they are on, a mine lamp, a lantern on a hook, a wall lamp and a wall torch find their
// height on the wall, as a neon sign does, hanging flowers follow the edge they hang over, a
// clothesline's and a pergola's posts and low plants the ground, and a wall line finds the walls
// either side of it.
export const ROCK_FITTED_PROPS = new Set([...CEILING_PROPS, "beams", ...TRESTLES, ...Object.keys(POSTS), ...Object.keys(PERGOLAS), ...Object.keys(SCAFFOLDS), "dungeon-bars", "minecart", "mine-track", "lift-cage", "winding-tower", "lantern-hook", "stalagmites", "rock-column", "column", "rubble", "floating-clods", ...LOOSE_STONES, "mine-lamp", "wall-torch", "wall-lamp", "clothesline", "clothesline-wall", ...Object.keys(NEON_SIGNS), ...MEADOW_PLANTS, ...Object.keys(HANGING_FLOWERS)]);
// Props that fit themselves to the world or move through it keep their own
// angle: ceiling, rock-fitted and water props, and the animals and effects
// that wander, fly or shimmer, and the ski lift, whose chair hangs plumb, the
// fishing rod and the loft hoist, whose lines do, and moss and goblin's gold, which lie along whatever surface they find. Other wall props and
// graffiti turn about their anchor, and a light shaft about the crack it falls through.
const UNROTATABLE_PROPS = new Set(["squirrel", "corgi", "rabbit", "cat", "deer", "goat", "crab", "beach-ball", "tumbleweed", "vulture", "bird", "gull", "pigeon", "crow", "heron", "peacock", "flock", "geese", ...FARM_ANIMALS, "lizard", "fishing-rod", "heat-haze", "butterflies", "fireflies", "rainbow", "ski-lift", "smoke", "steam-vent", "wheel-eye", "floating-clods", "moss", "goblins-gold", "water-wheel", "water-screw", "loft-hoist"]);
export const canRotate = (type) =>
  (!ROCK_FITTED_PROPS.has(type) || LOOSE_STONES.has(type) || type === "light-shaft") &&
  !WATER_PROPS.has(type) &&
  !UNROTATABLE_PROPS.has(type);
/** A prop's hand-set rotation in radians, clockwise; 0 where it can't turn. */
export function propRotation(prop) {
  const degrees = Number(prop?.rotation);
  return degrees && Number.isFinite(degrees) && canRotate(prop.type)
    ? (degrees * Math.PI) / 180
    : 0;
}

// Sign boards wrap their text onto up to SIGN_MAX_LINES lines and grow taller.
export const SIGN_LINE_CHARACTERS = 10;
export const SIGN_MAX_LINES = 4;

/** A sign's text wrapped at word boundaries; overlong words are split. */
export function signLines(text) {
  const words = String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const lines = [];
  let line = "";
  for (let word of words) {
    while (word.length > SIGN_LINE_CHARACTERS) {
      if (line) {
        lines.push(line);
        line = "";
      }
      lines.push(word.slice(0, SIGN_LINE_CHARACTERS));
      word = word.slice(SIGN_LINE_CHARACTERS);
    }
    if (!word) continue;
    if (!line) line = word;
    else if (line.length + 1 + word.length <= SIGN_LINE_CHARACTERS)
      line += " " + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, SIGN_MAX_LINES);
}

/**
 * A sign board's size: `inner` is the cream face's width, `height` the whole
 * framed board's height. Widths keep the board and text on the pixel grid.
 */
export function signBoard(text) {
  const lines = signLines(text);
  const widest = Math.max(0, ...lines.map((line) => pixelTextWidth(line)));
  return {
    lines,
    inner: Math.max(22, widest + 8),
    height: Math.max(1, lines.length) * 12 + 10,
  };
}

// A sign reading "GO" (or a "start" prop) is drawn as the start pennant.
export const isStartSign = (type, text) =>
  type === "start" ||
  (type === "sign" &&
    String(text || "")
      .trim()
      .toUpperCase() === "GO");
