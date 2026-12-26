import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ballFacts, commentaryRejectionReason, describeOutcome, normalizeCommentary,
  templateCommentary, validateCommentary,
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

test('accepts grounded dot-ball, single, boundary, six, and wicket phrasing', () => {
  const examples = [
    [{ runs: 0, extras: 0, wicket: false }, 'A. Verma blocks a dot ball.'],
    [{ runs: 1, extras: 0, wicket: false }, 'A. Verma takes a single.'],
    [{ runs: 4, extras: 0, wicket: false }, 'A. Verma finds the boundary for four.'],
    [{ runs: 6, extras: 0, wicket: false }, 'A. Verma clears the rope for six.'],
    [{ runs: 0, extras: 0, wicket: true }, 'A. Verma is out!'],
    [{ runs: 0, extras: 1, extraType: 'wide', wicket: false }, 'A. Verma lets a wide pass for 1 extra.'],
  ];
  for (const [changes, text] of examples)
    assert.equal(validateCommentary(text, { ...ball, ...changes }), true, text);
});

test('normalizes outer quotes and simple markdown without changing factual checks', () => {
  const raw = '"**A. Verma drives for four!**"';
  assert.equal(normalizeCommentary(raw), 'A. Verma drives for four!');
  assert.equal(validateCommentary(raw, ball), true);
  assert.equal(validateCommentary('> A. Verma drives for 4.', ball), true);
});

test('accepts a 160-character first line but rejects overlong or extra-line output', () => {
  const allowed = `A. Verma ${'x'.repeat(151)}`;
  assert.equal(allowed.length, 160);
  assert.equal(validateCommentary(allowed, ball), true);
  assert.equal(validateCommentary(`${allowed}x`, ball), false);
  assert.equal(validateCommentary('A. Verma drives for 4.\nAnother unsupported line.', ball), false);
});

test('reports concise validation reasons for rejected model text', () => {
  assert.equal(commentaryRejectionReason('A. Verma scores 24.', ball), 'ungrounded-number');
  assert.equal(commentaryRejectionReason('A. Verma reaches a century.', ball), 'banned-stat-or-milestone-term');
  assert.equal(commentaryRejectionReason('B. Gill scores four.', ball), 'other-player-name');
  assert.equal(
    commentaryRejectionReason('Hyderabad Hawks back A. Verma for four.', ball),
    'team-name',
  );
  assert.equal(commentaryRejectionReason('A. Verma drives for 4.\nExtra line.', ball), 'multiple-lines');
});
