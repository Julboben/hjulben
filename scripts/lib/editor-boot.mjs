// Boots the real editor against a stub DOM, drives a set of gestures, and
// writes a JSON report to stdout.
//
// It runs as its own process because trails.js caches the trail catalog at
// import time: two boots in one process would silently share a trail, so the
// parent starts one child per trail shape.
import { buildDom, createContextStub, installGlobals, runFrames } from './editor-harness.mjs';
import { loadTrailShape } from './editor-fixture.mjs';

const kind = process.env.TSC_ENV_TRAIL || 'blocks';
const { html, trail } = loadTrailShape(kind);

// buildDom installs the globals and parses the markup, so elements it created
// keep their markup state, such as the playtest dialog starting hidden.
const dom = buildDom(html);
for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
  if (!dom.has(match[1])) dom.element(match[1]);
}
const canvas = dom.element('editor-canvas');
const context = createContextStub();
canvas.getContext = () => context;
dom.element('canvas-wrap');
dom.element('trail-picker');

// Static hosting's answers: no dev-server header, so no custom catalog is asked for.
globalThis.fetch = async url => (String(url).includes('catalog.json')
  ? { ok: true, headers: new Headers(), json: async () => ({ schemaVersion: 1, trails: [{ id: 't1', file: 'custom/t1.json', name: 'Test' }] }) }
  : { ok: true, headers: new Headers(), json: async () => trail });

// Window listeners are recorded so keyboard shortcuts can be driven.
const windowListeners = new Map();
globalThis.addEventListener = (type, handler) => {
  windowListeners.getOrInsert(type, []).push(handler);
};

await import('../../js/editor/main.js');

// Drags snap to things nearby and the grid, which would move most of the
// gestures below off the exact positions they check. Snapping has its own
// checks, which turn it back on.
const { setSnapping } = await import('../../js/editor/magnet.js');
setSnapping(false);

// The fixture is a trail file, which only the dev server can write, so every
// shape but `readonly` is opened as if the dev server were running. Without
// it the trail is read-only and none of the editing gestures would apply.
if (kind !== 'readonly') {
  const { editor } = await import('../../js/editor/state.js');
  const { updateTrailControls } = await import('../../js/editor/trails.js');
  editor.devServer = true;
  updateTrailControls();
}

const fire = (type, extra = {}) => canvas.dispatch(type, { pointerId: 1, button: 0, clientX: 0, clientY: 0, ...extra });
// The editor opens centred on the start, so a screen position is only a world
// position once the camera is subtracted. The interact checks measure it first.
let cameraX = 0,
  cameraY = 0;
const world = (x, y) => ({ clientX: x - cameraX, clientY: y - cameraY });
const key = (keyName, extra = {}) => {
  document.activeElement = canvas;
  for (const handler of windowListeners.get('keydown') || []) handler({ key: keyName, code: '', preventDefault() {}, getModifierState: () => false, ...extra });
  runFrames();
};
// Mid-drag the JSON waits for the drag to end, so it is flushed first.
const { flushInspector } = await import('../../js/editor/inspector.js');
// The trail as the editor holds it. The JSON box is only filled while its
// dialog is open, so it is not read here.
const { editor: editorState } = await import('../../js/editor/state.js');
const current = () => {
  flushInspector();
  return JSON.parse(JSON.stringify(editorState.trail));
};
const toolButton = name => [...document.querySelectorAll('[data-tool]')].find(button => button.dataset.tool === name);
const drag = (from, to, extra = {}) => {
  fire('pointerdown', { ...world(...from), ...extra });
  fire('pointermove', { ...world(...to), ...extra });
  fire('pointerup');
};

if (kind === 'publish') {
  const { currentEntry, saveDraft, saveTrail, selectEntry } = await import('../../js/editor/trails.js');
  const { registerTrailEntry } = await import('../../js/trails.js');
  const { syncInspector } = await import('../../js/editor/inspector.js');
  const { readAutosave } = await import('../../js/editor/drafts.js');
  const entry = currentEntry();
  Object.assign(entry, { source: 'custom', file: 'custom/test.json' });
  const other = registerTrailEntry({ ...entry, id: 'other', file: 'custom/other.json', name: 'Other' });
  const out = {};
  // Hiding the page can precede the slider's change event.
  const sun = document.getElementById('weather-sun');
  for (const value of ['0.75', '0.25']) {
    sun.value = value;
    sun.dispatch('input');
  }
  const { autosaveNow } = await import('../../js/editor/autosave.js');
  autosaveNow(true);
  out.liveSun = readAutosave(entry.id)?.trail.weather.sun;
  sun.dispatch('change');
  key('z', { ctrlKey: true });
  out.undoSun = [editorState.trail.weather.sun, editorState.history.length];
  const edit = x => {
    editorState.trail.start.x = x;
    syncInspector();
  };
  let release, onDisk = null;
  globalThis.fetch = async (_, { method, body }) => {
    if (!method) return { ok: Boolean(onDisk), json: async () => structuredClone(onDisk) };
    out.sent = JSON.parse(body).start.x;
    await new Promise(resolve => { release = resolve; });
    return { ok: true, json: async () => ({ entry: { id: entry.id, source: 'custom' } }) };
  };
  editorState.trail.name = 'TEST';
  edit(100);
  // Publishing first looks at the file, then sends the trail.
  const publish = async () => {
    release = null;
    const published = saveTrail();
    while (!release) await new Promise(resolve => setTimeout(resolve));
    return { published };
  };
  const first = await publish();
  edit(110);
  release();
  await first.published;
  out.publishNotice = document.getElementById('editor-toast').textContent;
  out.pickerName = document.getElementById('trail-picker').children[0].children[0].textContent;
  out.published = [out.sent, entry.trail.start.x, JSON.parse(editorState.version.published).start.x];
  out.later = [editorState.trail.start.x, editorState.version.edited, editorState.version.unpublished, readAutosave(entry.id)?.trail.start.x];
  const second = await publish();
  edit(120);
  selectEntry(1);
  const version = editorState.version;
  release();
  await second.published;
  out.departedNotice = document.getElementById('editor-toast').textContent;
  out.untouched = currentEntry() === other && editorState.version === version;
  selectEntry(0);
  out.reopened = [editorState.trail.start.x, editorState.version.unpublished];

  // A draft can differ from the shipped ride even before the next edit.
  const { trailHash } = await import('../../js/trail-hash.js');
  entry.source = 'official';
  entry.hash = trailHash(entry.trail);
  const dialog = document.getElementById('publish-confirm');
  const impact = document.getElementById('publish-impact');
  dialog.showModal = () => dialog.dispatch('close');
  saveDraft();
  await saveTrail();
  out.rideImpact = [impact.classList.contains('changed'), impact.textContent];
  entry.source = 'bonus';
  editorState.trail.weather.sun = 0.5;
  edit(entry.trail.start.x);
  await saveTrail();
  out.sceneryImpact = [impact.classList.contains('changed'), impact.textContent];

  // The file changes outside the editor.
  const { followTrailFile } = await import('../../js/editor/trails.js');
  const { listDrafts } = await import('../../js/editor/drafts.js');
  const asked = document.getElementById('file-changed');
  let asks = 0, answer = 'keep';
  asked.showModal = () => { asks++; asked.returnValue = answer; asked.dispatch('close'); };
  const change = x => { onDisk = structuredClone(entry.trail); onDisk.start.x = x; };
  const follow = async () => [await followTrailFile(), editorState.trail.start.x, asks];
  onDisk = structuredClone(entry.trail);
  out.fileKept = [await follow(), await follow()];
  change(200);
  out.fileKept.push(await follow(), await follow());
  answer = 'load';
  change(210);
  const mine = editorState.trail.start.x;
  out.fileLoaded = [await follow(), listDrafts(entry.id)[0].trail.start.x === mine, editorState.version.unpublished, entry.trail.start.x];
  change(220);
  out.fileFollowed = await follow();
  document.getElementById('undo').click();
  out.fileUndone = [editorState.trail.start.x, editorState.version.unpublished];
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// Precise interactions on a plain slab, reported on their own because the
// generic gestures below scramble the trail.
if (kind === 'interact') {
  // Find the camera: an apple placed at screen 0,0 lands at the camera's world
  // position (zoom is 1). The placement is undone, so it leaves no trace.
  toolButton('apple').click();
  fire('pointerdown', { clientX: 0, clientY: 0 });
  fire('pointerup');
  const probe = current().apples.at(-1);
  cameraX = probe.x;
  cameraY = probe.y;
  document.getElementById('undo').click();
  toolButton('select').click();

  const out = {};
  const undo = document.getElementById('undo');
  fire('pointerdown', world(400, 450));
  fire('pointerup');
  out.clickLeavesNoUndo = undo.disabled === true;

  // The version chip says "edited" once a drag is let go, not while it is
  // held, even through a pause longer than the autosave delay. `current()`
  // would flush it, so it isn't used.
  const versionLabel = () => document.getElementById('version-label').textContent;
  out.labelBeforeDrag = versionLabel();
  fire('pointerdown', world(400, 450));
  fire('pointermove', world(420, 450));
  await new Promise(resolve => setTimeout(resolve, 1300));
  out.labelMidDrag = versionLabel();
  fire('pointerup');
  out.labelAfterDrag = versionLabel();
  undo.click();
  out.labelAfterUndo = versionLabel();

  // A cut straight through the slab splits it into two blocks.
  toolButton('cut').click();
  fire('pointerdown', world(380, 250));
  for (const [x, y] of [[420, 250], [420, 650], [380, 650]]) fire('pointermove', world(x, y));
  fire('pointerup');
  out.splitBlocks = current().terrainBlocks.map(block => Object.keys(block).sort().join(','));

  // The tools stay active after a shape, so go back to Select before moving
  // corners, or the next drag draws another cut instead.
  toolButton('select').click();
  // Each piece is its own block, so clicking one selects only that one.
  drag([600, 450], [600, 450]);
  out.splitSelectsOne = document.getElementById('selection-title').textContent;

  // Dragging the right-hand piece's top-right corner must move that corner
  // and leave the left piece alone.
  const outline = block => block.outer.nodes.map(node => [Math.round(node.x), Math.round(node.y)]);
  const pieces = () => {
    const list = current().terrainBlocks.slice(0, 2);
    const left = list.find(block => block.outer.nodes.some(node => node.x < 100));
    return { left: outline(left), right: outline(list.find(block => block !== left)) };
  };
  const before = pieces();
  drag([800, 300], [830, 270]);
  const after = pieces();
  out.leftUntouched = JSON.stringify(before.left) === JSON.stringify(after.left);
  out.rightMoved = after.right.some(([x, y]) => x === 830 && y === 270);

  // Escape abandons a cut that is still being drawn.
  toolButton('cut').click();
  const blocksBefore = JSON.stringify(current().terrainBlocks);
  fire('pointerdown', world(100, 350));
  for (const [x, y] of [[200, 350], [200, 450], [100, 450]]) fire('pointermove', world(x, y));
  key('Escape');
  fire('pointerup');
  out.escapeCancels = JSON.stringify(current().terrainBlocks) === blocksBefore;

  // Shift-click builds a multi-selection, and dragging it moves both blocks.
  // Alt makes a rectangle, since a plain two-point drag is a freehand line.
  toolButton('block').click();
  drag([1000, 300], [1200, 500], { altKey: true });
  toolButton('select').click();
  const count = current().terrainBlocks.length;
  drag([200, 450], [200, 450]);
  fire('pointerdown', { ...world(1100, 400), shiftKey: true });
  fire('pointerup');
  out.multiTitle = document.getElementById('selection-title').textContent;
  const leftBefore = current().terrainBlocks[0].outer.nodes[0].x;
  const newBefore = current().terrainBlocks[count - 1].outer.nodes[0].x;
  drag([1100, 400], [1150, 400]);
  out.multiMoved = current().terrainBlocks[0].outer.nodes[0].x === leftBefore + 50
    && current().terrainBlocks[count - 1].outer.nodes[0].x === newBefore + 50;
  key('Delete');
  out.multiDeleted = current().terrainBlocks.length === count - 2;

  // Shift-dragging a point locks it to 15 degree steps from a neighbour, and to the grid.
  toolButton('block').click();
  drag([100, 100], [300, 300], { altKey: true });
  toolButton('select').click();
  const ring = () => current().terrainBlocks.at(-1).outer.nodes;
  const corner = () => ring().reduce((best, node) => Math.hypot(node.x - 300, node.y - 300) < Math.hypot(best.x - 300, best.y - 300) ? node : best);
  const cornerId = corner().id;
  const cornerIndex = ring().findIndex(node => node.id === cornerId);
  const grab = ring()[cornerIndex];
  const from = { x: grab.x, y: grab.y };
  fire('pointerdown', world(from.x, from.y));
  fire('pointermove', { ...world(from.x + 73, from.y + 12), shiftKey: true });
  const snapped = ring()[cornerIndex];
  const neighbours = [ring()[(cornerIndex + 3) % 4], ring()[(cornerIndex + 1) % 4]];
  const stepFrom = neighbour => {
    const angle = Math.atan2(snapped.y - neighbour.y, snapped.x - neighbour.x) * 180 / Math.PI / 15;
    return Math.abs(angle - Math.round(angle)) < 1e-6;
  };
  out.snapAngle = neighbours.some(stepFrom);
  out.snapGrid = snapped.x % 50 === 0 || snapped.y % 50 === 0;
  out.snapMoved = snapped.x !== from.x || snapped.y !== from.y;
  // Releasing Shift mid-drag gives the pointer its exact position back.
  for (const handler of windowListeners.get('keyup') || []) handler({ type: 'keyup', key: 'Shift', shiftKey: false, preventDefault() {} });
  out.releaseExact = ring()[cornerIndex].x === from.x + 73 && ring()[cornerIndex].y === from.y + 12;
  // Pressing it again snaps again.
  for (const handler of windowListeners.get('keydown') || []) handler({ type: 'keydown', key: 'Shift', shiftKey: true, preventDefault() {} });
  out.repressSnaps = ring()[cornerIndex].x === snapped.x && ring()[cornerIndex].y === snapped.y;
  fire('pointerup');
  // With snapping off and no Shift, the point goes exactly where the pointer does.
  const plainFrom = { ...ring()[cornerIndex] };
  fire('pointerdown', world(plainFrom.x, plainFrom.y));
  fire('pointermove', world(plainFrom.x + 7, plainFrom.y + 3));
  fire('pointerup');
  out.plainExact = ring()[cornerIndex].x === plainFrom.x + 7 && ring()[cornerIndex].y === plainFrom.y + 3;
  // Pressing Alt mid-drag swaps the block for a copy, and letting go of it
  // takes the copy away and drags the original again.
  const altCount = current().terrainBlocks.length;
  const altBlock = () => current().terrainBlocks[altCount - 1].outer.nodes[0];
  const altFrom = { ...altBlock() };
  const altKey = (type, down) => {
    for (const handler of windowListeners.get(type) || [])
      handler({ type, key: 'Alt', altKey: down, shiftKey: false, preventDefault() {} });
  };
  fire('pointerdown', world(200, 200));
  fire('pointermove', world(240, 210));
  altKey('keydown', true);
  out.altPressCopies = current().terrainBlocks.length === altCount + 1
    && altBlock().x === altFrom.x && current().terrainBlocks.at(-1).outer.nodes[0].x === altFrom.x + 40;
  altKey('keyup', false);
  out.altReleaseRestores = current().terrainBlocks.length === altCount
    && altBlock().x === altFrom.x + 40 && altBlock().y === altFrom.y + 10;
  fire('pointerup');

  // Outlines are only reshaped on purpose. A fresh square, away from the rest.
  toolButton('block').click();
  drag([2000, 100], [2200, 300], { altKey: true });
  toolButton('select').click();
  const square = () => current().terrainBlocks.at(-1).outer.nodes.map(node => [node.x, node.y]);
  const top = () => Math.min(...square().map(([, y]) => y));
  const left = () => Math.min(...square().map(([x]) => x));
  const deselect = () => { fire('pointerdown', world(2600, 900)); fire('pointerup'); };
  const shifted = (before, dy, moved) => square().every(([x, y], index) =>
    x === before[index][0] && y === before[index][1] + (moved(before[index]) ? dy : 0));
  // A press just outside an edge of a block that isn't selected takes the whole block.
  deselect();
  let held = square();
  drag([2100, top() - 4], [2100, top() - 24]);
  out.closedEdgeMovesBlock = shifted(held, -20, () => true);
  // Once it is selected, the same press takes the edge.
  held = square();
  const edgeY = top();
  drag([2100, edgeY - 4], [2100, edgeY - 24]);
  out.openEdgeMovesEdge = shifted(held, -20, ([, y]) => y === edgeY);
  // On a block that isn't selected, a point is only grabbed on its dot.
  deselect();
  held = square();
  drag([left() + 8, top() + 6], [left() + 8, top() + 26]);
  out.pointNeedsDot = shifted(held, 20, () => true);
  // Escape mid-drag puts it all back and leaves no undo step.
  const undoSteps = editorState.history.length;
  held = square();
  fire('pointerdown', world(left() + 100, top() + 100));
  fire('pointermove', world(left() + 160, top() + 140));
  key('Escape');
  fire('pointermove', world(left() + 200, top() + 200));
  fire('pointerup');
  out.escapeCancelsDrag = JSON.stringify(square()) === JSON.stringify(held)
    && editorState.history.length === undoSteps;
  // The point or edge a press would grab is highlighted, and nothing else.
  deselect();
  fire('pointermove', world(left(), top()));
  runFrames();
  out.hoverPoint = editorState.hoverOutline?.kind;
  fire('pointermove', world(left() + 100, top() - 4));
  runFrames();
  out.hoverClosedEdge = editorState.hoverOutline?.kind ?? null;
  fire('pointerdown', world(left() + 100, top() + 100));
  fire('pointerup');
  fire('pointermove', world(left() + 100, top() - 4));
  runFrames();
  out.hoverOpenEdge = editorState.hoverOutline?.kind;
  out.errors = [];
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// Without the dev server a file trail can't be saved, so it can't be renamed
// or keep drafts either.
if (kind === 'readonly') {
  const { currentEntry } = await import('../../js/editor/trails.js');
  const { listDrafts } = await import('../../js/editor/drafts.js');
  const hidden = id => document.getElementById(id).hidden === true;
  const out = {
    errors: [],
    renameHidden: hidden('rename-trail'),
    draftHidden: hidden('save-draft') && hidden('versions-save-draft'),
    deleteHidden: hidden('delete-trail'),
    fieldsLocked: ['selection-fieldset', 'trail-fields'].every(id => document.getElementById(id).disabled === true),
    toolsLocked: toolButton('block').disabled === true &&
      ['select', 'pan', 'measure'].every(name => toolButton(name).disabled === false),
  };
  // Every way of changing the trail is tried, and none of them does.
  const before = current();
  key('d');
  const zoom = editorState.zoom;
  editorState.zoom = 2;
  fire('pointerdown', { clientX: 100, clientY: 300 });
  fire('pointermove', { clientX: 580, clientY: 160, buttons: 1 });
  fire('pointerup', { clientX: 580, clientY: 160 });
  runFrames();
  out.ruler = context.calls.filter(([name]) => name === 'fillText').map(([, label]) => label);
  out.measured = editorState.history.length === 0 && !editorState.version.edited &&
    JSON.stringify(current()) === JSON.stringify(before);
  key('Escape');
  out.cleared = !editorState.measurement && editorState.tool === 'select';
  editorState.zoom = zoom;
  key('k');
  out.noRide = editorState.tool === 'select' && document.getElementById('editor-toast').textContent.includes('Playtest');
  toolButton('apple').click();
  fire('pointerdown', { clientX: 300, clientY: 300 });
  fire('pointerup');
  out.toolRefused = toolButton('select').classList.contains('active');
  key('a', { code: 'KeyA', metaKey: true });
  out.selectsAll = Boolean(document.getElementById('selection-fields').hidden === false);
  for (let x = 0; x <= 1200; x += 150)
    for (let y = 0; y <= 800; y += 200) drag([x, y], [x + 60, y + 40]);
  key('a', { code: 'KeyA', metaKey: true });
  for (const name of ['ArrowRight', 'ArrowUp', '[', ']']) key(name, { code: name });
  key('x', { code: 'KeyX' });
  key('r', { code: 'KeyR' });
  key('Delete', { code: 'Delete' });
  for (const code of ['KeyB', 'KeyA', 'KeyP', 'KeyW']) key('', { code });
  canvas.dispatch('dblclick', { clientX: 400, clientY: 400 });
  key('s', { code: 'KeyS', metaKey: true });
  out.unchanged = JSON.stringify(current()) === JSON.stringify(before);
  out.drafts = listDrafts(currentEntry().id).length;
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// A validation message about one item takes the author to it.
if (kind === 'warned') {
  const { editor } = await import('../../js/editor/state.js');
  flushInspector();
  const out = { errors: [] };
  editor.cameraX = -5000;
  const button = document.getElementById('validation-list').children
    .flatMap(item => item.children)
    .find(child => child.tagName?.toLowerCase() === 'button');
  out.clickable = Boolean(button);
  button?.click();
  out.sameWarning = document.getElementById('validation-list').children.some(item => item.children.includes(button));
  out.selection = editor.selection;
  out.centredX = editor.cameraX + 1200 / 2 / editor.zoom;
  const issues = document.getElementById('selection-issues');
  out.issuesShown = issues.hidden === false;
  out.issues = issues.children.map(item => item.textContent);
  // Nothing selected, nothing listed.
  editor.selection = null;
  flushInspector();
  const { syncInspector } = await import('../../js/editor/inspector.js');
  syncInspector();
  out.issuesHiddenAfter = issues.hidden === true;
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// The Water tool: drawing, clicking, moving, resizing and deleting a body.
if (kind === 'water') {
  toolButton('apple').click();
  fire('pointerdown', { clientX: 0, clientY: 0 });
  fire('pointerup');
  const probe = current().apples.at(-1);
  cameraX = probe.x;
  cameraY = probe.y;
  document.getElementById('undo').click();

  const out = { errors: [] };
  const water = () => current().water || [];
  // A drag draws the dragged rectangle; the top is the surface.
  toolButton('water').click();
  drag([1000, 200], [1200, 260]);
  out.drawn = water()[0];
  out.drawnSelected = /WATER/i.test(document.getElementById('selection-title').textContent);
  out.depthRowShown = document.getElementById('selection-water-depth-row').hidden === false;
  // A click adds nothing: water is always drawn.
  drag([400, 250], [400, 250]);
  out.afterClick = water().length;
  drag([280, 250], [520, 282]);
  // Its handle is the middle of the surface, so Select drags it from there.
  toolButton('select').click();
  drag([1100, 200], [1150, 180]);
  out.moved = water()[0];
  // Clicking open water selects the body.
  drag([400, 260], [400, 260]);
  out.clickSelects = /WATER/i.test(document.getElementById('selection-title').textContent);
  // Deepening it in the inspector keeps the surface and says it is deep now.
  const depth = document.getElementById('selection-water-depth');
  depth.value = '120';
  depth.dispatch('change');
  out.deepened = water()[1];
  out.deepHint = document.getElementById('selection-water-hint').textContent;
  // New water stays in. Each side is told to pour by itself, and then says what
  // comes of it; the front takes a width and a position as well.
  const tick = (id, on) => {
    const box = document.getElementById(`selection-water-pour-${id}`);
    box.checked = on;
    box.dispatch('change');
  };
  out.poursAtFirst = ['left', 'right', 'front'].map(id => document.getElementById(`selection-water-pour-${id}`).checked);
  out.flowAtFirst = document.getElementById('selection-water-flow').hidden;
  tick('left', true);
  out.pourLeft = [water()[1].pourLeft, water()[1].pourRight];
  out.sideHints = ['left', 'right'].map(side => document.getElementById(`selection-water-${side}-hint`).textContent);
  tick('left', false);
  tick('front', true);
  out.frontAtFirst = water()[1].spill;
  const width = document.getElementById('selection-water-spill-width');
  width.value = '60';
  width.dispatch('change');
  const position = document.getElementById('selection-water-spill-position');
  position.value = '80';
  position.dispatch('input');
  position.dispatch('change');
  out.front = water()[1].spill;
  width.value = '0';
  width.dispatch('change');
  out.narrowest = water()[1].spill?.width;
  const flows = document.getElementById('selection-water-flows-on');
  out.flowShown = !document.getElementById('selection-water-flow').hidden && flows.checked === false;
  flows.checked = true;
  flows.dispatch('change');
  out.flowsOn = water()[1].flowsOn;
  flows.checked = false;
  flows.dispatch('change');
  out.flowStopped = !('flowsOn' in water()[1]);
  tick('front', false);
  out.stillAfter = ['pourLeft', 'pourRight', 'spill'].every(setting => !(setting in water()[1]));
  // It can be lava, and its level can climb, which shows the settings for it.
  const set = (id, value, event = 'change') => {
    const field = document.getElementById(`selection-water-${id}`);
    if (typeof value === 'boolean') field.checked = value;
    else field.value = value;
    field.dispatch(event);
  };
  const shown = id => !document.getElementById(`selection-water-${id}`).hidden;
  set('kind', 'lava');
  out.lava = [water()[1].kind, document.getElementById('selection-water-hint').textContent];
  // Lava throws fireballs, added one at a time, which water never does.
  const click = id => document.getElementById(`selection-water-fireball-${id}`).click();
  out.fireballsShown = [shown('fireballs'), shown('fireball-settings')];
  click('add');
  click('add');
  set('fireball-position', '25', 'input');
  set('fireball-position', '25');
  set('fireball-height', '600');
  set('fireball', '0');
  set('fireball-every', '5');
  out.fireballs = water()[1].fireballs;
  out.fireballHint = document.getElementById('selection-water-fireball-hint').textContent;
  click('remove');
  out.fireballsLeft = water()[1].fireballs.map(({ height }) => height);
  set('kind', 'water');
  out.fireballsGone = !shown('fireballs') && !('fireballs' in water()[1]);
  out.riseAtFirst = shown('rise');
  set('rises', true);
  set('rise-height', '300');
  set('rise-speed', '50');
  set('rise-delay', '4');
  out.rising = [shown('rise'), water()[1].rise, document.getElementById('selection-water-rise-hint').textContent];
  set('rises', false);
  out.stillWater = ['kind', 'rise'].every(setting => !(setting in water()[1]));
  // Falling water, clicked, selects the pool it comes from.
  const { editor } = await import('../../js/editor/state.js');
  const { groundY } = await import('../../js/editor/render.js');
  const { hitTest } = await import('../../js/editor/hit-test.js');
  const top = Math.round(groundY(600)) - 100;
  editor.trail.water.push({ x: 500, y: top, width: 200, depth: 10, spill: { width: 60, position: 50 } });
  out.fallSelects = hitTest({ x: 600, y: top + 60 });
  out.besideIt = hitTest({ x: 520, y: top + 60 });
  editor.trail.water.pop();
  key('Delete');
  out.afterDelete = water().length;
  document.getElementById('undo').click();
  out.afterUndo = water().length;
  // A tool picked with its button keeps focus there, and the shortcuts still answer.
  toolButton('select').click();
  document.activeElement = toolButton('select');
  for (const handler of windowListeners.get('keydown') || []) handler({ key: 'c', code: 'KeyC', preventDefault() {}, getModifierState: () => false });
  out.toolAfterButton = editorState.tool;
  // A tool key goes by the letter on it: on a French keyboard A sits where a
  // US one has Q, and a Russian one types no Latin letters at all.
  for (const handler of windowListeners.get('keydown') || []) handler({ key: 'a', code: 'KeyQ', preventDefault() {}, getModifierState: () => false });
  out.toolByLetter = [editorState.tool];
  for (const handler of windowListeners.get('keydown') || []) handler({ key: 'с', code: 'KeyC', preventDefault() {}, getModifierState: () => false });
  out.toolByLetter.push(editorState.tool);
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// Turning blocks, props and mixed selections with the rotate handle, R and
// the inspector.
if (kind === 'rotate') {
  toolButton('apple').click();
  fire('pointerdown', { clientX: 0, clientY: 0 });
  fire('pointerup');
  const probe = current().apples.at(-1);
  cameraX = probe.x;
  cameraY = probe.y;
  document.getElementById('undo').click();
  toolButton('select').click();

  const { rotateHandle } = await import('../../js/editor/rotate.js');
  const out = { errors: [] };
  const undo = document.getElementById('undo');
  const bounds = block => {
    const xs = block.outer.nodes.map(node => node.x), ys = block.outer.nodes.map(node => node.y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  // Grab the knob and swing it a quarter turn clockwise about the pivot.
  const turnHandle = (pivot, degrees, extra = {}) => {
    const knob = rotateHandle();
    const radius = Math.hypot(knob.x - pivot[0], knob.y - pivot[1]);
    const from = Math.atan2(knob.y - pivot[1], knob.x - pivot[0]) + degrees * Math.PI / 180;
    fire('pointerdown', world(knob.x, knob.y));
    fire('pointermove', { ...world(pivot[0] + Math.cos(from) * radius, pivot[1] + Math.sin(from) * radius), ...extra });
    fire('pointerup');
  };

  // The 800 by 300 slab turns about its centre into a 300 by 800 one.
  drag([200, 450], [200, 450]);
  out.blockRowShown = document.getElementById('arrange-rotate').hidden === false;
  out.blockHandle = Boolean(rotateHandle());
  const slab = bounds(current().terrainBlocks[0]);
  turnHandle([400, 450], 90);
  out.blockTurned = bounds(current().terrainBlocks[0]);
  undo.click();
  out.oneUndo = JSON.stringify(bounds(current().terrainBlocks[0])) === JSON.stringify(slab);
  // The inspector's quarter-turn button does the same.
  document.getElementById('rotate-cw').click();
  out.buttonTurned = bounds(current().terrainBlocks[0]);
  undo.click();

  // A lone prop has its own Rotation field and turns about its anchor.
  drag([600, 290], [600, 290]);
  out.propTitle = document.getElementById('selection-title').textContent;
  out.propFieldShown = document.getElementById('selection-rotation-row').hidden === false;
  out.propButtonsHidden = document.getElementById('arrange-rotate').hidden === true;
  turnHandle([600, 300], 20, { shiftKey: true });
  out.snapped = current().props[0].rotation;
  undo.click();
  turnHandle([600, 300], 20);
  out.free = current().props[0].rotation;
  undo.click();
  out.undone = current().props[0].rotation;
  key('r', { code: 'KeyR' });
  out.keyR = current().props[0].rotation;
  key('R', { code: 'KeyR', shiftKey: true });
  key('R', { code: 'KeyR', shiftKey: true });
  out.keyShiftR = current().props[0].rotation;
  const field = document.getElementById('selection-rotation');
  field.value = '200';
  field.dispatch('change');
  out.fieldWrapped = current().props[0].rotation;
  field.value = '0';
  field.dispatch('change');
  out.fieldCleared = 'rotation' in current().props[0];

  // Turning everything orbits the start and water without turning them.
  const before = current();
  key('a', { metaKey: true, code: 'KeyA' });
  document.getElementById('rotate-cw').click();
  const after = current();
  out.startFacing = after.start.facing === before.start.facing;
  out.startMoved = after.start.x !== before.start.x;
  out.waterShape = after.water[0].width === 200 && after.water[0].depth === 60;
  out.waterMoved = after.water[0].x !== before.water[0].x;
  out.propTurned = after.props[0].rotation;
  undo.click();

  // Water alone has no handle.
  key('Escape');
  drag([1100, 230], [1100, 230]);
  out.waterTitle = document.getElementById('selection-title').textContent;
  out.waterHandle = rotateHandle();
  out.waterRowHidden = document.getElementById('arrange-rotate').hidden === true;
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// Editing a group's props and spikes together from the inspector and keys.
if (kind === 'group') {
  const { editor } = await import('../../js/editor/state.js');
  const { syncInspector } = await import('../../js/editor/inspector.js');
  const field = id => document.getElementById(id);
  const out = {};
  const undo = field('undo');
  const select = () => {
    editor.selection = {
      kind: 'items',
      items: [0, 1, 2].map(index => ({ type: 'prop', index }))
        .concat([0, 1].map(index => ({ type: 'spike', index }))),
    };
    syncInspector();
  };
  const set = (id, value) => {
    field(id).value = value;
    field(id).dispatch('change');
  };
  select();
  out.rowsShown = ['prop-type', 'layer', 'radius', 'spin']
    .every(name => field(`selection-${name}-row`).hidden === false) && field('arrange-facing').hidden === false;
  out.mixed = ['prop-type', 'layer', 'radius', 'spin'].map(name => field(`selection-${name}`).value);
  // The sign can't flip, so only the ladder and the wheelbarrow count: one
  // faces each way, so neither arrow is lit.
  out.flipMixed = ['face-left', 'face-right'].some(id => field(id).classList.contains('active')) ? 'lit' : '';

  set('selection-layer', 'front');
  out.layers = current().props.map(prop => prop.layer);
  out.layerShared = field('selection-layer').value;
  undo.click();
  out.layersUndone = current().props.map(prop => prop.layer);

  field('face-left').click();
  out.flips = current().props.map(prop => Boolean(prop.flip));
  undo.click();

  set('selection-prop-type', 'pine');
  out.types = current().props.map(prop => prop.type);
  undo.click();
  select();

  set('selection-radius', '40');
  out.radii = current().spikes.map(spike => spike.radius);
  undo.click();
  select();
  // Clearing a Mixed field changes nothing.
  set('selection-radius', '');
  out.radiiCleared = current().spikes.map(spike => spike.radius);
  set('selection-spin', '-0.5');
  out.spins = current().spikes.map(spike => spike.spin);
  undo.click();
  select();

  // X flips the group, and again unflips it, once all of them are flipped.
  key('x', { code: 'KeyX' });
  out.keyFlip = current().props.map(prop => Boolean(prop.flip));
  key('x', { code: 'KeyX' });
  out.keyUnflip = current().props.map(prop => Boolean(prop.flip));
  key(']');
  out.cycled = current().props.map(prop => prop.type);
  undo.click();
  undo.click();
  undo.click();

  // Selecting from the Objects panel: Cmd/Ctrl-click toggles, Shift-click adds a range.
  const groupRow = name => document.getElementById('object-groups').children[['terrain', 'back', 'backProps', 'frontProps', 'water', 'spikes', 'apples'].indexOf(name)];
  const rowName = (group, index) => groupRow(group).children[1].children[index].children[0];
  // The list reveals what is already selected, so a group may be open.
  const openGroup = name => {
    if (groupRow(name).children.length < 2) groupRow(name).children[0].children[0].click();
  };
  const picked = () => editor.selection?.kind === 'items'
    ? editor.selection.items.map(item => `${item.type}${item.index}`)
    : editor.selection ? [`${editor.selection.kind}${editor.selection.index}`] : [];
  openGroup('spikes');
  rowName('spikes', 0).click();
  out.listPlain = picked();
  // A lone spike has no size.
  out.loneSizeHidden = field('selection-size-row').hidden === true;
  rowName('spikes', 1).dispatch('click', { metaKey: true });
  out.listAdded = picked();
  out.spikeSize = field('selection-size').textContent;
  rowName('spikes', 0).dispatch('click', { ctrlKey: true });
  out.listRemoved = picked();
  openGroup('backProps');
  rowName('backProps', 0).click();
  rowName('backProps', 1).dispatch('click', { shiftKey: true });
  out.listRange = picked();

  // A block measures by its outline.
  editor.selection = { kind: 'block', blockIndex: 0 };
  syncInspector();
  out.blockSize = [field('selection-width').value, field('selection-height').value].join(' × ');
  out.blockSizeEditable = field('selection-width-row').hidden === false && field('selection-size-row').hidden === true;
  out.blockTitle = field('selection-title').textContent;
  out.blockDelete = field('delete-selection').textContent;

  // Typing a width stretches the block from its left edge, as one undo step.
  const { selectionBox } = await import('../../js/editor/selection.js');
  const before = selectionBox();
  set('selection-width', '400');
  const after = selectionBox();
  out.resized = [after.left - before.left, after.right - after.left, after.bottom - after.top].map(Math.round);
  undo.click();
  editor.selection = { kind: 'block', blockIndex: 0 };
  syncInspector();
  out.resizeUndone = Math.round(selectionBox().right - selectionBox().left);
  // A size too small to ride or grab is held at the smallest the handles allow.
  set('selection-height', '0');
  out.heightFloor = Math.round(selectionBox().bottom - selectionBox().top);
  undo.click();

  // A point shows its kind and an edge its shape, never the other's.
  editor.selection = { kind: 'blockPoint', blockIndex: 0, boundaryIndex: 0, index: 1 };
  syncInspector();
  out.pointTitle = field('selection-title').textContent;
  out.pointRows = [field('selection-node-row').hidden, field('selection-edge-row').hidden, field('split-edge').hidden];
  out.pointDelete = field('delete-selection').textContent;
  editor.selection = { kind: 'blockEdge', blockIndex: 0, boundaryIndex: 0, index: 3 };
  syncInspector();
  out.edgeTitle = field('selection-title').textContent;
  out.edgeRows = [field('selection-node-row').hidden, field('selection-edge-row').hidden, field('split-edge').hidden];
  out.edgeDeleteHidden = field('delete-selection').hidden;
  // Split Edge puts a point halfway along it and selects that point.
  const points = () => current().terrainBlocks[0].outer.nodes.length;
  const pointsBefore = points();
  field('split-edge').click();
  out.split = [points() - pointsBefore, editor.selection?.kind, editor.selection?.index];
  undo.click();
  out.splitUndone = points() === pointsBefore;

  // Either handle of a smooth point turns the other to stay in line with it.
  const { updateSelectedPosition } = await import('../../js/editor/inspector.js');
  editor.selection = { kind: 'blockPoint', blockIndex: 0, boundaryIndex: 0, index: 1 };
  syncInspector();
  set('selection-node', 'smooth');
  const smoothNode = () => current().terrainBlocks[0].outer.nodes[1];
  out.smoothTurns = ['out', 'in'].map(side => {
    const { x, y } = smoothNode();
    editor.selection = { kind: 'blockHandle', blockIndex: 0, boundaryIndex: 0, index: 1, side };
    updateSelectedPosition(x, y - 30);
    const other = smoothNode()[side === 'out' ? 'in' : 'out'];
    return Math.abs(other[0] - x) < 1e-6 && other[1] > y;
  });
  undo.click();

  // Whole blocks are placed by the top-left of their box.
  editor.selection = { kind: 'block', blockIndex: 0 };
  syncInspector();
  const box = selectionBox();
  out.cornerShown = [Number(field('selection-x').value) === Math.round(box.left), Number(field('selection-y').value) === Math.round(box.top)];
  set('selection-x', String(Math.round(box.left) + 100));
  out.cornerMoved = Math.round(selectionBox().left - box.left);
  undo.click();

  // Flipping a block with a prop carries the prop across and turns it round.
  const prop = () => current().props[0];
  const propBefore = { ...prop() };
  editor.selection = { kind: 'items', items: [{ type: 'block', index: 0 }, { type: 'prop', index: 0 }] };
  syncInspector();
  const middle = (selectionBox().left + selectionBox().right) / 2;
  out.mirrorShown = field('arrange-mirror').hidden === false;
  field('mirror-horizontal').click();
  out.mirrored = [Math.round(prop().x - (2 * middle - propBefore.x)), Boolean(prop().flip) !== Boolean(propBefore.flip)];
  undo.click();
  // Lava flipped with a block throws its fireballs from the other side.
  const body = { x: box.left, y: box.top, width: 100, depth: 20, kind: 'lava', fireballs: [{ position: 20, height: 200, every: 3, delay: 1 }] };
  editor.trail.water.push(body);
  editor.selection = { kind: 'items', items: [{ type: 'block', index: 0 }, { type: 'water', index: editor.trail.water.length - 1 }] };
  syncInspector();
  field('mirror-horizontal').click();
  out.fireballMirrored = editor.trail.water.at(-1).fireballs[0].position;
  undo.click();
  editor.trail.water.pop();
  // X does the same; Shift+X on props alone does nothing.
  editor.selection = { kind: 'items', items: [{ type: 'block', index: 0 }, { type: 'prop', index: 0 }] };
  key('x', { code: 'KeyX' });
  out.keyMirrored = Math.round(prop().x - (2 * middle - propBefore.x));
  undo.click();
  editor.selection = { kind: 'prop', index: 0 };
  syncInspector();
  out.propMirrorHidden = field('arrange-mirror').hidden === true;
  // A lone prop that faces a way shows its arrows, and Delete names it.
  out.loneProp = [field('arrange-facing').hidden === false, field('face-right').classList.contains('active'), field('delete-selection').textContent];
  // The start faces left or right with the same arrows, and X turns it round.
  editor.selection = { kind: 'start' };
  syncInspector();
  field('face-left').click();
  out.startFacing = [field('arrange-facing').hidden === false, current().start.facing, field('face-left').classList.contains('active')];
  key('x', { code: 'KeyX' });
  out.startFacing.push(current().start.facing);
  undo.click();
  undo.click();
  editor.selection = { kind: 'prop', index: 0 };
  syncInspector();
  const propsBefore = JSON.stringify(current().props);
  key('X', { code: 'KeyX', shiftKey: true });
  out.shiftXOnProp = JSON.stringify(current().props) === propsBefore;

  // To front puts a prop last in its list, where it is drawn over the others,
  // and the selection follows it; Cmd+Shift+[ sends it back.
  out.orderShown = field('arrange-order').hidden === false && field('selection-arrange-row').hidden === false;
  const first = JSON.stringify(current().props[0]);
  field('order-front').click();
  out.toFront = [JSON.stringify(current().props.at(-1)) === first, editor.selection?.index === current().props.length - 1];
  key('{', { code: 'BracketLeft', metaKey: true, shiftKey: true });
  out.toBack = [JSON.stringify(current().props[0]) === first, editor.selection?.index === 0];
  undo.click();
  undo.click();
  out.orderUndone = JSON.stringify(current().props) === propsBefore;

  // Named groups: Cmd+G makes one of the selected block and props.
  const groups = await import('../../js/editor/groups.js');
  const { outlineOpen } = await import('../../js/editor/hit-test.js');
  const { duplicateTarget, selectionItems } = await import('../../js/editor/selection.js');
  const { trailHash } = await import('../../js/trail-hash.js');
  const { normalizeTrail } = await import('../../js/trail-schema.js');
  // An Alt-drag records the undo step before it copies, so these do too.
  const { pushHistory } = await import('../../js/editor/history.js');
  const hashBefore = trailHash(current());
  const members = [{ type: 'block', index: 0 }, { type: 'prop', index: 0 }, { type: 'prop', index: 1 }];
  editor.selection = { kind: 'items', items: members };
  syncInspector();
  out.groupOffered = [field('group-selection').hidden, field('ungroup-selection').hidden];
  key('g', { code: 'KeyG', metaKey: true });
  out.grouped = [current().terrainBlocks[0].group, current().props[0].group, current().props[1].group, current().props[2].group ?? null];
  out.groupTitle = field('selection-title').textContent;
  out.groupNameField = [field('selection-group-row').hidden, field('selection-group').value];
  out.groupHashSame = trailHash(current()) === hashBefore;
  out.groupOutlineClosed = outlineOpen(0) === false;
  // A press on any member takes the whole group; a box takes it too.
  editor.selection = null;
  editor.selection = groups.selectionForHit({ kind: 'prop', index: 1 });
  out.pressTakesGroup = groups.selectedGroup();
  out.boxTakesGroup = groups.withWholeGroups([{ type: 'prop', index: 0 }]).length;
  // A double-click goes in: one member, its outline open, a hint to get out.
  groups.enterGroup({ kind: 'block', blockIndex: 0 });
  syncInspector();
  out.inside = [editor.selection?.kind, outlineOpen(0), field('selection-title').textContent, field('selection-group-hint').hidden, field('selection-group-row').hidden];
  // Inside, a press picks a member, not the group.
  out.insidePress = groups.selectionForHit({ kind: 'prop', index: 0 })?.kind;
  key('Escape');
  out.escapeOut = groups.selectedGroup();
  // Renaming it renames every member.
  set('selection-group', 'House');
  out.renamed = [current().terrainBlocks[0].group, current().props[1].group];
  // A copy of the whole group is a new group; a copy of one member stays in it.
  pushHistory();
  duplicateTarget({ kind: 'prop', index: 0 });
  out.copiedWhole = groups.groupNames();
  undo.click();
  groups.enterGroup({ kind: 'prop', index: 0 });
  pushHistory();
  duplicateTarget({ kind: 'prop', index: 0 });
  out.copiedMember = [current().props.at(-1).group, groups.groupNames()];
  undo.click();
  // A member selected inside its group can be taken out, the rest staying grouped.
  groups.enterGroup({ kind: 'prop', index: 0 });
  syncInspector();
  out.removeOffered = [field('remove-from-group').hidden, field('ungroup-selection').hidden];
  key('G', { code: 'KeyG', metaKey: true, shiftKey: true });
  out.removed = [current().props[0].group ?? null, current().terrainBlocks[0].group, current().props[1].group, selectionItems().length];
  undo.click();
  // The group survives a save and load, and Cmd+Shift+G breaks it up.
  const loaded = normalizeTrail(current());
  out.groupKept = [loaded.terrainBlocks[0].group, loaded.props[0].group];
  // A click on empty space first, which leaves the group.
  editor.selection = null;
  editor.selection = groups.selectionForHit({ kind: 'prop', index: 0 });
  key('G', { code: 'KeyG', metaKey: true, shiftKey: true });
  out.ungrouped = groups.groupNames().length === 0 && editor.selection?.items?.length === 3;

  // The mini map shows the trail, and M hides and shows it.
  out.minimap = [field('minimap').hidden];
  key('m', { code: 'KeyM' });
  out.minimap.push(field('minimap').hidden);
  key('m', { code: 'KeyM' });
  out.minimap.push(field('minimap').hidden);
  editor.trail.props = [[100, 80], [20, 20], [40, 30]].map(([x, y]) => ({ type: 'pine', x, y, layer: 'back' }));
  const props = [0, 1, 2].map(index => ({ type: 'prop', index }));
  editor.selection = { kind: 'items', items: props };
  syncInspector();
  const positions = () => editor.trail.props.map(({ x, y }) => [x, y]);
  field('space-across').click();
  out.spaced = positions();
  field('space-across').click();
  undo.click();
  out.spacingUndone = positions();
  field('space-down').click();
  out.spacedDown = positions();
  undo.click();
  field('align-row').click();
  out.aligned = positions();
  undo.click();
  editor.trail.props[1].group = editor.trail.props[2].group = 'Trees';
  syncInspector();
  out.twoUnits = !field('selection-align-row').hidden && field('selection-space-row').hidden;
  field('align-column').click();
  out.groupAligned = positions();
  undo.click();
  groups.enterGroup({ kind: 'prop', index: 1 });
  editor.selection = { kind: 'items', items: props.slice(1) };
  syncInspector();
  field('align-column').click();
  out.insideAligned = positions();
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}


// Drags snap to other things and the grid when they come close, as in Figma.
// Two rectangles are drawn far from the trail, so nothing else is in view.
if (kind === 'snap') {
  const { snappingOn } = await import('../../js/editor/magnet.js');
  const out = { errors: [] };
  const B = 100000;
  editorState.zoom = 1;
  editorState.cameraX = cameraX = B;
  editorState.cameraY = cameraY = B;
  setSnapping(true);
  const box = () => {
    const nodes = current().terrainBlocks.at(-1).outer.nodes;
    const xs = nodes.map(node => node.x - B), ys = nodes.map(node => node.y - B);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  };
  // A 100 square at 113, and an 80 square to the right of it, off the grid.
  toolButton('block').click();
  drag([B + 113, B + 113], [B + 213, B + 213], { altKey: true });
  drag([B + 313, B + 263], [B + 393, B + 343], { altKey: true });
  toolButton('select').click();
  fire('pointerdown', world(B + 353, B + 303));
  fire('pointerup');
  // Its left edge comes within 3 of the first square's and lines up with it;
  // its top is nowhere near anything, so it follows the pointer exactly.
  fire('pointerdown', world(B + 353, B + 303));
  fire('pointermove', world(B + 353 - 197, B + 303 + 30));
  out.guides = editorState.snapLines.map(({ axis, at }) => [axis, at - B]);
  fire('pointerup');
  out.aligned = box();
  out.guidesAfter = editorState.snapLines.length;
  // Cmd held, it goes exactly where the pointer does.
  fire('pointerdown', world(B + 160, B + 333));
  fire('pointermove', { ...world(B + 163, B + 333), metaKey: true });
  fire('pointerup');
  out.free = box();
  // Its top comes within 2 of a grid line and lands on it.
  fire('pointerdown', world(B + 160, B + 333));
  fire('pointermove', world(B + 160, B + 338));
  fire('pointerup');
  out.grid = box();
  // Shift keeps a mostly sideways move level.
  fire('pointerdown', world(B + 160, B + 340));
  fire('pointermove', { ...world(B + 360, B + 355), shiftKey: true });
  fire('pointerup');
  out.level = box();
  // A point dragged near the height of the first square's bottom corner
  // lines up with it.
  const corner = box();
  fire('pointerdown', world(B + corner.left, B + corner.top));
  fire('pointermove', world(B + corner.left, B + 215));
  fire('pointerup');
  out.pointY = current().terrainBlocks.at(-1).outer.nodes.map(node => node.y - B).sort((a, b) => a - b)[0];
  // A scale handle dragged to within 3 of the first square's right edge
  // stretches the block onto it, with a guide; Cmd held, it follows the
  // pointer.
  const { scaleFrame } = await import('../../js/editor/scale.js');
  const before = box();
  fire('pointerdown', world(B + before.left + 10, B + (before.top + before.bottom) / 2));
  fire('pointerup');
  const side = scaleFrame().handles.find(handle => handle.hx === -1 && handle.hy === 0);
  fire('pointerdown', { clientX: side.x - cameraX, clientY: side.y - cameraY });
  fire('pointermove', { clientX: side.x - cameraX + 213 + 3 - before.left, clientY: side.y - cameraY });
  out.scaleGuides = editorState.snapLines.map(({ axis, at }) => [axis, at - B]);
  fire('pointerup');
  out.scaled = box();
  const stretched = scaleFrame().handles.find(handle => handle.hx === -1 && handle.hy === 0);
  fire('pointerdown', { clientX: stretched.x - cameraX, clientY: stretched.y - cameraY });
  fire('pointermove', { clientX: stretched.x - cameraX - 9, clientY: stretched.y - cameraY, metaKey: true });
  fire('pointerup');
  out.scaledFree = box();
  // A block whose left edge bulges out to 60 left of its corners, on curve
  // handles reaching 80 out. Stretched from the right, its visible left edge
  // stays where it was, and the frame goes round the bulge, not the handles.
  const { flattenBoundary } = await import('../../js/terrain-geometry.js');
  const node = (id, x, y, inHandle, outHandle, edge = 'straight') =>
    ({ id, x: B + x, y: B + y, mode: 'corner', in: inHandle && [B + inHandle[0], B + inHandle[1]], out: outHandle && [B + outHandle[0], B + outHandle[1]], edge });
  editorState.trail.terrainBlocks.push({
    id: 'bulge', material: 'rock', inner: [],
    outer: { id: 'bulge-outer', nodes: [
      node('q1', 500, 400, [420, 430], null), node('q2', 700, 400, null, null),
      node('q3', 700, 500, null, null), node('q4', 500, 500, null, [420, 470], 'curve'),
    ] },
  });
  const visibleLeft = () => Math.min(...flattenBoundary(current().terrainBlocks.at(-1).outer).points.map(([x]) => x)) - B;
  editorState.selection = { kind: 'block', blockIndex: editorState.trail.terrainBlocks.length - 1 };
  out.bulgeLeft = [visibleLeft()];
  const frame = scaleFrame();
  out.bulgeFrameGaps = [B + out.bulgeLeft[0] - frame.frame.left, frame.frame.right - (B + 700)];
  const right = frame.handles.find(handle => handle.hx === 1 && handle.hy === 0);
  setSnapping(false);
  fire('pointerdown', { clientX: right.x - cameraX, clientY: right.y - cameraY });
  fire('pointermove', { clientX: right.x - cameraX + 100, clientY: right.y - cameraY });
  fire('pointerup');
  setSnapping(true);
  out.bulgeLeft.push(visibleLeft());
  // Escape backs out, then asks, and a second press while it asks leaves the
  // editor by its back link. Presses straight after one another never ask, so
  // a run of them to deselect stays in the editor.
  let now = 0;
  performance.now = () => now;
  let left = 0;
  document.querySelector('.back-game').addEventListener('click', () => left++);
  const toast = document.getElementById('editor-toast');
  const escape = (after) => { now += after; key('Escape'); };
  escape(10000);
  escape(200);
  escape(200);
  escape(200);
  out.escapeRun = [editorState.selection, left, toast.textContent.includes('Press Esc again')];
  escape(1000);
  out.escapeAsks = [left, toast.hidden === false && toast.textContent.includes('Press Esc again')];
  escape(5000);
  out.escapeAsksAgain = left;
  // Held down, Escape repeats, and a repeat doesn't answer the question.
  now += 300;
  key('Escape', { repeat: true });
  out.escapeRepeatStays = left;
  // Another message in the question's place takes the question back.
  now += 300;
  key('n', { code: 'KeyN' });
  key('n', { code: 'KeyN' });
  escape(300);
  out.escapeAfterOtherMessage = [left, toast.textContent.includes('Press Esc again')];
  escape(300);
  out.escapeLeaves = left;
  // N turns snapping off, and on again.
  key('n', { code: 'KeyN' });
  out.offByKey = snappingOn() === false;
  key('n', { code: 'KeyN' });
  out.onByKey = snappingOn() === true;
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// A roof or cave ceiling placed or dragged over something standing on the
// ground must not lift it onto the new top.
// Locking a group or an item in the Objects panel, and what it then refuses.
if (kind === 'locks') {
  const { editor } = await import('../../js/editor/state.js');
  // Find the camera as the interact checks do.
  toolButton('apple').click();
  fire('pointerdown', { clientX: 0, clientY: 0 });
  fire('pointerup');
  const probe = current().apples.at(-1);
  cameraX = probe.x;
  cameraY = probe.y;
  document.getElementById('undo').click();
  toolButton('select').click();

  const out = { errors: [] };
  const title = () => document.getElementById('selection-title').textContent;
  const LOCK_KEYS = ['terrain', 'back', 'backProps', 'frontProps', 'water', 'spikes', 'apples'];
  const groupRow = key => document.getElementById('object-groups').children[LOCK_KEYS.indexOf(key)];
  // A group's row holds its name, then its hide button, then its lock.
  const groupHide = key => groupRow(key).children[0].children[1];
  const groupLock = key => groupRow(key).children[0].children[2];
  const box = () => {
    drag([1000, 100], [1400, 500]);
    return editor.selection;
  };

  // Unlocked, a press on the back wall takes the back wall.
  drag([1100, 100], [1100, 100]);
  out.unlockedTakesWall = title();
  editor.selection = null;

  out.groupCount = document.getElementById('object-groups').children.length;
  groupLock('back').click();
  // A group lock belongs to this trail alone.
  out.groupLockKeys = [...localStorage.store.keys()].filter(name => name.includes('locked-groups'));
  // Locked, the same press draws a box, which takes only the apple.
  out.boxOverWall = box()?.kind ?? null;
  // The apple's group shows it is selected, opens to show it, and names it.
  out.appleGroupMarked = groupRow('apples').children[0].classList.contains('selected');
  out.appleRevealed = groupRow('apples').children.length === 2;
  out.appleTitle = title();
  key('a', { code: 'KeyA', metaKey: true });
  out.selectAllBlocks = (editor.selection.items || []).filter(item => item.type === 'block').map(item => item.index);
  // The Block tool can't add to a locked group.
  const { toolSettings } = await import('../../js/editor/tools.js');
  toolButton('block').click();
  toolSettings.block.layer = 'back';
  const blocksBefore = current().terrainBlocks.length;
  drag([1000, 700], [1200, 800], { altKey: true });
  out.blockRefused = current().terrainBlocks.length === blocksBefore;
  toolSettings.block.layer = 'terrain';
  toolButton('select').click();

  // Unlocking the group, then locking only the apple.
  groupLock('back').click();
  const appleRow = groupRow('apples').children[1].children[0];
  out.appleName = appleRow.children[0].textContent;
  appleRow.children[2].click();
  editor.selection = null;
  // Cmd draws a box even over the (now unlocked) back wall.
  drag([1150, 250], [1250, 350], { metaKey: true });
  out.lockedAppleBoxed = editor.selection?.kind ?? null;
  out.notInFile = !/"locked"|"lock"/.test(JSON.stringify(current()));

  // Locking what is selected lets go of it.
  drag([200, 450], [200, 450]);
  out.slabSelected = editor.selection?.kind ?? null;
  groupLock('terrain').click();
  out.releasedOnLock = editor.selection;
  groupLock('terrain').click();

  // The buttons above the groups that hide and lock everything: off, on, or
  // "mixed" while only some is, when a click flags everything first.
  const everythingButton = kind => document.getElementById('flag-everything').children[kind === 'hide' ? 0 : 1];
  const everything = kind => everythingButton(kind).getAttribute('aria-pressed');
  const letGo = kind => {
    if (everything(kind) === 'false') return;
    if (everything(kind) === 'mixed') everythingButton(kind).click();
    everythingButton(kind).click();
  };
  out.lockEverything = [everything('lock')];
  everythingButton('lock').click();
  out.lockEverything.push(everything('lock'), LOCK_KEYS.every(key => groupLock(key).getAttribute('aria-pressed') === 'true'));
  everythingButton('lock').click();
  out.lockEverything.push(everything('lock'));

  // The inspector's lock button, and L, lock what is selected; the lock above the groups frees it.
  drag([200, 450], [200, 450]);
  out.lockButtonShown = document.getElementById('lock-selection').hidden === false;
  document.getElementById('lock-selection').click();
  out.buttonLocked = editor.selection === null && everything('lock') !== 'false';
  letGo('lock');
  out.unlockedAll = everything('lock') === 'false';
  drag([200, 450], [200, 450]);
  key('l', { code: 'KeyL' });
  out.keyLocked = editor.selection === null && everything('lock') !== 'false';
  letGo('lock');

  // Locking and hiding are undo steps: undo frees the lock and selects again
  // what it took, redo locks it again, and the same goes for hiding everything.
  drag([200, 450], [200, 450]);
  key('l', { code: 'KeyL' });
  document.getElementById('undo').click();
  out.lockUndo = [everything('lock'), editor.selection !== null];
  document.getElementById('redo').click();
  out.lockUndo.push(everything('lock') !== 'false', editor.selection === null);
  letGo('lock');
  everythingButton('hide').click();
  document.getElementById('undo').click();
  out.lockUndo.push(everything('hide'));

  // A prop is known by its content. Placed, it has no optional fields; undo
  // brings the trail back normalized, with them undefined. Its lock must
  // survive that: lock, undo, redo and it is locked again.
  const { lockedItems } = await import('../../js/editor/locks.js');
  toolButton('prop').click();
  drag([700, 300], [700, 300]);
  const placed = current().props.length - 1;
  key('l', { code: 'KeyL' });
  document.getElementById('undo').click();
  document.getElementById('redo').click();
  out.placedLock = lockedItems()('prop', placed);
  letGo('lock');
  toolButton('select').click();

  // / goes to the Objects filter, and ⌘\ hides both side panels and brings them back.
  key('/', { code: 'Slash' });
  out.filterKey = document.activeElement === document.getElementById('objects-filter');
  document.activeElement = null;
  const workspace = document.querySelector('.workspace');
  // On a Danish Mac, \ is typed with Shift and Option on the 7.
  key('\\', { code: 'Digit7', metaKey: true, shiftKey: true, altKey: true });
  out.panelsKey = [workspace.classList.contains('panels-hidden')];
  key('\\', { code: 'Digit7', metaKey: true, shiftKey: true, altKey: true });
  out.panelsKey.push(workspace.classList.contains('panels-hidden'));

  // ⌘' hides the grid, and with it the snapping to it; again shows both. On
  // a Danish keyboard ' sits where a US one has \, which hides the panels.
  const { snapGridSpacing } = await import('../../js/editor/state.js');
  const gridState = () => [editor.grid, document.getElementById('toggle-grid-label').textContent, snapGridSpacing() > 0];
  key("'", { code: 'Backslash', metaKey: true });
  out.gridKey = [gridState()];
  key("'", { code: 'Backslash', metaKey: true });
  out.gridKey.push(gridState());

  // With nothing selected the inspector holds the trail's own settings, named after it.
  editor.selection = null;
  const { syncInspector } = await import('../../js/editor/inspector.js');
  syncInspector();
  out.trailSettings = [
    document.getElementById('trail-settings').hidden === false,
    document.getElementById('inspector-kind').textContent,
    title() === (editor.trail.name || 'Untitled').toUpperCase(),
  ];
  drag([200, 450], [200, 450]);
  out.trailSettings.push(document.getElementById('trail-settings').hidden === true, document.getElementById('inspector-kind').textContent);
  editor.selection = null;
  syncInspector();

  // The filter keeps only the groups with a matching name, opened; Collapse all closes them.
  const filter = document.getElementById('objects-filter');
  filter.value = 'APP';
  filter.dispatch('input');
  const shownGroups = () => document.getElementById('object-groups').children;
  out.filtered = [shownGroups().length, shownGroups()[0]?.children.length];
  filter.value = 'nothing like it';
  filter.dispatch('input');
  out.noMatch = shownGroups().length === 0 && document.getElementById('objects-no-match').hidden === false;
  filter.value = '';
  filter.dispatch('input');
  out.collapseShown = document.getElementById('collapse-all').disabled === false;
  document.getElementById('collapse-all').click();
  out.collapsed = [...shownGroups()].every(group => group.children.length === 1) && document.getElementById('collapse-all').disabled;
  // Open all opens every group with something in it; a lock inside one shows on its row.
  document.getElementById('open-all').click();
  out.openedAll = [...shownGroups()].every(group => group.children.length === 2 || group.children[0].children[0].disabled)
    && document.getElementById('open-all').disabled;
  // A group with only some of it flagged shows its button half lit.
  const mark = button => groupRow('apples').children[0].children[button].getAttribute('aria-pressed') === 'mixed';
  const lockMark = () => mark(2);
  out.markBefore = lockMark();
  groupRow('apples').children[1].children[0].children[2].click();
  out.markAfter = lockMark();
  // The group's button then locks all of the group, and the next click frees
  // all of it rather than going back to the one apple.
  groupLock('apples').click();
  out.groupToggle = [groupLock('apples').getAttribute('aria-pressed')];
  groupLock('apples').click();
  out.groupToggle.push(groupLock('apples').getAttribute('aria-pressed'));
  letGo('lock');

  // Hiding the apples: the canvas can't pick them, and the eye above the groups brings them back.
  groupHide('apples').click();
  const boxesApple = () => {
    editor.selection = null;
    const picked = box();
    return picked?.kind === 'apple' || Boolean(picked?.items?.some(item => item.type === 'apple'));
  };
  out.hiddenBoxed = boxesApple();
  letGo('hide');
  out.shownAgain = everything('hide') === 'false' && boxesApple();
  // One hidden apple marks its group with a closed eye; the inspector's eye hides the selection.
  groupRow('apples').children[1].children[0].children[1].click();
  out.hideMark = mark(1);
  letGo('hide');
  drag([200, 450], [200, 450]);
  out.hideButtonShown = document.getElementById('hide-selection').hidden === false;
  document.getElementById('hide-selection').click();
  out.buttonHid = editor.selection === null && everything('hide') !== 'false';
  letGo('hide');

  // A named group hidden only with its category can't be shown on its own:
  // its eye is held, as its members' are.
  const { renderObjects } = await import('../../js/editor/objects.js');
  editor.trail.terrainBlocks[0].group = 'Slab';
  renderObjects();
  const namedHide = () => document.getElementById('named-groups').children[0].children[0].children[1];
  out.namedHideFree = namedHide().disabled === false;
  groupHide('terrain').click();
  out.namedHideHeld = namedHide().disabled === true && namedHide().getAttribute('aria-pressed') === 'true';
  letGo('hide');
  delete editor.trail.terrainBlocks[0].group;
  renderObjects();

  // A cut skips a locked group: lock the terrain and cut through the slab.
  groupLock('terrain').click();
  const slab = JSON.stringify(current().terrainBlocks[0]);
  toolButton('cut').click();
  toolSettings.cut.layer = 'terrain';
  fire('pointerdown', world(380, 250));
  for (const [x, y] of [[420, 250], [420, 650], [380, 650]]) fire('pointermove', world(x, y));
  fire('pointerup');
  out.cutRefused = JSON.stringify(current().terrainBlocks[0]) === slab && current().terrainBlocks.length === 2;
  groupLock('terrain').click();
  const { setItemsLocked, syncItemFlags } = await import('../../js/editor/locks.js');
  editor.trail.props = Array.from({ length: 3 }, () => ({ type: 'tree', x: 400, y: null }));
  const rows = editor.trail.props.map((_, index) => ({ type: 'prop', index, group: 'backProps' }));
  setItemsLocked([rows[0], rows[2]], true);
  syncItemFlags(rows);
  const isLocked = lockedItems();
  out.duplicates = rows.map(row => [row.locked, isLocked('prop', row.index)]);
  editor.trail.props.pop();
  syncItemFlags(rows.slice(0, 2));
  editor.trail.props.push({ ...editor.trail.props[0] });
  out.replacementLocked = lockedItems()('prop', 2);
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

// The nisse: the Apple tool places it, placing it again moves it, and it can
// be selected, deleted and brought back with undo.
if (kind === 'nisse') {
  toolButton('apple').click();
  fire('pointerdown', { clientX: 0, clientY: 0 });
  fire('pointerup');
  const probe = current().apples.at(-1);
  cameraX = probe.x;
  cameraY = probe.y;
  document.getElementById('undo').click();

  const out = {};
  const { toolSettings } = await import('../../js/editor/tools.js');
  const { editor } = await import('../../js/editor/state.js');
  // The Apple tool's ▾ menu offers the nisse; choosing it takes up the tool.
  toolButton('select').click();
  document.getElementById('tool-menu-apple').click();
  const nisseItem = document.getElementById('apple-menu').children.find(item => item.children?.[1]?.textContent === 'Nisse');
  out.menuOffers = Boolean(nisseItem);
  nisseItem?.click();
  out.menuChose = [toolSettings.apple.kind, editor.tool];

  fire('pointerdown', world(300, 200));
  fire('pointerup');
  out.placed = current().nisse;
  out.apples = current().apples.length;
  fire('pointerdown', world(600, 150));
  fire('pointerup');
  out.moved = current().nisse;
  out.title = document.getElementById('selection-title').textContent;
  out.hintShown = document.getElementById('selection-nisse-hint').hidden === false;
  document.getElementById('delete-selection').click();
  out.deleted = !('nisse' in current());
  document.getElementById('undo').click();
  out.restored = current().nisse;
  out.undoSaid = document.getElementById('editor-toast').textContent;
  const redoButton = document.getElementById('redo');
  redoButton.dispatch('pointerenter');
  out.redoTitle = redoButton.title;
  redoButton.click();
  out.redoSaid = document.getElementById('editor-toast').textContent;
  document.getElementById('undo').click();
  // The undo history lists the steps newest first; picking one jumps there.
  const historyRows = () => {
    document.getElementById('history-toggle').click();
    return document.getElementById('history-list').children
      .filter(item => item.firstElementChild)
      .map(item => ({ item, text: item.firstElementChild.children[1].textContent }));
  };
  const rows = historyRows();
  out.historyRows = rows.slice(0, 3).map(({ item, text }) => `${item.className}|${text}`);
  rows.find(({ text }) => text === 'Added a nisse').item.firstElementChild.click();
  out.historyBack = [current().nisse, document.getElementById('editor-toast').textContent];
  historyRows()[0].item.firstElementChild.click();
  out.historyForward = ['nisse' in current(), document.getElementById('editor-toast').textContent];
  document.getElementById('undo').click();

  // The zoom level opens a menu of views; Zoom to selection needs a selection.
  const zoomMenu = document.getElementById('zoom-menu');
  const zoomItem = text => zoomMenu.children.find(node => node.children?.[1]?.textContent === text);
  editor.selection = null;
  document.getElementById('zoom-in').click();
  document.getElementById('zoom-menu-toggle').click();
  out.zoomMenu = [zoomMenu.children.map(node => node.children?.[1]?.textContent).filter(Boolean), zoomItem('Zoom to selection').disabled];
  zoomItem('Zoom to 100%').click();
  out.zoomReset = [editor.zoom, document.getElementById('zoom-label').textContent];
  key('@', { code: 'Digit2', shiftKey: true });
  out.zoomNoSelection = document.getElementById('editor-toast').textContent;
  editor.selection = { kind: 'nisse', index: 0 };
  key('@', { code: 'Digit2', shiftKey: true });
  // The canvas stub is 1200 wide, so the middle of the view is 600 across.
  out.zoomSelection = [editor.zoom, editor.cameraX + 600 / editor.zoom - current().nisse.x];
  document.getElementById('zoom-menu-toggle').dispatch('dblclick');
  out.zoomDouble = editor.zoom;
  toolSettings.apple.kind = 'apple';

  // Start and Finish share a button, which shows the one used last: its menu
  // takes up Finish, and G takes up Start again.
  const marker = document.getElementById('tool-marker'), markerMenu = document.getElementById('marker-menu');
  const shows = () => [marker.dataset.tool, marker.firstElementChild.dataset.icon];
  out.markerButton = [shows()];
  document.getElementById('tool-menu-marker').click();
  markerMenu.children.find(item => item.children?.some(child => child.textContent === 'Finish'))?.click();
  out.markerButton.push([...shows(), editor.tool, toolSettings.marker.tool]);
  key('g', { code: 'KeyG' });
  out.markerButton.push([...shows(), editor.tool]);
  // Its menu also sets which way the start faces.
  document.getElementById('tool-menu-marker').click();
  markerMenu.children.find(item => item.children?.some(child => child.textContent === 'Left'))?.click();
  out.markerButton.push(toolSettings.start.facing);

  // A change made in the inspector carries over to the next thing placed.
  toolButton('spike').click();
  fire('pointerdown', world(300, 100));
  fire('pointerup');
  const radius = document.getElementById('selection-radius');
  radius.value = '30';
  radius.dispatch('change');
  fire('pointerdown', world(700, 100));
  fire('pointerup');
  out.nextSpike = current().spikes.map(spike => spike.radius);
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

if (kind === 'covered') {
  toolButton('apple').click();
  fire('pointerdown', { clientX: 0, clientY: 0 });
  fire('pointerup');
  const probe = current().apples.at(-1);
  cameraX = probe.x;
  cameraY = probe.y;
  document.getElementById('undo').click();

  const out = { errors: [] };
  // A block drawn over the start.
  toolButton('block').click();
  drag([40, 150], [140, 220], { altKey: true });
  out.startY = current().start.y;
  // A block drawn away from everything, then dragged over the prop.
  drag([1000, 100], [1200, 200], { altKey: true });
  toolButton('select').click();
  drag([1100, 150], [550, 150]);
  out.propY = current().props[0].y;
  // Raising the ground under the finish still carries it along.
  drag([800, 300], [800, 250]);
  out.finishY = current().finish.y;

  // A cave under the slab's top, from y 400 to 500.
  toolButton('cut').click();
  fire('pointerdown', world(400, 400));
  for (const [x, y] of [[700, 400], [700, 500], [400, 500]]) fire('pointermove', world(x, y));
  fire('pointerup');
  // The finish tool clicked inside the cave puts the finish on its floor.
  key('f', { code: 'KeyF' });
  fire('pointerdown', world(650, 450));
  fire('pointerup');
  out.caveFinishY = current().finish.y;
  // Dragged up into the cave's air, it stays where it was dropped.
  toolButton('select').click();
  drag([650, 500], [650, 420]);
  out.liftedFinishY = current().finish.y;

  // A ground-anchored prop copied and pasted into the cave lands on its floor.
  const docEvent = (type, data = '') => {
    let written = data;
    const clipboardData = { setData: (_, value) => { written = value; }, getData: () => written };
    for (const handler of document.listeners.get(type) || []) handler({ preventDefault() {}, clipboardData });
    return written;
  };
  // The slab's top slopes after the corner drag, so the prop stands at 284.375.
  fire('pointerdown', world(250, 284));
  fire('pointerup');
  const copied = docEvent('copy');
  fire('pointermove', world(600, 480));
  docEvent('paste', copied);
  out.pastedPropY = current().props.at(-1).y;
  out.props = current().props.length;

  // A selection box around the start selects it.
  drag([60, 250], [120, 295]);
  out.boxTitle = document.getElementById('selection-title').textContent;
  // Select all includes the start and finish, so a nudge moves them too.
  const before = current();
  key('a', { metaKey: true, code: 'KeyA' });
  key('ArrowRight', { code: 'ArrowRight' });
  const after = current();
  out.selectAllMovesStart = after.start.x === before.start.x + 1;
  out.selectAllMovesFinish = after.finish.x === before.finish.x + 1;
  const depth = editorState.history.length;
  editorState.selection = { kind: 'start' };
  key('ArrowRight');
  key('ArrowRight');
  editorState.selection = { kind: 'finish' };
  key('ArrowRight');
  out.nudgeSteps = editorState.history.length - depth;
  key('z', { ctrlKey: true });
  out.nudgeUndo = current().start.x === after.start.x + 2 && current().finish.x === after.finish.x;
  key('ArrowLeft');
  out.nudgeBranch = editorState.future.length === 0 && current().finish.x === after.finish.x - 1;
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

const report = { loaded: current(), errors: [] };

// A drag, so the editor actually renders rather than returning early. Game art
// is on by default: the terrain comes from the game's rasteriser.
context.calls.length = 0;
fire('pointerdown', world(400, 300));
fire('pointermove', world(410, 310));
report.gameArt = context.calls.some(call => call[0] === 'drawImage');
report.gameArtOutlined = context.calls.some(call => call[0] === 'stroke');
fire('pointerup');

// With game art off, blocks are drawn as flat editing fills.
const toggle = document.getElementById('game-art');
toggle.checked = false;
toggle.dispatch('change');
context.calls.length = 0;
fire('pointerdown', world(400, 300));
fire('pointermove', world(410, 310));
report.drew = context.calls.some(call => call[0] === 'beginPath') && context.calls.some(call => call[0] === 'fill');
report.evenodd = context.calls.some(call => call[0] === 'fill' && call[1] === 'evenodd');
report.closed = context.calls.some(call => call[0] === 'closePath');
// stroke() takes no arguments on a real canvas.
report.strokeHasArgs = context.calls.some(call => call[0] === 'stroke' && call.length > 1);
report.calls = context.calls.length;
fire('pointerup');

// A trackpad sends more pan events than the screen shows frames: they are
// drawn once, in the next frame.
{
  context.calls.length = 0;
  for (let step = 0; step < 3; step++)
    for (const handler of canvas.listeners.get('wheel')) handler({ deltaX: 5, deltaY: 0, deltaMode: 0, preventDefault() {} });
  report.panDeferred = !context.calls.some(call => call[0] === 'setTransform');
  runFrames();
  report.panRedraws = context.calls.filter(call => call[0] === 'setTransform').length;
}

// Blocks out of view are not drawn (game art is off here, so each block in
// view is filled with the even-odd rule).
{
  const { renderView } = await import('../../js/editor/render.js');
  const fills = () => {
    context.calls.length = 0;
    renderView();
    runFrames();
    return context.calls.filter(call => call[0] === 'fill' && call[1] === 'evenodd').length;
  };
  report.blockFillsInView = fills();
  const cameraX = editorState.cameraX;
  editorState.cameraX += 100_000;
  report.blockFillsOutOfView = fills();
  editorState.cameraX = cameraX;
}

// Beside the sun's level, the glare it gives, which rain puts out.
{
  const { syncInspector } = await import('../../js/editor/inspector.js');
  const weather = editorState.trail.weather;
  editorState.trail.weather = { ...weather, sun: 1, rain: 0, clouds: 0 };
  syncInspector();
  report.sunClear = document.getElementById('weather-sun-value').textContent;
  editorState.trail.weather = { ...weather, sun: 1, rain: 1, clouds: 0 };
  syncInspector();
  report.sunRainy = document.getElementById('weather-sun-value').textContent;
  editorState.trail.weather = weather;
  syncInspector();
}

// The import and export box is filled as its dialog opens and kept current
// while it is open. Closed, it is left alone: filling it is slow on a large trail.
{
  const { syncInspector } = await import('../../js/editor/inspector.js');
  const dialog = document.getElementById('data-dialog');
  dialog.showModal = () => { dialog.open = true; };
  const box = document.getElementById('trail-json');
  box.value = '';
  document.getElementById('open-data').click();
  report.jsonFilled = box.value !== '' && JSON.stringify(JSON.parse(box.value)) === JSON.stringify(current());
  const name = editorState.trail.name;
  editorState.trail.name = 'Renamed while open';
  syncInspector();
  report.jsonFollowsOpen = JSON.parse(box.value).name === 'Renamed while open';
  dialog.open = false;
  editorState.trail.name = 'Renamed while closed';
  syncInspector();
  report.jsonLeftClosed = JSON.parse(box.value).name === 'Renamed while open';
  editorState.trail.name = name;
  syncInspector();
}

// A start put down close to the ground snaps onto it, so the bike doesn't
// drop or jolt as a run begins; one put further up stays in the air.
{
  const { startY } = await import('../../js/editor/render.js');
  const { surfaceBelow } = await import('../../js/trail-schema.js');
  const x = editorState.trail.start.x;
  const ground = surfaceBelow(editorState.trail, x, null)?.y;
  if (Number.isFinite(ground)) {
    const zoom = editorState.zoom;
    editorState.zoom = 1;
    report.startSnaps = startY(x, ground - 12 - 6) === null && startY(x, ground - 12 + 3) === null;
    report.startStaysUp = startY(x, ground - 12 - 200) === ground - 12 - 200;
    editorState.zoom = zoom;
  }
}

const run = (label, gesture) => {
  try { gesture(); }
  catch (error) { report.errors.push(`${label}: ${error.message}`); }
};

run('block', () => {
  fire('pointerdown', world(300, 200));
  fire('pointermove', world(500, 320));
  fire('pointerup');
});
run('cut', () => {
  fire('pointerdown', world(400, 340));
  fire('pointermove', world(700, 340));
  fire('pointermove', world(700, 460));
  fire('pointermove', world(400, 460));
  fire('pointerup');
});
run('select', () => {
  for (const [x, y] of [[300, 200], [500, 320], [550, 400], [0, 300], [100, 100], [700, 250], [400, 500]]) {
    fire('pointerdown', world(x, y));
    fire('pointermove', world(x + 3, y + 3));
    fire('pointerup');
  }
});
run('frames', () => {
  for (let x = 0; x < 900; x += 37) {
    fire('pointerdown', world(x, 250));
    fire('pointermove', world(x + 11, 280));
    fire('pointerup');
  }
});
run('camera', () => {
  fire('wheel', { deltaX: 10, deltaY: 10, deltaMode: 0, ctrlKey: false });
  fire('gesturestart', {});
  fire('gesturechange', { scale: 1.2 });
  fire('gestureend', {});
});
run('pinch', () => { fire('wheel', { deltaX: 0, deltaY: -10, deltaMode: 0, ctrlKey: true }); });

// A refusal has to be visible, and it has to say what is wrong, here for a
// trail whose ground-anchored finish has no terrain under it.
if (process.env.TSC_ENV_TRAIL === 'badgoal') {
  const button = document.getElementById('playtest-button');
  const before = JSON.stringify(current());
  button.click();
  // A playtest looks at the trail's file before it starts.
  await new Promise(resolve => setTimeout(resolve));
  const toast = document.getElementById('editor-toast');
  report.refusalText = toast.textContent;
  report.refused = report.refusalText.includes('before playtesting');
  report.refusalShown = toast.hidden === false;
  // It has to name the actual problem, not just "fix the validation errors".
  report.refusalNamed = /finish has no terrain under it/.test(report.refusalText);
  report.refusalCounted = /\b1 validation error\b/.test(report.refusalText);
  report.buttonFlash = button.textContent;
  report.playtestClosed = document.getElementById('playtest').hidden === true;
  report.jsonUnchanged = JSON.stringify(current()) === before;
}

process.stdout.write(JSON.stringify(report));
// The editor holds timers and listeners open, so the report is written and the
// process ends explicitly rather than waiting for a clean exit.
process.exit(0);
