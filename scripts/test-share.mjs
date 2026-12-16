import assert from 'node:assert/strict';
import { passedRider, runStory } from '../js/share-story.js';
import { CARD_WIDTH, SCENE, SCENE_HEIGHT, TAG_HEIGHT, WIDE_SCENE, frameFinish, tagCorner, tagSpots } from '../js/share-framing.js';
import { challengeFromHash, challengeUrl } from '../js/challenge-link.js';

// The story a shared run tells, best first, from what the results know.
const medals = { gold: 8, silver: 10, bronze: 14 };
const run = { time: 9.7, previousBest: 11, rider: 'Tester', medals, world: null, raced: null };
const world = (rank, best, ahead, behind, improved = true) => ({ rank, best, improved, ahead, behind });
const mads = { name: 'Mads', time: 7, rank: 1 };
const sofie = { name: 'Sofie', time: 10.12, rank: 3 };

// First on the world board with a new best: the record taken from the rider
// it passed, or the player's own record bettered. A tie takes no record.
{
  const took = runStory({ ...run, world: world(1, 9.7, null, { ...sofie, rank: 2 }) });
  assert.equal(took.kind, 'took');
  assert.equal(took.headline, 'Took the world record from Sofie');
  assert.deepEqual(took.rows.map(row => row.name), ['Tester', 'Sofie']);
  assert.equal(runStory({ ...run, previousBest: null, world: world(1, 9.7, null, { ...sofie, rank: 2 }) }).kind, 'took', 'a first finish can take it too');
  const own = runStory({ ...run, previousBest: 9.9, world: world(1, 9.7, null, { ...sofie, rank: 2 }) });
  assert.equal(own.headline, 'New world record!', 'Sofie was behind the old record already');
  assert.equal(runStory({ ...run, world: world(1, 9.7, null, null) }).headline, 'New world record!', 'alone on the board');
  assert.equal(runStory({ ...run, world: world(1, 9.7, null, { ...sofie, time: 9.7 }) }).kind, 'medal', 'a tie neither takes the record nor passes');
  // A faster best from another device stays first: this run bettered only this device's.
  const elsewhere = runStory({ ...run, world: world(1, 7, null, { name: 'Sofie', time: 8, rank: 2 }, false) });
  assert.equal(elsewhere.kind, 'medal', 'no record or pass claimed for a run the board already beats');
}

// A rider the new best passed on the world board is beaten, by the margin.
{
  const standing = world(2, 9.7, mads, sofie);
  assert.equal(passedRider(standing, 9.7, 11), sofie);
  assert.equal(passedRider(standing, 9.7, 10), null, 'Sofie was behind the old best already');
  assert.equal(passedRider(standing, 9.7, null), sofie, 'a first finish passes the riders behind it');
  assert.equal(passedRider(standing, 12, 11), null, 'a slower run passes no one');
  const story = runStory({ ...run, world: standing });
  assert.equal(story.headline, 'Beat Sofie by 0.420s');
  assert.ok(story.notable);
  assert.deepEqual(story.rows.map(row => row.rank), [2, 3]);
}

// So is the rider whose ghost the run raced and beat, but not the player's own.
{
  const story = runStory({ ...run, raced: { name: 'Sofie', time: 10.12 } });
  assert.equal(story.kind, 'beat');
  assert.equal(story.headline, 'Beat Sofie by 0.420s');
  assert.deepEqual(story.rows.map(row => [row.name, row.own ?? false]), [['Tester', true], ['Sofie', false]]);
  assert.equal(runStory({ ...run, raced: { name: null, time: 10 } }).headline, 'Beat a rider by 0.300s');
  assert.equal(runStory({ ...run, raced: { name: 'Tester', time: 10 } }).kind, 'medal');
  assert.equal(runStory({ ...run, raced: { name: 'Sofie', time: 9 } }).kind, 'medal', 'a ghost that won is no story');
}

// Then a better medal than the old best had, a new best, a first finish, or just the finish.
{
  assert.equal(runStory(run).headline, 'Silver medal!');
  assert.equal(runStory({ ...run, previousBest: 9.9 }).headline, 'New best!');
  assert.equal(runStory({ ...run, previousBest: null }).headline, 'Silver medal!');
  assert.equal(runStory({ ...run, previousBest: null, medals: null }).headline, 'First finish');
  const slower = runStory({ ...run, previousBest: 9 });
  assert.equal(slower.headline, 'Trail completed');
  assert.equal(slower.notable, false);
}

// Without a story about a rider, the card shows the world ladder's riders, or none.
{
  assert.deepEqual(runStory(run).rows, []);
  const rows = runStory({ ...run, previousBest: 9.9, world: world(2, 9.7, mads, null) }).rows;
  assert.deepEqual(rows.map(row => [row.name, row.rank]), [['Mads', 1], ['Tester', 2]]);
}

// The picture shows the player at the finish, and the rival beside them or a
// tag saying which way they are, wherever the rival was.
{
  const own = { x: 2539, y: 1616 };
  const frame = (dx, dy) => frameFinish(own, 1, { x: own.x + dx, y: own.y + dy }, 600);
  assert.equal(frame(60, 0).view, SCENE);
  assert.equal(frame(-80, -40).view, SCENE, 'riders on a slope stay close up');
  assert.equal(frame(600, 0).view, WIDE_SCENE);
  assert.equal(frame(-120, -120).view, WIDE_SCENE, 'zoomed out for a rider higher up too');
  assert.equal(frame(-120, -120).beyond, null);
  assert.equal(frame(-200, 120).beyond, 'left', 'a rider the name would hide is not in view');
  // Underground Spirals' record: the rival was still up the shaft over the finish.
  assert.equal(frame(30, -293).beyond, 'above');
  assert.equal(frame(30, 293).beyond, 'below');
  assert.equal(frame(-1500, 293).beyond, 'left');
  assert.equal(frame(1500, -293).beyond, 'right');

  const overlap = (a, b) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + TAG_HEIGHT && b.top < a.top + TAG_HEIGHT;
  for (const facing of [1, -1]) for (const nameEnd of [300, 940]) for (let dx = -1200; dx <= 1200; dx += 30) for (let dy = -400; dy <= 400; dy += 10) {
    const rival = { x: own.x + dx, y: own.y + dy }, where = `rival at ${dx}, ${dy}, facing ${facing}, name to ${nameEnd}`;
    const framed = frameFinish(own, facing, rival, nameEnd), spots = tagSpots(framed, own, rival);
    const tags = [{ spot: spots.own, width: 94 }, { spot: spots.rival, width: 480 }]
      .map(({ spot, width }) => ({ ...tagCorner(spot, width, nameEnd), width }));
    for (const { left, top, width } of tags) {
      assert.ok(left >= 0 && left + width <= CARD_WIDTH && top >= 0 && top + TAG_HEIGHT <= SCENE_HEIGHT, `a tag leaves the scene: ${where}`);
    }
    assert.ok(!overlap(tags[0], tags[1]), `the tags overlap: ${where}`);
    if (framed.beyond === 'below') assert.ok(tags[1].left >= nameEnd || tags[1].top < SCENE_HEIGHT / 2, `a tag covers the trail's name: ${where}`);
  }
}

// A challenge link names the trail and the rider, and reads back the same.
{
  const url = challengeUrl('https://h.julben.dk/?from=menu#trail=1.x', 'official:the-orchard', 'Mads & Co #1');
  assert.equal(url, 'https://h.julben.dk/#race=official:the-orchard&rider=Mads%20%26%20Co%20%231');
  assert.deepEqual(challengeFromHash(new URL(url).hash), { trail: 'official:the-orchard', rider: 'Mads & Co #1' });
  assert.equal(challengeFromHash('#race=official:the-orchard'), null, 'a challenge needs a rider');
  assert.equal(challengeFromHash('#trail=1.abc'), null);
}

console.log('Share checks passed.');
