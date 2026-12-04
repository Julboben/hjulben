// Rider looks on the server: the same catalog as the game (js/cosmetics.js),
// so a look is checked against exactly the items the client offers.
import { RECORD_LOOK, keepIdentity, legacyLook, legacyRider, normalizeLook, recordLook } from '../../js/cosmetics.js';
import { shippedTrailKeys } from './shipped-trails.mjs';

/**
 * The look a request or row stands for: its `look`, with any missing or
 * unknown item taken from its old `rider` ('male' or 'female'), so clients
 * and rows from before looks existed keep the rider they had. Any catalog
 * item is accepted: items are won from career progress kept on the device,
 * like bonus trails, so the server can't check them, and they are cosmetic.
 * The exception is the look a world record gives its holder, which the
 * server knows: see shownLook.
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
 * @returns {Promise<string | null>}
 */
export async function recordHolder(sql, origin) {
  const key = (await shippedTrailKeys(origin)).find(shipped => shipped.startsWith(RECORD_LOOK.trail + '@'));
  if (!key) return null;
  const [row] = await sql`select player_id from runs where trail = ${key} order by time_ms, updated_at limit 1`;
  return row?.player_id ?? null;
}

/**
 * A row's look (lookOf) as every rider sees it: with glimmering curls only
 * on `playerId` when they are the record's `holder` (recordHolder), and
 * plain ones on anyone else, however the look was saved or ridden.
 */
export const shownLook = (record, playerId, holder) => recordLook(lookOf(record), holder !== null && playerId === holder);

/** 'male' or 'female', still stored for clients from before looks existed. */
export { legacyRider };
