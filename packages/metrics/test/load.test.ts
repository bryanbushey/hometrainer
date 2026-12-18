import { describe, expect, it } from 'vitest';
import { activityLoad, normalizedPower } from '../src/load.ts';
import { resolveThresholds } from '../src/thresholds.ts';
import { act, constant, seconds } from './helpers.ts';
import { gradeCostFactor, normalized } from '../src/streams.ts';

const t = resolveThresholds({
  ftpWatts: 250, maxHr: 190, restingHr: 50, lthr: 170, thresholdPaceSecPerKm: 240, swimCssSecPer100m: 100,
});

describe('normalisation', () => {
  it('NP of constant power equals the power', () => {
    expect(normalized(constant(200, 600))).toBeCloseTo(200, 6);
  });
  it('NP of surging power is above the average', () => {
    const surging = Array.from({ length: 3600 }, (_, i) => (Math.floor(i / 60) % 2 ? 350 : 150));
    const np = normalized(surging)!;
    expect(np).toBeGreaterThan(250);
    expect(np).toBeLessThan(350);
  });
  it('grade cost is 1 on the flat, higher uphill', () => {
    expect(gradeCostFactor(0)).toBeCloseTo(1, 6);
    expect(gradeCostFactor(10)).toBeGreaterThan(1.4);
  });
});

describe('activityLoad', () => {
  it('power TSS: one hour at FTP = 100', () => {
    const a = act({ sportType: 'Ride', weightedAverageWatts: 250, averageHr: 150 });
    expect(activityLoad(a, t)).toEqual({ load: 100, intensityFactor: 1, method: 'power' });
  });

  it('power TSS from a watts stream', () => {
    const a = act({ sportType: 'Ride', movingTimeS: 3600, hasStreams: true });
    const streams = { time: seconds(3600), watts: constant(200, 3600) };
    expect(normalizedPower(a, streams)).toBeCloseTo(200, 6);
    const r = activityLoad(a, t, streams);
    expect(r.method).toBe('power');
    expect(r.intensityFactor).toBe(0.8);
    expect(r.load).toBeCloseTo(64, 1);
  });

  it('hrTSS: one hour at LTHR = 100', () => {
    const a = act({ sportType: 'Run', averageHr: 170 });
    const r = activityLoad(a, t);
    expect(r.method).toBe('hr');
    expect(r.load).toBeCloseTo(100, 1);
    expect(r.intensityFactor).toBeCloseTo(1, 3);
  });

  it('hrTSS from a stream ignores pauses', () => {
    const time = [...seconds(1800), ...seconds(1800).map((s) => s + 3600)]; // 1 h break in the middle
    const a = act({ sportType: 'Run', averageHr: 170, movingTimeS: 3600, hasStreams: true });
    const r = activityLoad(a, t, { time, heartrate: constant(170, 3600) });
    expect(r.load).toBeCloseTo(100, 0);
  });

  it('rTSS: one hour at threshold pace on the flat = 100', () => {
    const a = act({ sportType: 'Run', distanceM: 15000, movingTimeS: 3600 }); // 4:00/km
    expect(activityLoad(a, t)).toEqual({ load: 100, intensityFactor: 1, method: 'pace' });
  });

  it('sTSS: one hour at CSS = 100, cubed intensity', () => {
    const a = act({ sportType: 'Swim', distanceM: 3600, movingTimeS: 3600 });
    expect(activityLoad(a, t)).toEqual({ load: 100, intensityFactor: 1, method: 'css' });
    const slow = act({ sportType: 'Swim', distanceM: 1800, movingTimeS: 3600 });
    expect(activityLoad(slow, t).load).toBeCloseTo(12.5, 1);
  });

  it('falls back to relative effort, then to a duration estimate', () => {
    const bare = resolveThresholds({});
    expect(activityLoad(act({ sportType: 'Yoga', sufferScore: 12 }), bare)).toEqual({ load: 12, method: 'suffer_score' });
    const r = activityLoad(act({ sportType: 'WeightTraining', movingTimeS: 1800 }), bare);
    expect(r).toEqual({ load: 18, intensityFactor: 0.6, method: 'estimate' });
  });

  it('zero duration means zero load', () => {
    expect(activityLoad(act({ movingTimeS: 0 }), t).load).toBe(0);
  });
});

describe('resolveThresholds', () => {
  it('derives max HR from history and LTHR from max', () => {
    const r = resolveThresholds({}, { activities: [{ maxHr: 186 }, { maxHr: 240 }, { maxHr: 175 }] });
    expect(r.maxHr).toBe(186);
    expect(r.lthr).toBe(167);
    expect(r.restingHr).toBe(60);
    expect(r.estimated).toEqual(['maxHr', 'restingHr', 'lthr']);
  });
});
