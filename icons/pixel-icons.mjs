// Every UI icon in the game and the editor, drawn as pixel art.
//
//   #  a pixel in the text colour (currentColor)
//   .  an empty pixel
//   other letters  a fixed colour from the icon's `palette`
//
// An icon with `frames` (and a `frameTime` in milliseconds) is an animation
// that loops through them; reduced motion holds it on the first. A `story`,
// a list of [frame, how many frame times it holds], tells them in its own order.
// `npm run icons` turns this file into css/icons.css. Use an icon with
// <span data-icon="clock" aria-hidden="true"></span>, or put it in front of or
// after a label with data-icon-before="arrow-left" / data-icon-after="arrow-right".
// The pixel size comes from --px (default 2px), so keep it a whole number.
// `mirror` flips another icon left to right; `rotate` turns it a quarter turn
// clockwise `turns` times.

// The frames of the title's New Year fireworks, worked out rather than drawn
// by hand: four rockets go up from behind the letters one after another, each
// bursting into streaks that sag and fade. Their pixels are half the title's
// blocks, and row 0 is three blocks above the title's box. Each rocket takes
// nine of the twenty frames, three rising and six bursting, and leaves on its
// `start` frame, timed so the first frame, which reduced motion holds, shows
// the gold burst full open and the blue one fading.
function fireworksFrames() {
  const width = 112, height = 32, frameCount = 20, size = 1.4, streaks = 12;
  // Each colour's letters in the palette: main, light, dim.
  const colours = { gold: 'yio', red: 'rae', blue: 'bcu', green: 'gjn' };
  const rockets = [
    { x: 26, y: 6, colour: 'gold', start: 15 },
    { x: 72, y: 5, colour: 'red', start: 3 },
    { x: 92, y: 7, colour: 'blue', start: 14 },
    { x: 46, y: 5, colour: 'green', start: 8 },
  ];
  return Array.from({ length: frameCount }, (_, frame) => {
    const rows = Array.from({ length: height }, () => Array(width).fill('.'));
    const put = (x, y, pixel) => {
      if (x >= 0 && x < width && y >= 0 && y < height) rows[y][x] = pixel;
    };
    const angle = i => (i / streaks) * Math.PI * 2 + Math.PI / streaks;
    // Sparks in a ring, squashed a little, sunk `drop` rows; `skip` leaves
    // out every skip-th one as they go out.
    const ring = (cx, cy, r, count, pixel, drop = 0, skip = 0) => {
      for (let i = 0; i < count; i++) {
        if (skip && i % skip === 0) continue;
        const a = (i / count) * Math.PI * 2 + Math.PI / count;
        put(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.9) + drop, pixel);
      }
    };
    // Streaks from r0 out to r1, the inner half in one colour and the outer
    // in another, their tips sagging `drop` rows.
    const rays = (cx, cy, r0, r1, inner, outer, drop) => {
      for (let i = 0; i < streaks; i++) {
        for (let r = r0; r <= r1; r += 0.7) {
          const t = (r - r0) / (r1 - r0);
          put(Math.round(cx + Math.cos(angle(i)) * r), Math.round(cy + Math.sin(angle(i)) * r * 0.9 + drop * t * t),
            t < 0.5 ? inner : outer);
        }
      }
    };
    for (const { x, y, colour, start } of rockets) {
      const [main, light, dim] = colours[colour];
      const stage = (frame - start + frameCount) % frameCount;
      if (stage <= 2) {
        const sparkY = [27, 18, Math.max(y + 3, 6)][stage];
        put(x, sparkY, light); put(x, sparkY + 1, main); put(x, sparkY + 2, dim); put(x, sparkY + 4, dim);
      } else if (stage === 3) {
        put(x, y, 'w'); ring(x, y, 1, 4, light);
      } else if (stage === 4) {
        put(x, y, 'w'); rays(x, y, 1, 3 * size, light, main, 0);
      } else if (stage === 5) {
        rays(x, y, 1.5 * size, 5 * size, light, main, 0); put(x, y, light);
      } else if (stage === 6) {
        rays(x, y, 3.5 * size, 6 * size, main, dim, 1);
      } else if (stage === 7) {
        ring(x, y, 6 * size, streaks, main, 2); ring(x, y, 4.5 * size, streaks, dim, 2, 2);
      } else if (stage === 8) {
        ring(x, y, 6.2 * size, streaks, dim, 4, 2);
      }
    }
    return rows.map(row => row.join('')).join('\n');
  });
}

// Dannebrog flying from a white flagpole with a gold knob, for the title on
// Grundlovsdag: the flag 14 by 10 (the cross 4, 2 and 8 across, 4, 2 and 4
// down) off the pole's top, a wave running out along it over four frames that
// grows towards the fly end, where the cloth turned away from us shows darker.
function flagFrames() {
  const width = 16, height = 17, flagWidth = 14, flagHeight = 10, frameCount = 4;
  return Array.from({ length: frameCount }, (_, frame) => {
    const rows = Array.from({ length: height }, () => Array(width).fill('.'));
    rows[0][0] = 'i'; rows[0][1] = 'y'; rows[1][0] = 'y'; rows[1][1] = 'o';
    for (let y = 2; y < height; y++) { rows[y][0] = 'p'; rows[y][1] = 'q'; }
    for (let x = 0; x < flagWidth; x++) {
      const t = x / (flagWidth - 1);
      const phase = 2 * Math.PI * (t * 0.9 - frame / frameCount);
      const lift = Math.round(Math.sin(phase) * 1.4 * t);
      const away = Math.cos(phase) * t < -0.6;
      for (let y = 0; y < flagHeight; y++) {
        const cross = x === 4 || x === 5 || y === 4 || y === 5;
        rows[2 + y + lift][2 + x] = cross ? (away ? 's' : 'w') : (away ? 'd' : 'r');
      }
    }
    return rows.map(row => row.join('')).join('\n');
  });
}

// A chick hatching for the title at Easter, from an egg standing in the H as in
// an egg cup: the egg wobbles and cracks round the middle, and the chick
// pushes up with the top of the shell on its head, looks about, peeps, blinks
// and ducks back in. Returns the distinct poses as frames, and the story that
// tells them in order. The story starts with the chick standing up, which is
// the pose reduced motion holds.
function hatching() {
  const width = 18, eggWidth = 14, eggHeight = 16, left = 2;
  // How far the chick stands up, and the egg's lowest row above the H.
  const raised = 4, cupRow = 10;
  // How far the egg's outline is in from its sides, row by row.
  const inset = [5, 3, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 2, 4];
  // Where the shell breaks, column by column: the cap keeps the rows above
  // capEnd and the cup those from cupStart. The rows between fall off in bits.
  const capEnd = [6, 6, 5, 6, 6, 5, 6, 6, 5, 6, 6, 5, 6, 6];
  const cupStart = [7, 8, 8, 8, 8, 7, 8, 8, 7, 8, 8, 8, 8, 7];
  const speckles = new Set(['4,3', '9,2', '7,5', '3,5', '11,5', '2,9', '6,10', '10,9', '4,12', '8,12']);
  const inEgg = (x, y) => y >= 0 && y < eggHeight && x >= inset[y] && x < eggWidth - inset[y];
  const shell = (x, y) => {
    if (!inEgg(x - 1, y) || !inEgg(x + 1, y) || !inEgg(x, y - 1) || !inEgg(x, y + 1)) return 'k';
    if (speckles.has(`${x},${y}`)) return 'm';
    const fromLeft = x - inset[y], fromRight = eggWidth - inset[y] - x;
    if (fromRight <= 2) return 'q';
    if (fromRight <= 4 || y >= eggHeight - 3) return 's';
    return y < 6 && fromLeft <= 2 ? 'l' : 'w';
  };
  // `up` is how far the chick is up, `look` which way it looks, `crack` how
  // far the crack has run (0 to 1), `lean` which way the egg wobbles, and
  // `bits` how far the broken bits of shell have flown.
  const pose = ({ up = 0, look = 0, blink = false, peep = false, crack = 0, lean = 0, bits = 0 }) => {
    const rows = Array.from({ length: eggHeight + raised }, () => Array(width).fill('.'));
    const put = (x, y, pixels) => [...pixels].forEach((pixel, i) => { rows[y][x + i] = pixel; });
    if (up) {
      for (let y = raised + 6 - up; y < raised + 11; y++) put(left + 1, y, 'ehyyyyyyyaae');
      const face = raised + 8 - up, middle = left + look;
      for (const x of [3, 9]) {
        if (!blink) put(middle + x, face, 'ii');
        put(middle + x, face + 1, blink ? 'ee' : 'ii');
      }
      put(middle + 3, face + 2, 'c');
      put(middle + 10, face + 2, 'c');
      put(middle + 6, face + 1, 'oo');
      put(middle + 6, face + 2, peep ? 'rr' : 'bb');
      if (peep) put(middle + 6, face + 3, 'bb');
    }
    for (let y = 0; y < eggHeight; y++) for (let x = inset[y]; x < eggWidth - inset[y]; x++) {
      const cap = y < capEnd[x];
      if (up && !cap && y < cupStart[x]) continue;
      let pixel = shell(x, y);
      // The cap is shaded along its break and the egg where it meets the H;
      // the crack runs out from the middle.
      if (pixel !== 'k' && (up && y === capEnd[x] - 1 || y === cupRow)) pixel = 'q';
      else if (!up && y === capEnd[x] && Math.abs(x - 6.5) <= crack * 7) pixel = 'k';
      // Leaning moves the egg's upper rows furthest and its foot not at all.
      put(left + x + Math.round(lean * (1 - y / eggHeight) * 1.4), raised + y - (cap ? up : 0), pixel);
    }
    // Once it stands up, its wing tips rest on the rim.
    if (up === raised) for (const x of [2, 10]) {
      put(left + x, raised + 8, 'yy');
      put(left + x, raised + 9, 'aa');
    }
    if (bits) for (const [x, y] of [[0, 9], [width - 1, 8], [1, 5]]) put(x, raised + y - bits + bits * bits, 'w');
    return rows.map(row => row.join('')).join('\n');
  };
  const frames = [];
  const tell = (options, hold) => {
    const grid = pose(options);
    if (!frames.includes(grid)) frames.push(grid);
    return [frames.indexOf(grid), hold];
  };
  const up = raised;
  const story = [
    tell({ up }, 6), tell({ up, blink: true }, 1), tell({ up }, 3), tell({ up, look: -1 }, 5), tell({ up, look: 1 }, 5),
    tell({ up }, 2), tell({ up, peep: true }, 2), tell({ up }, 1), tell({ up, peep: true }, 2),
    tell({ up }, 4), tell({ up, blink: true }, 1), tell({ up }, 2), tell({ up: 2 }, 1), tell({ up: 1 }, 1),
    tell({ crack: 1 }, 1), tell({}, 8), tell({ lean: -1 }, 1), tell({ lean: 1 }, 1), tell({ lean: -1 }, 1), tell({}, 4),
    tell({ lean: 1, crack: 0.35 }, 1), tell({ lean: -1, crack: 0.35 }, 1),
    tell({ crack: 0.35 }, 3), tell({ crack: 0.7 }, 2), tell({ crack: 1 }, 2),
    tell({ up: 2, bits: 1 }, 1), tell({ up: 2, bits: 2 }, 5), tell({ up: 2, blink: true }, 1), tell({ up: 2 }, 2), tell({ up: 3 }, 1),
  ];
  return { frames, story };
}

export default {
  // --- Brand ----------------------------------------------------------------
  // The Hjulben logo: a knobby motocross wheel. Also generates the favicon and
  // app icons (icons/icon.svg, icons/icon-maskable.svg, icons/apple-touch-icon.png).
  logo: {
    palette: { t: '#353c41', o: '#ff6a00', g: '#c9ced6', k: '#141b1e' },
    grid: `
      ............tt.tt.tt............
      .........tt.tttttttt.tt.........
      .......t.tttttttttttttt.t.......
      .......tttttttttttttttttt.......
      .....t.tttttttoooottttttt.t.....
      ....tttttttoooooooooottttttt....
      .....ttttooo...gg...oootttt.....
      ..ttttttoo.....gg.....ootttttt..
      ...ttttoog.....gg.....gootttt...
      .tttttooggg....gg....gggoottttt.
      .ttttto..ggg...gg...ggg..ottttt.
      ..tttoo...ggg..gg..ggg...oottt..
      ttttto.....ggg.gg.ggg.....ottttt
      ttttto......ggoooogg......ottttt
      .tttoo.......oooooo.......oottt.
      ttttoogggggggookkoogggggggootttt
      ttttoogggggggookkoogggggggootttt
      .tttoo.......oooooo.......oottt.
      ttttto......ggoooogg......ottttt
      ttttto.....ggg.gg.ggg.....ottttt
      ..tttoo...ggg..gg..ggg...oottt..
      .ttttto..ggg...gg...ggg..ottttt.
      .tttttooggg....gg....gggoottttt.
      ...ttttoog.....gg.....gootttt...
      ..ttttttoo.....gg.....ootttttt..
      .....ttttooo...gg...oootttt.....
      ....tttttttoooooooooottttttt....
      .....t.tttttttoooottttttt.t.....
      .......tttttttttttttttttt.......
      .......t.tttttttttttttt.t.......
      .........tt.tttttttt.tt.........
      ............tt.tt.tt............
    `,
  },
  // The logo's wheel turning, as it rolls into the menu (see js/ui/logo-roll.js):
  // eight spokes repeat every 45 degrees, so four frames a quarter of that
  // apart loop. The first is the logo itself, which it stops on.
  'logo-roll': {
    palette: { t: '#353c41', o: '#ff6a00', g: '#c9ced6', k: '#141b1e' },
    frameTime: 50,
    frames: [
      `
        ............tt.tt.tt............
        .........tt.tttttttt.tt.........
        .......t.tttttttttttttt.t.......
        .......tttttttttttttttttt.......
        .....t.tttttttoooottttttt.t.....
        ....tttttttoooooooooottttttt....
        .....ttttooo...gg...oootttt.....
        ..ttttttoo.....gg.....ootttttt..
        ...ttttoog.....gg.....gootttt...
        .tttttooggg....gg....gggoottttt.
        .ttttto..ggg...gg...ggg..ottttt.
        ..tttoo...ggg..gg..ggg...oottt..
        ttttto.....ggg.gg.ggg.....ottttt
        ttttto......ggoooogg......ottttt
        .tttoo.......oooooo.......oottt.
        ttttoogggggggookkoogggggggootttt
        ttttoogggggggookkoogggggggootttt
        .tttoo.......oooooo.......oottt.
        ttttto......ggoooogg......ottttt
        ttttto.....ggg.gg.ggg.....ottttt
        ..tttoo...ggg..gg..ggg...oottt..
        .ttttto..ggg...gg...ggg..ottttt.
        .tttttooggg....gg....gggoottttt.
        ...ttttoog.....gg.....gootttt...
        ..ttttttoo.....gg.....ootttttt..
        .....ttttooo...gg...oootttt.....
        ....tttttttoooooooooottttttt....
        .....t.tttttttoooottttttt.t.....
        .......tttttttttttttttttt.......
        .......t.tttttttttttttt.t.......
        .........tt.tttttttt.tt.........
        ............tt.tt.tt............
      `,
      `
        ............tt.tt.tt............
        ..........t.tttttttt.tt.........
        .......t..ttttttttttttt.t.......
        ......tttttttttttttttttttt......
        .......tttttttoooottttttt.t.....
        ....tttttttooooooooootttttt.....
        ...t.ttttooo.....gg.oootttt.t...
        ..ttttttoog......gg...ootttttt..
        ...ttttoo.gg....gg.....ootttt...
        .tttttoo...gg...gg......oottt...
        .ttttto....gg...gg.....ggottttt.
        ..tttoo.....gg..gg...ggg.oottt..
        ttttto.......gg.gg..ggg...ottttt
        tttttogg.....gooooggg.....ottttt
        .tttoogggggggoooooog......oottt.
        ttttoo..gggggookkoo.......ootttt
        ttttoo.......ookkooggggg..ootttt
        .tttoo......goooooogggggggoottt.
        ttttto.....gggoooog.....ggottttt
        ttttto...ggg..gg.gg.......ottttt
        ..tttoo.ggg...gg..gg.....oottt..
        .tttttogg.....gg...gg....ottttt.
        ...tttoo......gg...gg...oottttt.
        ...ttttoo.....gg....gg.ootttt...
        ..ttttttoo...gg......gootttttt..
        ...t.ttttooo.gg.....oootttt.t...
        .....ttttttoooooooooottttttt....
        .....t.tttttttoooottttttt.......
        ......tttttttttttttttttttt......
        .......t.ttttttttttttt..t.......
        .........tt.tttttttt.t..........
        ............tt.tt.tt............
      `,
      `
        .............t.tt.tt............
        .........tt.tttttttt.tt.........
        ......t...ttttttttttttt.t.......
        .......ttttttttttttttttttt......
        .....tttttttttoooottttttt.t.....
        ....tttttttoooooooooottttttt....
        ...t.ttttooog......gooottttt.t..
        ..ttttttoo.gg......gg.oottttt...
        ...ttttoo...gg....gg...ootttt...
        .tttttoo....gg....gg....oottt.t.
        .ttttto......gg..gg......ottttt.
        ..tttoog.....gg..gg.....goottt..
        tttttogggg....gggg....ggggotttt.
        ttttto..gggg..oooo..gggg..ottttt
        .tttoo....gggooooooggg....oottt.
        ttttoo......gookkoog......ootttt
        ttttoo......gookkoog......ootttt
        .tttoo....gggooooooggg....oottt.
        ttttto..gggg..oooo..gggg..ottttt
        .ttttogggg....gggg....ggggottttt
        ..tttoog.....gg..gg.....goottt..
        .ttttto......gg..gg......ottttt.
        .t.tttoo....gg....gg....oottttt.
        ...ttttoo...gg....gg...ootttt...
        ...tttttoo.gg......gg.ootttttt..
        ..t.tttttooog......goootttt.t...
        ....tttttttoooooooooottttttt....
        .....t.tttttttoooottttttttt.....
        ......ttttttttttttttttttt.......
        .......t.ttttttttttttt...t......
        .........tt.tttttttt.tt.........
        ............tt.tt.t.............
      `,
      `
        ............tt..t.tt............
        .........t..tt.ttttt.tt.........
        .......t.tttttttttttttt.t.......
        ......tttttttttttttttttttt......
        ....tt.tttttttooootttttttttt....
        ....tttttttoooooooooottttttt....
        ...ttttttooo.gg.....oootttt.t...
        ..ttttttoo...gg......gootttttt..
        ...ttttoo.....gg....gg.ootttt...
        .tttttoo......gg...gg...oottttt.
        .tttttogg.....gg...gg....otttt..
        ..tttoo.ggg...gg..gg.....oottt..
        ttttto...ggg..gg.gg.......ottttt
        ttttto.....gggoooog.....ggottttt
        .tttoo......goooooogggggggoott..
        ttttoo.......ookkooggggg..oottt.
        .tttoo..gggggookkoo.......ootttt
        ..ttoogggggggoooooog......oottt.
        tttttogg.....gooooggg.....ottttt
        ttttto.......gg.gg..ggg...ottttt
        ..tttoo.....gg..gg...ggg.oottt..
        ..tttto....gg...gg.....ggottttt.
        .tttttoo...gg...gg......oottttt.
        ...ttttoo.gg....gg.....ootttt...
        ..ttttttoog......gg...ootttttt..
        ...t.ttttooo.....gg.oootttttt...
        ....tttttttoooooooooottttttt....
        ....ttttttttttoooottttttt.tt....
        ......tttttttttttttttttttt......
        .......t.tttttttttttttt.t.......
        .........tt.ttttt.tt..t.........
        ............tt.t..tt............
      `,
    ],
  },
  // The dirt it throws up as it brakes, on the wheel's own pixels: from six
  // columns left of the wheel, down to its lowest row.
  'logo-dust': {
    palette: { u: '#b08f5f', l: '#cdb083' },
    frameTime: 83,
    frames: [
      `
        ....................................
        ....................................
        ....................................
        ....................................
        ....................................
        ....................................
        ...................uuul.............
        .................uulluuuuu..........
        ................luulluuuuu..........
      `,
      `
        ....................................
        ....................................
        ....................................
        ....................................
        ....................................
        ................ull.................
        ................ulllll....uu........
        ............l.uuuuulllu.uuuu........
        ..............uu...lll..uu..........
      `,
      `
        ....................................
        ....................................
        ....................................
        ....................................
        ................ll..................
        ...............ull..........uu......
        ........l..uu..uuulll.u..uu.uu......
        ...........uu..uuulll....uu.........
        ..................lll...............
      `,
      `
        ....................................
        ....................................
        ....................................
        ..............ll....................
        .............ull....................
        ......l......uuu..lll.u.......uu....
        .........uu..uuu..lll....uu...uu....
        .........uu.......lll....uu.........
        ....................................
      `,
      `
        ....................................
        ....................................
        ....................................
        ..............l.....................
        ....................................
        ............uu......................
        ............uu...ll............u....
        .......u.........ll.......u.........
        ....................................
      `,
      `
        ....................................
        ....................................
        ....................................
        .............l......................
        ....................................
        ............uu..................u...
        ............uu...ll.................
        ......u..........ll.......u.........
        ....................................
      `,
    ],
  },

  // The nissehue the title wears at Christmas (see .menu-title-hat in
  // css/game/menu.css), tilted onto the H with its bobble hanging over the J.
  'title-nissehue': {
    palette: { k: '#141b1e', r: '#d63b2f', l: '#ec6a52', d: '#9e2620', w: '#f6f3e8', g: '#c9ced6' },
    grid: `
      .........kkkk.......
      ........kllllkk.....
      .......klrrrrllkk...
      ......klrrrrrrrldk..
      .....klrrrrrrrrrrdk.
      ....klrrrrrrrddrrdk.
      ...kllrrrrrrdddddk..
      ...klrrrrrrrrddkwwk.
      ..kllrrrrrrrrdkwwwwk
      .kwwwwwrrrrrrdkwwwgk
      kwwwwwwwwwwrrdkwggk.
      kgggggwwwwwwwwwkkk..
      .kkkkkgggggwwwwk....
      ......kkkkgggggk....
      ..........kkkkk.....
    `,
  },

  // The lights strung under the title at Christmas (see .menu-title-lights in
  // css/game/menu.css), in pixels two fifths of the title's blocks, so they stay
  // smaller than the nissehue's: the wire is pinned under each gap
  // between the letters, with a bulb at the foot of each dip and one on each
  // loose end. Every bulb is lit in the first frame, which reduced motion
  // holds; in each later one a different bulb dims, so the string twinkles.
  // Capital letters are the bulbs' glow.
  'title-lights': {
    palette: {
      w: '#3a5e45', s: '#55745c',
      r: '#e0453a', a: '#ff9a80', e: '#7a2a24', R: '#e0453a38',
      y: '#f2c14e', i: '#fff1b0', o: '#7d6326', Y: '#f2c14e38',
      g: '#4fbf5a', j: '#b6f0a0', n: '#2a5e2f', G: '#4fbf5a38',
      b: '#4a9be6', c: '#b2dcff', u: '#284d70', B: '#4a9be638',
    },
    frameTime: 700,
    frames: [
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB........RarR.............YiyY...............GjgG.............BcbB..............RarR...............YiyY...............GjgG........RarR
        BbbB........RrrR.............YyyY...............GggG.............BbbB..............RrrR...............YyyY...............GggG........RrrR
        BbbB........RrrR.............YyyY...............GggG.............BbbB..............RrrR...............YyyY...............GggG........RrrR
        .BB..........RR...............YY.................GG...............BB................RR.................YY.................GG..........RR.
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB........RarR.............YiyY...............GjgG..............uu...............RarR...............YiyY...............GjgG........RarR
        BbbB........RrrR.............YyyY...............GggG..............uu...............RrrR...............YyyY...............GggG........RrrR
        BbbB........RrrR.............YyyY...............GggG..............uu...............RrrR...............YyyY...............GggG........RrrR
        .BB..........RR...............YY.................GG.................................RR.................YY.................GG..........RR.
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        .uu.........RarR.............YiyY...............GjgG.............BcbB..............RarR...............YiyY...............GjgG........RarR
        .uu.........RrrR.............YyyY...............GggG.............BbbB..............RrrR...............YyyY...............GggG........RrrR
        .uu.........RrrR.............YyyY...............GggG.............BbbB..............RrrR...............YyyY...............GggG........RrrR
        .............RR...............YY.................GG...............BB................RR.................YY.................GG..........RR.
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB.........ee..............YiyY...............GjgG.............BcbB..............RarR...............YiyY...............GjgG........RarR
        BbbB.........ee..............YyyY...............GggG.............BbbB..............RrrR...............YyyY...............GggG........RrrR
        BbbB.........ee..............YyyY...............GggG.............BbbB..............RrrR...............YyyY...............GggG........RrrR
        .BB...........................YY.................GG...............BB................RR.................YY.................GG..........RR.
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB........RarR.............YiyY...............GjgG.............BcbB..............RarR................oo................GjgG........RarR
        BbbB........RrrR.............YyyY...............GggG.............BbbB..............RrrR................oo................GggG........RrrR
        BbbB........RrrR.............YyyY...............GggG.............BbbB..............RrrR................oo................GggG........RrrR
        .BB..........RR...............YY.................GG...............BB................RR....................................GG..........RR.
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB........RarR.............YiyY...............GjgG.............BcbB..............RarR...............YiyY...............GjgG.........ee.
        BbbB........RrrR.............YyyY...............GggG.............BbbB..............RrrR...............YyyY...............GggG.........ee.
        BbbB........RrrR.............YyyY...............GggG.............BbbB..............RrrR...............YyyY...............GggG.........ee.
        .BB..........RR...............YY.................GG...............BB................RR.................YY.................GG.............
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB........RarR.............YiyY................nn..............BcbB..............RarR...............YiyY...............GjgG........RarR
        BbbB........RrrR.............YyyY................nn..............BbbB..............RrrR...............YyyY...............GggG........RrrR
        BbbB........RrrR.............YyyY................nn..............BbbB..............RrrR...............YyyY...............GggG........RrrR
        .BB..........RR...............YY..................................BB................RR.................YY.................GG..........RR.
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB........RarR.............YiyY...............GjgG.............BcbB..............RarR...............YiyY................nn.........RarR
        BbbB........RrrR.............YyyY...............GggG.............BbbB..............RrrR...............YyyY................nn.........RrrR
        BbbB........RrrR.............YyyY...............GggG.............BbbB..............RrrR...............YyyY................nn.........RrrR
        .BB..........RR...............YY.................GG...............BB................RR.................YY.............................RR.
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB........RarR..............oo................GjgG.............BcbB..............RarR...............YiyY...............GjgG........RarR
        BbbB........RrrR..............oo................GggG.............BbbB..............RrrR...............YyyY...............GggG........RrrR
        BbbB........RrrR..............oo................GggG.............BbbB..............RrrR...............YyyY...............GggG........RrrR
        .BB..........RR..................................GG...............BB................RR.................YY.................GG..........RR.
      `,
      `
        ....ww...............www..............www.................www............www.................www...............www.................ww....
        ...w..www.........www...www........www...www...........www...ww........ww...www...........www...www.........www...www...........www..w...
        ..w......wwwwwwwww.........wwwwwwww.........wwwwwwwwwww........wwwwwwww........wwwwwwwwwww.........wwwwwwwww.........wwwwwwwwwww......w..
        .ss..........ss...............ss.................ss...............ss................ss.................ss.................ss..........ss.
        BcbB........RarR.............YiyY...............GjgG.............BcbB...............ee................YiyY...............GjgG........RarR
        BbbB........RrrR.............YyyY...............GggG.............BbbB...............ee................YyyY...............GggG........RrrR
        BbbB........RrrR.............YyyY...............GggG.............BbbB...............ee................YyyY...............GggG........RrrR
        .BB..........RR...............YY.................GG...............BB...................................YY.................GG..........RR.
      `,
    ],
  },

  // The fireworks that burst over the title around New Year (see
  // .menu-title-fireworks in css/game/menu.css and fireworksFrames above).
  'title-fireworks': {
    palette: {
      w: '#ffffff',
      y: '#f2c14e', i: '#ffe28a', o: '#a07a22',
      r: '#e0453a', a: '#ff8a6e', e: '#8a2a24',
      b: '#4a9be6', c: '#9fd0ff', u: '#2a5a8a',
      g: '#4fbf5a', j: '#a6e88f', n: '#2a6e2f',
    },
    frameTime: 110,
    frames: fireworksFrames(),
  },

  // The egg that hatches in the title's H at Easter (see .menu-title-egg in
  // css/game/menu.css and hatching above).
  'title-egg': {
    palette: {
      k: '#4a4030', w: '#fff8e7', l: '#ffffff', s: '#d8ceb4', q: '#b9ad90', m: '#c2a878',
      y: '#ffd93b', h: '#fff0a0', a: '#eca92e', e: '#9a6420', i: '#1d2326',
      o: '#f4801f', b: '#c4541a', r: '#8a2a24', c: '#ffab6b',
    },
    frameTime: 120,
    ...hatching(),
  },

  // The flag the title flies on Grundlovsdag, its pole rising out of the H
  // (see .menu-title-flag in css/game/menu.css and flagFrames above).
  'title-flag': {
    palette: {
      p: '#f4f1ea', q: '#a8a296',
      y: '#f2c14e', i: '#ffe28a', o: '#a07a22',
      r: '#c8102e', d: '#8a0a20', w: '#ffffff', s: '#d9d4cc',
    },
    frameTime: 170,
    frames: flagFrames(),
  },

  // --- Loading ----------------------------------------------------------------
  // Loading animations, one frame after another (see `frames` in
  // scripts/generate-icons.mjs). The logo's tyre rolling, with dust behind it,
  // on the start-up screens: eight spokes repeat every 45 degrees, so four
  // frames a quarter of that apart loop. It rolls over `dirt` scrolling at
  // the speed of its rim (see css/loader.css).
  'wheel-roll': {
    palette: { k: '#454e55', s: '#66727a', g: '#22292d', O: '#c24f00', o: '#ff6a00', p: '#8d979e', h: '#ff8952', d: '#141b1e', u: '#b08f5f' },
    frameTime: 83,
    frames: [
      `
        ........................k...kkk.............
        ......................kkk...kkk...k.........
        ......................kkkkkkkkkkkkkk........
        ..................kk.kkssskkkkkkkkkk........
        .................kkkksskkkkkkkkkkkkkk.......
        .................kksskkkggggggggkkkkkkkk....
        .................ksskkgOOOOOOOOOOgkkkkkkk...
        ................ksskggOOooooooooOOggkkkkk...
        ..............kkkskggOoo...pp...ooOggkkk....
        .............kkkskkgOoo....pp....ooOgkkkk...
        ..............kkskgOoopp...pp...ppooOgkkkkk.
        ..............kskkOOo.ppp..pp..ppp.ooOgkkkk.
        ..............kskgOo...ppp.pp.ppp...oOgkkkkk
        ............kkkskgOo....pphhhhpp....oOgkkk..
        ............kkkkkgOo.....hhhhhh.....ooOkkk..
        ............kkkkkgOoppppphhddhhpppppooOkkk..
        ..............kkkgOoppppphhddhhpppppooOkkkkk
        ..............kkkgOo.....hhhhhh.....ooOkkkkk
        ..............kkkgOo....pphhhhpp....oOgkkkkk
        ............kkkkkgOo...ppp.pp.ppp...oOgkkk..
        .............kkkkkOOo.ppp..pp..ppp.ooOgkkk..
        .............kkkkkgOoopp...pp...ppooOgkkkk..
        ...............kkkkgOoo....pp....ooOgkkkkkk.
        ................kkkggOoo...pp...ooOggkkkkk..
        ...............kkkkkggOooooooooooOggkkkk.k..
        ...............kkkkkkkgOOOooooOOOgkkkkk.....
        ........u.......k.kkkkkgggOOOOgggkkkkkk.....
        ...................kkkkkkkkkkkkkkkkkkkk.....
        ....................kkkkkkkkkkkkkkk.kk......
        ..................uukkkkkkkkkkkkkk..........
        ..................uu.k...kkk...kkk..........
        .........................kkk...k............
      `,
      `
        .........................kkk...k............
        .....................k...kkk...kkk..........
        ....................kkkkkkkkkkkkkk..........
        ....................kkkssskkkkkkkkk.kk......
        ...................kksskkkkkkkkkkkkkkkk.....
        ................kkksskkkggggggggkkkkkkk.....
        ...............kkksskkgOOOOOOOOOOgkkkkk.....
        ...............kksskggOOooooooooOOggkkkk....
        ................kskggOoo.....p..ooOggkkkkk..
        ...............kskkgOoopp...pp...ooOgkkkkkk.
        .............kkkskgOoo.pp...pp....ooOgkkkk..
        .............kkskkOOo...pp..pp...ppooOgkkk..
        ............kkkskgOo.....pp.pp..ppp.oOgkkk..
        ..............kskgOo.....pphhhppp...oOgkkkkk
        ..............kkkgOoppppphhhhhpp....ooOkkkkk
        ..............kkkgOo.pppphhddhh.....ooOkkkkk
        ............kkkkkgOo.....hhddhhpppp.ooOkkk..
        ............kkkkkgOo....pphhhhhpppppooOkkk..
        ............kkkkkgOo...ppphhhpp.....oOgkkk..
        ..............kkkgOo.ppp..pp.pp.....oOgkkkkk
        ..............kkkkOOopp...pp..pp...ooOgkkkk.
        ..............kkkkgOoo....pp...pp.ooOgkkkkk.
        .............kkkkkkgOoo...pp...ppooOgkkkk...
        ..............kkkkkggOoo..p.....ooOggkkk....
        ................kkkkggOooooooooooOggkkkkk...
        .................kkkkkgOOOooooOOOgkkkkkkk...
        .................kkkkkkgggOOOOgggkkkkkkk....
        .............uu..kkkkkkkkkkkkkkkkkkkk.......
        .............uu...kk.kkkkkkkkkkkkkkk........
        ......................kkkkkkkkkkkkkkk.......
        ......................kkk...kkk...k.........
        ........................k...kkk.............
      `,
      `
        ........................k...kkk.............
        ......................kkk...kkk...k.........
        ......................kkkkkkkkkkkkkk........
        ..................kk.kkssskkkkkkkkkk........
        .................kkkksskkkkkkkkkkkkkk.......
        .................kksskkkggggggggkkkkkkkk....
        .................ksskkgOOOOOOOOOOgkkkkkkk...
        ................ksskggOOooooooooOOggkkkkk...
        ..............kkkskggOoopp....ppooOggkkk....
        .............kkkskkgOoo.pp....pp.ooOgkkkk...
        ..............kkskgOoo...pp..pp...ooOgkkkkk.
        ..............kskkOOo....pp..pp....ooOgkkkk.
        ..............kskgOopp....p..p....ppoOgkkkkk
        ............kkkskgOopppp..hhhh..ppppoOgkkk..
        ............kkkkkgOo..ppphhhhhhppp..ooOkkk..
        ............kkkkkgOo.....hhddhh.....ooOkkk..
        ..............kkkgOo.....hhddhh.....ooOkkkkk
        ..............kkkgOo..ppphhhhhhppp..ooOkkkkk
        ..............kkkgOopppp..hhhh..ppppoOgkkkkk
        ............kkkkkgOopp....p..p....ppoOgkkk..
        .............kkkkkOOo....pp..pp....ooOgkkk..
        .............kkkkkgOoo...pp..pp...ooOgkkkk..
        ...............kkkkgOoo.pp....pp.ooOgkkkkkk.
        ................kkkggOoopp....ppooOggkkkkk..
        ...............kkkkkggOooooooooooOggkkkk.k..
        ...............kkkkkkkgOOOooooOOOgkkkkk.....
        ........u.......kkkkkkkgggOOOOgggkkkkkk.....
        ...................kkkkkkkkkkkkkkkkkkkk.....
        ....................kkkkkkkkkkkkkkk.kk......
        ..................uukkkkkkkkkkkkkk..........
        ..................uu.k...kkk...kkk..........
        .........................kkk...k............
      `,
      `
        .........................kkk...k............
        .....................k...kkk...kkk..........
        ....................kkkkkkkkkkkkkk..........
        ....................kkkssskkkkkkkkk.kk......
        ...................kksskkkkkkkkkkkkkkkk.....
        ................k.ksskkkggggggggkkkkkk......
        ...............kkksskkgOOOOOOOOOOgkkkkk.....
        ...............kksskggOOooooooooOOggkkkk....
        ................kskggOoo..p.....ooOggkkkkk..
        ...............kskkgOoo...pp...ppooOgkkkkkk.
        .............kkkskgOoo....pp...pp.ooOgkkkk..
        .............kkskkOOopp...pp..pp...ooOgkkk..
        ............kkkskgOo.ppp..pp.pp.....oOgkkk..
        ..............kskgOo...ppphhhpp.....oOgkkkkk
        ..............kkkgOo....pphhhhhpppppooOkkkkk
        ..............kkkgOo.....hhddhhpppp.ooOkkkkk
        ............kkkkkgOo.pppphhddhh.....ooOkkk..
        ............kkkkkgOoppppphhhhhpp....ooOkkk..
        ............kkkkkgOo.....pphhhppp...oOgkkk..
        ..............kkkgOo.....pp.pp..ppp.oOgkkkkk
        ..............kkkkOOo...pp..pp...ppooOgkkkk.
        ..............kkkkgOoo.pp...pp....ooOgkkkkk.
        .............kkkkkkgOoopp...pp...ooOgkkkk...
        ..............kkkkkggOoo.....p..ooOggkkk....
        ................kkkkggOooooooooooOggkkkkk...
        .................kkkkkgOOOooooOOOgkkkkkkk...
        .................kkkkkkgggOOOOgggkkkkk.k....
        .............uu..kkkkkkkkkkkkkkkkkkkk.......
        .............uu...kk.kkkkkkkkkkkkkkk........
        ......................kkkkkkkkkkkkkkk.......
        ......................kkk...kkk...k.........
        ........................k...kkk.............
      `,
    ],
  },
  // The small wheel for loading in a line of text or a button. Spokes this
  // small only flicker, so a cream knob runs round the tyre instead.
  'wheel-spin': {
    palette: { k: '#454e55', o: '#ff6a00', h: '#ff8952', d: '#141b1e', w: '#f4efe6', m: '#aeb7b3', n: '#6f7a80' },
    frameTime: 70,
    frames: [
      `
        .....k..kk......
        ....kkkkkkn.k...
        ....kkkkkknnk...
        .kkkkoooooonk...
        ..kkoo....oommk.
        .kkoo......oommk
        kkko...hh...okk.
        kkko..hddh..oww.
        .kko..hddh..owwk
        .kko...hh...okkk
        kkkoo......ookk.
        .kkkoo....ookk..
        ...kkooooookkkk.
        ...kkkkkkkkkk...
        ...k.kkkkkkk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkkkkk.k...
        ....kkkkkkkkk...
        .kkkkooooookk...
        ..kkoo....oonnk.
        .kkoo......oonnk
        kkko...hh...okk.
        kkko..hddh..omm.
        .kko..hddh..ommk
        .kko...hh...okkk
        kkkoo......ooww.
        .kkkoo....ooww..
        ...kkooooookkkk.
        ...kkkkkkkkkkk..
        ...k.kkkkkkk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkkkkk.k...
        ....kkkkkkkkk...
        .kkkkooooookkk..
        ..kkoo....ookkk.
        .kkoo......ookkk
        kkko...hh...okk.
        kkko..hddh..onn.
        .kko..hddh..onnk
        .kko...hh...okkk
        kkkoo......oomm.
        .kkkoo....oomm..
        ...kkoooooowkkk.
        ...kkkkkkkww....
        ...k.kkkkkwk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkkkkk.k...
        ....kkkkkkkkk...
        .kkkkooooookkk..
        ..kkoo....ookkk.
        .kkoo......ookkk
        kkko...hh...okk.
        kkko..hddh..okk.
        .kko..hddh..okkk
        .kko...hh...okkk
        kkkoo......oonn.
        .kkkoo....oonn..
        ...kkoooooomkkk.
        ...kkkkwwkmm....
        ...k.kkwwkmk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkkkkk.k...
        ....kkkkkkkkk...
        .kkkkooooookkk..
        ..kkoo....ookkk.
        .kkoo......ookkk
        kkko...hh...okk.
        kkko..hddh..okk.
        .kko..hddh..okkk
        .kko...hh...okkk
        kkkoo......ookk.
        .kkkoo....ookk..
        ...kwoooooonkkk.
        ...kwwkmmknn....
        ...k.wkmmknk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkkkkk.k...
        ....kkkkkkkkk...
        .kkkkooooookkk..
        ..kkoo....ookkk.
        .kkoo......ookkk
        kkko...hh...okk.
        kkko..hddh..okk.
        .kko..hddh..okkk
        .kko...hh...okkk
        kkwoo......ookk.
        .kwwoo....ookk..
        ...kmooooookkkk.
        ...kmmknnkkkk...
        ...k.mknnkkk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkkkkk.k...
        ....kkkkkkkkk...
        .kkkkooooookkk..
        ..kkoo....ookkk.
        .kkoo......ookkk
        kkko...hh...okk.
        kwwo..hddh..okk.
        .wwo..hddh..okkk
        .kko...hh...okkk
        kkmoo......ookk.
        .kmmoo....ookk..
        ...knooooookkkk.
        ...knnkkkkkkk...
        ...k.nkkkkkk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkkkkk.k...
        ....kkkkkkkkkk..
        .kkkkooooookkk..
        ..wwoo....ookkk.
        .wwoo......ookkk
        kkko...hh...okk.
        kmmo..hddh..okk.
        .mmo..hddh..okkk
        .kko...hh...okkk
        kknoo......ookk.
        .knnoo....ookk..
        ...kkooooookkkk.
        ...kkkkkkkkkk...
        ...k.kkkkkkk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkkkkk.k...
        ....wwkkkkkkk...
        .kkkwooooookkk..
        ..mmoo....ookkk.
        .mmoo......ookkk
        kkko...hh...okk.
        knno..hddh..okk.
        .nno..hddh..okkk
        .kko...hh...okkk
        kkkoo......ookk.
        .kkkoo....ookk..
        ...kkooooookkkk.
        ...kkkkkkkkkk...
        ...k.kkkkkkk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkwwkk.k...
        ....mmkwwkkkk...
        .kkkmooooookkk..
        ..nnoo....ookkk.
        .nnoo......ookkk
        kkko...hh...okk.
        kkko..hddh..okk.
        .kko..hddh..okkk
        .kko...hh...okkk
        kkkoo......ookk.
        .kkkoo....ookk..
        ...kkooooookkkk.
        ...kkkkkkkkkk...
        ...k.kkkkkkk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkkmmkw.k...
        ....nnkmmkwwkk..
        .kkknoooooowkk..
        ..kkoo....ookkk.
        .kkoo......ookkk
        kkko...hh...okk.
        kkko..hddh..okk.
        .kko..hddh..okkk
        .kko...hh...okkk
        kkkoo......ookk.
        .kkkoo....ookk..
        ...kkooooookkkk.
        ...kkkkkkkkkkk..
        ...k.kkkkkkk....
        ......kk..k.....
      `,
      `
        .....k..kk......
        ....kkknnkm.k...
        ....kkknnkmmk...
        .kkkkoooooomk...
        ..kkoo....oowwk.
        .kkoo......oowwk
        kkko...hh...okk.
        kkko..hddh..okk.
        .kko..hddh..okkk
        .kko...hh...okkk
        kkkoo......ookk.
        .kkkoo....ookk..
        ...kkooooookkkk.
        ...kkkkkkkkkk...
        ...k.kkkkkkk....
        ......kk..k.....
      `,
    ],
  },
  // A strip of trail ground the rolling wheel rides on, repeated sideways.
  dirt: {
    palette: { G: '#6f9a4f', g: '#4b7952', b: '#8a6a3c', l: '#b08f5f', D: '#6b4a2b' },
    grid: `
      G..G.........G...G....G...........G.......
      GGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG
      gggggggggggggggggggggggggggggggggggggggggg
      ggbDDgbgbbbbbgbgbbbbbgbbbbbbbbbllgbbbbbbDD
      bbbllbbbbbbbbbbbbblbbbbbbbbbbbbbbbbbbbbbbb
      bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbDbbbbb
    `,
  },

  // --- Arrows ---------------------------------------------------------------
  'arrow-right': `
    .....#...
    ......#..
    .......#.
    #########
    .......#.
    ......#..
    .....#...
  `,
  'arrow-left': { mirror: 'arrow-right' },
  'arrow-up': `
    ....#....
    ...###...
    ..#.#.#..
    .#..#..#.
    ....#....
    ....#....
    ....#....
    ....#....
    ....#....
  `,
  'arrow-down': { rotate: 'arrow-up', turns: 2 },
  'chevron-down': {
    palette: { w: '#f5f1df' },
    grid: `
      w.....w
      ww...ww
      .ww.ww.
      ..www..
      ...w...
    `,
  },
  // On the editor's picker buttons, which open a search instead of a dropdown.
  search: `
    .###...
    #...#..
    #...#..
    #...#..
    .###...
    ....##.
    .....##
  `,
  'rotate-right': `
    .........
    ..###....
    .#...#...
    #.....#..
    #...#.#.#
    #....###.
    ......#..
    .........
    .........
  `,
  'rotate-left': { mirror: 'rotate-right' },
  // A die showing five, for a random pick.
  dice: `
    .#######.
    #########
    ##.###.##
    #########
    ####.####
    #########
    ##.###.##
    #########
    .#######.
  `,
  // The die tumbling, as Random in the Garage rolls a new look: the five above
  // at the end, with two pixels round it for its corners and four more over it
  // to hop in.
  'dice-roll': {
    palette: { w: '#f6f3e8' },
    frameTime: 42,
    frames: [
      `
        .............
        .............
        .............
        ......w......
        .....www.....
        ....wwwww....
        ...www.www...
        ..wwwwwwwww..
        .wwwwwwwwwww.
        wwwwwwwwwwwww
        .wwwwwwwwwww.
        ..wwwwwwwww..
        ...www.www...
        ....wwwww....
        .....www.....
        ......w......
        .............
      `,
      `
        .............
        .............
        .............
        ...wwwwwww...
        ..wwwwwwwww..
        ..ww.wwwwww..
        ..wwwwwwwww..
        ..wwww.wwww..
        ..wwwwwwwww..
        ..wwwwww.ww..
        ..wwwwwwwww..
        ...wwwwwww...
        .............
        .............
        .............
        .............
        .............
      `,
      `
        ......w......
        .....www.....
        ....wwwww....
        ...wwwwwww...
        ..wwwwwwwww..
        .wwwwwwwwwww.
        wwwwww.wwwwww
        .wwwwwwwwwww.
        ..wwwwwwwww..
        ...wwwwwww...
        ....wwwww....
        .....www.....
        ......w......
        .............
        .............
        .............
        .............
      `,
      `
        .............
        .............
        .............
        ...wwwwwww...
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ...wwwwwww...
        .............
        .............
        .............
        .............
        .............
      `,
      `
        .............
        .............
        .............
        ......w......
        .....www.....
        ....wwwww....
        ...www.www...
        ..wwwwwwwww..
        .wwwwwwwwwww.
        wwwwww.wwwwww
        .wwwwwwwwwww.
        ..wwwwwwwww..
        ...www.www...
        ....wwwww....
        .....www.....
        ......w......
        .............
      `,
      `
        .............
        .............
        .............
        .............
        .............
        .............
        ...wwwwwww...
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ..wwww.wwww..
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ...wwwwwww...
        .............
        .............
      `,
      `
        .............
        .............
        .............
        .............
        .............
        ...wwwwwww...
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ..wwww.wwww..
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ...wwwwwww...
        .............
        .............
        .............
      `,
      `
        .............
        .............
        .............
        .............
        .............
        .............
        ...wwwwwww...
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ..wwww.wwww..
        ..wwwwwwwww..
        ..ww.www.ww..
        ..wwwwwwwww..
        ...wwwwwww...
        .............
        .............
      `,
    ],
  },
  swap: `
    ......#..
    ......##.
    ..#######
    ......##.
    ..#...#..
    .##......
    #######..
    .##......
    ..#......
  `,
  retry: `
    ..####.#.
    .#....##.
    #....###.
    #........
    #.......#
    #.......#
    #.......#
    .#.....#.
    ..#####..
  `,
  undo: `
    ..#.....
    .##.....
    #######.
    .##....#
    ..#....#
    .......#
    .......#
    ......#.
    .#####..
  `,
  redo: { mirror: 'undo' },
  exit: `
    ...######
    ...#....#
    .#.#....#
    ##......#
    ######..#
    ##......#
    .#.#....#
    ...#....#
    ...######
  `,

  // --- Game -----------------------------------------------------------------
  // An upright phone, for the "turn your phone upright" screen.
  phone: `
    .#####.
    #.....#
    #.###.#
    #.###.#
    #.###.#
    #.###.#
    #.###.#
    #.###.#
    #.....#
    #..#..#
    .#####.
  `,
  menu: `
    .........
    #########
    .........
    .........
    #########
    .........
    .........
    #########
    .........
  `,
  clock: `
    ..#####..
    .#.....#.
    #...#...#
    #...#...#
    #...###.#
    #.......#
    #.......#
    .#.....#.
    ..#####..
  `,
  // The timer's clock while a restart rewinds the run (see js/rewind.js):
  // back to the start.
  rewind: `
    #....#....#
    #...##...##
    #..###..###
    #.####.####
    #..###..###
    #...##...##
    #....#....#
  `,
  apple: {
    palette: { r: '#ec7044', h: '#f6a17b', g: '#4b7952', s: '#6b4a2b' },
    grid: `
      .....gg..
      ....sg...
      .rr.s.rr.
      rhrrrrrrr
      rhrrrrrrr
      rrrrrrrrr
      rrrrrrrrr
      .rrrrrrr.
      ..rr.rr..
    `,
  },
  // A sandcastle with the beach ball on top, in the ball's own colours:
  // King of the Castle.
  castle: {
    palette: { r: '#d63b2c', y: '#f1b95d', b: '#3f6fc0', w: '#f4e9d1', s: '#e3c48c', d: '#8a6a3c' },
    grid: `
      ....rr.....
      ...rrrr....
      ...ywbb....
      ....rr.....
      s.s.s.s.s.s
      sssssssssss
      .sssssssss.
      .sssddssss.
      .sssddssss.
      .sssddssss.
    `,
  },
  // The nisse hidden on some trails: red hat, face, white beard, grey tunic.
  nisse: {
    palette: { r: '#d63b2c', h: '#e8755b', d: '#a8322a', s: '#f0bb93', b: '#f4e9d1', g: '#697872' },
    grid: `
      ....r....
      ...rrh...
      ...drrh..
      ..drrrrh.
      .ddrrrrrh
      ..ssssss.
      ..bbbbbb.
      .gbbbbbgg
      ..gg.gg..
    `,
  },
  headlight: `
    ...#.....
    ..##..###
    .#.#.....
    #..#.....
    #..#..###
    #..#.....
    .#.#.....
    ..##..###
    ...#.....
  `,
  'headlight-off': `
    ...#.....
    ..##.....
    .#.#.....
    #..#.....
    #..#.....
    #..#.....
    .#.#.....
    ..##.....
    ...#.....
  `,
  sound: `
    ....#....
    ...##..#.
    ###.#...#
    #...#.#.#
    #...#.#.#
    #...#.#.#
    ###.#...#
    ...##..#.
    ....#....
  `,
  'sound-off': `
    ....#....
    ...##....
    ###.#....
    #...#.#.#
    #...#..#.
    #...#.#.#
    ###.#....
    ...##....
    ....#....
  `,
  male: `
    .....####
    .......##
    ......#.#
    .....#..#
    .####....
    #...#....
    #...#....
    #...#....
    .###.....
  `,
  female: `
    ...###...
    ..#...#..
    ..#...#..
    ..#...#..
    ...###...
    ....#....
    ..#####..
    ....#....
    ....#....
  `,
  medal: `
    .###.
    #####
    #####
    #####
    .###.
  `,

  // --- Editor tools ---------------------------------------------------------
  cursor: `
    #........
    ##.......
    ###......
    ####.....
    #####....
    ######...
    ####.....
    #..##....
    ...##....
  `,
  pan: `
    ....#....
    ...###...
    ....#....
    .#..#..#.
    #########
    .#..#..#.
    ....#....
    ...###...
    ....#....
  `,
  route: `
    .........
    .........
    ...###...
    ..#...#..
    .#.....#.
    ##.....##
    ##.....##
    .........
    .........
  `,
  ruler: `
    .........
    .........
    #########
    #.#.#.#.#
    #...#...#
    #.......#
    #########
    .........
    .........
  `,
  block: `
    #########
    #.......#
    #.#####.#
    #.#####.#
    #.#####.#
    #.#####.#
    #.#####.#
    #.......#
    #########
  `,
  scissors: `
    #.......#
    .#.....#.
    ..#...#..
    ...#.#...
    ....#....
    ...#.#...
    .##...##.
    #..#.#..#
    .##...##.
  `,
  spike: `
    ....#....
    .#..#..#.
    ..#.#.#..
    ...###...
    #########
    ...###...
    ..#.#.#..
    .#..#..#.
    ....#....
  `,
  tree: `
    ...###...
    ..#...#..
    .#.....#.
    #.......#
    #.......#
    .###.###.
    ....#....
    ....#....
    ..#####..
  `,
  water: `
    .........
    .........
    .##..##..
    #..##..##
    .........
    .##..##..
    #..##..##
    .........
    .........
  `,
  play: `
    ..#......
    ..##.....
    ..###....
    ..####...
    ..#####..
    ..####...
    ..###....
    ..##.....
    ..#......
  `,
  pause: `
    ###.###
    ###.###
    ###.###
    ###.###
    ###.###
    ###.###
    ###.###
    ###.###
    ###.###
  `,
  // A replay's buttons: a step on, and on to the next apple.
  'step-forward': `
    ##.#...
    ##.##..
    ##.###.
    ##.####
    ##.###.
    ##.##..
    ##.#...
  `,
  'step-back': { mirror: 'step-forward' },
  'skip-forward': `
    #...
    ##..
    ###.
    ####
    ###.
    ##..
    #...
  `,
  'skip-back': { mirror: 'skip-forward' },
  flag: `
    #........
    #########
    #.#.#.#.#
    ##.#.#.##
    #.#.#.#.#
    #########
    #........
    #........
    #........
  `,
  // The game art view toggle: a framed landscape with a sun and hills.
  picture: `
    #########
    #.......#
    #.....#.#
    #.......#
    #...#...#
    #..###..#
    #.#####.#
    #########
  `,

  // --- Actions --------------------------------------------------------------
  plus: `
    .........
    ....#....
    ....#....
    ....#....
    .#######.
    ....#....
    ....#....
    ....#....
    .........
  `,
  minus: `
    .........
    .........
    .........
    .........
    .#######.
    .........
    .........
    .........
    .........
  `,
  close: `
    #.....#
    .#...#.
    ..#.#..
    ...#...
    ..#.#..
    .#...#.
    #.....#
  `,
  more: `
    ##..##..##
    ##..##..##
  `,
  duplicate: `
    ...######
    ...#....#
    ...#....#
    ######..#
    #....#..#
    #....####
    #....#...
    #....#...
    ######...
  `,
  save: `
    ########.
    #.#####.#
    #.#####.#
    #.......#
    #.......#
    #.#####.#
    #.#...#.#
    #.#...#.#
    #########
  `,
  publish: `
    ##.......
    ####.....
    ######...
    ########.
    ######...
    ####.....
    ##.......
    #........
    #........
  `,
  share: `
    ......###
    .....####
    ...##.###
    ###......
    ###......
    ###......
    ...##.###
    .....####
    ......###
  `,
  pencil: `
    .......#.
    ......#.#
    .....#.#.
    ....#.#..
    ...#.#...
    ..#.#....
    .#.#.....
    .##......
    #........
  `,
  download: `
    ....#....
    ....#....
    ....#....
    .#..#..#.
    ..#.#.#..
    ...###...
    ....#....
    #.......#
    #########
  `,
  upload: `
    ....#....
    ...###...
    ..#.#.#..
    .#..#..#.
    ....#....
    ....#....
    ....#....
    #.......#
    #########
  `,
  gamepad: `
    ..###...###..
    .#...###...#.
    .#.#.....#.#.
    #.###...#...#
    #..#.....#..#
    #...#####...#
    #..#.....#..#
    .##.......##.
  `,
  keyboard: `
    #########
    #.......#
    #.#.#.#.#
    #.......#
    #..###..#
    #.......#
    #########
  `,
  // The inspector's Arrange buttons: flip across a dotted line, and send a
  // thing behind or bring it in front of what it overlaps.
  'flip-horizontal': `
    ....#....
    #.......#
    ##..#..##
    ###...#.#
    ####.#..#
    ###...#.#
    ##..#..##
    #.......#
    ....#....
  `,
  'flip-vertical': { rotate: 'flip-horizontal', turns: 1 },
  'order-back': `
    ######...
    #....#...
    #....#...
    #....####
    #....####
    #########
    ...######
    ...######
    ...######
  `,
  'order-front': `
    ######...
    #....#...
    #....#...
    #..######
    #..######
    #########
    ...######
    ...######
    ...######
  `,
  // The editor's grid, shown or hidden from the More menu.
  grid: `
    .#..#..#.
    #########
    .#..#..#.
    .#..#..#.
    #########
    .#..#..#.
    .#..#..#.
    #########
    .#..#..#.
  `,
  trash: `
    ...###...
    #########
    .#.....#.
    .#.#.#.#.
    .#.#.#.#.
    .#.#.#.#.
    .#.#.#.#.
    .#.....#.
    ..#####..
  `,

  // --- Garage ---------------------------------------------------------------
  helmet: `
    ..#####..
    .#######.
    #########
    ####.....
    ###.####.
    ###.####.
    ####.....
    .#######.
    ..###....
  `,
  hair: `
    ..#####..
    .#######.
    #####..#.
    ####....#
    ###..#..#
    ##......#
    .#.....#.
    ..#####..
  `,
  jacket: `
    .##...##.
    ####.####
    ####.####
    #.##.##.#
    #.##.##.#
    #.##.##.#
    ..##.##..
    ..##.##..
  `,
  bike: `
    ..#####..
    .##.#.##.
    ##..#..##
    #.#.#.#.#
    ####.####
    #.#.#.#.#
    ##..#..##
    .##.#.##.
    ..#####..
  `,
  check: `
    .......##
    ......##.
    ##...##..
    .##.##...
    ..###....
    ...#.....
  `,
  lock: `
    ..#####..
    .##...##.
    .#.....#.
    .#.....#.
    #########
    ####.####
    ###...###
    ####.####
    #########
  `,
  // An open padlock, for what the editor's Objects panel has left unlocked.
  unlock: `
    ..#####..
    .##...##.
    .#.....#.
    .......#.
    #########
    ####.####
    ###...###
    ####.####
    #########
  `,
  // An open eye for what the editor shows, and a closed one for what it hides.
  eye: `
    .........
    .........
    ..#####..
    .#..#..#.
    #..###..#
    .#..#..#.
    ..#####..
    .........
    .........
  `,
  'eye-closed': `
    .........
    .........
    .........
    #.......#
    .#.....#.
    ..#####..
    .#..#..#.
    .........
    .........
  `,
  // The Objects panel's groups, closed and open.
  'caret-right': `
    #..
    ##.
    ###
    ##.
    #..
  `,
  'caret-down': { rotate: 'caret-right', turns: 1 },
  // The Objects panel's Open all and Collapse all: arrows pointing away from a
  // line, and towards it.
  unfold: `
    ....#....
    ...###...
    ..#####..
    .........
    #########
    .........
    ..#####..
    ...###...
    ....#....
  `,
  fold: `
    ..#####..
    ...###...
    ....#....
    .........
    #########
    .........
    ....#....
    ...###...
    ..#####..
  `,
  garage: `
    ....#....
    ...###...
    ..#####..
    .#######.
    #########
    .#.....#.
    .#######.
    .#.....#.
    .#######.
  `,

  // --- Menu screens -----------------------------------------------------------
  trophy: `
    .#######.
    #########
    #.#####.#
    #.#####.#
    .#######.
    ..#####..
    ....#....
    ...###...
    ..#####..
  `,
  gear: `
    ....#....
    .#.###.#.
    ..#####..
    .##...##.
    ###...###
    .##...##.
    ..#####..
    .#.###.#.
    ....#....
  `,
  sliders: `
    .##......
    #########
    .##......
    .....##..
    #########
    .....##..
    ...##....
    #########
    ...##....
  `,
  update: `
    .###.##..
    ..##...#.
    .#.#..#.#
    #....#..#
    #.#.#...#
    #..#....#
    #....#.#.
    .#...##..
    ..##.###.
  `,
  bell: `
    ....#....
    ..#####..
    .##...##.
    .#.....#.
    .#.....#.
    .#.....#.
    #########
    .........
    ...###...
  `,
  book: `
    .........
    ##.....##
    #.##.##.#
    #...#...#
    #...#...#
    #...#...#
    #...#...#
    ###.#.###
    ...###...
  `,

  // --- Achievements -------------------------------------------------------------
  // Achievement badges in js/achievements.js.
  ghost: `
    ..#####..
    .#######.
    ##..#..##
    ##..#..##
    #########
    #########
    #########
    #########
    #.##.##.#
  `,
  // A nissehue, its tip flopped over onto the bobble.
  nissehue: {
    palette: { r: '#d63b2c', h: '#e8755b', d: '#a8322a', w: '#f4e9d1' },
    grid: `
      ..rrrh...
      .drrrrh..
      .drrrrrh.
      ddrrr.drh
      ddrrr..ww
      ddrrr..ww
      wwwwwww..
      wwwwwww..
    `,
  },
  eggshell: {
    palette: { w: '#fff8e7', l: '#ffffff', s: '#d8ceb4', m: '#c2a878' },
    grid: `
      ...lww...
      ..llwws..
      .llwmwws.
      .lwwwwws.
      lwmwwwwss
      wwwwwmwss
      wwwwwwwss
      w.ww.ws.s
    `,
  },
  snowflake: `
    ....#....
    .#..#..#.
    ..#.#.#..
    ...###...
    #########
    ...###...
    ..#.#.#..
    .#..#..#.
    ....#....
  `,
  cloud: `
    ...###...
    ..#####..
    .########
    #########
    .#######.
  `,
  // Fog and wind, for the editor's weather readouts.
  fog: `
    .######..
    .........
    ..#######
    .........
    ######...
  `,
  wind: `
    .....##..
    ......#..
    ######...
    .........
    ########.
    ........#
    .......#.
  `,
  rain: `
    ...###...
    ..#####..
    .########
    #########
    .#######.
    .........
    .#..#..#.
    #..#..#..
  `,
  // A bike on its back wheel, front wheel up; the stoppie tips it the other way.
  wheelie: `
    ........##.
    .......#..#
    .......#..#
    ......#.##.
    .....#.....
    ...###.....
    .##........
    #..#.......
    #..#.......
    .##........
  `,
  stoppie: { mirror: 'wheelie' },
  // A cracked pane of glass.
  shatter: `
    #########
    #..#....#
    #..#..#.#
    #.#.##..#
    ##...#..#
    #...#.#.#
    #..#...##
    #..#....#
    #########
  `,
  crash: `
    ....#....
    .#.###.#.
    ..#####..
    .#######.
    #########
    .#######.
    ..#####..
    .#.###.#.
    ....#....
  `,
  wrench: `
    ......#.#
    .....##.#
    .....####
    ....###..
    ...###...
    ..###....
    .###.....
    ###......
    .#.......
  `,
  camera: `
    ..###....
    #########
    #..###..#
    #.#...#.#
    #.#...#.#
    #..###..#
    #########
  `,
  snail: `
    .####.....
    #....#..#.
    #.##.#.#..
    #.#..#.#..
    #..###.##.
    ##########
  `,
  star: `
    ....#....
    ....#....
    ...###...
    #########
    .#######.
    ..#####..
    ..##.##..
    .##...##.
    .#.....#.
  `,
  // The sun and the moon mark the hour in the editor's time of day readout.
  sun: `
    ..###..
    .#####.
    #######
    #######
    #######
    .#####.
    ..###..
  `,
  moon: `
    .####.
    ###...
    ##....
    ##....
    ##....
    ###...
    .####.
  `,
  chest: `
    .#######.
    #.......#
    #########
    #...#...#
    #..###..#
    #.......#
    #########
  `,
  // Coda's paw print, for the Pet Coda achievement.
  paw: `
    ..##.##..
    ..##.##..
    #.......#
    ##.....##
    ##.###.##
    ..#####..
    .#######.
    .#######.
    ..##.##..
  `,
  // A heart, for Best Friends.
  heart: `
    .##...##.
    ####.####
    #########
    #########
    .#######.
    ..#####..
    ...###...
    ....#....
  `,
  // A skull, for Bag of Bones.
  skull: `
    ..#####..
    .#######.
    #########
    #..###..#
    #..###..#
    ####.####
    .#######.
    ..#.#.#..
    ..#.#.#..
  `,
  // Icicles under an eave, for Cold Snap.
  icicles: `
    #########
    #########
    .##.###.#
    .##.###.#
    .##..#..#
    .#...#...
    .#...#...
    .....#...
  `,
  // Two footprints, for First Steps.
  footprints: `
    .##......
    ####.....
    ####..##.
    .##..####
    .....####
    .##...##.
    .##......
    ......##.
    ......##.
  `,
  // A half-full circle, for Halfway There.
  halfway: `
    ..#####..
    .#..####.
    #...#####
    #...#####
    #...#####
    #...#####
    #...#####
    .#..####.
    ..#####..
  `,
  crown: `
    #...#...#
    ##.###.##
    #########
    #########
    #########
    .........
    #########
  `,
  // Three medals on their ribbons, for Hat Trick.
  medals: `
    #.#.#.#.#.#
    .#...#...#.
    ###.###.###
    ###.###.###
    ###.###.###
  `,
  pickaxe: `
    .#######.
    ##..#..##
    #...#...#
    ....#....
    ....#....
    ....#....
    ....#....
    ....#....
  `,
  bolt: `
    ....####
    ...####.
    ..####..
    .#######
    ....###.
    ...###..
    ..###...
    .##.....
    #.......
  `,
  // A circus tent, for Flip Circus.
  tent: `
    ....##...
    ....#....
    ...###...
    ..#.#.#..
    .##.#.##.
    #.#.#.#.#
    #########
    .#..#..#.
    .#.###.#.
    .#.###.#.
  `,
  // A washing machine, for Spin Cycle.
  washer: `
    #########
    #.#.....#
    #########
    #..###..#
    #.#...#.#
    #.#.#.#.#
    #.#...#.#
    #..###..#
    #########
  `,
  // Sunglasses, for Show-Off.
  shades: `
    ###########
    #.###.###.#
    ..###.###..
    ...#...#...
  `,
  // The shades in a square, as tall as the Garage's other tab icons.
  glasses: `
    ...........
    ...........
    ###########
    #.###.###.#
    ..###.###..
    ...#...#...
    ...........
    ...........
    ...........
  `,
  plane: `
    ....#....
    ...###...
    ...###...
    .#######.
    #########
    ...###...
    ...###...
    ..#####..
  `,
  satellite: `
    ###.....###
    ###.###.###
    ###########
    ###.###.###
    ###.....###
    .....#.....
    ....###....
  `,
  unicycle: `
    .#####.
    ...#...
    ...#...
    ..###..
    .#...#.
    #..#..#
    #.###.#
    #..#..#
    .#...#.
    ..###..
  `,
  hourglass: `
    #######
    .#...#.
    ..#.#..
    ...#...
    ..#.#..
    .#.#.#.
    .#####.
    #######
  `,
  // A basket of apples, for Orchard Keeper.
  basket: `
    ...###...
    ..#...#..
    .##.#.##.
    #########
    .#.#.#.#.
    .#######.
    .#.#.#.#.
    ..#####..
  `,
  // A console prompt, for Under the Hood.
  terminal: `
    #########
    #.......#
    #.#.....#
    #..#....#
    #.#..##.#
    #.......#
    #########
  `,
  // A crash test dummy's target marking.
  dummy: `
    ..#####..
    .####..#.
    #####...#
    #####...#
    #########
    #...#####
    #...#####
    .#..####.
    ..#####..
  `,
  kraken: `
    ..#####..
    .#######.
    ##.###.##
    #########
    .#######.
    .#.#.#.#.
    #..#.#..#
    #.#...#.#
    .#.....#.
  `,
  // A no-entry sign, for Not So Fast.
  'no-entry': `
    ..#####..
    .#######.
    #########
    #########
    #.......#
    #########
    #########
    .#######.
    ..#####..
  `,
  // A shopping bag, for Window Shopper.
  bag: `
    ...###...
    ..#...#..
    ..#...#..
    #########
    #.......#
    #.......#
    #.......#
    #.......#
    #########
  `,
  // A small volcano throwing out cinders, for the ash level in the editor.
  volcano: `
    ....#....
    .#.....#.
    ...#.#...
    .........
    ...###...
    ..#####..
    .#######.
    #########
  `,
  'fast-forward': `
    #...#...
    ##..##..
    ###.###.
    ########
    ###.###.
    ##..##..
    #...#...
  `,
};
