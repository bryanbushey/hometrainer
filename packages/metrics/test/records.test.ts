import { describe, expect, it } from 'vitest';
import type { BestEffort } from '@hometrainer/shared';
import { personalRecords, racePredictions, riegel, vdot, vo2maxEstimate } from '../src/records.ts';

const e = (name: string, distanceM: number, elapsedTimeS: number, startDate: string, activityId = 1): BestEffort => ({
  name, distanceM, elapsedTimeS, startDate, activityId,
});

describe('vdot', () => {
  it('matches Daniels tables', () => {
    expect(vdot(5000, 19 * 60 + 57)).toBeCloseTo(50, 0); // 5k 19:57 -> VDOT 50
    expect(vdot(42195, 3 * 3600 + 10 * 60 + 49)).toBeCloseTo(50, 0); // marathon 3:10:49 -> VDOT 50
    expect(vdot(10000, 46 * 60 + 21)).toBeCloseTo(44, 0); // 10k 46:21 -> VDOT 44
  });
});

describe('riegel', () => {
  it('uses exponent 1.06', () => {
    expect(riegel(1200, 5000, 10000)).toBeCloseTo(2501.9, 1);
  });
});

describe('records and predictions', () => {
  const efforts = [
    e('1k', 1000, 200, '2026-12-01T00:00:00Z', 9),
    e('5k', 5000, 1250, '2026-11-01T00:00:00Z', 2),
    e('5k', 5000, 1200, '2026-12-10T00:00:00Z', 3),
    e('5k', 5000, 1300, '2026-06-01T00:00:00Z', 4),
    e('10k', 10000, 2700, '2026-10-01T00:00:00Z', 5),
    e('Half-Marathon', 21097.5, 5400, '2025-01-01T00:00:00Z', 6),
  ];

  it('ranks the best efforts per distance', () => {
    const prs = personalRecords(efforts);
    expect(prs.map((p) => [p.name, p.elapsedTimeS, p.prRank])).toEqual([
      ['1k', 200, 1], ['5k', 1200, 1], ['10k', 2700, 1], ['Half-Marathon', 5400, 1],
    ]);
    expect(personalRecords(efforts, 3).filter((p) => p.name === '5k').map((p) => p.activityId)).toEqual([3, 2, 4]);
  });

  it('predicts from the strongest recent effort over 1500 m', () => {
    const p = racePredictions(efforts, '2026-12-18');
    expect(p).toHaveLength(4);
    expect(p[0]).toMatchObject({ distanceName: '5k', predictedTimeS: 1200, basedOn: { activityId: 3, effortName: '5k' } });
    expect(p[3]!.predictedTimeS).toBe(Math.round(riegel(1200, 5000, 42195)));
  });

  it('falls back to all history when nothing is recent', () => {
    const v = vo2maxEstimate([efforts[5]!], '2026-12-18');
    expect(v?.basedOn.activityId).toBe(6);
    expect(racePredictions([], '2026-12-18')).toEqual([]);
  });
});
