import { describe, expect, it } from 'vitest';
import { aerobicDecoupling, efficiencyFactor, weeklyEfficiency } from '../src/efficiency.ts';
import { act, constant, seconds } from './helpers.ts';

describe('efficiency', () => {
  it('ride EF = NP / HR', () => {
    expect(efficiencyFactor(act({ sportType: 'Ride', weightedAverageWatts: 200, averageHr: 140 }))).toBeCloseTo(1.429, 3);
  });
  it('run EF = m/min / HR', () => {
    expect(efficiencyFactor(act({ sportType: 'Run', distanceM: 12000, movingTimeS: 3600, averageHr: 150 }))).toBeCloseTo(1.333, 3);
  });
  it('decoupling of a run that slows 10% at the same HR', () => {
    const n = 3600;
    const v = [...constant(3.0, n / 2), ...constant(2.7, n / 2)];
    const d = aerobicDecoupling(act({ sportType: 'Run' }), { time: seconds(n), velocity_smooth: v, heartrate: constant(150, n) });
    expect(d).toBeCloseTo(10, 1);
  });
  it('too short for decoupling', () => {
    expect(aerobicDecoupling(act({}), { time: seconds(600), velocity_smooth: constant(3, 600), heartrate: constant(150, 600) })).toBeUndefined();
  });
  it('weekly EF skips hard and short sessions', () => {
    const acts = [
      act({ date: '2026-12-15', sportType: 'Run', distanceM: 12000, movingTimeS: 3600, averageHr: 150 }),
      act({ date: '2026-12-16', sportType: 'Run', distanceM: 15000, movingTimeS: 3600, averageHr: 175, intensityFactor: 0.95 }),
      act({ date: '2026-12-17', sportType: 'Run', distanceM: 2000, movingTimeS: 600, averageHr: 150 }),
      act({ date: '2026-12-08', sportType: 'Run', distanceM: 11000, movingTimeS: 3600, averageHr: 150 }),
    ];
    expect(weeklyEfficiency(acts, 'run', 4, '2026-12-18')).toEqual([
      { weekStart: '2026-12-07', efficiencyFactor: 1.222 },
      { weekStart: '2026-12-14', efficiencyFactor: 1.333 },
    ]);
  });
});
