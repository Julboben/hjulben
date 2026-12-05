// Rider looks on the server: the same catalog as the game (js/cosmetics.js),
// so a look is checked against exactly the items the client offers.
import { RECORD_LOOK, keepIdentity, legacyLook, legacyRider, normalizeLook, ownedLook, recordLook } from '../../js/cosmetics.js';
import { lookUnlock } from '../../js/unlocks.js';

/**
 * The look a request or row stands for: its `look`, with any missing or
 * unknown item taken from its old `rider` ('male' or 'female'), so clients
 * and rows from before looks existed keep the rider they had. Any catalog
 * item is accepted: items are won from career progress kept on the device,
 * like bonus trails, so the server can't check them, and they are cosmetic.
 * The exceptions are the look a world record gives its holder and the items
 * a title unlocks, which the server knows: see shownLook.
 */
export const lookOf = record => normalizeLook(record?.look, { fallback: legacyLook(record?.rider) });

/**
 * A look sent by a signed-in player, with the gender and skin they were
 * created with (`player` is their row): those are picked once, so a save or
 * run can't change them.
 */
export const playerLook = (record, player) => keepIdentity(lookOf(record), lookOf(player));

/**
 * Who holds the world record that changes its holder's look (RECORD_LOOK),
 * on its trail as it is now: the player whose time nobody has beaten, or who
 * set it first when others tie it. Null while nobody has a time there.
 * `keys` are the shipped trails' boards (shippedTrailKeys).
 * @returns {Promise<string | null>}
 */
export async function recordHolder(sql, keys) {
  const key = keys.find(shipped => shipped.startsWith(RECORD_LOOK.trail + '@'));
  if (!key) return null;
  const [row] = await sql`select player_id from runs where trail = ${key} order by time_ms, updated_at limit 1`;
  return row?.player_id ?? null;
}

/**
 * Who holds the crown title (TITLES in unlocks.js): the most world records
 * over the shipped trails (`keys`), with points to break a tie, the top of
 * the riders ranking by records. Null while nobody holds a record.
 * @returns {Promise<string | null>}
 */
export async function crownHolder(sql, keys) {
  const [row] = await sql`
    with board as (
      select player_id, time_ms,
        min(time_ms) over (partition by trail) as record_ms,
        row_number() over (partition by trail order by time_ms, updated_at) as place
      from runs where trail = any(${keys}::text[])
    )
    select b.player_id from board b join players p on p.id = b.player_id
    group by b.player_id, p.name
    having count(*) filter (where b.place = 1) > 0
    order by count(*) filter (where b.place = 1) desc, round(sum(100.0 * b.record_ms / b.time_ms)) desc, p.name
    limit 1`;
  return row?.player_id ?? null;
}

/**
 * @typedef {{ record: string | null, crown: string | null }} LookHolders who
 *   holds the world record that changes its holder's look (recordHolder) and
 *   each title (crownHolder)
 */

/**
 * The holders shownLook needs for `rows`, each looked up only when one of
 * the rows is in what it changes, so most boards cost no more queries.
 * @returns {Promise<LookHolders>}
 */
export async function lookHolders(sql, keys, rows) {
  const looks = rows.map(lookOf);
  const curls = looks.some(look => [RECORD_LOOK.id, RECORD_LOOK.worn].includes(look[RECORD_LOOK.slot]));
  const crowned = looks.some(look => look.helmet === 'crown');
  const [record, crown] = await Promise.all([
    curls ? recordHolder(sql, keys) : null,
    crowned ? crownHolder(sql, keys) : null,
  ]);
  return { record, crown };
}

/**
 * A row's look (lookOf) as every rider sees it: with glimmering curls only
 * on `playerId` when they hold the record (see recordLook), and the items a
 * title unlocks only on its holder, however the look was saved or ridden;
 * anyone else wears their starter item instead.
 * @param {LookHolders} holders
 */
export function shownLook(record, playerId, holders) {
  const look = recordLook(lookOf(record), playerId === holders.record);
  return ownedLook(look, (slot, id) => {
    const title = lookUnlock(slot, id)?.title;
    return !title || /** @type {Record<string, string | null>} */ (holders)[title] === playerId;
  });
}

/** 'male' or 'female', still stored for clients from before looks existed. */
export { legacyRider };
