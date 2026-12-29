import test from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter, RateLimitError, DEFAULTS } from '../src/ratelimit.js';

const t0 = 1_800_000_000_000;

test('defaults are the documented ones', () => {
  assert.equal(DEFAULTS.perMinute, 20);
  assert.equal(DEFAULTS.perHour, 300);
  assert.equal(DEFAULTS.perDay, 800);
  assert.equal(DEFAULTS.minGapMs, 1500);
});

test('the per-minute cap blocks the message after it', () => {
  const rl = new RateLimiter({ perMinute: 3, perHour: 100, perDay: 100, minGapMs: 0, jitterMs: 0, perChatGapMs: 0 });
  for (let i = 0; i < 3; i++) {
    assert.equal(rl.check(1, 'a@s.whatsapp.net', t0 + i).ok, true);
    rl.note(1, 'a@s.whatsapp.net', t0 + i);
  }
  const res = rl.check(1, 'a@s.whatsapp.net', t0 + 10);
  assert.equal(res.ok, false);
  assert.match(res.reason, /حد الدقيقة/);
  assert.ok(res.retryAfterMs > 0);
});

test('the cap frees up once the minute rolls over', () => {
  const rl = new RateLimiter({ perMinute: 2, perHour: 100, perDay: 100, minGapMs: 0, jitterMs: 0, perChatGapMs: 0 });
  rl.note(1, 'a@s.whatsapp.net', t0);
  rl.note(1, 'a@s.whatsapp.net', t0 + 1000);
  assert.equal(rl.check(1, 'a@s.whatsapp.net', t0 + 2000).ok, false);
  assert.equal(rl.check(1, 'a@s.whatsapp.net', t0 + 61_000).ok, true);
});

test('a batch bigger than the remaining quota is refused before it starts', () => {
  const rl = new RateLimiter({ perMinute: 20, perHour: 50, perDay: 100, minGapMs: 0, jitterMs: 0, perChatGapMs: 0 });
  rl.note(10, 'a@s.whatsapp.net', t0);
  assert.equal(rl.check(5, 'a@s.whatsapp.net', t0 + 10).ok, true);
  const res = rl.check(300, 'a@s.whatsapp.net', t0 + 10);
  assert.equal(res.ok, false);
  assert.match(res.reason, /حد الدقيقة|حد الساعة|الحد اليومي/);
});

test('the minimum gap between sends is enforced and jitter stays bounded', () => {
  const rl = new RateLimiter({ perMinute: 100, perHour: 100, perDay: 100, minGapMs: 1500, jitterMs: 400, perChatGapMs: 0 });
  rl.note(1, 'a@s.whatsapp.net', t0);
  const gap = rl.check(1, 'a@s.whatsapp.net', t0 + 10);
  assert.equal(gap.ok, false);
  assert.ok(gap.gapOnly);
  assert.ok(gap.retryAfterMs > 0 && gap.retryAfterMs <= 1900);
});

test('assert throws a RateLimitError with a retry hint', () => {
  const rl = new RateLimiter({ perMinute: 1, perHour: 10, perDay: 10, minGapMs: 0, jitterMs: 0, perChatGapMs: 0 });
  rl.note(1, 'a@s.whatsapp.net', t0);
  assert.throws(() => rl.assert(1, 'a@s.whatsapp.net', t0 + 10), (err) => {
    assert.ok(err instanceof RateLimitError);
    assert.equal(err.statusCode, 429);
    assert.ok(err.retryAfterMs > 0);
    return true;
  });
});

test('daily cap wins over the others', () => {
  const rl = new RateLimiter({ perMinute: 1000, perHour: 1000, perDay: 2, minGapMs: 0, jitterMs: 0, perChatGapMs: 0 });
  rl.note(2, 'a@s.whatsapp.net', t0);
  const res = rl.check(1, 'a@s.whatsapp.net', t0 + 1000);
  assert.equal(res.ok, false);
  assert.match(res.reason, /اليومي/);
});

test('stats report what was used', () => {
  const rl = new RateLimiter({ perMinute: 10, perHour: 10, perDay: 10, minGapMs: 0, jitterMs: 0, perChatGapMs: 0 });
  rl.note(2, 'a@s.whatsapp.net', t0);
  const stats = rl.stats(t0 + 100);
  assert.equal(stats.minute, 2);
  assert.equal(stats.day, 2);
});
