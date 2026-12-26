import test from 'node:test';
import assert from 'node:assert/strict';
import { deterministicHighlights, headlineOf, parseHighlights } from '../src/services/summaryRules.js';

const innings = {
  battingTeam: 'Hyderabad Hawks', runs: 42, wickets: 3, overs: '5.0', runRate: 8.4,
  batters: [
    { name: 'A. Verma', runs: 20, balls: 11, fours: 2, sixes: 2, out: false },
    { name: 'K. Reddy', runs: 9, balls: 8, fours: 1, sixes: 0, out: true },
  ],
  bowlers: [{ name: 'U. Pillai', wickets: 2, runsConceded: 15, overs: '2.0' }],
  overByOver: [{ overNumber: 1, runs: 7 }, { overNumber: 2, runs: 15 }],
};

test('returns three deterministic highlights from the innings facts', () => {
  const highlights = deterministicHighlights(innings);
  assert.equal(highlights.length, 3);
  assert.match(highlights[0], /A\. Verma.*20 runs from 11 balls/);
  assert.match(highlights[1], /U\. Pillai.*2 wickets for 15 runs/);
  assert.match(highlights[2], /Over 2.*15 runs/);
});

test('fills missing bowling highlights with innings boundary totals', () => {
  const highlights = deterministicHighlights({
    ...innings,
    bowlers: [{ name: 'U. Pillai', wickets: 0, runsConceded: 9 }],
  });
  assert.equal(highlights.length, 3);
  assert.match(highlights[2], /fours and .* sixes/);
});

test('formats the headline and only parses exactly three non-empty highlights', () => {
  assert.equal(
    headlineOf(innings),
    'Hyderabad Hawks finished on 42/3 in 5.0 overs (run rate 8.40).',
  );
  assert.deepEqual(parseHighlights('{"highlights":["a","b","c"]}'), ['a', 'b', 'c']);
  assert.equal(parseHighlights('{"highlights":["a","b"]}'), null);
  assert.equal(parseHighlights('{"highlights":["a","","c"]}'), null);
  assert.equal(parseHighlights('nope'), null);
});
