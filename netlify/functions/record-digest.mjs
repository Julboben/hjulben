// Posts the day's new world records on the shipped trails to Slack, once a
// day and only when there are any. A daily digest rather than a post per
// record, because while trails are new their records change often enough to
// flood the channel: a record taken again and again in a day is one line.
//
// It compares each trail's record with the one the last digest saw
// (record_digest), so a record is news only when it is faster than that one.
// A record that got slower, because its holder deleted their rider, is only
// remembered. The first digest, with nothing to compare with, only remembers.
import { db } from '../lib/db.mjs';
import { shippedTrailNames } from '../lib/shipped-trails.mjs';
import { postToSlack, slackConfigured, slackText, slackTime } from '../lib/slack.mjs';

/** One trail's line in the digest. */
function recordLine(trailName, record, was) {
  const trail = `*${slackText(trailName)}*`, rider = `*${slackText(record.name)}*`, time = slackTime(record.time_ms / 1000);
  if (!was) return `• ${trail}: ${rider} set the first time, ${time}`;
  const before = `(was ${slackTime(was.time_ms / 1000)})`;
  return was.player_id === record.player_id
    ? `• ${trail}: ${rider} ${time}, bettered their own record ${before}`
    : `• ${trail}: ${rider} ${time}, from *${slackText(was.name)}* ${before}`;
}

export default async (req, context) => {
  if (!slackConfigured()) return;
  const origin = context.site.url;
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
      const heading = lines.length === 1 ? 'New world record today' : 'New world records today';
      await postToSlack(`🏆 *${heading}*\n${lines.join('\n')}\n<${origin}|Ride them>`);
    }
  }

  // Remember today's records, and forget trails that are no longer shipped.
  await sql.transaction([
    sql`delete from record_digest`,
    sql`
      insert into record_digest (trail, player_id, name, time_ms)
      select trail, player_id, name, time_ms
      from jsonb_to_recordset(${JSON.stringify(records)}::jsonb) as r(trail text, player_id uuid, name text, time_ms integer)`,
    sql`insert into record_digest_run (at) values (now()) on conflict (single) do update set at = excluded.at`,
  ]);
};

// Netlify runs schedules in UTC: 17:00 is 18:00 in Copenhagen in winter and
// 19:00 in summer. Scheduled functions only run on the production deploy.
export const config = { schedule: '0 17 * * *' };
