import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ballFacts, describeOutcome, templateCommentary, validateCommentary,
} from '../src/services/commentaryRules.js';

const ball = {
  batter: 'A. Verma', bowler: 'J. Kumar', runs: 4, extras: 0,
  extraType: null, wicket: false,
};

test('describes outcomes and exposes only delivery facts', () => {
  assert.equal(describeOutcome(ball), 'a four');
  assert.deepEqual(ballFacts(ball), {
    batter: 'A. Verma', bowler: 'J. Kumar', runs: 4, extras: 0, total: 4,
    extraType: null, wicket: false, outcome: 'a four',
  });
  assert.match(templateCommentary(ball), /A\. Verma, a four\./);
});

test('rejects long, ungrounded, statistical, and other-player commentary', () => {
  assert.equal(validateCommentary('A. Verma drives for 4.', ball), true);
  assert.equal(validateCommentary('A. Verma drives for 4; score now 24.', ball), false);
  assert.equal(validateCommentary('A. Verma has a century after 4.', ball), false);
  assert.equal(validateCommentary('A. Verma reaches fifty after 4.', ball), false);
  assert.equal(validateCommentary(`A. Verma ${'takes it '.repeat(22)}for 4.`, ball), false);
  assert.equal(validateCommentary('B. Gill drives for 4.', ball), false);
});

test('allows wicket and extra descriptions when their numbers are grounded', () => {
  assert.equal(validateCommentary('A. Verma out, total 1.', {
    ...ball, runs: 0, extras: 1, extraType: 'wide', wicket: true,
  }), true);
});
