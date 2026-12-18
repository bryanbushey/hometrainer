import type {
  Activity, ActivityStreams, AthleteSettings, BestEffort, DailyLoad, PlannedSession, RaceGoal,
} from '@hometrainer/shared';
import type { LoadMethod } from './load.ts';
import type { StravaZones } from './zones.ts';

export type Awaitable<T> = T | Promise<T>;
export interface DateRange { from?: string; to?: string }

export interface ActivityLoadRow {
  id: number;
  trainingLoad: number;
  intensityFactor?: number;
  loadMethod: LoadMethod;
}

/**
 * Everything the metrics engine reads and writes. The server implements this
 * over SQLite (server/src/insights/store.ts); tests use an in-memory version.
 * Dates are local YYYY-MM-DD; ranges are inclusive and filter on start_date_local.
 */
export interface MetricsStore {
  getActivities(range?: DateRange): Awaitable<Activity[]>;
  getStreams(activityId: number): Awaitable<ActivityStreams | undefined>;
  getSettings(): Awaitable<Partial<AthleteSettings>>;
  getBestEfforts(): Awaitable<BestEffort[]>;
  updateActivityLoads(rows: ActivityLoadRow[]): Awaitable<void>;
  getDailyLoads(range?: DateRange): Awaitable<DailyLoad[]>;
  /** Delete rows with date >= fromDate, then insert `rows`. */
  replaceDailyLoads(fromDate: string, rows: DailyLoad[]): Awaitable<void>;
  getAthleteFtpWatts?(): Awaitable<number | undefined>;
  getAthleteZones?(): Awaitable<StravaZones | undefined>;
  getNextSession?(date: string): Awaitable<PlannedSession | undefined>;
  getNextRace?(date: string): Awaitable<RaceGoal | undefined>;
}
