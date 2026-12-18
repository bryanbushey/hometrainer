import { describe, expect, it } from 'vitest';
import { dailyLoadSeries } from '../src/fitness.ts';
import { dateRange } from '../src/dates.ts';
import { monotonyStrain, readiness } from '../src/readiness.ts';
import { act } from './helpers.ts';

function series(loadFor: (d: string, i: number) => number, from = '2026-09-01', to = '2026-12-17') {
  const days = dateRange(from, to);
  return dailyLoadSeries(new Map(days.map((d, i) => [d, loadFor(d, i)])), from, to);
}

describe('monotonyStrain', () => {
  it('computes Foster monotony and strain', () => {
    const s = series((_, i) => (i % 2 ? 100 : 0), '2026-12-01', '2026-12-07');
    const r = monotonyStrain(s, '2026-12-07');
    // loads: 0,100,0,100,0,100,0 -> mean 42.86, sd 49.49
    expect(r.weekLoad).toBe(300);
    expect(r.monotony).toBeCloseTo(0.87, 2);
    expect(r.strain).toBe(260);
  });
  it('is undefined with no training', () => {
    expect(monotonyStrain([], '2026-12-07').monotony).toBeUndefined();
  });
});

describe('readiness', () => {
  it('steady training with an easy day yesterday is on track', () => {
    const s = series((_, i) => (i % 7 === 6 ? 0 : i % 7 === 2 ? 110 : 60));
    const acts = [act({ date: '2026-12-15', trainingLoad: 110, intensityFactor: 0.9 }), act({ date: '2026-12-17', trainingLoad: 0 })];
    const r = readiness(s, acts, '2026-12-18');
    expect(r.label).toBe('on track');
    expect(r.headline).toBe('Recovery is on track.');
    expect(r.score).toBeGreaterThanOrEqual(55);
    expect(r.factors.find((f) => f.name === 'Last hard session')!.value).toBe('3 days ago');
    expect(r.factors.at(-1)!.value).toBe('Training load (estimated)');
  });

  it('a big block with a hard session yesterday is tired or worse', () => {
    const s = series((d) => (d >= '2026-12-04' ? 150 : 50));
    const acts = [act({ date: '2026-12-17', trainingLoad: 150, intensityFactor: 0.9 })];
    const r = readiness(s, acts, '2026-12-18');
    expect(['tired', 'overreaching']).toContain(r.label);
    expect(r.score).toBeLessThan(55);
    expect(r.factors[0]!.impact).toBe('down');
  });

  it('a taper week reads fresh', () => {
    const s = series((d) => (d >= '2026-12-11' ? 15 : 70));
    const acts = [act({ date: '2026-12-16', trainingLoad: 15, intensityFactor: 0.6 })];
    const r = readiness(s, acts, '2026-12-18');
    expect(r.label).toBe('fresh');
  });

  it('two weeks off reads as detraining', () => {
    const s = series((d) => (d >= '2026-12-03' ? 0 : 70));
    const acts = [act({ date: '2026-12-02', trainingLoad: 70 })];
    expect(readiness(s, acts, '2026-12-18').label).toBe('detraining');
  });

  it('does not count training on the day itself', () => {
    const s = series(() => 60);
    const a = readiness(s, [act({ date: '2026-12-10', trainingLoad: 60 })], '2026-12-18');
    const b = readiness(s, [act({ date: '2026-12-10', trainingLoad: 60 }), act({ date: '2026-12-18', trainingLoad: 300 })], '2026-12-18');
    expect(b.score).toBe(a.score);
  });
});
