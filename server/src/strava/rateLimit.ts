/**
 * Strava rate limits. A default app gets 100 read requests per 15 minutes and
 * 1,000 per day (200 / 2,000 overall). The 15-minute window resets at :00, :15,
 * :30 and :45; the daily one at midnight UTC. Every response carries the current
 * usage in X-ReadRateLimit-* (reads) and X-RateLimit-* (all) headers.
 */

export interface RateLimitSnapshot {
  shortUsed: number;
  shortLimit: number;
  dailyUsed: number;
  dailyLimit: number;
  /** When these numbers were observed (ms since epoch). */
  observedAt: number;
}

export const DEFAULT_LIMITS = { shortLimit: 100, dailyLimit: 1000 } as const;

/** Requests the background sync leaves unused so pages opened by the user can still load. */
export const BACKGROUND_RESERVE = { short: 5, daily: 25 } as const;

const QUARTER_MS = 15 * 60 * 1000;

export function nextQuarterHour(now: number): number {
  return Math.floor(now / QUARTER_MS) * QUARTER_MS + QUARTER_MS;
}

export function nextUtcMidnight(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

function pair(value: string | null): [number, number] | undefined {
  if (!value) return undefined;
  const [a, b] = value.split(',').map((s) => Number.parseInt(s.trim(), 10));
  return Number.isFinite(a) && Number.isFinite(b) ? [a!, b!] : undefined;
}

/** Reads the read-limit headers, falling back to the overall headers. */
export function parseRateLimitHeaders(headers: Headers, now: number): RateLimitSnapshot | undefined {
  const limit = pair(headers.get('x-readratelimit-limit')) ?? pair(headers.get('x-ratelimit-limit'));
  const usage = pair(headers.get('x-readratelimit-usage')) ?? pair(headers.get('x-ratelimit-usage'));
  if (!limit || !usage) return undefined;
  return { shortLimit: limit[0], dailyLimit: limit[1], shortUsed: usage[0], dailyUsed: usage[1], observedAt: now };
}

/** Usage as of `now`: counters from an earlier window have reset. */
export function currentUsage(s: RateLimitSnapshot | undefined, now: number): RateLimitSnapshot {
  if (!s) return { ...DEFAULT_LIMITS, shortUsed: 0, dailyUsed: 0, observedAt: now };
  const sameQuarter = Math.floor(s.observedAt / QUARTER_MS) === Math.floor(now / QUARTER_MS);
  const sameDay = new Date(s.observedAt).toISOString().slice(0, 10) === new Date(now).toISOString().slice(0, 10);
  return {
    ...s,
    shortUsed: sameQuarter && sameDay ? s.shortUsed : 0,
    dailyUsed: sameDay ? s.dailyUsed : 0,
  };
}

/**
 * When a request of this priority may next be sent, or undefined if it may go now.
 * Background work keeps a small reserve for interactive requests.
 */
export function blockedUntil(
  s: RateLimitSnapshot | undefined,
  now: number,
  priority: 'background' | 'interactive',
): number | undefined {
  const u = currentUsage(s, now);
  const reserveShort = priority === 'background' ? BACKGROUND_RESERVE.short : 0;
  const reserveDaily = priority === 'background' ? BACKGROUND_RESERVE.daily : 0;
  if (u.dailyUsed >= u.dailyLimit - reserveDaily) return nextUtcMidnight(now);
  if (u.shortUsed >= u.shortLimit - reserveShort) return nextQuarterHour(now);
  return undefined;
}
