import { describe, expect, it } from 'vitest';
import { blockedUntil, currentUsage, nextQuarterHour, nextUtcMidnight, parseRateLimitHeaders } from './rateLimit.js';

const at = (iso: string) => Date.parse(iso);

describe('rate limits', () => {
  it('parses read-limit headers, falling back to overall headers', () => {
    const now = at('2026-12-18T10:07:00Z');
    const read = parseRateLimitHeaders(
      new Headers({ 'x-readratelimit-limit': '100,1000', 'x-readratelimit-usage': '12,340', 'x-ratelimit-limit': '200,2000', 'x-ratelimit-usage': '20,500' }),
      now,
    );
    expect(read).toEqual({ shortLimit: 100, dailyLimit: 1000, shortUsed: 12, dailyUsed: 340, observedAt: now });
    const overall = parseRateLimitHeaders(new Headers({ 'x-ratelimit-limit': '200,2000', 'x-ratelimit-usage': '20,500' }), now);
    expect(overall?.shortLimit).toBe(200);
    expect(parseRateLimitHeaders(new Headers(), now)).toBeUndefined();
  });

  it('computes the next window boundaries in UTC', () => {
    expect(new Date(nextQuarterHour(at('2026-12-18T10:07:00Z'))).toISOString()).toBe('2026-12-18T10:15:00.000Z');
    expect(new Date(nextQuarterHour(at('2026-12-18T10:45:00Z'))).toISOString()).toBe('2026-12-18T11:00:00.000Z');
    expect(new Date(nextUtcMidnight(at('2026-12-31T23:59:00Z'))).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('resets counters when the window has passed', () => {
    const snap = { shortLimit: 100, dailyLimit: 1000, shortUsed: 99, dailyUsed: 999, observedAt: at('2026-12-18T10:07:00Z') };
    expect(currentUsage(snap, at('2026-12-18T10:14:59Z')).shortUsed).toBe(99);
    expect(currentUsage(snap, at('2026-12-18T10:15:00Z')).shortUsed).toBe(0);
    expect(currentUsage(snap, at('2026-12-18T10:15:00Z')).dailyUsed).toBe(999);
    expect(currentUsage(snap, at('2026-12-19T00:00:01Z')).dailyUsed).toBe(0);
  });

  it('keeps a reserve for interactive requests', () => {
    const now = at('2026-12-18T10:07:00Z');
    const snap = { shortLimit: 100, dailyLimit: 1000, shortUsed: 96, dailyUsed: 100, observedAt: now };
    expect(blockedUntil(snap, now, 'background')).toBe(at('2026-12-18T10:15:00Z'));
    expect(blockedUntil(snap, now, 'interactive')).toBeUndefined();
    const daily = { ...snap, shortUsed: 0, dailyUsed: 990 };
    expect(blockedUntil(daily, now, 'background')).toBe(at('2026-12-19T00:00:00Z'));
    expect(blockedUntil(undefined, now, 'background')).toBeUndefined();
  });
});
