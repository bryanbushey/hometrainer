import { describe, expect, it } from 'vitest';
import type { DailyLoad } from '@hometrainer/shared';
import { formLabel, headline, rampLabel, rampRate, vdot, vo2Estimate } from './fitness';

describe('vdot', () => {
  it('matches Daniels tables for common efforts', () => {
    expect(vdot(5000, 20 * 60 + 0)).toBeCloseTo(49.8, 0); // 20:00 5k ~ VDOT 50
    expect(vdot(42195, 3 * 3600)).toBeCloseTo(53.5, 0);   // 3:00 marathon ~ VDOT 53-54
  });
});

describe('vo2Estimate', () => {
  const e = (name: string, distanceM: number, elapsedTimeS: number, startDate: string) => ({ name, distanceM, elapsedTimeS, startDate, activityId: 1 });
  it('prefers recent efforts and ignores sprints', () => {
    const r = vo2Estimate([e('400m', 400, 60, '2026-12-01'), e('5k', 5000, 1200, '2026-11-01'), e('10k', 10000, 2300, '2025-01-01')], '2026-12-15');
    expect(r?.from.name).toBe('5k');
    expect(r?.recent).toBe(true);
  });
  it('falls back to older efforts and flags them', () => {
    const r = vo2Estimate([e('10k', 10000, 2400, '2025-01-01')], '2026-12-15');
    expect(r?.recent).toBe(false);
  });
  it('returns null with no usable efforts', () => expect(vo2Estimate([], '2026-12-15')).toBeNull());
});

describe('ramp and form', () => {
  const series = (ctls: number[]): DailyLoad[] => ctls.map((ctl, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, load: 0, ctl, atl: ctl, tsb: 0 }));
  it('measures CTL change over 7 days', () => {
    expect(rampRate(series([40, 41, 42, 43, 44, 45, 46, 47]))).toBe(7);
    expect(rampRate(series([40, 41]))).toBeNull();
  });
  it('labels', () => {
    expect(rampLabel(3).label).toBe('Productive');
    expect(rampLabel(-3).label).toBe('Detraining');
    expect(formLabel(-20).label).toBe('Optimal training');
    expect(formLabel(10).label).toBe('Fresh');
    expect(headline(3, -10)).toContain('building');
    expect(headline(-3, 12)).toContain('fresh');
  });
});
