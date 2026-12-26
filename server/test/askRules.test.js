import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerFromRules, parseAnswer, REFUSAL, UNVERIFIED, validateAnswer,
} from '../src/services/askRules.js';

const facts = {
  inningsTotals: [{ innings: 1, battingTeam: 'Hawks', runs: 42, wickets: 2 }],
  currentInnings: 1,
  batters: [{ name: 'A. Verma', runs: 18 }],
  bowlers: [],
  lastBall: { bowler: 'J. Kumar', batter: 'A. Verma', outcome: 'a four' },
  leaders: { topScorer: { name: 'A. Verma', runs: 18 }, topWicketTaker: null },
  chase: null,
};

test('answers supported questions with facts and refuses unsupported topics', () => {
  assert.equal(answerFromRules('What is the score?', facts), 'Hawks have 42 runs for 2 wickets.');
  assert.equal(answerFromRules('Who is the top scorer?', facts), 'A. Verma leads with 18 runs.');
  assert.equal(answerFromRules('What happened on the last ball?', facts), 'J. Kumar to A. Verma: a four.');
  assert.equal(answerFromRules('How many runs did A. Verma score?', facts), 'A. Verma has 18 runs.');
  assert.equal(answerFromRules('What is the weather?', facts), REFUSAL);
});

test('validates numeric and player-name claims against facts', () => {
  assert.equal(validateAnswer('A. Verma has 18 runs.', facts), true);
  assert.equal(validateAnswer('A. Verma has 19 runs.', facts), false);
  assert.equal(validateAnswer('B. Gill has 18 runs.', facts), false);
  assert.equal(validateAnswer(UNVERIFIED, facts), true);
});

test('parses plain-text and JSON answers', () => {
  assert.equal(parseAnswer('  The score is 42.  '), 'The score is 42.');
  assert.equal(parseAnswer('{"answer":"Hawks have 42 runs."}'), 'Hawks have 42 runs.');
  assert.equal(parseAnswer(null), '');
});
