// @ts-check
// Locking and hiding. A locked group, or a single locked item, is still drawn
// but can't be picked, box-selected, cut or drawn onto. A hidden one isn't
// drawn in the editor either, so what is behind it can be worked on; the trail
// and the game are unchanged. Both are the author's way of working, not part
// of the trail, so they live in local storage and never in the trail file.
//
// Both belong to one trail: locking the props on one trail leaves them free on
// the next. An item is known by its block's id, or else by its content, which
// can't change while it is locked or hidden.
import { store } from "../local-store.js";
import { canonical } from "../trail-hash.js";
import { isBackWall } from "../trail-schema.js";
import { editor, OBJECT_LISTS } from "./state.js";
import { currentEntry } from "./trails.js";

/** The groups the Objects panel lists, in the order it lists them. */
export const LOCK_GROUPS = [
  { key: "terrain", label: "Terrain" },
  { key: "back", label: "Back walls" },
  { key: "backProps", label: "Back props" },
  { key: "frontProps", label: "Front props" },
  { key: "water", label: "Water" },
  { key: "spikes", label: "Spikes" },
  { key: "apples", label: "Apples" },
];

// Group locks used to apply to every trail, under this one key.
const OLD_GROUPS_KEY = "hjulben-editor-locked-groups";
// Where each kind of flag is stored, with the trail's id after it.
const PREFIXES = {
  lock: { groups: "hjulben-editor-locked-groups-", items: "hjulben-editor-locked-items-" },
  hide: { groups: "hjulben-editor-hidden-groups-", items: "hjulben-editor-hidden-items-" },
};

const empty = () => ({ groups: new Set(), items: new Set() });

// The flags of the trail they were read for; read again when another opens.
let flags = { id: undefined, lock: empty(), hide: empty() };

function read(key) {
  try {
    const value = JSON.parse(store().getItem(key) || "[]");
    return new Set(Array.isArray(value) ? value : []);
  } catch (_) {
    return new Set();
  }
}

function write(key, set) {
  try {
    if (set.size) store().setItem(key, JSON.stringify([...set]));
    else store().removeItem(key);
  } catch (_) {
    // Full or blocked storage: the flag still holds until the page reloads.
  }
}

/** The current trail's flags. A trail with no id yet keeps them until reload. */
function current() {
  const id = currentEntry()?.id ?? null;
  if (flags.id !== id) {
    const load = (kind) =>
      id === null
        ? empty()
        : { groups: read(PREFIXES[kind].groups + id), items: read(PREFIXES[kind].items + id) };
    flags = { id, lock: load("lock"), hide: load("hide") };
    try {
      store().removeItem(OLD_GROUPS_KEY);
    } catch (_) {}
  }
  return flags;
}

/** Save one kind of flag for the current trail. */
function save(kind) {
  if (flags.id === null) return;
  write(PREFIXES[kind].groups + flags.id, flags[kind].groups);
  write(PREFIXES[kind].items + flags.id, flags[kind].items);
}

/** Keep a trail's locks and hides when it moves to a new id, as a rename does. */
export function moveLocks(from, to) {
  if (from === to) return;
  try {
    for (const kind of Object.values(PREFIXES))
      for (const prefix of Object.values(kind)) {
        const value = store().getItem(prefix + from);
        if (value !== null) store().setItem(prefix + to, value);
        store().removeItem(prefix + from);
      }
  } catch (_) {}
  // Storage always holds the latest flags, so they are simply read again.
  flags = { id: undefined, lock: empty(), hide: empty() };
}

// ---- What an object is -----------------------------------------------------

/** The group a block, apple, prop, spike or water body belongs to. */
export function groupOf(type, object) {
  if (type === "block") return isBackWall(object) ? "back" : "terrain";
  if (type === "prop") return object.layer === "front" ? "frontProps" : "backProps";
  return { water: "water", spike: "spikes", apple: "apples", nisse: "apples" }[type] || null;
}

/** Number identical items in list order, counting each just once in bulk operations. */
function itemKeys(type, list) {
  const counts = new Map();
  return list.map((object) => {
    if (type === "block") return `block:${object.id}`;
    const content = canonical(object);
    const copy = counts.get(content) ?? 0;
    counts.set(content, copy + 1);
    return `${type}:${content}#${copy}`;
  });
}

const allLists = () => ({ block: editor.trail.terrainBlocks || [], ...OBJECT_LISTS() });

// ---- Asking ----------------------------------------------------------------

export const isGroupLocked = (key) => current().lock.groups.has(key);
export const isGroupHidden = (key) => current().hide.groups.has(key);

function blockFlagged(index, { groups, items }) {
  const block = editor.trail.terrainBlocks?.[index];
  return Boolean(block) && (groups.has(groupOf("block", block)) || items.has(`block:${block.id}`));
}

export const isBlockHidden = (index) => blockFlagged(index, current().hide);
export const isBlockLocked = (index) => isBlockHidden(index) || blockFlagged(index, current().lock);

/**
 * A lookup lasts for one draw, hit test or selection. Number lookalikes once
 * per list, never across edits: a move can change their order or content.
 */
function lookup(hide, lock) {
  const lists = OBJECT_LISTS();
  const keys = new Map();
  return (type, index) => {
    if (type === "block") return lock ? isBlockLocked(index) : isBlockHidden(index);
    const list = lists[type];
    const object = list?.[index];
    if (!object) return false;
    const group = groupOf(type, object);
    if (hide.groups.has(group) || lock?.groups.has(group)) return true;
    if (!hide.items.size && !lock?.items.size) return false;
    if (!keys.has(type)) keys.set(type, itemKeys(type, list));
    const key = keys.get(type)[index];
    return hide.items.has(key) || Boolean(lock?.items.has(key));
  };
}

export const hiddenItems = () => lookup(current().hide);

/** Hidden items can't be picked or changed either. */
export function lockedItems() {
  const { hide, lock } = current();
  return lookup(hide, lock);
}

/** Is anything locked at all, in any group or on this trail? */
export const anyLocked = () => current().lock.groups.size > 0 || current().lock.items.size > 0;
/** Is anything hidden at all? */
export const anyHidden = () => current().hide.groups.size > 0 || current().hide.items.size > 0;

/**
 * What is hidden, as a string that changes whenever it does, so a drawing
 * made without the hidden things can be kept until then.
 */
export function hiddenSignature() {
  const { id, hide } = current();
  return `${id}|${[...hide.groups]}|${[...hide.items]}`;
}

// ---- Changing --------------------------------------------------------------

/** The current trail's locks and hides, for an undo step. */
export function flagsSnapshot() {
  const copy = ({ groups, items }) => ({ groups: [...groups], items: [...items] });
  const { lock, hide } = current();
  return { lock: copy(lock), hide: copy(hide) };
}

/** Put back the locks and hides of an undo step, and save them. */
export function restoreFlags(saved) {
  current();
  for (const kind of ["lock", "hide"]) {
    flags[kind] = { groups: new Set(saved[kind].groups), items: new Set(saved[kind].items) };
    save(kind);
  }
}

/**
 * Flag a whole group or let it go. Either way what was flagged on its own in
 * it is forgotten, so letting the group go frees all of it rather than
 * bringing back the single items.
 */
function setGroupFlag(kind, key, on) {
  const { groups, items } = current()[kind];
  if (on) groups.add(key);
  else groups.delete(key);
  if (items.size) {
    for (const [type, list] of Object.entries(allLists()))
      itemKeys(type, list).forEach((item, index) => {
        if (groupOf(type, list[index]) === key) items.delete(item);
      });
  }
  save(kind);
}

function setItemFlags(kind, targets, on) {
  const lists = allLists();
  const keys = current()[kind].items;
  for (const [type, items] of Map.groupBy(targets, (item) => item.type)) {
    const byIndex = itemKeys(type, lists[type]);
    for (const { index } of items) {
      if (on) keys.add(byIndex[index]);
      else keys.delete(byIndex[index]);
    }
  }
  save(kind);
}

export const setGroupLocked = (key, locked) => setGroupFlag("lock", key, locked);
export const setGroupHidden = (key, hidden) => setGroupFlag("hide", key, hidden);
export const setItemsLocked = (items, locked) => setItemFlags("lock", items, locked);
export const setItemsHidden = (items, hidden) => setItemFlags("hide", items, hidden);

/**
 * Flag every group on this trail, or with `on` false, let go of every group
 * and every single item alike.
 */
function flagEverything(kind, on) {
  const { groups, items } = current()[kind];
  if (on) for (const { key } of LOCK_GROUPS) groups.add(key);
  else {
    groups.clear();
    items.clear();
  }
  save(kind);
}

export const setAllLocked = (locked) => flagEverything("lock", locked);
export const setAllHidden = (hidden) => flagEverything("hide", hidden);
export const allLocked = () => LOCK_GROUPS.every(({ key }) => isGroupLocked(key));
export const allHidden = () => LOCK_GROUPS.every(({ key }) => isGroupHidden(key));

/**
 * Fill the Objects list and forget flags that match nothing on the trail, such
 * as after another version of it is opened, so a lookalike added later isn't
 * locked by surprise. Saves what is left.
 */
export function syncItemFlags(entries) {
  const { lock, hide } = current();
  const byType = new Map();
  const present = new Set();
  if (lock.items.size || hide.items.size) {
    for (const [type, list] of Object.entries(allLists()))
      byType.set(type, itemKeys(type, list));
  }
  for (const entry of entries) {
    const key = byType.get(entry.type)?.[entry.index];
    if (key) present.add(key);
    entry.locked = lock.items.has(key);
    entry.hidden = hide.items.has(key);
    entry.blocked = entry.locked || entry.hidden || lock.groups.has(entry.group) || hide.groups.has(entry.group);
  }
  if (flags.id === null) return;
  for (const kind of ["lock", "hide"]) {
    const keys = flags[kind].items;
    const size = keys.size;
    for (const key of keys) if (!present.has(key)) keys.delete(key);
    if (keys.size !== size) write(PREFIXES[kind].items + flags.id, keys);
  }
}

/** The group a drawing tool adds to, or null when it adds nothing lockable. */
export function toolGroup(tool, settings) {
  if (tool === "block" || tool === "cut")
    return settings[tool]?.layer === "back" ? "back" : "terrain";
  if (tool === "prop") return settings.prop?.layer === "front" ? "frontProps" : "backProps";
  return { water: "water", spike: "spikes", apple: "apples" }[tool] || null;
}

export function groupLabel(key) {
  return LOCK_GROUPS.find((group) => group.key === key)?.label || key;
}
