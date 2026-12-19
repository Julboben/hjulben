// Online leaderboard API.
//   GET  /api/leaderboard?trail=ID              (Bearer token optional)  -> { runs, total, near }
//   GET  /api/leaderboard?trail=ID&ghost=1[&name=NAME]                   -> { ghost: { name, look, rider, replay } | null }
//   GET  /api/leaderboard?mine=1                (Bearer token)           -> { standings: { [trail]: { time, recordTime, rank, total, record } }, crown }
//   GET  /api/leaderboard?riders=points|records (Bearer token optional)  -> { riders, total, near, trails }
//   POST /api/leaderboard  { trail, look, run }  (Bearer token)     -> { rank, total, time, best, improved, record, crown, ahead, behind, runs, near, ranking }
// `runs` is the top of the board, `total` how many riders it has, and `near`
// the signed-in player's row with the rows either side of it, when it is
// below the top. Each row has its `rank`, shared by riders on the same time,
// and `replay`, whether it can be watched (imported times can't). `record`
// is whether the player holds the trail's world record: theirs is the time
// nobody has beaten, set first if others tie it. `crown` is whether they hold
// the crown title: the most world records, the top of the riders ranking by
// records. Every look is shown as shownLook says, so only The Bonny Tyler's
// record holder has glimmering curls, and only the crown's holder wears it.
// The riders ranking scores every rider over the shipped trails as they are
// now (`trails` of them): on each trail they have a time on, 100 points for
// the world record and fewer the slower they were, 100 × record ÷ their time.
// Each row has the rider's `points`, summed and rounded, how many `records`
// they hold and on how many `trails` they have a time, and its `rank`, by
// points or by records with points to break a tie. `near` is as on a trail.
// Ranked by records, each row also has `recordTrails`, the board keys of the
// trails the rider holds the record on, so the game can show which.
// `ahead` is the nearest rider faster than the player's best, { name, time,
// rank, replay } or null, and `behind` the nearest one at or behind it,
// { name, time, rank } or null. `ranking` is how a new best moved the player
// in the riders ranking by points, { points, gained, rank, was, total,
// trailPoints, trailWas }, with `was` their rank before it or null when it put
// them in the ranking, and `trailPoints` and `trailWas` the points the trail
// scores them now and before it (null for a first finish), and is null when
// the run didn't better their best.
// `run` is the ride's recorded inputs ({ inputs, seed, physics, device? }).
// The optional device is a client-reported label, not part of scoring. The server
// replays them and takes the time from its own simulation, never the client's.
import { db } from '../lib/db.mjs';
import { HttpError, json, respond, readBody, requireSession, optionalPlayer, renewedToken } from '../lib/auth.mjs';
import { TRAIL_RE, verifyRun } from '../lib/verify-run.mjs';
import { shippedTrailKeys } from '../lib/shipped-trails.mjs';
import { crownHolder, legacyRider, lookHolders, playerLook, shownLook } from '../lib/looks.mjs';
import { rateLimit } from '../lib/rate-limit.mjs';

const TOP = 10;
// Replaying a run costs real CPU, so a player gets this many a minute.
const SUBMITS_PER_MINUTE = 12;

/**
 * The top of a trail's board and, for a signed-in player below it, their row
 * with the rows either side, in one query so a board costs one round trip.
 * `keys` are the shipped trails' boards, for who holds what changes a look
 * (lookHolders).
 */
async function board(sql, trail, keys, playerId = null) {
  const rows = await sql`
    with ranked as (
      select p.name, r.player_id, r.rider, r.look, r.time_ms, r.updated_at, r.replay is not null as replay,
        rank() over (order by r.time_ms)::int as rank,
        row_number() over (order by r.time_ms, r.updated_at)::int as place,
        count(*) over ()::int as total
      from runs r join players p on p.id = r.player_id
      where r.trail = ${trail}
    ), mine as (select place from ranked where player_id = ${playerId} and place > ${TOP})
    select ranked.*,
      (select r.replay->>'device' from runs r where r.trail = ${trail} and r.player_id = ranked.player_id) as device
    from ranked
    where place <= ${TOP} or place between (select place from mine) - 1 and (select place from mine) + 1
    order by place`;
  const holders = await lookHolders(sql, keys, rows);
  const row = r => ({
    name: r.name, rider: r.rider, look: shownLook(r, r.player_id, holders), time: r.time_ms / 1000, date: new Date(r.updated_at).getTime(),
    rank: r.rank, replay: r.replay, device: r.device,
  });
  return {
    runs: rows.filter(r => r.place <= TOP).map(row),
    total: rows[0]?.total ?? 0,
    near: rows.filter(r => r.place > TOP).map(row),
  };
}

/**
 * The top riders over every shipped trail, ranked by points or by records,
 * and for a signed-in player below the top, their row with the rows either
 * side, as on a trail's board. A record is held as on the board: a tie keeps
 * the older run first.
 * @param {'points' | 'records'} sort
 */
async function riders(sql, keys, sort, playerId = null) {
  const byRecords = sort === 'records';
  const rows = await sql`
    with board as (
      select trail, player_id, time_ms,
        min(time_ms) over (partition by trail) as record_ms,
        row_number() over (partition by trail order by time_ms, updated_at) as place
      from runs where trail = any(${keys}::text[])
    ), scores as (
      select player_id,
        round(sum(100.0 * record_ms / time_ms))::int as points,
        (count(*) filter (where place = 1))::int as records,
        coalesce(array_agg(trail order by trail) filter (where place = 1), '{}') as record_trails,
        count(*)::int as trails
      from board group by player_id
    ), ranked as (
      select p.name, p.rider, p.look, s.player_id, s.points, s.records, s.record_trails, s.trails,
        rank() over (order by case when ${byRecords} then s.records else 0 end desc, s.points desc)::int as rank,
        row_number() over (order by case when ${byRecords} then s.records else 0 end desc, s.points desc, s.records desc, p.name)::int as place,
        count(*) over ()::int as total
      from scores s join players p on p.id = s.player_id
    ), mine as (select place from ranked where player_id = ${playerId} and place > ${TOP})
    select * from ranked
    where place <= ${TOP} or place between (select place from mine) - 1 and (select place from mine) + 1
    order by place`;
  const holders = await lookHolders(sql, keys, rows);
  const row = r => ({
    name: r.name, rider: r.rider, look: shownLook(r, r.player_id, holders), points: r.points, records: r.records, trails: r.trails, rank: r.rank,
    ...(byRecords && { recordTrails: r.record_trails }),
  });
  return {
    riders: rows.filter(r => r.place <= TOP).map(row),
    total: rows[0]?.total ?? 0,
    near: rows.filter(r => r.place > TOP).map(row),
    trails: keys.length,
  };
}

// The setting through which a run's transaction tells rankingMove the time
// the run betters: the player's earlier time on the trail, 'none' for a first
// finish, or unset when the run moves nothing in the ranking.
const RANKING_PREVIOUS = 'hjulben.ranking_previous';

/**
 * Takes the riders ranking's turn for a run that betters the player's best
 * on a shipped trail, and leaves the time it betters for rankingMove. New
 * bests take turns across every trail, so each one is ranked against the one
 * before it, and of two that each push a rider out of the top ten at once,
 * one tells them. Runs in the run's transaction, before its upsert.
 */
function takeRankingTurn(sql, ranked, trail, playerId, timeMs) {
  return sql`
    select pg_advisory_xact_lock(hashtext('ranking')),
      set_config(${RANKING_PREVIOUS},
        coalesce((select time_ms::text from runs where trail = ${trail} and player_id = ${playerId}), 'none'), true)
    where ${ranked} and not exists (
      select 1 from runs where trail = ${trail} and player_id = ${playerId} and time_ms <= ${timeMs})`;
}

/**
 * How a new best moved the player in the riders ranking by points, after its
 * upsert in the same transaction as takeRankingTurn; a row of nulls for a run
 * that moved nothing. The ranking before it is the one now with the player's
 * earlier time on the trail put back. Riders it pushed out of the top ten
 * hear of it: a rider only falls in the ranking when another's new best
 * passes them or takes a record from them, so this is the only place that can
 * happen. Only the latest such news per rider is kept, under a new id so
 * devices that read the old one fetch it again.
 */
function rankingMove(sql, keys, trail, playerId, name) {
  return sql`
    with setting as (
      select nullif(current_setting(${RANKING_PREVIOUS}, true), '') as previous
    ), live as (
      select trail, player_id, time_ms from runs
      where trail = any(${keys}::text[]) and (select previous from setting) is not null
    ), board as (
      select 1 as v, trail, player_id, time_ms from live
      union all
      select 0, trail, player_id,
        case when trail = ${trail} and player_id = ${playerId}
          then nullif((select previous from setting), 'none')::int else time_ms end
      from live
      where not (trail = ${trail} and player_id = ${playerId} and (select previous from setting) = 'none')
    ), timed as (
      select *, 100.0 * min(time_ms) over (partition by v, trail) / time_ms as score from board
    ), scores as (
      select v, player_id, round(sum(score))::int as points from timed group by v, player_id
    ), ranked as (
      select *, rank() over (partition by v order by points desc)::int as rank from scores
    ), pushed as (
      insert into notifications (player_id, kind, data)
      select was.player_id, 'ranking-top-ten-lost', jsonb_build_object(
        'name', ${name}::text, 'trail', ${trail}::text, 'rank', after.rank,
        'gap', (select min(points) from ranked where v = 1 and rank <= ${TOP}) - after.points)
      from ranked was join ranked after on after.player_id = was.player_id and after.v = 1
      where was.v = 0 and was.rank <= ${TOP} and after.rank > ${TOP} and was.player_id <> ${playerId}
      on conflict (player_id) where kind = 'ranking-top-ten-lost'
      do update set id = default, data = excluded.data, created_at = now()
    )
    select
      (select points from ranked where v = 1 and player_id = ${playerId}) as points,
      (select rank from ranked where v = 1 and player_id = ${playerId}) as rank,
      (select points from ranked where v = 0 and player_id = ${playerId}) as was_points,
      (select rank from ranked where v = 0 and player_id = ${playerId}) as was_rank,
      (select round(score)::int from timed where v = 1 and trail = ${trail} and player_id = ${playerId}) as trail_points,
      (select round(score)::int from timed where v = 0 and trail = ${trail} and player_id = ${playerId}) as trail_was,
      (select count(*) from ranked where v = 1)::int as total`;
}

/** The response's `ranking` from rankingMove's row. */
const toMove = row => row.points === null ? null : {
  points: row.points, gained: row.points - (row.was_points ?? 0),
  rank: row.rank, was: row.was_rank, total: row.total,
  trailPoints: row.trail_points, trailWas: row.trail_was,
};

/**
 * The player's place on every trail they have a time on, for the trail
 * picker, with the world record's time there and whether they hold it.
 */
async function standings(sql, playerId) {
  const rows = await sql`
    select trail, time_ms, record_ms, rank, total, place = 1 as record from (
      select trail, player_id, time_ms,
        min(time_ms) over (partition by trail) as record_ms,
        rank() over (partition by trail order by time_ms)::int as rank,
        row_number() over (partition by trail order by time_ms, updated_at)::int as place,
        count(*) over (partition by trail)::int as total
      from runs
      where trail in (select trail from runs where player_id = ${playerId})
    ) ranked
    where player_id = ${playerId}`;
  return Object.fromEntries(rows.map(r => [r.trail, { time: r.time_ms / 1000, recordTime: r.record_ms / 1000, rank: r.rank, total: r.total, record: r.record }]));
}

async function list(req) {
  const params = new URL(req.url).searchParams;
  const { origin } = new URL(req.url);
  if (params.has('mine')) {
    const player = requireSession(req).player;
    const sql = await db();
    const crown = await crownHolder(sql, await shippedTrailKeys(origin));
    return json({ standings: await standings(sql, player), crown: crown === player });
  }
  if (params.has('riders')) {
    const sort = params.get('riders');
    if (sort !== 'points' && sort !== 'records') throw new HttpError(400, 'bad sort');
    const sql = await db();
    return json(await riders(sql, await shippedTrailKeys(origin), sort, optionalPlayer(req)));
  }
  const trail = params.get('trail') ?? '';
  if (!TRAIL_RE.test(trail)) throw new HttpError(400, 'bad trail');
  const sql = await db();
  const keys = await shippedTrailKeys(origin);
  if (params.has('ghost')) return json({ ghost: await ghost(sql, trail, params.get('name'), keys) });
  return json(await board(sql, trail, keys, optionalPlayer(req)));
}

/**
 * A rider's run with its replay, to watch or race: the named rider's, or
 * else the fastest that has one (imported times have none), for the World
 * ghost. `keys` as for board.
 */
async function ghost(sql, trail, name, keys) {
  const [row] = await sql`
    select p.name, r.player_id, r.rider, r.look, r.replay
    from runs r join players p on p.id = r.player_id
    where r.trail = ${trail} and r.replay is not null and (${name}::text is null or p.name = ${name})
    order by r.time_ms asc, r.updated_at asc
    limit 1`;
  return row ? { name: row.name, rider: row.rider, look: shownLook(row, row.player_id, await lookHolders(sql, keys, [row])), replay: row.replay } : null;
}

async function submit(req) {
  const session = requireSession(req);
  const playerId = session.player;
  const body = await readBody(req, 1_000_000);
  const trail = String(body.trail ?? '');
  if (!TRAIL_RE.test(trail)) throw new HttpError(400, 'bad trail');
  const sql = await db();
  // Checked before the replay, which is the expensive part.
  await rateLimit(sql, 'submit:' + playerId, SUBMITS_PER_MINUTE, 60);
  const { timeMs, replay } = await verifyRun(trail, body.run, new URL(req.url).origin);

  const [player] = await sql`select name, look, rider from players where id = ${playerId}`;
  if (!player) throw new HttpError(401, 'not signed in');
  // Only runs on the shipped trails as they are now count in the riders ranking.
  const keys = await shippedTrailKeys(new URL(req.url).origin);
  // Who held the world record before it, to tell them if this run took it.
  const [leader] = await sql`
    select player_id, time_ms from runs where trail = ${trail}
    order by time_ms asc, updated_at asc limit 1`;
  // The look the run was ridden in, shown on the board and on its ghost, as
  // the player was created: gender and skin come from their row.
  const look = playerLook(body, player);
  const rider = legacyRider(look);

  // Runs on one trail take turns from the top-ten check to the upsert, so two
  // that enter the top ten at once push out, and tell, two different riders.
  const topTenLost = { trail, name: player.name, time: timeMs / 1000 };
  const [, , [previous], , [best], [move]] = await sql.transaction([
    sql`select pg_advisory_xact_lock(hashtext(${'runs:' + trail}))`,
    // The rider last in the top ten hears of it when this run pushes them
    // below it: a faster run from a player not yet in the top ten. A tie
    // keeps the older run ahead. Only the latest news per trail is kept, as
    // for a lost record.
    sql`
      with ranked as (
        select player_id, time_ms, row_number() over (order by time_ms, updated_at) as place
        from runs where trail = ${trail}
      )
      insert into notifications (player_id, kind, data)
      select player_id, 'top-ten-lost', ${JSON.stringify(topTenLost)}::jsonb from ranked
      where place = ${TOP} and player_id <> ${playerId} and time_ms > ${timeMs}
        and not exists (select 1 from ranked where player_id = ${playerId} and place <= ${TOP})
      on conflict (player_id, (data->>'trail')) where kind = 'top-ten-lost'
      do update set id = default, data = excluded.data, created_at = now()`,
    // Whether this run beats the player's row, before the upsert folds them together.
    sql`select time_ms from runs where trail = ${trail} and player_id = ${playerId}`,
    takeRankingTurn(sql, keys.includes(trail), trail, playerId, timeMs),
    // Keep only each player's best run per trail, with its replay for the ghost.
    sql`
      insert into runs (trail, player_id, rider, look, time_ms, replay)
      values (${trail}, ${playerId}, ${rider}, ${JSON.stringify(look)}::jsonb, ${timeMs}, ${JSON.stringify(replay)}::jsonb)
      on conflict (trail, player_id) do update set
        rider      = case when excluded.time_ms < runs.time_ms then excluded.rider else runs.rider end,
        look       = case when excluded.time_ms < runs.time_ms then excluded.look else runs.look end,
        replay     = case when excluded.time_ms < runs.time_ms then excluded.replay else runs.replay end,
        updated_at = case when excluded.time_ms < runs.time_ms then now() else runs.updated_at end,
        time_ms    = least(runs.time_ms, excluded.time_ms)
      returning time_ms`,
    rankingMove(sql, keys, trail, playerId, player.name),
  ]);

  const [{ rank, record, ahead, behind }] = await sql`
    select
      (select count(*) from runs where trail = ${trail} and time_ms < ${best.time_ms})::int + 1 as rank,
      (select player_id from runs where trail = ${trail} order by time_ms, updated_at limit 1) = ${playerId} as record,
      (select json_build_object('name', p.name, 'time_ms', r.time_ms, 'replay', r.replay is not null,
                'rank', (select count(*) from runs f where f.trail = r.trail and f.time_ms < r.time_ms) + 1)
         from runs r join players p on p.id = r.player_id
         where r.trail = ${trail} and r.time_ms < ${best.time_ms}
         order by r.time_ms desc, r.updated_at desc limit 1) as ahead,
      (select json_build_object('name', p.name, 'time_ms', r.time_ms,
                'rank', (select count(*) from runs f where f.trail = r.trail and f.time_ms < r.time_ms) + 1)
         from runs r join players p on p.id = r.player_id
         where r.trail = ${trail} and r.player_id <> ${playerId} and r.time_ms >= ${best.time_ms}
         order by r.time_ms asc, r.updated_at asc limit 1) as behind`;
  const rival = row => row ? { name: row.name, time: row.time_ms / 1000, rank: row.rank } : null;

  // A tie keeps the older run first, so only a faster one takes the record.
  if (leader && leader.player_id !== playerId && timeMs < leader.time_ms) {
    const data = { trail, name: player.name, time: timeMs / 1000, was: leader.time_ms / 1000 };
    // Sent only if this run still holds the record as the notice is written:
    // of two runs that took it at once, only the faster one tells the old
    // holder. Only the latest news per trail is kept, under a new id so
    // devices that already read the old notice fetch it again.
    await sql`
      insert into notifications (player_id, kind, data)
      select ${leader.player_id}, 'record-lost', ${JSON.stringify(data)}::jsonb
      where (select player_id from runs where trail = ${trail} order by time_ms asc, updated_at asc limit 1) = ${playerId}
      on conflict (player_id, (data->>'trail')) where kind = 'record-lost'
      do update set id = default, data = excluded.data, created_at = now()`;
  }

  return json({
    rank,
    time: timeMs / 1000,
    best: best.time_ms / 1000,
    // A run that only ties the row's time changes nothing on the board.
    improved: !previous || timeMs < previous.time_ms,
    record,
    crown: await crownHolder(sql, keys) === playerId,
    // The rider to chase, and whether their run can be raced as a ghost.
    ahead: ahead && { ...rival(ahead), replay: ahead.replay },
    behind: rival(behind),
    // The board as it stands after this run, with `total`.
    ...await board(sql, trail, keys, playerId),
    ranking: toMove(move),
    token: renewedToken(session),
  });
}

export default req => respond(async () => {
  if (req.method === 'GET') return list(req);
  if (req.method === 'POST') return submit(req);
  throw new HttpError(405, 'method not allowed');
});

export const config = { path: '/api/leaderboard' };
