import { beforeEach, describe, expect, it } from 'vitest';
import { checkRateLimit, resetMemoryRateLimiter } from './rate-limit';

describe('rate limiter', () => {
  beforeEach(() => {
    resetMemoryRateLimiter();
  });

  it('enforces max requests within a window and resets on the next window', async () => {
    const baseTime = 1_700_000_000_000;

    const first = await checkRateLimit('10.0.0.1', {
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: baseTime,
    });
    const second = await checkRateLimit('10.0.0.1', {
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: baseTime + 1_000,
    });
    const third = await checkRateLimit('10.0.0.1', {
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: baseTime + 2_000,
    });

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);

    const nextWindow = await checkRateLimit('10.0.0.1', {
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: baseTime + 61_000,
    });
    expect(nextWindow.allowed).toBe(true);
    expect(nextWindow.remaining).toBe(1);
  });
});
