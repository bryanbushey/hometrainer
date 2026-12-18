import { describe, expect, it } from 'vitest';
import { dailyLoadSeries, rampRate, rowFor } from '../src/fitness.ts';
import { addDays, dateRange, mondayOf } from '../src/dates.ts';

describe('dates', () => {
  it('finds Monday', () => {
    expect(mondayOf('2026-12-18')).toBe('2026-12-14');
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(mondayOf('2026-12-20')).toBe('2026-12-14');
  });
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(dateRange('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
  });
});

describe('dailyLoadSeries', () => {
  it('applies the 42/7 day EWMA and yesterday-based TSB', () => {
    const s = dailyLoadSeries(new Map([['2026-01-01', 100]]), '2026-01-01', '2026-01-02');
    expect(s[0]).toEqual({ date: '2026-01-01', load: 100, ctl: 2.4, atl: 14.3, tsb: 0 });
    expect(s[1]!.tsb).toBe(-11.9);
    expect(s[1]!.ctl).toBeCloseTo(2.3, 1);
  });

  it('converges to the daily load', () => {
    const days = dateRange('2025-01-01', '2026-06-30');
    const s = dailyLoadSeries(new Map(days.map((d) => [d, 50])), days[0]!, days.at(-1)!);
    const last = s.at(-1)!;
    expect(last.ctl).toBeCloseTo(50, 0);
    expect(last.atl).toBeCloseTo(50, 0);
    expect(Math.abs(last.tsb)).toBeLessThan(0.5);
  });

  it('continues from a seed', () => {
    const s = dailyLoadSeries(new Map(), '2026-01-02', '2026-01-02', { ctl: 42, atl: 70 });
    expect(s[0]).toEqual({ date: '2026-01-02', load: 0, ctl: 41, atl: 60, tsb: -28 });
  });

  it('ramp rate and rowFor', () => {
    const days = dateRange('2026-01-01', '2026-01-15');
    const s = dailyLoadSeries(new Map(days.map((d) => [d, 100])), days[0]!, days.at(-1)!);
    expect(rampRate(s, '2026-01-15')).toBeGreaterThan(10);
    const ahead = rowFor(s, '2026-01-20');
    expect(ahead.load).toBe(0);
    expect(ahead.ctl).toBeLessThan(s.at(-1)!.ctl);
  });
});
