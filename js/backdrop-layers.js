// @ts-check
import { mixHex } from './drawing-tools.js';
// A fixed 0…1 value per integer, so silhouettes never move between strips.
const backdropNoise = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const hillShape = (base, amp, frequency) => (x) =>
  base + Math.sin(x * frequency + 1.7) * amp + Math.sin(x * frequency * 2.1) * 10;
const groundAt = (shape, x) => Math.round(shape(x) / 4) * 4;

// Calls `place(x, n0, n1)` roughly every `spacing` units across a strip.
function scatter(left, right, spacing, jitter, place) {
  for (
    let i = Math.floor((left - 60) / spacing);
    i <= Math.ceil((right + 60) / spacing);
    i++
  ) {
    const x = Math.round((i * spacing + (backdropNoise(i) - 0.5) * jitter) / 4) * 4;
    place(x, backdropNoise(i + 17), backdropNoise(i + 41));
  }
}

// A pine silhouette on the 4-unit grid, centred on the column x…x+4, with a
// saw-toothed edge of three tiers.
function backdropPine(tools, x, groundY, height, color) {
  const rows = Math.max(3, Math.round(height / 4));
  const tierRows = Math.max(2, Math.round(rows / 3));
  const top = groundY - rows * 4;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const saw = (r % tierRows) / tierRows;
    const k = Math.round(t * height * 0.055 + saw * 1.2);
    tools.pixelRect(x - 4 * k, top + r * 4, 8 * k + 4, 4, color, 4);
  }
  tools.pixelRect(x, groundY - 4, 4, 8, color, 4);
}

// A saguaro silhouette with one low arm on the left and a higher one on the right.
function backdropCactus(tools, x, groundY, height, color) {
  const h = Math.round(height / 4) * 4;
  const q = (f) => Math.max(4, Math.round((h * f) / 4) * 4);
  tools.pixelRect(x - 4, groundY - h, 12, h + 4, color, 4);
  const leftArm = groundY - q(0.45);
  tools.pixelRect(x - 12, leftArm, 8, 4, color, 4);
  tools.pixelRect(x - 12, leftArm - q(0.3), 4, q(0.3), color, 4);
  const rightArm = groundY - q(0.62);
  tools.pixelRect(x + 8, rightArm, 8, 4, color, 4);
  tools.pixelRect(x + 12, rightArm - q(0.25), 4, q(0.25), color, 4);
}

// A palm silhouette on the 4-unit grid: a trunk bowing out towards `lean`
// (±1) and a crown of fronds arching out and drooping to both sides.
function backdropPalm(tools, x, groundY, height, lean, color) {
  const q = (v) => Math.round(v / 4) * 4;
  const h = Math.max(12, q(height));
  let top = 0;
  for (let y = 0; y < h; y += 4) {
    const t = y / h;
    top = q(lean * h * 0.25 * t * t);
    tools.pixelRect(x + top, groundY - y - 4, 4, 4, color, 4);
  }
  const cx = x + top,
    cy = groundY - h - 4;
  const reach = Math.max(12, q(h * 0.5));
  for (const side of [-1, 1])
    for (const [rise, fall, length] of [[0.35, 0.55, 1], [0.1, 0.8, 0.75], [0.5, 0.2, 0.45]])
      for (let dx = 4; dx <= reach * length; dx += 4) {
        const u = dx / reach;
        tools.pixelRect(cx + side * dx, q(cy - Math.sin(u * Math.PI * 0.7) * reach * rise + u * u * reach * fall), 4, 4, color, 4);
      }
  tools.pixelRect(cx - 4, cy - 4, 12, 8, color, 4);
}

// A volcano in eruption with smaller cones about it, repeated every so often
// along the horizon, behind a field of old lava that still glows in its
// cracks. Heights are in the strips' own space, as everything here is.
const VOLCANO = { spacing: 1700, horizon: 372, plume: 26, fountain: 52, sparks: 34 };
// How white-hot lava looks against its own glow.
const WHITE_HOT = "#fff0b0";
// The lava down its face: where each run leaves the crater, how it veers off,
// how far down it gets and how wide it starts.
const LAVA_RUNS = [
  { from: -16, veer: -0.3, length: 0.52, wide: 4 },
  { from: 6, veer: 0.1, length: 0.8, wide: 8 },
  { from: 22, veer: 0.5, length: 0.62, wide: 4 },
];

function volcanoLayers(c, key) {
  const { spacing, horizon } = VOLCANO;
  const snap4 = (n) => Math.round(n / 4) * 4;
  const conesAt = (k) => [
    { x: k * spacing + 720, height: 226, half: 430, rim: 34 },
    { x: k * spacing + 1420, height: 108, half: 250, rim: 22 },
    { x: k * spacing + 90, height: 74, half: 210, rim: 16 },
  ];
  const coneLift = (cone, x) => {
    const away = Math.abs(x - cone.x);
    if (away >= cone.half) return 0;
    if (away < cone.rim) return cone.height - 6 + (backdropNoise(Math.floor(x / 8)) - 0.5) * 8;
    return cone.height * (1 - (away - cone.rim) / (cone.half - cone.rim)) ** 1.55 + Math.sin(x * 0.11) * 2;
  };
  // The tallest thing at `x`: a cone, or the plain between them.
  const skyline = (x) => {
    const k = Math.floor(x / spacing);
    let lift = 10 + Math.sin(x * 0.013) * 7, cone = null;
    for (let i = k - 1; i <= k + 1; i++)
      for (const one of conesAt(i)) {
        const own = coneLift(one, x);
        if (own > lift) [lift, cone] = [own, one];
      }
    return { lift, cone };
  };
  const field = (x) => {
    const block = Math.floor(x / 44), peak = 1 - Math.abs((x - block * 44) / 22 - 1), size = backdropNoise(block);
    const jag = peak * (size > 0.6 ? 14 + backdropNoise(block + 9) * 24 : 3 + size * 9) + backdropNoise(Math.floor(x / 8)) * 5;
    return 318 + Math.sin(x * 0.009 + 1) * 20 + Math.sin(x * 0.027) * 8 - jag;
  };
  const hot = (t) => mixHex(c.lava, WHITE_HOT, t);

  // The plume leans downwind as it climbs, lit from below by the crater.
  const drawPlume = (tools, cone, summit, k) => {
    for (let i = VOLCANO.plume; i >= 0; i--) {
      const t = i / VOLCANO.plume, n = backdropNoise(i + k * 31);
      const x = cone.x - 8 - t ** 1.5 * 330 + (n - 0.5) * 44 * (0.3 + t);
      const y = summit + 4 - t * 250 + (backdropNoise(i + 60) - 0.5) * 18;
      const radius = snap4(15 + t * 58 + n * 12), warm = Math.max(0, 1 - t * 2.6);
      tools.drawPixelDisc(snap4(x), snap4(y), radius, mixHex(mixHex(c.plume, c.far, 0.35), c.lava, warm * 0.5), 4);
      tools.drawPixelDisc(snap4(x + radius * 0.22), snap4(y - radius * 0.2), snap4(radius * 0.7), mixHex(c.plume, c.lava, warm * 0.35), 4);
    }
  };
  const drawFountain = (tools, cone, summit) => {
    for (let y = 0; y < VOLCANO.fountain; y += 4) {
      const wide = snap4(20 * (1 - y / VOLCANO.fountain) ** 0.7 + 4);
      tools.pixelRect(snap4(cone.x - wide / 2 + Math.sin(y) * 2), snap4(summit - y), wide, 4, hot(0.55 * (1 - y / VOLCANO.fountain)), 4);
    }
    for (let i = 0; i < VOLCANO.sparks; i++) {
      const aside = ((i % 7) - 3) / 3, t = (i * 0.618) % 1;
      tools.pixelRect(snap4(cone.x + aside * 54 * t), snap4(summit - (78 - Math.abs(aside) * 22) * 4 * t * (1 - t * 0.86) * 0.62), 4, 4, hot(0.6 * (1 - t)), 4);
    }
  };
  const drawRun = (tools, cone, summit, { from, veer, length, wide }) => {
    const reach = cone.height * length;
    for (let y = 0, x = cone.x + from; y < reach; y += 4) {
      x += veer * (0.6 + y / cone.height) * 3 + (backdropNoise(Math.floor(y / 12) + from) - 0.5) * 5;
      const t = y / reach;
      tools.pixelRect(snap4(x), summit + 4 + y, t > 0.6 ? 4 : wide, 4, mixHex(hot(0.4 * (1 - t)), c.far, t * 0.45), 4);
    }
  };

  return [
    {
      // The plume stands far over the hills any other theme has.
      key: key(0), color: c.far, parallax: 0.1, step: 4, top: -160,
      shape: (x) => horizon - skyline(x).lift,
      column(context, x, y, step) {
        const { cone } = skyline(x);
        if (!cone) return;
        // Gullies run down a cone, and the side away from the sun is in shade.
        const shaded = x < cone.x - 6, gully = backdropNoise(Math.floor((x - cone.x) / 12) + 400) > 0.66;
        if (!shaded && !gully) return;
        context.fillStyle = c.farShade;
        context.fillRect(x, shaded ? y : y + 24, step, 500);
      },
      decorate(tools, left, right) {
        for (let k = Math.floor(left / spacing) - 1; k <= Math.ceil(right / spacing); k++) {
          const cone = conesAt(k)[0], summit = horizon - cone.height;
          drawPlume(tools, cone, summit, k);
          drawFountain(tools, cone, summit);
          // The summit again, over the foot of both, with the crater's lip alight.
          for (let x = snap4(cone.x - 64); x < cone.x + 64; x += 4) {
            const y = snap4(horizon - skyline(x).lift);
            tools.pixelRect(x, y, 4, 60, x < cone.x - 6 ? c.farShade : c.far, 4);
            if (Math.abs(x - cone.x) < cone.rim - 2) tools.pixelRect(x, y, 4, 4, hot(0.35), 4);
          }
          for (const run of LAVA_RUNS) drawRun(tools, cone, summit, run);
        }
      },
    },
    {
      key: key(1), color: c.near, parallax: 0.27, step: 4, shape: field,
      decorate(tools, left, right) {
        scatter(left, right, 120, 70, (x, n0, n1) => {
          if (n0 >= 0.45) backdropBareTree(tools, x, groundAt(field, x) + 8, 4 * Math.round((24 + n1 * 24) / 4), c.tree);
        });
        scatter(left, right, 64, 50, (x, n0, n1) => {
          if (n0 <= 0.3) return;
          const y = groundAt(field, x) + 28 + Math.round(n1 * 12) * 4;
          for (let i = 0; i < 4 + n1 * 11; i++)
            tools.pixelRect(x + i * 4, y + Math.round(Math.sin(i * 0.45 + n0 * 9) * 1.2) * 4, 4, 4, mixHex(c.lava, c.near, Math.min(1, 0.25 + i * 0.08)), 4);
        });
      },
    },
  ];
}

// A dead tree with a bare bough to each side in turn.
function backdropBareTree(tools, x, groundY, height, color) {
  tools.pixelRect(x, groundY - height, 4, height, color, 4);
  for (let bough = 1; bough < 4; bough++) {
    const side = bough % 2 ? 1 : -1, y = groundY - 4 * Math.round((height * (0.35 + bough * 0.16)) / 4);
    tools.pixelRect(x + side * 4, y, 4, 4, color, 4);
    tools.pixelRect(x + side * 8, y - 4, 4, 4, color, 4);
    if (bough < 3) tools.pixelRect(x + side * 12, y - 8, 4, 4, color, 4);
  }
}

// An old city on a river plain: its stepped tower and its blue gate over the
// walls and flat roofs, repeated every so often along the far bank, and date
// palms and barley fields on this side. Heights are in the strips' own space.
const BABYLON = { spacing: 1560, plain: 244, tower: 620, gate: 1180, river: 36 };
// The tower's steps from the ground up, each half as wide as its first number
// and as tall as its second.
const TOWER_STEPS = [[176, 32], [148, 20], [124, 20], [100, 16], [76, 16], [56, 12]];
const SUNLIT = "#fff3d0";

function babylonLayers(c, key) {
  const { spacing, plain, river } = BABYLON;
  const snap4 = (n) => Math.round(n / 4) * 4;
  // Flat roofs of every height, in blocks.
  const roofs = (x) => snap4(8 + backdropNoise(Math.floor(x / 36)) * 18);
  const fields = (x) => 300 + Math.sin(x * 0.007 + 0.6) * 8 + Math.sin(x * 0.021) * 3;
  const drawTower = (tools, x) => {
    let y = plain;
    TOWER_STEPS.forEach(([half, height], i) => {
      y -= height;
      const body = mixHex(c.island, c.far, i % 2 ? 0.45 : 0.1);
      tools.pixelRect(x - half, y, half * 2, height, body, 4);
      // The side away from the sun, the sunlit edge, and the green along each terrace.
      tools.pixelRect(x - half, y, snap4(half * 0.5), height, mixHex(body, c.farShade, 0.5), 4);
      tools.pixelRect(x - half, y, half * 2, 4, mixHex(body, SUNLIT, 0.3), 4);
      for (let at = 8; at < half * 2 - 8; at += 20) tools.pixelRect(x - half + at, y - 4, 8, 4, mixHex(c.tree, c.far, 0.25), 4);
    });
    // One long stair up the front, to the blue shrine.
    for (let down = 0; y + down < plain; down += 4) {
      const half = 8 + snap4((down / 4) * 0.25);
      tools.pixelRect(x - half, y + down, half * 2, 4, mixHex(c.far, SUNLIT, down % 8 ? 0.35 : 0.12), 4);
    }
    tools.pixelRect(x - 32, y - 24, 64, 24, c.tile, 4);
    tools.pixelRect(x - 32, y - 24, 20, 24, mixHex(c.tile, c.farShade, 0.4), 4);
    tools.pixelRect(x - 36, y - 28, 72, 4, mixHex(c.sand, SUNLIT, 0.4), 4);
    tools.pixelRect(x - 8, y - 16, 16, 16, mixHex(c.tile, "#263b36", 0.35), 4);
  };
  const drawGate = (tools, x) => {
    for (const side of [-1, 1]) {
      const left = x + side * 32 - 16;
      tools.pixelRect(left, plain - 60, 32, 60, c.tile, 4);
      tools.pixelRect(left, plain - 60, 8, 60, mixHex(c.tile, c.farShade, 0.4), 4);
      tools.pixelRect(left, plain - 48, 32, 4, mixHex(c.sand, SUNLIT, 0.2), 4);
      for (let tooth = 0; tooth < 32; tooth += 12) tools.pixelRect(left + tooth, plain - 64, 8, 4, c.tile, 4);
    }
    tools.pixelRect(x - 16, plain - 44, 32, 44, mixHex(c.tile, c.farShade, 0.25), 4);
    tools.pixelRect(x - 8, plain - 28, 16, 28, mixHex(c.tile, "#263b36", 0.45), 4);
    tools.pixelRect(x - 4, plain - 32, 8, 4, mixHex(c.tile, "#263b36", 0.45), 4);
  };
  const repeated = (left, right, offset, draw) => {
    for (let k = Math.floor((left - offset) / spacing) - 1; k <= Math.ceil((right - offset) / spacing); k++) draw(k * spacing + offset);
  };
  return [
    {
      key: key(0), color: mixHex(c.far, c.sand, 0.35), parallax: 0.1, step: 4, top: 40,
      shape: (x) => plain - roofs(x),
      column(context, x, y, step) {
        // The roofs, the city wall in front of them, and the river.
        context.fillStyle = backdropNoise(Math.floor(x / 36) + 70) > 0.55 ? mixHex(c.far, c.farShade, 0.3) : c.far;
        context.fillRect(x, y, step, plain - y);
        context.fillStyle = mixHex(c.far, c.island, 0.5);
        context.fillRect(x, plain - 4 - (Math.floor(x / 8) % 2 ? 4 : 0), step, 16);
        context.fillStyle = c.farShade;
        context.fillRect(x, plain + 8, step, 4);
        context.fillStyle = c.accent;
        context.fillRect(x, plain + 12, step, river);
        // This bank, green by the water and dry above it, with old canals across it.
        context.fillStyle = mixHex(c.near, c.far, 0.45);
        context.fillRect(x, plain + 12 + river, step, 8 + (backdropNoise(Math.floor(x / 20) + 130) > 0.5 ? 4 : 0));
        context.fillStyle = mixHex(c.far, c.sand, 0.9);
        for (const down of [72, 108, 160, 228]) if (backdropNoise(Math.floor(x / 120) + down) > 0.4) context.fillRect(x, plain + down, step, 4);
      },
      decorate(tools, left, right) {
        repeated(left, right, BABYLON.tower, (x) => drawTower(tools, x));
        repeated(left, right, BABYLON.gate, (x) => drawGate(tools, x));
        // Light on the river, and palms along its far bank.
        scatter(left, right, 64, 40, (x, n0, n1) => tools.pixelRect(x, plain + 16 + snap4(n0 * (river - 12)), 12 + snap4(n1 * 24), 4, mixHex(c.accent, SUNLIT, 0.35), 4));
        scatter(left, right, 118, 100, (x, n0, n1) => {
          if (n0 > 0.35) backdropPalm(tools, x, plain + 12, 16 + n1 * 12, n1 > 0.5 ? 1 : -1, mixHex(c.tree, c.far, 0.35));
        });
      },
    },
    {
      key: key(1), color: c.near, parallax: 0.28, shape: fields,
      column(context, x, y, step) {
        context.fillStyle = c.sand;
        context.fillRect(x, y, step, 4);
        // Furrows, and a ditch that waters them.
        context.fillStyle = mixHex(c.near, c.sand, 0.22);
        for (const down of [20, 44, 76, 116]) context.fillRect(x, y + down, step, 4);
        context.fillStyle = mixHex(c.accent, c.near, 0.3);
        context.fillRect(x, y + 92, step, 4);
      },
      decorate: (tools, left, right) =>
        scatter(left, right, 92, 70, (x, n0, n1) => {
          if (n0 > 0.25) backdropPalm(tools, x, groundAt(fields, x) + 4, 34 + n1 * 34, n0 > 0.6 ? 1 : -1, c.tree);
        }),
    },
  ];
}

/**
 * The two parallax layers of a theme. Each has a ground `shape(x)`, an
 * optional `column` hook for per-column detail (snow, rock bands) and an
 * optional `decorate` for silhouettes. `key` identifies its cached strips.
 */
export function backdropLayers(theme, c) {
  const key = (i) =>
    `${theme}|${i}|${c.far}|${c.farShade}|${c.near}|${c.tree}|${c.trunk}|${c.accent}|${c.window}|${c.lit}|${c.night}|${c.island}|${c.sand}|${c.lava}|${c.tile}`;

  if (theme === "mountains") {
    const base = 300,
      spacing = 210;
    // Separate peaks, each with its own height and width, fixed per index.
    const peakAt = (k) => ({
      c: k * spacing + (backdropNoise(k) - 0.5) * 90,
      h: 90 + backdropNoise(k + 7) * 80,
      w: 110 + backdropNoise(k + 13) * 70,
    });
    // The peak that shapes this x, and how high above the base it lifts it.
    const mountainAt = (x) => {
      const k0 = Math.floor(x / spacing);
      let peak = null,
        lift = 0;
      for (let k = k0 - 2; k <= k0 + 2; k++) {
        const p = peakAt(k);
        const l = p.h * (1 - Math.abs(x - p.c) / p.w);
        if (l > lift) {
          lift = l;
          peak = p;
        }
      }
      return { peak, lift };
    };
    const near = (x) =>
      262 + Math.sin(x * 0.013 + 0.5) * 22 + Math.sin(x * 0.031) * 8;
    return [
      {
        key: key(0),
        color: c.far,
        parallax: 0.12,
        shape: (x) => base - mountainAt(x).lift,
        column(context, x, y, step) {
          const { peak } = mountainAt(x);
          if (!peak) return;
          // The sun is on the right, so faces left of a summit are in shade.
          const shaded = x < peak.c;
          if (shaded) {
            context.fillStyle = c.farShade;
            context.fillRect(x, y, step, 400);
          }
          // Each peak's cap reaches about a quarter of the way down from its summit.
          const summit = base - peak.h;
          const jag =
            (backdropNoise(Math.floor(x / step) * 3 + 1) - 0.5) * 8;
          const snowLine = Math.round((summit + peak.h * 0.28 + jag) / 4) * 4;
          if (y >= snowLine) return;
          context.fillStyle = shaded ? c.accentShade : c.accent;
          context.fillRect(x, y, step, snowLine - y);
        },
      },
      {
        key: key(1),
        color: c.near,
        parallax: 0.27,
        shape: near,
        decorate: (tools, left, right) =>
          scatter(left, right, 46, 20, (x, n0, n1) => {
            if (n0 > 0.25)
              backdropPine(
                tools,
                x,
                groundAt(near, x) + 4,
                20 + n1 * 24,
                c.tree,
              );
          }),
      },
    ];
  }

  if (theme === "city" || theme === "town") {
    const town = theme === "town";
    // At night only a few nearby windows shine as brightly as the streetlights.
    const farLight = c.night ? `${c.lit}88` : c.lit;
    const nearLight = c.night ? `${c.lit}bd` : c.lit;
    const farSlot = 36,
      nearSlot = 52,
      farBase = 292,
      nearBase = 304;
    const q = (value) => Math.round(value / 4) * 4;
    // Mostly mid-height towers, with the odd very tall one. A town's houses
    // are low and much of a height, to their eaves.
    const farHeight = (k) => {
      const n = backdropNoise(k * 3 + 5);
      return town ? q(44 + n * 30) : q(40 + n * n * 140);
    };
    const nearHeight = (k) => {
      const n = backdropNoise(k * 5 + 2);
      return town ? q(26 + n * 26) : q(28 + n * 64);
    };
    // How far a town's roof rises over the eaves of far house k, `away` from
    // its middle: a gable, or now and then a church's spire or a dome.
    const farRoof = (k, away) => {
      const pick = backdropNoise(k * 11 + 3);
      const finial = away < 3 ? 14 : 0;
      if (pick > 0.86 && away < 10) return 34 + Math.max(0, 56 - away * 8) + finial;
      if (pick > 0.8 && pick <= 0.86) return 4 + Math.sqrt(Math.max(0, 256 - away * away)) * 1.5 + finial;
      return Math.max(0, 14 - away);
    };
    const far = (x) => {
      const k = Math.floor(x / farSlot),
        local = x - k * farSlot;
      const h = farHeight(k);
      if (town) return q(farBase - h - farRoof(k, Math.abs(local + 2 - farSlot / 2)));
      // Tall towers step in at the top.
      const setback = h > 110 && (local < 8 || local >= farSlot - 8) ? 12 : 0;
      return farBase - h + setback;
    };
    const near = (x) => {
      const k = Math.floor(x / nearSlot),
        local = x - k * nearSlot;
      // A narrow alley between buildings.
      if (local < 4 || local >= nearSlot - 4) return nearBase;
      const roof = town ? Math.min(14, local - 4, nearSlot - 8 - local) : 0;
      return q(nearBase - nearHeight(k) - roof);
    };
    return [
      {
        key: key(0),
        color: c.far,
        parallax: 0.14,
        step: 4,
        shape: far,
        // After dark, a few windows glow on the distant towers.
        column(context, x, y, step) {
          if (!c.lit) return;
          const k = Math.floor(x / farSlot),
            local = x - k * farSlot;
          if (
            local < 8 ||
            local >= farSlot - 8 ||
            (local - 8) % 8 >= 4
          )
            return;
          context.fillStyle = farLight;
          for (let wy = farBase - farHeight(k) + 12; wy <= farBase - 12; wy += 16)
            if (backdropNoise(k * 97 + local * 13 + wy) > 0.82)
              context.fillRect(x, wy, step, 4);
        },
        decorate(tools, left, right) {
          // Antennas on the tallest towers.
          for (
            let k = Math.floor(left / farSlot) - 1;
            k <= Math.ceil(right / farSlot);
            k++
          ) {
            const h = farHeight(k);
            if (h < 130) continue;
            const x = k * farSlot + farSlot / 2 - 2;
            tools.pixelRect(x, farBase - h - 20, 4, 20, c.far, 4);
          }
        },
      },
      {
        key: key(1),
        color: c.near,
        parallax: 0.3,
        step: 4,
        shape: near,
        column(context, x, y, step) {
          const k = Math.floor(x / nearSlot),
            local = x - k * nearSlot;
          if (
            local < 8 ||
            local >= nearSlot - 8 ||
            (local - 8) % 8 >= 4
          )
            return;
          for (let wy = nearBase - nearHeight(k) + 8; wy <= nearBase - 12; wy += 12) {
            const on =
              c.lit &&
              backdropNoise(
                k * 131 + Math.floor(local / 8) * 17 + wy,
              ) > 0.45;
            context.fillStyle = !on ? c.window : backdropNoise(x * 23 + wy) > 0.85 ? c.lit : nearLight;
            context.fillRect(x, wy, step, 4);
          }
        },
      },
    ];
  }

  if (theme === "volcano") return volcanoLayers(c, key);
  if (theme === "babylon") return babylonLayers(c, key);

  if (theme === "forest") {
    const cone = (x) => {
      const p = 36,
        k = Math.floor(x / p),
        t = (x - k * p) / p;
      return (1 - Math.abs(t * 2 - 1)) * (10 + backdropNoise(k) * 16);
    };
    const near = (x) => 270 + Math.sin(x * 0.011 + 2) * 12;
    return [
      {
        key: key(0),
        color: c.far,
        parallax: 0.15,
        step: 4,
        shape: (x) => 238 + Math.sin(x * 0.007) * 16 - cone(x),
      },
      {
        key: key(1),
        color: c.near,
        parallax: 0.3,
        shape: near,
        decorate: (tools, left, right) =>
          scatter(left, right, 26, 14, (x, n0, n1) => {
            if (n0 > 0.1)
              backdropPine(
                tools,
                x,
                groundAt(near, x) + 4,
                30 + n1 * 34,
                c.tree,
              );
          }),
      },
    ];
  }

  if (theme === "coast") {
    // The open sea out to a level horizon, with an island now and then on it,
    // and the near shore: a beach with palms on a low green bank.
    const horizon = 236,
      islandSpacing = 760;
    // Island k: its summit's place and height, and its width each side. Some
    // gaps stay open sea.
    const islandAt = (k) => ({
      on: backdropNoise(k * 5 + 3) > 0.3,
      c: k * islandSpacing + (backdropNoise(k + 11) - 0.5) * 300,
      h: 22 + backdropNoise(k + 23) * 52,
      w: 120 + backdropNoise(k + 31) * 140,
    });
    // How far the island at x rises above the sea: a volcanic cone with
    // shoulders that slope gently into the water.
    const islandOver = (x) => {
      const k0 = Math.round(x / islandSpacing);
      for (let k = k0 - 1; k <= k0 + 1; k++) {
        const island = islandAt(k);
        const t = Math.abs(x - island.c) / island.w;
        if (!island.on || t >= 1) continue;
        // A rounded volcanic peak over low shoulders that run into the sea.
        const dome = Math.cos((t * Math.PI) / 2) ** 2.2;
        return { island, lift: island.h * dome + 6 * (1 - t ** 4) };
      }
      return { island: null, lift: 0 };
    };
    const near = (x) =>
      292 + Math.sin(x * 0.008 + 0.6) * 8 + Math.sin(x * 0.021) * 3;
    return [
      {
        key: key(0),
        color: c.far,
        parallax: 0.1,
        step: 4,
        shape: (x) => horizon - islandOver(x).lift,
        column(context, x, y, step) {
          const { island } = islandOver(x);
          if (island) {
            // Lit from the right, so the slopes left of the summit are in shade.
            context.fillStyle = x < island.c ? c.farShade : c.island;
            context.fillRect(x, y, step, horizon - y);
            // Surf where the island meets the sea.
            context.fillStyle = c.accent;
            context.fillRect(x, horizon - 4, step, 4);
          }
          // Swell catching the light, in level rows that thin out towards the horizon.
          context.fillStyle = c.accent;
          for (let row = 1; row < 9; row++) {
            const wy = Math.round((horizon + 4 + row * row * 1.6) / 4) * 4;
            // Dashes longer nearer in, as the swell would look.
            const dash = 8 + row * 4;
            if (backdropNoise(Math.floor(x / dash) * 7 + row * 131) > 0.8)
              context.fillRect(x, wy, step, 4);
          }
        },
        decorate: (tools, left, right) => {
          // A palm or two on the bigger islands' shoulders.
          for (
            let k = Math.floor(left / islandSpacing) - 1;
            k <= Math.ceil(right / islandSpacing) + 1;
            k++
          ) {
            const island = islandAt(k);
            if (!island.on || island.h < 40) continue;
            for (const side of [-0.45, 0.55]) {
              const x = Math.round((island.c + side * island.w) / 4) * 4;
              const ground = Math.round((horizon - islandOver(x).lift) / 4) * 4;
              backdropPalm(tools, x, ground + 4, 16, side < 0 ? -1 : 1, x < island.c ? c.farShade : c.island);
            }
          }
        },
      },
      {
        key: key(1),
        color: c.near,
        parallax: 0.28,
        shape: near,
        // The beach along the top of the bank.
        column(context, x, y, step) {
          context.fillStyle = c.sand;
          context.fillRect(x, y, step, 8);
        },
        decorate: (tools, left, right) =>
          scatter(left, right, 70, 50, (x, n0, n1) => {
            if (n0 < 0.4) return;
            backdropPalm(
              tools,
              x,
              groundAt(near, x) + 8,
              34 + n1 * 26,
              n1 > 0.5 ? 1 : -1,
              c.tree,
            );
          }),
      },
    ];
  }

  if (theme === "desert") {
    // 0 on the plain, 1 on a flat top, with steep sides between.
    const mesa = (x, f, phase) => {
      const m = Math.sin(x * f + phase) + Math.sin(x * f * 2.7) * 0.35;
      return m > 0.6 ? 1 : m > 0.42 ? (m - 0.42) / 0.18 : 0;
    };
    const bands = [188, 204, 228];
    const near = (x) =>
      278 + Math.sin(x * 0.009) * 14 + Math.sin(x * 0.018 + 1) * 5;
    return [
      {
        key: key(0),
        color: c.far,
        parallax: 0.14,
        shape: (x) => {
          const lift = Math.max(
            86 * mesa(x, 0.0045, 0.8),
            44 * mesa(x + 400, 0.0086, 2.1),
          );
          return 262 - lift + (lift ? 0 : Math.sin(x * 0.02) * 5);
        },
        // Level rock bands across the mesas, the same height everywhere.
        column(context, x, y, step) {
          context.fillStyle = c.accent;
          for (const band of bands)
            if (y < band) context.fillRect(x, band, step, 4);
        },
      },
      {
        key: key(1),
        color: c.near,
        parallax: 0.3,
        shape: near,
        decorate: (tools, left, right) =>
          scatter(left, right, 150, 80, (x, n0, n1) => {
            if (n0 > 0.35)
              backdropCactus(
                tools,
                x,
                groundAt(near, x) + 4,
                22 + n1 * 16,
                c.tree,
              );
          }),
      },
    ];
  }

  // Hills: the original layers and round trees, placed irregularly. Trees
  // are 48 wide and at least 70 apart, so they never crowd each other.
  const near = hillShape(247, 24, 0.015);
  return [
    {
      key: key(0),
      color: c.far,
      parallax: 0.16,
      shape: hillShape(201, 37, 0.009),
    },
    {
      key: key(1),
      color: c.near,
      parallax: 0.29,
      shape: near,
      decorate: (tools, left, right) =>
        scatter(left, right, 100, 30, (x, n0) => {
          if (n0 < 0.15) return;
          // Planted a little into the hill, like the forest pines.
          const y = groundAt(near, x) + 8;
          tools.pixelRect(x - 2, y - 28, 4, 28, c.trunk, 4);
          tools.drawPixelDisc(x, y - 34, 14, c.tree, 4);
          tools.drawPixelDisc(x - 10, y - 29, 10, c.tree, 4);
          tools.drawPixelDisc(x + 10, y - 28, 10, c.tree, 4);
        }),
    },
  ];
}
