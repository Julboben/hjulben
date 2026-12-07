// Posts the new world records on the shipped trails since the last digest to
// Slack, only when there are any; netlify/functions/record-digest.mjs runs it
// every morning. A digest rather than a post per record, because while trails
// are new their records change often enough to flood the channel: a record
// taken again and again in a day is one line.
//
// It compares each trail's record with the one the last digest saw
// (record_digest), so a record is news only when it is faster than that one.
// A record that got slower, because its holder deleted their rider, is only
// remembered. The first digest, with nothing to compare with, only remembers.
import { db } from './db.mjs';
import { shippedTrailNames } from './shipped-trails.mjs';
import { postToSlack, slackConfigured, slackText, slackTime } from './slack.mjs';

/** One trail's line in the digest. */
function recordLine(trailName, record, was) {
  const line = `• *${slackText(trailName)}* — *${slackText(record.name)}* ${slackTime(record.time_ms / 1000)}`;
  if (!was) return `${line}, the first record`;
  // How much faster, which says more than the old time next to the new one.
  const by = `${((was.time_ms - record.time_ms) / 1000).toFixed(3)} s`;
  return was.player_id === record.player_id
    ? `${line}, beat their own record by ${by}`
    : `${line}, took it from *${slackText(was.name)}* by ${by}`;
}

/** Posts the records that are new since the last digest, and remembers them for the next one. */
export async function postRecordDigest(origin) {
  if (!slackConfigured()) return;
  const trails = await shippedTrailNames(origin);
  const sql = await db();
  // A tie keeps the older run first, as on the board.
  const records = await sql`
    select distinct on (r.trail) r.trail, r.player_id, p.name, r.time_ms
    from runs r join players p on p.id = r.player_id
    where r.trail = any(${trails.map(trail => trail.key)})
    order by r.trail, r.time_ms, r.updated_at`;
  const seen = await sql`select trail, player_id, name, time_ms from record_digest`;
  const [ran] = await sql`select at from record_digest_run`;

  if (ran) {
    const now = new Map(records.map(record => [record.trail, record]));
    const before = new Map(seen.map(record => [record.trail, record]));
    const lines = trails.flatMap(({ key, name }) => {
      const record = now.get(key), was = before.get(key);
      return record && (!was || record.time_ms < was.time_ms) ? [recordLine(name, record, was)] : [];
    });
    // Posted before the records are remembered, so a day Slack fails is told the next day.
    if (lines.length) {
      const [heading, call] = lines.length === 1 ? ['New world record since yesterday', 'Can you beat it?'] : ['New world records since yesterday', 'Can you beat them?'];
      await postToSlack(`🏆 *${heading}*\n${lines.join('\n')}\n<${origin}|${call}>`);
    }
  }

  // Remember the records as they are now, and forget trails that are no longer shipped.
  await sql.transaction([
    sql`delete from record_digest`,
    sql`
      insert into record_digest (trail, player_id, name, time_ms)
      select trail, player_id, name, time_ms
      from jsonb_to_recordset(${JSON.stringify(records)}::jsonb) as r(trail text, player_id uuid, name text, time_ms integer)`,
    sql`insert into record_digest_run (at) values (now()) on conflict (single) do update set at = excluded.at`,
  ]);
}
