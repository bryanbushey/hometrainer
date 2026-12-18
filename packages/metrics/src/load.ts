import type { Activity, ActivityStreams, SportGroup } from '@hometrainer/shared';
import { gradeCostFactor, normalized, numStream, sampleDurations, toOneHz } from './streams.ts';
import type { Thresholds } from './thresholds.ts';

export type LoadMethod = 'power' | 'hr' | 'pace' | 'css' | 'suffer_score' | 'estimate';

export interface ActivityLoad {
  /** Training stress score style load; 100 = one hour at threshold. */
  load: number;
  intensityFactor?: number;
  method: LoadMethod;
}

/** Intensity assumed when nothing but duration is known. */
export const DEFAULT_INTENSITY: Record<SportGroup, number> = {
  run: 0.75,
  ride: 0.65,
  swim: 0.7,
  strength: 0.6,
  other: 0.5,
};

/** Intensity factors above this are treated as bad data and capped. */
export const MAX_IF = 1.5;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const capIf = (x: number) => Math.min(Math.max(x, 0), MAX_IF);

function result(hours: number, intensity: number, method: LoadMethod, exponent = 2): ActivityLoad {
  const ifv = capIf(intensity);
  return { load: round1(hours * ifv ** exponent * 100), intensityFactor: round3(ifv), method };
}

/** Normalized Power from a watts stream, or Strava's weighted average watts. */
export function normalizedPower(activity: Activity, streams?: ActivityStreams): number | undefined {
  const watts = numStream(streams, 'watts');
  if (watts && watts.length > 30) {
    const np = normalized(toOneHz(watts, sampleDurations(streams, watts.length)));
    if (np && np > 0) return np;
  }
  return activity.weightedAverageWatts || activity.averageWatts || undefined;
}

/** Banister TRIMP weighting for a heart-rate reserve fraction (male coefficient 1.92). */
export function trimpWeight(hrr: number): number {
  const x = Math.max(0, Math.min(1, hrr));
  return x * 0.64 * Math.exp(1.92 * x);
}

/** Banister TRIMP (minutes x weighted HRR) from an HR stream or the average HR. */
export function trimp(activity: Activity, t: Thresholds, streams?: ActivityStreams): number | undefined {
  const range = t.maxHr - t.restingHr;
  if (range <= 0) return undefined;
  const hr = numStream(streams, 'heartrate');
  if (hr && hr.length > 10) {
    const dts = sampleDurations(streams, hr.length);
    let sum = 0;
    for (let i = 0; i < hr.length; i++) {
      if (!hr[i]) continue;
      sum += (dts[i]! / 60) * trimpWeight((hr[i]! - t.restingHr) / range);
    }
    if (sum > 0) return sum;
  }
  if (activity.averageHr && activity.movingTimeS > 0) {
    return (activity.movingTimeS / 60) * trimpWeight((activity.averageHr - t.restingHr) / range);
  }
  return undefined;
}

/** hrTSS: TRIMP scaled so one hour at LTHR = 100. */
export function hrTss(activity: Activity, t: Thresholds, streams?: ActivityStreams): ActivityLoad | undefined {
  const tr = trimp(activity, t, streams);
  if (tr === undefined) return undefined;
  const ref = 60 * trimpWeight((t.lthr - t.restingHr) / (t.maxHr - t.restingHr));
  if (!(ref > 0)) return undefined;
  const load = (tr / ref) * 100;
  const hours = activity.movingTimeS / 3600;
  const ifv = hours > 0 ? Math.sqrt(load / 100 / hours) : 0;
  return { load: round1(load), intensityFactor: round3(capIf(ifv)), method: 'hr' };
}

/** Normalized graded speed (m/s) for a run: grade-adjusted, 30 s normalised. */
export function normalizedGradedSpeed(activity: Activity, streams?: ActivityStreams): number | undefined {
  const v = numStream(streams, 'velocity_smooth');
  if (v && v.length > 30) {
    const grade = numStream(streams, 'grade_smooth');
    const adj = v.map((s, i) => s * (grade && grade.length === v.length ? gradeCostFactor(grade[i]!) : 1));
    const ngs = normalized(toOneHz(adj, sampleDurations(streams, v.length)));
    if (ngs && ngs > 0) return ngs;
  }
  if (activity.movingTimeS > 0 && activity.distanceM > 0) return activity.distanceM / activity.movingTimeS;
  return activity.averageSpeedMps || undefined;
}

/**
 * Training load for one activity. Tries, in order: power TSS (rides with
 * power and an FTP), hrTSS (any sport with heart rate), rTSS (runs with a
 * threshold pace), sTSS (swims with a CSS), Strava relative effort, and a
 * duration x typical intensity estimate.
 */
export function activityLoad(activity: Activity, t: Thresholds, streams?: ActivityStreams): ActivityLoad {
  const hours = activity.movingTimeS / 3600;
  if (!(hours > 0)) return { load: 0, method: 'estimate' };
  const group = activity.sportGroup;

  if (group === 'ride' && t.ftpWatts) {
    const np = normalizedPower(activity, streams);
    if (np) return result(hours, np / t.ftpWatts, 'power');
  }

  const hr = hrTss(activity, t, streams);
  if (hr) return hr;

  if (group === 'run' && t.thresholdSpeedMps) {
    const ngs = normalizedGradedSpeed(activity, streams);
    if (ngs) return result(hours, ngs / t.thresholdSpeedMps, 'pace');
  }

  if (group === 'swim' && t.cssSpeedMps && activity.distanceM > 0) {
    return result(hours, activity.distanceM / activity.movingTimeS / t.cssSpeedMps, 'css', 3);
  }

  if (activity.sufferScore && activity.sufferScore > 0) {
    return { load: round1(activity.sufferScore), method: 'suffer_score' };
  }

  return result(hours, DEFAULT_INTENSITY[group] ?? DEFAULT_INTENSITY.other, 'estimate');
}
