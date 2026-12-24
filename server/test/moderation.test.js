import test from 'node:test';
import assert from 'node:assert/strict';
import { localCheck, parseVerdict } from '../src/services/moderationRules.js';

test('blocks obvious abuse, including obfuscation', () => {
  for (const t of ['you are a bitch', 'what a b1tch', 'f u c k off', 'f*cking useless',
                   'KILL YOURSELF', 'i will kill you', 'madarchod umpire'])
    assert.equal(localCheck(t).blocked, true, t);
});

test('allows normal cricket chat and innocent lookalikes', () => {
  for (const t of ['What a SIX!', 'Kohli is a legend', 'terrible shot, he should have left it',
                   'shiitake mushroom pizza tonight', 'the assassin bowler is back', 'class act'])
    assert.equal(localCheck(t).blocked, false, t);
});

test('parseVerdict accepts only a boolean verdict', () => {
  assert.equal(parseVerdict('{"abusive": true}').abusive, true);
  assert.equal(parseVerdict('Sure! {"abusive": false}').abusive, false);
  assert.equal(parseVerdict('not json'), null);
  assert.equal(parseVerdict('{"abusive": "yes"}'), null);
  assert.equal(parseVerdict(undefined), null);
});
