import type { Activity, SportGroup, WeeklySummary } from '@hometrainer/shared';
import { addDays, localDate, mondayOf } from './dates.ts';
import { SPORT_GROUPS } from './sport.ts';

type Totals = WeeklySummary['total'];
type A = Pick<Activity, 'startDateLocal' | 'sportGroup' | 'distanceM' | 'movingTimeS' | 'trainingLoad'>;

const zero = (): Totals => ({ count: 0, distanceM: 0, movingTimeS: 0, load: 0 });
const round1 = (n: number) => Math.round(n * 10) / 10;

function emptyWeek(weekStart: string): WeeklySummary {
  const bySport = {} as Record<SportGroup, Totals>;
  for (const g of SPORT_GROUPS) bySport[g] = zero();
  return { weekStart, bySport, total: zero() };
}

function add(t: Totals, a: A) {
  t.count += 1;
  t.distanceM += a.distanceM || 0;
  t.movingTimeS += a.movingTimeS || 0;
  t.load = round1(t.load + (a.trainingLoad ?? 0));
}

/** Monday-start weekly totals for the `weeks` weeks ending with the week of `endDate`, oldest first. */
export function weeklySummaries(activities: A[], weeks: number, endDate: string): WeeklySummary[] {
  const lastMonday = mondayOf(endDate);
  const firstMonday = addDays(lastMonday, -7 * (weeks - 1));
  const map = new Map<string, WeeklySummary>();
  for (let i = 0; i < weeks; i++) {
    const ws = addDays(firstMonday, 7 * i);
    map.set(ws, emptyWeek(ws));
  }
  for (const a of activities) {
    const d = localDate(a.startDateLocal);
    if (d > endDate) continue;
    const w = map.get(mondayOf(d));
    if (!w) continue;
    add(w.bySport[a.sportGroup] ?? w.bySport.other, a);
    add(w.total, a);
  }
  return [...map.values()];
}

export interface LoadMixSlice {
  sportGroup: SportGroup;
  load: number;
  movingTimeS: number;
  count: number;
  /** Share of total load, 0-100 (falls back to share of time when no load is known). */
  pct: number;
}

/** Sport mix for the donut: share of training load per sport group between from and to (inclusive). */
export function loadMix(activities: A[], from: string, to: string): LoadMixSlice[] {
  const slices = new Map<SportGroup, LoadMixSlice>();
  for (const g of SPORT_GROUPS) slices.set(g, { sportGroup: g, load: 0, movingTimeS: 0, count: 0, pct: 0 });
  for (const a of activities) {
    const d = localDate(a.startDateLocal);
    if (d < from || d > to) continue;
    const s = slices.get(a.sportGroup) ?? slices.get('other')!;
    s.load += a.trainingLoad ?? 0;
    s.movingTimeS += a.movingTimeS || 0;
    s.count += 1;
  }
  const all = [...slices.values()];
  const totalLoad = all.reduce((t, s) => t + s.load, 0);
  const totalTime = all.reduce((t, s) => t + s.movingTimeS, 0);
  for (const s of all) {
    s.pct = totalLoad > 0 ? round1((s.load / totalLoad) * 100) : totalTime > 0 ? round1((s.movingTimeS / totalTime) * 100) : 0;
    s.load = round1(s.load);
  }
  return all.filter((s) => s.count > 0).sort((a, b) => b.pct - a.pct);
}

/**
 * Consecutive days with at least one activity, ending today. If there is no
 * activity yet today the streak still counts up to yesterday (it is not broken
 * until the day is over).
 */
export function streakDays(activities: Pick<Activity, 'startDateLocal'>[], today: string): number {
  const days = new Set(activities.map((a) => localDate(a.startDateLocal)));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Per-day load and distance for the 7 days ending on `date`, oldest first. */
export function lastNDays(activities: A[], date: string, n = 7): { date: string; load: number; distanceM: number }[] {
  const out = new Map<string, { date: string; load: number; distanceM: number }>();
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(date, -i);
    out.set(d, { date: d, load: 0, distanceM: 0 });
  }
  for (const a of activities) {
    const row = out.get(localDate(a.startDateLocal));
    if (!row) continue;
    row.load = round1(row.load + (a.trainingLoad ?? 0));
    row.distanceM += a.distanceM || 0;
  }
  return [...out.values()];
}
