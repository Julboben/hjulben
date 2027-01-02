import { mixHex, parseColor } from "./drawing-tools.js";
import { normalizeHour, dayBlend, isNight } from "./time-of-day.js";
import { WEATHER_DEFAULTS } from "./weather.js";

// How far the camera can climb while the sun still sinks a little in the sky;
// above that it holds its place so it stays in view on tall trails.
export const SUN_CLIMB_LIMIT = 600;
// The backdrop's hills rise as the camera goes down, and below them is only
// their flat colour, so past this camera height they stop: a trail that runs
// far below the usual ground would otherwise lose its sky and hills.
export const BACKDROP_SINK_LIMIT = 300;
// How fast, in world units a second, the clouds drift across the sky in a
// gale; a lighter wind moves them in proportion, and still air not at all.
export const CLOUD_DRIFT = 24;

// The colour set every look of the day starts from and overrides.
const BASE_TIME = {
  sky: "#eae9d9",
  skyTop: "#eae9d9",
  sun: "#f2c082",
  crater: null,
  far: "#b7c8b1",
  near: "#8ea997",
  tree: "#78977b",
  trunk: "#708b78",
  cloud: "#f8f7e9",
  stormCloud: "#bdc8c3",
  tint: null,
  glow: false,
  sunDrop: 0,
  sunScale: 1,
  light: 1,
  // How much the moon has taken over from the sun, and how bright the stars
  // are, 0…1.
  moon: 0,
  stars: 0,
  // How backdrop themes are shaded for this time of day.
  shade: null,
  shadeAmount: 0,
};

// The day's looks, the keyframes of time-of-day.js. The sun always stays on
// the right, where every prop is lit from. Only its height, size and colour
// change, which also lengthens shadows low in the sky; at night the moon
// takes its place.
const TIME_PRESETS = {
  // Just before sunrise: a pink horizon under a fading blue, the sun low and
  // the last stars going out. Lights are still on.
  dawn: {
    ...BASE_TIME,
    skyTop: "#8a95b6",
    sky: "#efc3ae",
    sun: "#f5b07e",
    far: "#a6a3b3",
    near: "#8a8d9b",
    tree: "#7e8291",
    trunk: "#777b8b",
    cloud: "#f1c6b8",
    stormCloud: "#b2b0ba",
    tint: "#f0dde0",
    glow: true,
    sunDrop: 110,
    sunScale: 1.2,
    light: 0.62,
    stars: 0.2,
    shade: "#8c7690",
    shadeAmount: 0.26,
  },
  morning: {
    ...BASE_TIME,
    skyTop: "#cfdde0",
    sky: "#f3e2cf",
    sun: "#f7d9a0",
    far: "#bcc6b8",
    near: "#98ab9c",
    tree: "#83998a",
    trunk: "#7a9082",
    cloud: "#fbefe2",
    stormCloud: "#c9ccc4",
    tint: "#fff3e6",
    sunDrop: 55,
    light: 0.85,
    shade: "#f0c8a0",
    shadeAmount: 0.12,
  },
  noon: { ...BASE_TIME, skyTop: "#dde5e0" },
  evening: {
    ...BASE_TIME,
    skyTop: "#9fa3c0",
    sky: "#f0b98e",
    sun: "#ee8a52",
    far: "#b49a95",
    near: "#8f8488",
    tree: "#7e7580",
    trunk: "#766d78",
    cloud: "#f3cdb0",
    stormCloud: "#b3a9ae",
    tint: "#f4d2bc",
    glow: true,
    sunDrop: 70,
    sunScale: 1.25,
    light: 0.75,
    shade: "#806a7c",
    shadeAmount: 0.42,
  },
  // After sunset: the blue hour, the sun's last glow on the horizon and the
  // first stars out.
  dusk: {
    ...BASE_TIME,
    skyTop: "#2f3a5e",
    sky: "#9a7690",
    sun: "#e2754c",
    far: "#615d76",
    near: "#4f4f66",
    tree: "#46455d",
    trunk: "#403f56",
    cloud: "#86708a",
    stormCloud: "#5d5b74",
    tint: "#bcaccc",
    glow: true,
    sunDrop: 135,
    sunScale: 1.3,
    light: 0.45,
    stars: 0.45,
    shade: "#3d3654",
    shadeAmount: 0.58,
  },
  night: {
    ...BASE_TIME,
    skyTop: "#141d33",
    sky: "#2b3a5c",
    sun: "#e6e8d6",
    crater: "#c3c7b6",
    far: "#34425f",
    near: "#2a3650",
    tree: "#253049",
    trunk: "#222c43",
    cloud: "#46557a",
    stormCloud: "#39456a",
    tint: "#98a6d4",
    glow: true,
    light: 0.25,
    moon: 1,
    stars: 1,
    shade: "#1e2942",
    shadeAmount: 0.7,
  },
};

// A look between two others, `t` of the way from `a` to `b`: colours and
// numbers blend, and the lights are on if they are on in the nearer one. A
// colour only one of them has (the moon's craters, a shade) is kept, and no
// tint blends as white, which leaves the scene as it is.
function blendTimes(a, b, t) {
  const color = (x, y) => (x && y ? mixHex(x, y, t) : x || y);
  const tint = a.tint || b.tint ? mixHex(a.tint || "#ffffff", b.tint || "#ffffff", t) : null;
  const number = (key) => a[key] + (b[key] - a[key]) * t;
  return {
    ...a,
    sky: color(a.sky, b.sky),
    skyTop: color(a.skyTop, b.skyTop),
    sun: color(a.sun, b.sun),
    crater: color(a.crater, b.crater),
    far: color(a.far, b.far),
    near: color(a.near, b.near),
    tree: color(a.tree, b.tree),
    trunk: color(a.trunk, b.trunk),
    cloud: color(a.cloud, b.cloud),
    stormCloud: color(a.stormCloud, b.stormCloud),
    tint,
    glow: t < 0.5 ? a.glow : b.glow,
    sunDrop: number("sunDrop"),
    sunScale: number("sunScale"),
    light: number("light"),
    moon: number("moon"),
    stars: number("stars"),
    shade: color(a.shade, b.shade),
    shadeAmount: number("shadeAmount"),
  };
}

// Each hour's look, blended once.
const hourPalettes = new Map();

/**
 * The look of the sky, the hills and the light at an hour of the day (see
 * time-of-day.js): exactly a keyframe's look on its hour, a blend of the two
 * either side of it in between.
 */
export function hourPalette(hour) {
  const h = normalizeHour(hour);
  let palette = hourPalettes.get(h);
  if (!palette) {
    const { from, to, t } = dayBlend(h);
    palette = t ? blendTimes(TIME_PRESETS[from], TIME_PRESETS[to], t) : TIME_PRESETS[from];
    hourPalettes.set(h, palette);
  }
  return palette;
}

/** The sky, hill and light colours a trail is drawn with, for its hour. */
export function timeOfDayPalette(trail = {}) {
  return hourPalette(trail.timeOfDay);
}

/** Whether a trail's sky is bright enough overhead to wash pale lights out, as it is until dusk. */
export function hasBrightSky(trail = {}) {
  const [red, green, blue] = parseColor(timeOfDayPalette(trail).skyTop);
  return red * 0.3 + green * 0.59 + blue * 0.11 > 140;
}

/** A trail's fog, 0…1. */
export function fogAmount(weather = {}) {
  return Math.max(0, Math.min(1, Number(weather.fog) || 0));
}

/** The colour of a trail's fog: between its horizon and its clouds. */
export function fogColor(trail = {}) {
  const time = timeOfDayPalette(trail);
  return mixHex(time.sky, time.cloud, 0.65);
}

export const BACKDROPS = ["hills", "mountains", "forest", "desert", "city", "town", "coast", "volcano", "babylon"];

// Daylight colours of each theme; the time of day shades them. Hills use the
// time of day's own hill colours, so they look exactly as before.
const BACKDROP_COLORS = {
  mountains: { far: "#a3b1b8", accent: "#eef1ea", near: "#8ea596", tree: "#6c8775" },
  forest: { far: "#9db2a1", near: "#71907a", tree: "#5a7a63" },
  desert: { far: "#d0ad88", accent: "#bf9873", near: "#dcc59f", tree: "#8c9c6b" },
  city: { far: "#9eaab0", near: "#7d8c90", tree: "#6f7d82", window: "#b9c7ca" },
  town: { far: "#9eaab0", near: "#7d8c90", tree: "#6f7d82", window: "#b9c7ca" },
  volcano: { far: "#7d7480", near: "#574f59", tree: "#3b343d", lava: "#ff9a4a", plume: "#8f858e" },
  babylon: { far: "#c9b184", accent: "#9fc4c0", island: "#b3925f", near: "#7f9a5c", sand: "#d8c08e", tree: "#5f7d4a", tile: "#5d86ad" },
  coast: { far: "#5f9fae", accent: "#a6d3d2", island: "#6a9a72", near: "#6f9668", sand: "#e3d2a6", tree: "#557d5a" },
};

export function backdropColors(trail, time) {
  const theme = BACKDROP_COLORS[trail.backdrop];
  if (!theme)
    return {
      far: time.far,
      near: time.near,
      tree: time.tree,
      trunk: time.trunk,
      accent: null,
    };
  // Shade for the time of day, then fade toward the sky with distance.
  const grade = (color, haze) =>
    mixHex(
      time.shade ? mixHex(color, time.shade, time.shadeAmount) : color,
      time.sky,
      haze,
    );
  return {
    far: grade(theme.far, 0.3),
    // Faces turned away from the sun (mountains).
    farShade: grade(mixHex(theme.island ?? theme.far, "#4f5d66", 0.22), 0.3),
    accent: theme.accent ? grade(theme.accent, 0.3) : null,
    island: theme.island ? grade(theme.island, 0.3) : null,
    tile: theme.tile ? grade(theme.tile, 0.2) : null,
    sand: theme.sand ? grade(theme.sand, 0.1) : null,
    accentShade: theme.accent ? grade(mixHex(theme.accent, "#9aa8b4", 0.35), 0.3) : null,
    near: grade(theme.near, 0.1),
    tree: grade(theme.tree, 0.1),
    trunk: null,
    lava: theme.lava ? mixHex(theme.lava, time.sky, time.glow ? 0.08 : 0.35) : null,
    plume: theme.plume ? grade(theme.plume, 0.25) : null,
    // City windows: glass by day, and lit at evening and night.
    window: theme.window ? grade(theme.window, 0.1) : null,
    lit: theme.window && time.glow ? "#ffeaa8" : null,
    night: theme.window && isNight(trail.timeOfDay),
  };
}

// Strong sun: above this strength (see sunLight) the sun glares and casts
// rays, growing to full at SUN_GLARE + SUN_GLARE_RANGE.
const SUN_GLARE = 0.6,
  SUN_GLARE_RANGE = 0.3;
// How far toward white a sun at full glare is drawn.
export const SUN_LIGHTEN = 0.25;
// Sunbeams show best with a low sun and in light haze. A sun this far down
// (see sunDrop) is fully low; a low sun's rays are this much stronger than its
// glare, this much longer and this far toward RAY_WARM. Light haze, up to
// HAZE_BEST fog, makes them up to this much stronger and longer, and they
// fade out again by HAZE_GONE.
export const LOW_SUN_DROP = 70,
  LOW_RAYS = 0.6,
  LOW_RAY_LENGTH = 0.3,
  LOW_RAY_WARMTH = 0.25,
  HAZE_BEST = 0.25,
  HAZE_GONE = 0.8,
  HAZE_RAYS = 0.4,
  HAZE_RAY_LENGTH = 0.15;
// How far across sunlight falls per unit down, from the sun up to the right:
// steep at noon, and flatter by LOW_SLANT more with a low sun.
const NOON_SLANT = 0.5,
  LOW_SLANT = 0.8;
export const RAY_WARM = "#ff9a52";

// A sun's glare before fog dims it, 0 and up, how much fog there is and how
// low the sun is, 0…1; null when the moon is up.
function sunShine(trail) {
  const { weather = {} } = trail;
  const { moon, sunDrop } = timeOfDayPalette(trail);
  if (moon >= 0.5) return null;
  const { strength } = sunLight({ width: 0, weather, timeOfDay: trail.timeOfDay });
  const storm = Math.max(
    Number(weather.rain) || 0,
    Number(weather.snow) || 0,
    Number(weather.lightning) || 0,
  );
  return {
    glare: Math.max(0, ((strength - SUN_GLARE) / SUN_GLARE_RANGE) * (1 - Math.min(1, storm)) * (1 - moon)),
    fog: fogAmount(weather),
    low: Math.max(0, Math.min(1, sunDrop / LOW_SUN_DROP)),
  };
}

/**
 * How strongly the sun glares on a trail, 0…1: only a bright, mostly clear
 * daytime sun does, and rain, storms, fog or the moon put it out.
 */
export function glareStrength(trail) {
  const shine = sunShine(trail);
  return shine ? Math.min(1, shine.glare * (1 - shine.fog)) : 0;
}

/**
 * How a trail's sunbeams show, apart from the glow round the sun: their
 * `strength` (0 and up; 1 is a clear noon's), how much `longer` they reach,
 * how far their colour turns toward RAY_WARM (`warmth`) and how far across
 * the light falls per unit down (`slant`). A low sun keeps its rays longer
 * and warmer as its glare fades, and falls flatter; light haze shows them
 * best, where thick fog hides them.
 */
export function sunRays(trail) {
  const shine = sunShine(trail);
  if (!shine) return { strength: 0, longer: 1, warmth: 0, slant: NOON_SLANT };
  const { glare, fog, low } = shine;
  // How hazy, 0…1: rising to the best haze, then thinning out as fog thickens.
  const haze = fog <= HAZE_BEST ? fog / HAZE_BEST : Math.max(0, 1 - (fog - HAZE_BEST) / (HAZE_GONE - HAZE_BEST));
  const hazy = fog <= HAZE_BEST ? 1 + HAZE_RAYS * haze : (1 + HAZE_RAYS) * haze;
  return {
    strength: Math.min(1, Math.min(1, glare) * (1 + LOW_RAYS * low)) * hazy,
    longer: 1 + LOW_RAY_LENGTH * low + HAZE_RAY_LENGTH * haze,
    warmth: LOW_RAY_WARMTH * low,
    slant: NOON_SLANT + LOW_SLANT * low,
  };
}

/**
 * Where the sun stands in a view `width` across at the camera, how big it is and
 * how strongly it shines, by the weather and the hour.
 * @param {{ width?: number, cameraX?: number, cameraY?: number, weather?: Partial<import('./weather.js').Weather>, timeOfDay?: number }} [view]
 */
export function sunLight({
  width = 0,
  cameraX = 0,
  cameraY = 0,
  weather = {},
  timeOfDay,
} = {}) {
  const time = hourPalette(timeOfDay);
  const sunshine = Math.max(0, Math.min(1, weather.sun ?? WEATHER_DEFAULTS.sun));
  return {
    x: width * 0.77 - cameraX * 0.015,
    y: 85 + time.sunDrop - Math.max(cameraY, -SUN_CLIMB_LIMIT) * 0.08,
    sunshine,
    // Clouds only dim the sun when one passes in front of it (`clouded`).
    strength: sunshine * time.light,
    // The sun's disc grows with its shine, and low in the sky.
    radius: (28 + sunshine * 8) * time.sunScale,
    // How much of it a passing cloud hides, 0…1: known only once the sky is
    // drawn (see drawBackground).
    clouded: 0,
  };
}

export function sunShadowOffset({
  bikeX,
  bikeY,
  sunX,
  sunY,
  height = 0,
  strength = 1,
}) {
  const slant = (sunX - bikeX) / Math.max(Math.abs(sunY - bikeY), 48);
  const reach = 10 + Math.max(0, height) * 0.05;
  const offset = -slant * strength * reach;
  if (!offset) return 0;
  return Math.max(-14, Math.min(14, offset));
}
