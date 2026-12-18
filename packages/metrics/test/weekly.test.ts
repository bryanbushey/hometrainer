import { describe, expect, it } from 'vitest';
import { lastNDays, loadMix, streakDays, weeklySummaries } from '../src/weekly.ts';
import { act } from './helpers.ts';

const acts = [
  act({ date: '2026-12-14', sportType: 'Run', distanceM: 10000, movingTimeS: 3000, trainingLoad: 60 }),
  act({ date: '2026-12-15', sportType: 'VirtualRide', distanceM: 30000, movingTimeS: 3600, trainingLoad: 80 }),
  act({ date: '2026-12-16', sportType: 'WeightTraining', distanceM: 0, movingTimeS: 2700, trainingLoad: 20 }),
  act({ date: '2026-12-17', sportType: 'Run', distanceM: 8000, movingTimeS: 2400, trainingLoad: 40 }),
  act({ date: '2026-12-10', sportType: 'Swim', distanceM: 2000, movingTimeS: 2400, trainingLoad: 30 }),
];

describe('weeklySummaries', () => {
  it('groups by Monday weeks, oldest first, including empty weeks', () => {
    const w = weeklySummaries(acts, 3, '2026-12-18');
    expect(w.map((x) => x.weekStart)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14']);
    expect(w[0]!.total.count).toBe(0);
    expect(w[1]!.bySport.swim).toEqual({ count: 1, distanceM: 2000, movingTimeS: 2400, load: 30 });
    expect(w[2]!.total).toEqual({ count: 4, distanceM: 48000, movingTimeS: 11700, load: 200 });
    expect(w[2]!.bySport.run.count).toBe(2);
    expect(w[2]!.bySport.ride.load).toBe(80);
  });
});

describe('loadMix', () => {
  it('returns load percentages, biggest first', () => {
    const m = loadMix(acts, '2026-12-14', '2026-12-18');
    expect(m.map((s) => [s.sportGroup, s.pct])).toEqual([['run', 50], ['ride', 40], ['strength', 10]]);
  });
});

describe('streakDays', () => {
  it('counts consecutive days back from today', () => {
    expect(streakDays(acts, '2026-12-17')).toBe(4);
  });
  it('is not broken until the day is over', () => {
    expect(streakDays(acts, '2026-12-18')).toBe(4);
    expect(streakDays(acts, '2026-12-19')).toBe(0);
  });
});

describe('lastNDays', () => {
  it('lists 7 days with zeros for rest days', () => {
    const d = lastNDays(acts, '2026-12-18');
    expect(d).toHaveLength(7);
    expect(d[0]).toEqual({ date: '2026-12-12', load: 0, distanceM: 0 });
    expect(d.at(-2)).toEqual({ date: '2026-12-17', load: 40, distanceM: 8000 });
  });
});
