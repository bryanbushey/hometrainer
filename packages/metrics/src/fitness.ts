import type { Activity, DailyLoad } from '@hometrainer/shared';
import { addDays, dateRange, localDate } from './dates.ts';

/** Fitness (chronic training load) time constant, days. */
export const CTL_DAYS = 42;
/** Fatigue (acute training load) time constant, days. */
export const ATL_DAYS = 7;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Sum of trainingLoad per local calendar day. */
export function loadByDay(activities: Pick<Activity, 'startDateLocal' | 'trainingLoad'>[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of activities) {
    const d = localDate(a.startDateLocal);
    m.set(d, (m.get(d) ?? 0) + (a.trainingLoad ?? 0));
  }
  return m;
}

/**
 * Fitness / fatigue / form series (the Banister impulse-response model in
 * its exponentially weighted form, as popularised by TrainingPeaks):
 *   CTL[d] = CTL[d-1] + (load[d] - CTL[d-1]) / 42
 *   ATL[d] = ATL[d-1] + (load[d] - ATL[d-1]) / 7
 *   TSB[d] = CTL[d-1] - ATL[d-1]   (form going into the day)
 * `seed` is the row for the day before `from` (zeros if absent).
 */
export function dailyLoadSeries(
  loads: Map<string, number>,
  from: string,
  to: string,
  seed?: Pick<DailyLoad, 'ctl' | 'atl'>,
): DailyLoad[] {
  let ctl = seed?.ctl ?? 0;
  let atl = seed?.atl ?? 0;
  const out: DailyLoad[] = [];
  for (const date of dateRange(from, to)) {
    const load = loads.get(date) ?? 0;
    const tsb = ctl - atl;
    ctl = ctl + (load - ctl) / CTL_DAYS;
    atl = atl + (load - atl) / ATL_DAYS;
    out.push({ date, load: round1(load), ctl: round1(ctl), atl: round1(atl), tsb: round1(tsb) });
  }
  return out;
}

/** Convenience: series from activities, starting at the first activity day. */
export function dailyLoadsFromActivities(
  activities: Pick<Activity, 'startDateLocal' | 'trainingLoad'>[],
  to: string,
  from?: string,
): DailyLoad[] {
  const loads = loadByDay(activities);
  const first = from ?? [...loads.keys()].sort()[0];
  if (!first || first > to) return [];
  return dailyLoadSeries(loads, first, to);
}

/** Change in CTL over the last `days` days (fitness points per week by default). */
export function rampRate(series: DailyLoad[], date: string, days = 7): number | undefined {
  const byDate = new Map(series.map((r) => [r.date, r]));
  const now = byDate.get(date);
  const then = byDate.get(addDays(date, -days));
  if (!now || !then) return undefined;
  return round1(now.ctl - then.ctl);
}

/** Row for a given date, or a zeroed row that decays the last known values forward. */
export function rowFor(series: DailyLoad[], date: string): DailyLoad {
  const exact = series.find((r) => r.date === date);
  if (exact) return exact;
  const before = [...series].reverse().find((r) => r.date < date);
  if (!before) return { date, load: 0, ctl: 0, atl: 0, tsb: 0 };
  const extended = dailyLoadSeries(new Map(), addDays(before.date, 1), date, before);
  return extended[extended.length - 1]!;
}
