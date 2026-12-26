import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFacts } from '../src/services/facts.js';

const match = {
  _id: 'demo', name: 'Hawks vs Blazers', game: 3, innings: 2, overs: 2,
  teams: { A: { name: 'Hawks' }, B: { name: 'Blazers' } },
};

test('builds current-game innings, player leaders, over summaries, and chase facts', () => {
  const facts = buildFacts([
    { seq: 1, game: 2, innings: 1, over: 0, batter: 'Z. Old', bowler: 'X. Old', runs: 99, extras: 0 },
    { seq: 2, game: 3, innings: 1, over: 0, batter: 'A. Verma', bowler: 'J. Kumar', runs: 4, extras: 0 },
    { seq: 3, game: 3, innings: 1, over: 0, batter: 'A. Verma', bowler: 'J. Kumar', runs: 1, extras: 1, extraType: 'wide' },
    { seq: 4, game: 3, innings: 1, over: 0, batter: 'K. Reddy', bowler: 'J. Kumar', runs: 0, extras: 0, wicket: true },
    { seq: 5, game: 3, innings: 2, over: 0, batter: 'J. Kumar', bowler: 'A. Verma', runs: 2, extras: 0 },
  ], match);

  assert.equal(facts.scope, 'current game only');
  assert.equal(facts.inningsTotals[0].runs, 6);
  assert.equal(facts.inningsTotals[0].wickets, 1);
  assert.equal(facts.innings[0].batters[0].name, 'A. Verma');
  assert.equal(facts.innings[0].batters[0].fours, 1);
  assert.equal(facts.innings[0].bowlers[0].runsConceded, 6);
  assert.equal(facts.innings[0].overByOver[0].overNumber, 1);
  assert.deepEqual(facts.overByOver.map(({ innings, over, runs }) => ({ innings, over, runs })), [
    { innings: 1, over: 1, runs: 6 }, { innings: 2, over: 1, runs: 2 },
  ]);
  assert.equal(facts.leaders.topScorer.name, 'A. Verma');
  assert.equal(facts.lastBall.batter, 'J. Kumar');
  assert.equal(facts.lastBall.over, 1);
  assert.deepEqual(facts.chase, { target: 7, runs: 2, runsNeeded: 5, ballsRemaining: 11 });
});

test('empty data reports zero totals and no chase during the first innings', () => {
  const facts = buildFacts([], { ...match, innings: 1 });
  assert.equal(facts.currentInnings, 1);
  assert.equal(facts.chase, null);
  assert.deepEqual(facts.inningsTotals.map(({ runs, wickets }) => ({ runs, wickets })), [
    { runs: 0, wickets: 0 }, { runs: 0, wickets: 0 },
  ]);
  assert.equal(facts.leaders.topScorer, null);
  assert.equal(facts.lastBall, null);
  assert.equal(facts.innings[0].runRate, 0);
});
