/**
 * Read retries (spec p1/11 → HTTP client, Retries): `503`, timeouts and network failures, at
 * most 3 retries, exponential backoff, `Retry-After` honored when sent, every wait capped at
 * 10 s.
 */
export const MAX_READ_RETRIES = 3;
export const MAX_RETRY_WAIT_MS = 10_000;
const BASE_WAIT_MS = 500;

/** `Retry-After` as delta-seconds or an HTTP date, in ms; null when absent or unreadable. */
export function parseRetryAfter(value: string | null, now: number = Date.now()): number | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) {
    return null;
  }
  return Math.max(0, date - now);
}

/** The wait before retry `attempt` (0-based): `Retry-After` if sent, else backoff with jitter. */
export function retryWait(attempt: number, retryAfterMs: number | null, random: () => number): number {
  if (retryAfterMs !== null) {
    return Math.min(MAX_RETRY_WAIT_MS, retryAfterMs);
  }
  const backoff = BASE_WAIT_MS * 2 ** attempt;
  return Math.min(MAX_RETRY_WAIT_MS, Math.round(backoff * (0.5 + random() / 2)));
}
