import type { DatabaseSync } from 'node:sqlite';
import type {
  Activity, ActivityStreams, AthleteSettings, BestEffort, DailyLoad, PlannedSession, RaceGoal,
} from '@hometrainer/shared';
import {
  sportGroupOf, type ActivityLoadRow, type DateRange, type MetricsStore, type StravaZones,
} from '@hometrainer/metrics';

type Row = Record<string, unknown>;

export interface SqliteStoreDeps {
  /** Decoded streams for one activity (server/src/db/repo.ts getActivityStreams). */
  getStreams(db: DatabaseSync, activityId: number): ActivityStreams | undefined | Promise<ActivityStreams | undefined>;
  getSettings(db: DatabaseSync): Partial<AthleteSettings> | Promise<Partial<AthleteSettings>>;
  getAthleteZones?(db: DatabaseSync): StravaZones | undefined | Promise<StravaZones | undefined>;
  /** Race plan helpers from workstream C3 (server/src/plan). Optional. */
  getNextSession?(date: string): PlannedSession | undefined | Promise<PlannedSession | undefined>;
  getNextRace?(date: string): RaceGoal | undefined | Promise<RaceGoal | undefined>;
}

const num = (v: unknown): number | undefined => (v === null || v === undefined || v === '' ? undefined : Number(v));
const bool = (v: unknown): boolean => v === 1 || v === true || v === '1';

function parseRaw(v: unknown): Row {
  if (typeof v !== 'string' || !v) return {};
  try {
    return JSON.parse(v) as Row;
  } catch {
    return {};
  }
}

/** Map an `activities` row (snake_case columns, raw Strava JSON in raw_json) to the shared Activity type. */
export function rowToActivity(r: Row): Activity {
  const raw = parseRaw(r.raw_json);
  const pick = (col: string, rawKey: string = col) => (r[col] !== undefined && r[col] !== null ? r[col] : raw[rawKey]);
  const sportType = String(pick('sport_type') ?? raw.type ?? 'Workout');
  const map = (raw.map ?? {}) as Row;
  return {
    id: Number(r.id),
    name: String(pick('name') ?? ''),
    sportType,
    sportGroup: (r.sport_group as Activity['sportGroup']) ?? sportGroupOf(sportType),
    startDate: String(pick('start_date')),
    startDateLocal: String(pick('start_date_local')),
    timezone: String(pick('timezone') ?? ''),
    distanceM: num(pick('distance_m', 'distance')) ?? 0,
    movingTimeS: num(pick('moving_time_s', 'moving_time')) ?? 0,
    elapsedTimeS: num(pick('elapsed_time_s', 'elapsed_time')) ?? 0,
    elevationGainM: num(pick('elevation_gain_m', 'total_elevation_gain')) ?? 0,
    averageSpeedMps: num(pick('average_speed_mps', 'average_speed')),
    maxSpeedMps: num(pick('max_speed_mps', 'max_speed')),
    averageHr: num(pick('average_hr', 'average_heartrate')),
    maxHr: num(pick('max_hr', 'max_heartrate')),
    averageWatts: num(pick('average_watts')),
    weightedAverageWatts: num(pick('weighted_average_watts')),
    kilojoules: num(pick('kilojoules')),
    averageCadence: num(pick('average_cadence')),
    sufferScore: num(pick('suffer_score')),
    trainer: bool(pick('trainer')),
    commute: bool(pick('commute')),
    gearId: (pick('gear_id') as string | undefined) ?? undefined,
    summaryPolyline: (r.summary_polyline as string | undefined) ?? (map.summary_polyline as string | undefined) ?? undefined,
    deviceName: (pick('device_name') as string | undefined) ?? undefined,
    hasStreams: bool(r.has_streams),
    trainingLoad: num(r.training_load),
    intensityFactor: num(r.intensity_factor),
  };
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return cols.some((c) => c.name === column);
}

/** MetricsStore over workstream A's SQLite tables. */
export function createSqliteStore(db: DatabaseSync, deps: SqliteStoreDeps): MetricsStore {
  const loadMethodCol = hasColumn(db, 'activities', 'load_method');

  // start_date_local is stored as "YYYY-MM-DDTHH:MM:SSZ"; compare on its date part.
  const rangeSql = (range?: DateRange) => {
    const where: string[] = [];
    const args: string[] = [];
    if (range?.from) { where.push('substr(start_date_local, 1, 10) >= ?'); args.push(range.from); }
    if (range?.to) { where.push('substr(start_date_local, 1, 10) <= ?'); args.push(range.to); }
    return { where: where.length ? `WHERE ${where.join(' AND ')}` : '', args };
  };

  return {
    getActivities(range) {
      const { where, args } = rangeSql(range);
      const rows = db.prepare(`SELECT * FROM activities ${where} ORDER BY start_date`).all(...args) as Row[];
      return rows.map(rowToActivity);
    },
    getStreams: (id) => deps.getStreams(db, id),
    getSettings: () => deps.getSettings(db),
    getAthleteZones: deps.getAthleteZones ? () => deps.getAthleteZones!(db) : undefined,
    getBestEfforts() {
      const rows = db.prepare('SELECT activity_id, name, distance_m, elapsed_time_s, start_date, pr_rank FROM best_efforts').all() as Row[];
      return rows.map((r): BestEffort => ({
        name: String(r.name),
        distanceM: Number(r.distance_m),
        elapsedTimeS: Number(r.elapsed_time_s),
        activityId: Number(r.activity_id),
        startDate: String(r.start_date),
        prRank: (num(r.pr_rank) as BestEffort['prRank']) || undefined,
      }));
    },
    updateActivityLoads(rows: ActivityLoadRow[]) {
      const stmt = loadMethodCol
        ? db.prepare('UPDATE activities SET training_load = ?, intensity_factor = ?, load_method = ? WHERE id = ?')
        : db.prepare('UPDATE activities SET training_load = ?, intensity_factor = ? WHERE id = ?');
      db.exec('BEGIN');
      try {
        for (const r of rows) {
          if (loadMethodCol) stmt.run(r.trainingLoad, r.intensityFactor ?? null, r.loadMethod, r.id);
          else stmt.run(r.trainingLoad, r.intensityFactor ?? null, r.id);
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    getDailyLoads(range) {
      const where: string[] = [];
      const args: string[] = [];
      if (range?.from) { where.push('date >= ?'); args.push(range.from); }
      if (range?.to) { where.push('date <= ?'); args.push(range.to); }
      const sql = `SELECT date, load, ctl, atl, tsb FROM daily_load ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY date`;
      return (db.prepare(sql).all(...args) as Row[]).map((r): DailyLoad => ({
        date: String(r.date), load: Number(r.load), ctl: Number(r.ctl), atl: Number(r.atl), tsb: Number(r.tsb),
      }));
    },
    replaceDailyLoads(fromDate, rows) {
      db.exec('BEGIN');
      try {
        db.prepare('DELETE FROM daily_load WHERE date >= ?').run(fromDate);
        const ins = db.prepare('INSERT INTO daily_load (date, load, ctl, atl, tsb) VALUES (?, ?, ?, ?, ?)');
        for (const r of rows) ins.run(r.date, r.load, r.ctl, r.atl, r.tsb);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    getNextSession: deps.getNextSession,
    getNextRace: deps.getNextRace,
  };
}
