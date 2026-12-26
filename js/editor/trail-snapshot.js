// @ts-check
// Editing mutates objects in place, so identity alone can't tell whether an
// item changed. Keep each block and object as JSON and reuse unchanged text
// across undo steps. No step depends on the lifetime of an earlier one.
export function captureTrail(trail, previous) {
  const snapshot = Object.create(null);
  for (const [key, value] of Object.entries(trail)) {
    if (!Array.isArray(value)) {
      const text = JSON.stringify(value);
      if (text !== undefined) snapshot[key] = text;
      continue;
    }
    const old = previous?.[key];
    let items = Array.isArray(old) ? old : [];
    if (items.length !== value.length) items = items.slice(0, value.length);
    for (let index = 0; index < value.length; index++) {
      const text = JSON.stringify(value[index] ?? null);
      if (items[index] === text) continue;
      if (items === old) items = old.slice();
      items[index] = text;
    }
    snapshot[key] = items;
  }
  return snapshot;
}

/**
 * When naming a step, omit identical pairs from both sides. Keep lists of
 * different lengths intact: an insertion can shift every subsequent index.
 */
export function readTrail(snapshot, comparingWith) {
  const trail = Object.create(null);
  for (const [key, value] of Object.entries(snapshot)) {
    if (!Array.isArray(value)) {
      trail[key] = JSON.parse(value);
      continue;
    }
    const other = comparingWith?.[key];
    if (other === value) continue;
    const items = Array.isArray(other) && other.length === value.length
      ? value.filter((item, index) => item !== other[index])
      : value;
    trail[key] = items.map((item) => JSON.parse(item));
  }
  return trail;
}
