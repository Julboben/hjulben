// @ts-check
// A pixel-art gamepad with labelled callouts, for the controls settings. While
// a gamepad is connected the drawing follows it: what the player presses
// lights up, with its label, so they can see the pad is read as expected,
// and its buttons carry the pad's own names (see pad-names.js).
// The mapping mirrors pollGamepad in ../input.js; gamepad buttons can't be remapped.

import { PAD, STICK_DEADZONE, buttonPressure } from '../input.js';
import { keyTextNodes } from './key-text.js';
import { padFamily, padLayout, padName, padSymbol } from './pad-names.js';

const SVG = 'http://www.w3.org/2000/svg';

/**
 * A part of the pad that lights up when pressed. The sticks press when they
 * lean past the deadzone, as they do on the bike.
 * @typedef {'lt' | 'rt' | 'lb' | 'rb' | 'select' | 'start' | 'stick' | 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'x' | 'y'} Part
 */

/**
 * Callouts: the parts that light them, the label's side and row, the button
 * by its standard name (see padName), then the leader line's corners up to
 * the control. Left labels end at x 128, right ones start at x 336.
 * @type {{ parts: Part[], side: 'left' | 'right', y: number, key: string, action: string, to: number[] }[]}
 */
const CALLOUTS = [
  { parts: ['select'], side: 'left', y: 12, key: 'SELECT', action: 'MENU', to: [216, 12, 216, 64] },
  { parts: ['lt'], side: 'left', y: 31, key: 'LT', action: 'BRAKE', to: [168, 31] },
  { parts: ['stick'], side: 'left', y: 80, key: 'L-STICK', action: 'LEAN', to: [168, 80] },
  { parts: ['up'], side: 'left', y: 98, key: 'D-PAD ↑', action: 'HEADLIGHT', to: [205, 98] },
  { parts: ['left', 'right'], side: 'left', y: 114, key: 'D-PAD ← →', action: 'LEAN', to: [187, 114, 187, 106, 196, 106] },
  { parts: ['down'], side: 'left', y: 130, key: 'D-PAD ↓', action: 'INTERACT', to: [206, 130, 206, 117] },
  { parts: ['start'], side: 'right', y: 12, key: 'START', action: 'PAUSE', to: [244, 12, 244, 64] },
  { parts: ['rt'], side: 'right', y: 31, key: 'RT', action: 'GAS', to: [292, 31] },
  { parts: ['y'], side: 'right', y: 56, key: 'Y', action: 'RESTART', to: [304, 56, 290, 62] },
  { parts: ['b'], side: 'right', y: 78, key: 'B', action: 'TURN AROUND', to: [304, 78] },
  { parts: ['a'], side: 'right', y: 100, key: 'A', action: 'GAS', to: [304, 100, 290, 94] },
  { parts: ['x'], side: 'right', y: 122, key: 'X', action: 'BRAKE', to: [271, 122, 271, 85] },
];

/** What the pad does in menus, which the drawing leaves out. */
const MENU_CONTROLS = [
  { pads: ['LB', 'RB'], action: 'TABS' },
  { pads: ['A'], action: 'SELECT' },
  { pads: ['B'], action: 'BACK' },
  { pads: ['D-PAD'], action: 'MOVE' },
];

/** The whole mapping in words, for the diagram's label. */
const summary = () => `Gamepad: ${padName('RT')} or ${padName('A')} for gas, ${padName('LT')} or ${padName('X')} for brake, ` +
  'left stick or d-pad left and right to lean, d-pad up for the headlight, d-pad down to interact, ' +
  `${padName('B')} to turn around, ${padName('Y')} to restart, ${padName('START')} to pause and ${padName('SELECT')} for the menu.`;

/** How far, in drawing units, a stick's cap travels in its well. */
const STICK_TRAVEL = 4;

/**
 * @param {string} name
 * @param {Record<string, string | number>} attributes
 */
function node(name, attributes = {}) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

/** A pixel rectangle. */
const block = (/** @type {string} */ part, /** @type {number[]} */ [x, y, width, height]) =>
  node('rect', { class: part, x, y, width, height });

/** A round button or stick, stepped like a pixel circle. */
function round(/** @type {string} */ part, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ r) {
  const step = Math.round(r * 0.45);
  const group = node('g', { class: part });
  group.append(
    block('', [cx - r + step, cy - r, 2 * (r - step), 2 * r]),
    block('', [cx - r, cy - r + step, 2 * r, 2 * (r - step)]),
    block('', [cx - r + step / 2, cy - r + step / 2, 2 * r - step, 2 * r - step]),
  );
  return group;
}

const mirror = (/** @type {number[]} */ [x, y, width, height]) => [460 - x - width, y, width, height];
const grow = (/** @type {number[]} */ [x, y, width, height], /** @type {number} */ by) =>
  [x - by, y - by, width + 2 * by, height + 2 * by];

/** A PlayStation face symbol's pixels, from its top-left corner. */
const symbol = (/** @type {string} */ part, /** @type {number[][]} */ runs, /** @type {number} */ left, /** @type {number} */ top) =>
  runs.map(([x, y, width]) => block(part, [left + x, top + y, width, 1]));

/**
 * Draws into `figure` the diagram, a line saying whether a pad is connected,
 * what the pad does in menus, and a legend that stands in for the callouts on
 * narrow screens. They're drawn again when a pad with other labels is picked up.
 * @param {HTMLElement} figure
 * @param {() => Gamepad | null} readGamepad the pad the game reads, if any
 */
export function showGamepadDiagram(figure, readGamepad) {
  const status = document.createElement('p');
  status.className = 'gamepad-status';
  let drawn = draw();

  function draw() {
    /** @type {Map<Part, Element[]>} */
    const lights = new Map();
    const light = (/** @type {Part} */ part, /** @type {Element} */ element) => {
      lights.set(part, [...lights.get(part) ?? [], element]);
      return element;
    };
    const { svg, sticks } = drawGamepad(light);

    const legend = document.createElement('ul');
    legend.className = 'gamepad-legend';
    // The diagram's label already reads out the whole mapping.
    legend.setAttribute('aria-hidden', 'true');
    for (const { parts, key, action } of CALLOUTS) {
      const item = document.createElement('li');
      item.append(...keyTextNodes([{ pad: key }]), action);
      for (const part of parts) light(part, item);
      legend.append(item);
    }

    const menus = document.createElement('p');
    menus.className = 'gamepad-menus';
    const heading = document.createElement('span');
    heading.className = 'gamepad-menus-heading';
    heading.textContent = 'IN MENUS';
    menus.append(heading, ...MENU_CONTROLS.map(({ pads, action }) => {
      const item = document.createElement('span');
      item.append(...keyTextNodes(pads.map(pad => ({ pad }))), ' ' + action);
      return item;
    }));
    figure.replaceChildren(svg, legend, status, menus);
    return { layout: padLayout(), lights, svg, legend, sticks };
  }

  /** @type {Set<Element>} */
  let lit = new Set();
  let connected = /** @type {boolean | null} */ (null);
  function show(/** @type {Gamepad | null} */ gamepad) {
    if (!gamepad && connected === false && drawn.layout === padLayout()) return;
    if (connected !== Boolean(gamepad)) {
      connected = Boolean(gamepad);
      status.textContent = connected ? 'CONTROLLER CONNECTED · WHAT YOU PRESS LIGHTS UP' : 'NO CONTROLLER CONNECTED';
      status.classList.toggle('connected', connected);
    }
    if (drawn.layout !== padLayout()) drawn = draw();
    const { lights, svg, legend, sticks } = drawn;
    const axes = gamepad?.axes ?? [];
    /** @type {Set<Element>} */
    const next = new Set();
    for (const [part, elements] of lights) {
      const down = part === 'stick'
        ? Math.abs(axes[0] || 0) > STICK_DEADZONE
        : gamepad && buttonPressure(gamepad.buttons[PAD[part]], PAD[part]) > 0;
      if (down) for (const element of elements) next.add(element);
    }
    for (const element of lit) if (!next.has(element)) element.classList.remove('pressed');
    for (const element of next) if (!lit.has(element)) element.classList.add('pressed');
    lit = next;
    // Dim what isn't pressed, so what is stands out.
    svg.classList.toggle('live', next.size > 0);
    legend.classList.toggle('live', next.size > 0);
    sticks.forEach((cap, index) => {
      const x = (axes[2 * index] || 0) * STICK_TRAVEL, y = (axes[2 * index + 1] || 0) * STICK_TRAVEL;
      const position = `translate(${x.toFixed(1)} ${y.toFixed(1)})`;
      if (cap.getAttribute('transform') !== position) cap.setAttribute('transform', position);
    });
  }
  show(null);

  // Follow the pad only while the diagram is on screen: the settings tab is
  // hidden the rest of the time.
  let frame = 0;
  const follow = () => { show(readGamepad()); frame = requestAnimationFrame(follow); };
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting) follow();
  }).observe(figure);
}

/**
 * @param {(part: Part, element: Element) => Element} light marks an element
 *   that lights up while `part` is pressed
 */
function drawGamepad(light) {
  const svg = /** @type {SVGSVGElement} */ (node('svg', {
    class: 'gamepad-diagram ' + padFamily(), viewBox: '0 0 460 172', role: 'img', 'aria-label': summary(),
  }));

  // Triggers and bumpers sit behind the shell, each with a darker underside.
  const trigger = [[166, 24, 32, 14], [170, 20, 24, 4]];
  const bumper = [[158, 40, 48, 10], [162, 38, 40, 2]];
  const shoulder = (/** @type {number[][]} */ parts, /** @type {Part} */ part) => {
    const [x, y, width, height] = parts[0];
    const group = node('g');
    group.append(
      ...parts.map(piece => block('pad-outline', grow(piece, 1.5))),
      ...parts.map(piece => block('pad-button', piece)),
      block('pad-button-shade', [x, y + height - 3, width, 3]),
    );
    return light(part, group);
  };
  svg.append(
    shoulder(trigger, 'lt'), shoulder(trigger.map(mirror), 'rt'),
    shoulder(bumper, 'lb'), shoulder(bumper.map(mirror), 'rb'),
  );

  // The shell: an outline, the body, light along its top and shade along its bottom.
  const shell = [[152, 50, 156, 76], [146, 56, 168, 64], [142, 62, 176, 52]];
  const grip = [[142, 112, 58, 32], [146, 144, 50, 10], [152, 154, 38, 6]];
  const body = [...shell, ...grip, ...grip.map(mirror)];
  const both = (/** @type {string} */ part, /** @type {number[][]} */ pieces) =>
    pieces.flatMap(piece => [block(part, piece), block(part, mirror(piece))]);
  svg.append(
    ...body.map(piece => block('pad-outline', grow(piece, 2))),
    ...body.map(piece => block('pad-shell', piece)),
    ...both('pad-shell-light', [[152, 50, 156, 2], [146, 56, 6, 2], [142, 62, 4, 2], [142, 62, 2, 48]]),
    ...both('pad-shell-dark', [[152, 157, 38, 3], [146, 151, 6, 3], [190, 151, 6, 3], [196, 144, 4, 3], [198, 112, 2, 32]]),
    block('pad-shell-dark', [200, 123, 60, 3]),
  );

  // Sticks: a dark well, and a cap with a dished top that leans with the stick.
  // The right stick does nothing, so it stays dim.
  const stick = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {string} */ part) => {
    const cap = node('g');
    cap.append(round(part, cx, cy, 10), round(part + '-shade', cx, cy, 6));
    svg.append(round('pad-well', cx, cy, 15), cap);
    return cap;
  };
  const sticks = [stick(180, 80, 'pad-button'), stick(254, 108, 'pad-idle')];
  light('stick', sticks[0]);

  // The d-pad stands on its shadow, with a dimple in the middle; a pressed arm drops onto it.
  svg.append(block('pad-well', [201, 95, 10, 25]), block('pad-well', [193, 103, 26, 9]), block('pad-button', [202, 101, 8, 10]));
  /** @type {[Part, number[]][]} */
  const arms = [['up', [202, 94, 8, 9]], ['down', [202, 109, 8, 9]], ['left', [194, 102, 9, 8]], ['right', [209, 102, 9, 8]]];
  for (const [part, piece] of arms) svg.append(light(part, block('pad-button pad-sinks', piece)));
  svg.append(block('pad-button-shade', [204, 104, 4, 4]));

  // Select and Start in their wells, and the home button between them.
  svg.append(
    block('pad-well', [211, 66, 10, 8]), light('select', block('pad-button pad-sinks', [212, 66, 8, 6])),
    block('pad-well', [239, 66, 10, 8]), light('start', block('pad-button pad-sinks', [240, 66, 8, 6])),
    round('pad-shell-light', 230, 58, 6), round('pad-well', 230, 58, 4),
  );

  // Face buttons stand on a shadow and sink onto it when pressed.
  /** @type {[Part, number, number][]} */
  const faces = [['y', 284, 64], ['x', 271, 78], ['b', 297, 78], ['a', 284, 92]];
  for (const [part, cx, cy] of faces) {
    const button = round('pad-face pad-face-' + part, cx, cy, 7);
    const name = part.toUpperCase();
    const runs = padSymbol(name);
    if (runs) button.append(...symbol('pad-letter', runs, cx - 3.5, cy - 3.5));
    else {
      const letter = node('text', { x: cx, y: cy + 0.5, class: 'pad-letter' });
      letter.textContent = name;
      button.append(letter);
    }
    svg.append(round('pad-face-shadow', cx, cy + 2, 7), light(part, button));
  }

  for (const { parts, side, y, key, action, to } of CALLOUTS) {
    const left = side === 'left';
    const points = [left ? 132 : 328, y, ...to];
    const [endX, endY] = points.slice(-2);
    const callout = node('g', { class: 'pad-callout' });
    callout.append(
      node('polyline', { class: 'pad-leader', points: points.join(' ') }),
      block('pad-leader-end', [endX - 1.5, endY - 1.5, 3, 3]),
    );
    // A face button's symbol goes before its action; the face buttons' callouts are all on the right.
    const runs = padSymbol(key);
    if (runs) callout.append(...symbol('pad-key', runs, 336, y - 3.5));
    const text = node('text', { x: left ? 128 : runs ? 349 : 336, y, 'text-anchor': left ? 'end' : 'start' });
    const what = node('tspan', { class: 'pad-action', dx: runs ? 0 : 6 });
    what.textContent = action;
    if (!runs) {
      const name = node('tspan', { class: 'pad-key' });
      name.textContent = padName(key);
      text.append(name);
    }
    text.append(what);
    callout.append(text);
    for (const part of parts) light(part, callout);
    svg.append(callout);
  }
  return { svg, sticks };
}
