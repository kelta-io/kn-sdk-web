import { describe, expect, it } from 'vitest';
import { MAX_RETRY_WAIT_MS, parseRetryAfter, retryWait } from './retry.ts';

describe('parseRetryAfter', () => {
  it('reads delta-seconds and HTTP dates', () => {
    expect(parseRetryAfter('3')).toBe(3000);
    expect(parseRetryAfter('Wed, 21 Oct 2015 07:28:05 GMT', Date.parse('Wed, 21 Oct 2015 07:28:00 GMT'))).toBe(5000);
    expect(parseRetryAfter('Wed, 21 Oct 2015 07:28:00 GMT', Date.parse('Wed, 21 Oct 2015 07:29:00 GMT'))).toBe(0);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('soon')).toBeNull();
  });
});

describe('retryWait', () => {
  it('backs off exponentially with jitter, capped at 10 s', () => {
    expect(retryWait(0, null, () => 0)).toBe(250);
    expect(retryWait(0, null, () => 1)).toBe(500);
    expect(retryWait(2, null, () => 1)).toBe(2000);
    expect(retryWait(10, null, () => 1)).toBe(MAX_RETRY_WAIT_MS);
  });

  it('waits Retry-After, capped at 10 s', () => {
    expect(retryWait(0, 4000, () => 0)).toBe(4000);
    expect(retryWait(0, 60_000, () => 0)).toBe(MAX_RETRY_WAIT_MS);
  });
});
