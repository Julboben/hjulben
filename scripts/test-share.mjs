import assert from 'node:assert/strict';
import { passedRider, runStory } from '../js/share-story.js';
import { challengeFromHash, challengeUrl } from '../js/challenge-link.js';

// The story a shared run tells, best first, from what the results know.
const medals = { gold: 8, silver: 10, bronze: 14 };
const run = { time: 9.7, previousBest: 11, rider: 'Tester', medals, world: null, raced: null };
const world = (rank, best, ahead, behind) => ({ rank, best, ahead, behind });
const mads = { name: 'Mads', time: 7, rank: 1 };
const sofie = { name: 'Sofie', time: 10.12, rank: 3 };

// First on the world board with a new best is a record; a tie isn't.
{
  const story = runStory({ ...run, world: world(1, 9.7, null, sofie) });
  assert.equal(story.kind, 'record');
  assert.equal(story.headline, 'World record!');
  assert.deepEqual(story.rows.map(row => row.name), ['Tester', 'Sofie']);
  assert.equal(runStory({ ...run, world: world(1, 9.7, null, { ...sofie, time: 9.7 }) }).kind, 'medal', 'a tie neither takes the record nor passes');
}

// A raced ghost beaten names its rider and the margin, but not the player's own.
{
  const story = runStory({ ...run, raced: { name: 'Sofie', time: 10.12 } });
  assert.equal(story.headline, 'Beat Sofie’s ghost by 0.420s');
  assert.ok(story.notable);
  assert.deepEqual(story.rows.map(row => [row.name, row.own ?? false]), [['Tester', true], ['Sofie', false]]);
  assert.equal(runStory({ ...run, raced: { name: null, time: 10 } }).headline, 'Beat the ghost by 0.300s');
  assert.equal(runStory({ ...run, raced: { name: 'Tester', time: 10 } }).kind, 'medal');
  assert.equal(runStory({ ...run, raced: { name: 'Sofie', time: 9 } }).kind, 'medal', 'a ghost that won is no story');
}

// A new best passes the rider now behind it when they were ahead of the old best.
{
  const standing = world(2, 9.7, mads, sofie);
  assert.equal(passedRider(standing, 9.7, 11), sofie);
  assert.equal(passedRider(standing, 9.7, 10), null, 'Sofie was behind the old best already');
  assert.equal(passedRider(standing, 9.7, null), null, 'a first finish passes no one');
  assert.equal(passedRider(standing, 12, 11), null, 'a slower run passes no one');
  const story = runStory({ ...run, world: standing });
  assert.equal(story.headline, 'Passed Sofie');
  assert.deepEqual(story.rows.map(row => row.rank), [2, 3]);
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

// A challenge link names the trail and the rider, and reads back the same.
{
  const url = challengeUrl('https://h.julben.dk/?from=menu#trail=1.x', 'official:the-orchard', 'Mads & Co #1');
  assert.equal(url, 'https://h.julben.dk/#race=official:the-orchard&rider=Mads%20%26%20Co%20%231');
  assert.deepEqual(challengeFromHash(new URL(url).hash), { trail: 'official:the-orchard', rider: 'Mads & Co #1' });
  assert.equal(challengeFromHash('#race=official:the-orchard'), null, 'a challenge needs a rider');
  assert.equal(challengeFromHash('#trail=1.abc'), null);
}

console.log('Share checks passed.');
