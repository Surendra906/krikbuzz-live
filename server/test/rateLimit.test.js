import test from 'node:test';
import assert from 'node:assert/strict';
import { createLimiter } from '../src/services/rateLimit.js';

test('allows 5 per 10s, blocks the 6th, recovers after the window', () => {
  const l = createLimiter({ max: 5, windowMs: 10_000 });
  for (let i = 0; i < 5; i++) assert.equal(l.hit('u1', 1000 + i).ok, true);
  const blocked = l.hit('u1', 1500);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterMs > 0 && blocked.retryAfterMs <= 10_000);
  assert.equal(l.hit('u1', 11_001).ok, true);
});

test('users are limited independently', () => {
  const l = createLimiter({ max: 1, windowMs: 10_000 });
  assert.equal(l.hit('a', 0).ok, true);
  assert.equal(l.hit('b', 0).ok, true);
  assert.equal(l.hit('a', 1).ok, false);
});
