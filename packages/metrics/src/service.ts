import type { Activity, TodayView, ZoneDistribution } from '@hometrainer/shared';
import { addDays, daysBetween, ianaFromStrava, localDate, todayIn } from './dates.ts';
import { dailyLoadSeries, loadByDay, rowFor } from './fitness.ts';
import { activityLoad } from './load.ts';
import { readiness } from './readiness.ts';
import type { ActivityLoadRow, MetricsStore } from './store.ts';
import { resolveThresholds, type Thresholds } from './thresholds.ts';
import { lastNDays, streakDays, weeklySummaries } from './weekly.ts';
import {
  defaultHrZones, defaultPaceZones, defaultPowerZones, zoneDistribution, zonesFromStrava, type ZoneBound, type ZoneKind,
} from './zones.ts';

function latest(activities: Activity[]): Activity | undefined {
  let best: Activity | undefined;
  for (const a of activities) if (!best || a.startDate > best.startDate) best = a;
  return best;
}

/** "Today" for the athlete: the time zone of their latest activity, else this computer's. */
export function athleteToday(activities: Activity[], now: Date = new Date()): string {
  const tz = ianaFromStrava(latest(activities)?.timezone);
  try {
    return todayIn(tz, now);
  } catch {
    return todayIn(undefined, now);
  }
}

export async function loadThresholds(store: MetricsStore, activities?: Activity[]): Promise<Thresholds> {
  const [settings, ftp, acts] = await Promise.all([
    store.getSettings(),
    store.getAthleteFtpWatts?.(),
    activities ?? store.getActivities(),
  ]);
  return resolveThresholds(settings, { athleteFtpWatts: ftp, activities: acts });
}

/**
 * Recompute per-activity training load for activities on or after `fromDate`,
 * then rewrite the daily fitness/fatigue/form rows from `fromDate` to today.
 * Call after every sync batch with the earliest local date that changed, and
 * with the first activity date (or `recomputeAll`) when thresholds change.
 */
export async function recomputeFrom(store: MetricsStore, fromDate: string, now: Date = new Date()): Promise<{ activities: number; days: number }> {
  const all = await store.getActivities();
  if (all.length === 0) {
    await store.replaceDailyLoads(fromDate, []);
    return { activities: 0, days: 0 };
  }
  const t = await loadThresholds(store, all);

  const rows: ActivityLoadRow[] = [];
  for (const a of all) {
    if (localDate(a.startDateLocal) < fromDate) continue;
    const streams = a.hasStreams ? await store.getStreams(a.id) : undefined;
    const r = activityLoad(a, t, streams);
    a.trainingLoad = r.load;
    a.intensityFactor = r.intensityFactor;
    rows.push({ id: a.id, trainingLoad: r.load, intensityFactor: r.intensityFactor, loadMethod: r.method });
  }
  if (rows.length) await store.updateActivityLoads(rows);

  const firstActivityDay = all.map((a) => localDate(a.startDateLocal)).sort()[0]!;
  let start = fromDate < firstActivityDay ? firstActivityDay : fromDate;
  const seedRows = await store.getDailyLoads({ from: addDays(start, -1), to: addDays(start, -1) });
  let seed: (typeof seedRows)[number] | undefined = seedRows[0];
  if (!seed && start > firstActivityDay) {
    // No stored history before `start`: rebuild from the first activity.
    start = firstActivityDay;
    seed = undefined;
  }
  const lastActivityDay = all.map((a) => localDate(a.startDateLocal)).sort().at(-1)!;
  const today = athleteToday(all, now);
  const end = today > lastActivityDay ? today : lastActivityDay;
  const series = dailyLoadSeries(loadByDay(all), start, end, seed);
  await store.replaceDailyLoads(start, series);
  return { activities: rows.length, days: series.length };
}

export async function recomputeAll(store: MetricsStore, now: Date = new Date()) {
  return recomputeFrom(store, '0000-01-01', now);
}

export async function buildTodayView(store: MetricsStore, date?: string, now: Date = new Date()): Promise<TodayView> {
  const all = await store.getActivities();
  const today = date ?? athleteToday(all, now);
  const series = await store.getDailyLoads({ from: addDays(today, -60), to: today });
  const upToToday = all.filter((a) => localDate(a.startDateLocal) <= today);
  const latestActivity = latest(upToToday);

  const [nextSession, race] = await Promise.all([store.getNextSession?.(today), store.getNextRace?.(today)]);

  return {
    date: today,
    readiness: readiness(series, upToToday, today),
    form: rowFor(series, today),
    weekVolume: weeklySummaries(upToToday, 1, today)[0]!,
    last7Days: lastNDays(upToToday, today, 7),
    latestActivity,
    latestActivityPolyline: latestActivity?.summaryPolyline,
    nextSession,
    nextRace: race ? { ...race, daysOut: daysBetween(today, race.date) } : undefined,
    streakDays: streakDays(upToToday, today),
  };
}

/** Zones to use for a kind: Strava's athlete zones when present, else defaults from thresholds. */
export function zonesFor(kind: ZoneKind, t: Thresholds, strava?: ReturnType<typeof zonesFromStrava>): ZoneBound[] | undefined {
  if (kind === 'heartrate') return strava?.heartrate ?? defaultHrZones(t);
  if (kind === 'power') return strava?.power ?? defaultPowerZones(t);
  return defaultPaceZones(t);
}

/** Zone time across all activities with streams in a date range. Pace zones use runs only. */
export async function zoneTimeInRange(store: MetricsStore, kind: ZoneKind, from: string, to: string): Promise<ZoneDistribution | undefined> {
  const acts = await store.getActivities({ from, to });
  const t = await loadThresholds(store);
  const zones = zonesFor(kind, t, zonesFromStrava(await store.getAthleteZones?.()));
  if (!zones) return undefined;
  const relevant = acts.filter((a) => a.hasStreams && (kind !== 'pace' || a.sportGroup === 'run') && (kind !== 'power' || a.sportGroup === 'ride'));
  const streams = [];
  for (const a of relevant) streams.push(await store.getStreams(a.id));
  return zoneDistribution(streams, kind, zones);
}
