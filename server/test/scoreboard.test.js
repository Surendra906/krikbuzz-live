import test from 'node:test';
import assert from 'node:assert/strict';
import { computeScoreboard } from '../src/services/scoreboard.js';
import { isInningsComplete } from '../src/services/simulator.js';

const b = (o = {}) => ({ runs: 0, extras: 0, extraType: null, wicket: false, ...o });

test('empty innings is all zeros', () => {
  assert.deepEqual(computeScoreboard([]),
    { runs: 0, wickets: 0, legalBalls: 0, overs: '0.0', runRate: 0, extras: 0 });
});

test('six legal balls make one over', () => {
  const s = computeScoreboard(Array.from({ length: 6 }, () => b({ runs: 1 })));
  assert.equal(s.overs, '1.0');
  assert.equal(s.runs, 6);
  assert.equal(s.runRate, 6);
});

test('a wide adds a run but is not a legal ball', () => {
  const s = computeScoreboard([b({ runs: 4 }), b({ extras: 1, extraType: 'wide' }), b()]);
  assert.equal(s.runs, 5);
  assert.equal(s.legalBalls, 2);
  assert.equal(s.overs, '0.2');
  assert.equal(s.runRate, 15);
});

test('no-ball is not legal and counts extras', () => {
  const s = computeScoreboard([b({ extras: 1, extraType: 'noball' })]);
  assert.equal(s.legalBalls, 0);
  assert.equal(s.extras, 1);
});

test('wickets are counted', () => {
  assert.equal(computeScoreboard([b({ wicket: true }), b(), b({ wicket: true })]).wickets, 2);
});

test('innings ends immediately when target is reached', () => {
  assert.equal(isInningsComplete({
    innings: 2, runs: 50, wickets: 1, over: 4, overs: 5, target: 50,
  }), true);
});

test('innings continues below target before overs or wickets end it', () => {
  assert.equal(isInningsComplete({
    innings: 2, runs: 49, wickets: 1, over: 4, overs: 5, target: 50,
  }), false);
});