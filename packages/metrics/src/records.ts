import type { BestEffort, RacePrediction } from '@hometrainer/shared';
import { addDays, localDate } from './dates.ts';

/** Best `top` efforts per distance name (Strava best-effort names such as "5k"), ranked, sorted by distance. */
export function personalRecords(efforts: BestEffort[], top = 1): BestEffort[] {
  const byName = new Map<string, BestEffort[]>();
  for (const e of efforts) {
    if (!(e.elapsedTimeS > 0)) continue;
    const list = byName.get(e.name) ?? [];
    list.push(e);
    byName.set(e.name, list);
  }
  const out: BestEffort[] = [];
  for (const list of byName.values()) {
    list.sort((a, b) => a.elapsedTimeS - b.elapsedTimeS || (a.startDate < b.startDate ? -1 : 1));
    list.slice(0, top).forEach((e, i) => out.push({ ...e, prRank: (i + 1) as 1 | 2 | 3 }));
  }
  return out.sort((a, b) => a.distanceM - b.distanceM || (a.prRank ?? 0) - (b.prRank ?? 0));
}

/** Riegel's endurance model: T2 = T1 x (D2 / D1)^1.06. */
export const RIEGEL_EXPONENT = 1.06;
export function riegel(timeS: number, fromM: number, toM: number, exponent = RIEGEL_EXPONENT): number {
  return timeS * (toM / fromM) ** exponent;
}

/**
 * Jack Daniels' VDOT from a race-effort time: oxygen cost of the pace divided
 * by the fraction of VO2 max sustainable for that duration.
 */
export function vdot(distanceM: number, timeS: number): number {
  const t = timeS / 60;
  const v = distanceM / t; // metres per minute
  const vo2 = -4.6 + 0.182258 * v + 0.000104 * v * v;
  const pct = 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  return vo2 / pct;
}

export const PREDICTION_TARGETS: { distanceName: string; distanceM: number }[] = [
  { distanceName: '5k', distanceM: 5000 },
  { distanceName: '10k', distanceM: 10000 },
  { distanceName: 'Half Marathon', distanceM: 21097.5 },
  { distanceName: 'Marathon', distanceM: 42195 },
];

/** Efforts shorter than this are too anaerobic to predict longer races from. */
export const MIN_PREDICTION_EFFORT_M = 1500;

/**
 * The most predictive recent effort: the run best effort (>= 1500 m) with the
 * highest VDOT in the last `days` days, else in all history.
 */
export function strongestEffort(efforts: BestEffort[], today: string, days = 120): BestEffort | undefined {
  const usable = efforts.filter((e) => e.distanceM >= MIN_PREDICTION_EFFORT_M && e.elapsedTimeS > 0);
  const since = addDays(today, -days);
  const recent = usable.filter((e) => localDate(e.startDate) >= since && localDate(e.startDate) <= today);
  const pool = recent.length ? recent : usable;
  let best: BestEffort | undefined;
  let bestV = -Infinity;
  for (const e of pool) {
    const v = vdot(e.distanceM, e.elapsedTimeS);
    if (v > bestV) {
      bestV = v;
      best = e;
    }
  }
  return best;
}

/** Race time predictions for 5k to marathon via Riegel from the strongest recent effort. */
export function racePredictions(efforts: BestEffort[], today: string, days = 120): RacePrediction[] {
  const base = strongestEffort(efforts, today, days);
  if (!base) return [];
  return PREDICTION_TARGETS.map((t) => ({
    distanceName: t.distanceName,
    distanceM: t.distanceM,
    predictedTimeS: Math.round(riegel(base.elapsedTimeS, base.distanceM, t.distanceM)),
    basedOn: { activityId: base.activityId, effortName: base.name },
  }));
}

export interface Vo2maxEstimate {
  /** Daniels VDOT, a running-economy-adjusted VO2 max estimate (ml/kg/min). */
  vo2max: number;
  basedOn: { activityId: number; effortName: string; startDate: string };
}

export function vo2maxEstimate(efforts: BestEffort[], today: string, days = 120): Vo2maxEstimate | undefined {
  const base = strongestEffort(efforts, today, days);
  if (!base) return undefined;
  return {
    vo2max: Math.round(vdot(base.distanceM, base.elapsedTimeS) * 10) / 10,
    basedOn: { activityId: base.activityId, effortName: base.name, startDate: base.startDate },
  };
}
