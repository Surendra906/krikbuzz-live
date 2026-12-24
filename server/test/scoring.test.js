import test from 'node:test';
import assert from 'node:assert/strict';
import { bucketOf, scorePrediction } from '../src/services/scoring.js';

test('bucket boundaries', () => {
  assert.deepEqual([0, 5, 6, 10, 11, 25].map(bucketOf), [0, 0, 1, 1, 2, 2]);
});

test('10 for exact bucket, 3 for adjacent bucket, 0 otherwise', () => {
  assert.equal(scorePrediction('6-10', 8), 10);
  assert.equal(scorePrediction('0-5', 8), 3);
  assert.equal(scorePrediction('11+', 8), 3);
  assert.equal(scorePrediction('0-5', 12), 0);
});
