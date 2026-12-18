/**
 * Data access for the core tables. Other workstreams should read through these
 * helpers rather than decoding columns (e.g. gzip streams) themselves.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import type {
  Activity, ActivityStreams, Athlete, AthleteSettings, BestEffort, Gear, SportGroup,
} from '@hometrainer/shared';
import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './index.js';
import { sportGroupOf } from '../strava/mapping.js';
import type {
  StravaAthlete, StravaDetailedActivity, StravaStreamSet, StravaSummaryActivity, StravaZones,
} from '../strava/types.js';

type Row = Record<string, unknown>;
const now = () => new Date().toISOString();
const num = (v: unknown): number | undefined => (v == null ? undefined : Number(v));

// ---------------------------------------------------------------- key/value

function kvGet<T>(db: DatabaseSync, table: 'settings' | 'sync_state', key: string): T | undefined {
  const row = db.prepare(`SELECT value FROM ${table} WHERE key = ?`).get(key) as { value: string } | undefined;
  return row ? (JSON.parse(row.value) as T) : undefined;
}
function kvSet(db: DatabaseSync, table: 'settings' | 'sync_state', key: string, value: unknown): void {
  if (value === undefined) {
    db.prepare(`DELETE FROM ${table} WHERE key = ?`).run(key);
    return;
  }
  db.prepare(`INSERT INTO ${table} (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    .run(key, JSON.stringify(value));
}

export const getSyncState = <T>(db: DatabaseSync, key: string) => kvGet<T>(db, 'sync_state', key);
export const setSyncState = (db: DatabaseSync, key: string, value: unknown) => kvSet(db, 'sync_state', key, value);

// ---------------------------------------------------------------- athlete

export function upsertAthlete(db: DatabaseSync, a: StravaAthlete): void {
  db.prepare(`
    INSERT INTO athlete (id, first_name, last_name, profile_image_url, measurement_preference, weight_kg, ftp_watts, raw_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      first_name = excluded.first_name, last_name = excluded.last_name,
      profile_image_url = excluded.profile_image_url, measurement_preference = excluded.measurement_preference,
      weight_kg = excluded.weight_kg, ftp_watts = excluded.ftp_watts, raw_json = excluded.raw_json, updated_at = excluded.updated_at
  `).run(
    a.id, a.firstname ?? '', a.lastname ?? '', a.profile ?? a.profile_medium ?? null,
    a.measurement_preference === 'feet' ? 'feet' : 'meters', a.weight || null, a.ftp || null, JSON.stringify(a), now(),
  );
  if (a.shoes || a.bikes) upsertGearFromAthlete(db, a);
}

export function getAthlete(db: DatabaseSync): Athlete | undefined {
  const r = db.prepare('SELECT * FROM athlete ORDER BY updated_at DESC LIMIT 1').get() as Row | undefined;
  if (!r) return undefined;
  const image = r.profile_image_url as string | null;
  return {
    id: Number(r.id),
    firstName: String(r.first_name),
    lastName: String(r.last_name),
    // Strava returns a relative "avatar/athlete/large.png" placeholder when there is no photo.
    profileImageUrl: image && /^https?:\/\//.test(image) ? image : undefined,
    measurementPreference: r.measurement_preference === 'feet' ? 'feet' : 'meters',
    weightKg: num(r.weight_kg),
    ftpWatts: num(r.ftp_watts),
  };
}

// ---------------------------------------------------------------- tokens

export interface StoredTokens {
  athleteId: number;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scope: string;
}

export function getTokens(db: DatabaseSync): StoredTokens | undefined {
  const r = db.prepare('SELECT * FROM tokens ORDER BY updated_at DESC LIMIT 1').get() as Row | undefined;
  if (!r) return undefined;
  return {
    athleteId: Number(r.athlete_id),
    accessToken: String(r.access_token),
    refreshToken: String(r.refresh_token),
    expiresAt: Number(r.expires_at),
    scope: String(r.scope),
  };
}

export function saveTokens(db: DatabaseSync, t: StoredTokens): void {
  transaction(db, () => {
    // Single-athlete app: replace whatever was there.
    db.prepare('DELETE FROM tokens WHERE athlete_id <> ?').run(t.athleteId);
    db.prepare(`
      INSERT INTO tokens (athlete_id, access_token, refresh_token, expires_at, scope, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(athlete_id) DO UPDATE SET access_token = excluded.access_token, refresh_token = excluded.refresh_token,
        expires_at = excluded.expires_at, scope = CASE WHEN excluded.scope = '' THEN tokens.scope ELSE excluded.scope END,
        updated_at = excluded.updated_at
    `).run(t.athleteId, t.accessToken, t.refreshToken, t.expiresAt, t.scope, now());
  });
}

export function deleteTokens(db: DatabaseSync): void {
  db.prepare('DELETE FROM tokens').run();
}

/** Removes every piece of Strava data (used when the user disconnects and asks to delete their data). */
export function deleteAllStravaData(db: DatabaseSync): void {
  transaction(db, () => {
    for (const t of ['streams', 'best_efforts', 'activities', 'gear', 'daily_load', 'sync_state', 'tokens', 'athlete']) {
      db.exec(`DELETE FROM ${t}`);
    }
  });
}

// ---------------------------------------------------------------- activities

const ACTIVITY_SUMMARY_COLUMNS = [
  'athlete_id', 'name', 'sport_type', 'sport_group', 'start_date', 'start_date_local', 'timezone', 'distance_m',
  'moving_time_s', 'elapsed_time_s', 'elevation_gain_m', 'average_speed_mps', 'max_speed_mps', 'average_hr', 'max_hr',
  'average_watts', 'weighted_average_watts', 'device_watts', 'kilojoules', 'average_cadence', 'suffer_score', 'trainer',
  'commute', 'manual', 'gear_id', 'summary_polyline', 'has_heartrate', 'raw_json', 'updated_at',
] as const;

function summaryValues(a: StravaSummaryActivity): (string | number | null)[] {
  const sportType = a.sport_type || a.type || 'Workout';
  const polyline = a.map?.summary_polyline || null;
  const v = (x: number | undefined | null) => (x == null ? null : x);
  return [
    a.athlete?.id ?? null, a.name ?? '', sportType, sportGroupOf(sportType), a.start_date, a.start_date_local,
    a.timezone ?? '', a.distance ?? 0, a.moving_time ?? 0, a.elapsed_time ?? 0, a.total_elevation_gain ?? 0,
    v(a.average_speed), v(a.max_speed), v(a.average_heartrate), v(a.max_heartrate), v(a.average_watts),
    v(a.weighted_average_watts), a.device_watts ? 1 : 0, v(a.kilojoules), v(a.average_cadence), v(a.suffer_score),
    a.trainer ? 1 : 0, a.commute ? 1 : 0, a.manual ? 1 : 0, a.gear_id ?? null, polyline,
    a.has_heartrate ? 1 : 0, JSON.stringify(a), now(),
  ];
}

/** True when Strava will have recorded streams for this activity (manual entries have none). */
function expectsStreams(a: StravaSummaryActivity): boolean {
  if (a.manual) return false;
  return Boolean(a.has_heartrate || a.device_watts || a.map?.summary_polyline || a.average_cadence || (a.distance ?? 0) > 0);
}

/**
 * Inserts or updates activity summaries. Keeps sync bookkeeping and the metrics
 * engine's columns. Returns the earliest local date (YYYY-MM-DD) that changed, if any.
 */
export function upsertActivities(db: DatabaseSync, activities: StravaSummaryActivity[]): string | undefined {
  if (activities.length === 0) return undefined;
  const cols = ['id', ...ACTIVITY_SUMMARY_COLUMNS, 'streams_state'];
  const updates = ACTIVITY_SUMMARY_COLUMNS.map((c) => `${c} = excluded.${c}`).join(', ');
  const stmt = db.prepare(`
    INSERT INTO activities (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
    ON CONFLICT(id) DO UPDATE SET ${updates}
  `);
  let earliest: string | undefined;
  transaction(db, () => {
    for (const a of activities) {
      stmt.run(a.id, ...summaryValues(a), expectsStreams(a) ? 0 : 2);
      const day = a.start_date_local.slice(0, 10);
      if (!earliest || day < earliest) earliest = day;
    }
  });
  return earliest;
}

export function activityFromRow(r: Row): Activity {
  return {
    id: Number(r.id),
    name: String(r.name),
    sportType: String(r.sport_type),
    sportGroup: r.sport_group as SportGroup,
    startDate: String(r.start_date),
    startDateLocal: String(r.start_date_local),
    timezone: String(r.timezone),
    distanceM: Number(r.distance_m),
    movingTimeS: Number(r.moving_time_s),
    elapsedTimeS: Number(r.elapsed_time_s),
    elevationGainM: Number(r.elevation_gain_m),
    averageSpeedMps: num(r.average_speed_mps),
    maxSpeedMps: num(r.max_speed_mps),
    averageHr: num(r.average_hr),
    maxHr: num(r.max_hr),
    averageWatts: num(r.average_watts),
    weightedAverageWatts: num(r.weighted_average_watts),
    kilojoules: num(r.kilojoules),
    averageCadence: num(r.average_cadence),
    sufferScore: num(r.suffer_score),
    trainer: Boolean(r.trainer),
    commute: Boolean(r.commute),
    gearId: (r.gear_id as string | null) ?? undefined,
    summaryPolyline: (r.summary_polyline as string | null) ?? undefined,
    deviceName: (r.device_name as string | null) ?? undefined,
    hasStreams: Boolean(r.has_streams),
    trainingLoad: num(r.training_load),
    intensityFactor: num(r.intensity_factor),
  };
}

const LIST_COLUMNS = `id, name, sport_type, sport_group, start_date, start_date_local, timezone, distance_m, moving_time_s,
  elapsed_time_s, elevation_gain_m, average_speed_mps, max_speed_mps, average_hr, max_hr, average_watts,
  weighted_average_watts, kilojoules, average_cadence, suffer_score, trainer, commute, gear_id, summary_polyline,
  device_name, has_streams, training_load, intensity_factor`;

export interface ActivityQuery {
  /** Inclusive local date or datetime, e.g. 2026-12-01 */
  from?: string;
  /** Inclusive local date (whole day) or datetime */
  to?: string;
  /** A sport group (run, ride, swim, strength, other) or a Strava sport type (Run, VirtualRide, ...). Comma-separated allowed. */
  sport?: string;
  limit?: number;
  cursor?: string;
}

const encodeCursor = (startDate: string, id: number) => Buffer.from(`${startDate}|${id}`).toString('base64url');
function decodeCursor(cursor: string): { startDate: string; id: number } | undefined {
  const [startDate, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  return startDate && id && Number.isFinite(Number(id)) ? { startDate, id: Number(id) } : undefined;
}

/** Newest first, keyset-paginated. */
export function listActivities(db: DatabaseSync, q: ActivityQuery = {}): { items: Activity[]; nextCursor?: string } {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q.from) {
    where.push('start_date_local >= ?');
    params.push(q.from);
  }
  if (q.to) {
    where.push('start_date_local <= ?');
    params.push(q.to.length === 10 ? `${q.to}T23:59:59Z` : q.to);
  }
  if (q.sport) {
    const parts = q.sport.split(',').map((s) => s.trim()).filter(Boolean);
    const groups = new Set(['run', 'ride', 'swim', 'strength', 'other']);
    const ors = parts.map((p) => {
      params.push(p);
      return groups.has(p) ? 'sport_group = ?' : 'sport_type = ?';
    });
    if (ors.length) where.push(`(${ors.join(' OR ')})`);
  }
  if (q.cursor) {
    const c = decodeCursor(q.cursor);
    if (c) {
      where.push('(start_date < ? OR (start_date = ? AND id < ?))');
      params.push(c.startDate, c.startDate, c.id);
    }
  }
  const limit = Math.min(Math.max(Math.trunc(q.limit ?? 50), 1), 500);
  const sql = `SELECT ${LIST_COLUMNS} FROM activities ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY start_date DESC, id DESC LIMIT ?`;
  const rows = db.prepare(sql).all(...params, limit + 1) as Row[];
  const items = rows.slice(0, limit).map(activityFromRow);
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > limit && last ? encodeCursor(last.startDate, last.id) : undefined };
}

export function getActivity(db: DatabaseSync, id: number): Activity | undefined {
  const r = db.prepare(`SELECT ${LIST_COLUMNS} FROM activities WHERE id = ?`).get(id) as Row | undefined;
  return r ? activityFromRow(r) : undefined;
}

export function countActivities(db: DatabaseSync): number {
  return Number((db.prepare('SELECT COUNT(*) AS n FROM activities').get() as Row).n);
}

/** Saves the detailed activity (best efforts, device name). */
export function saveActivityDetails(db: DatabaseSync, a: StravaDetailedActivity): void {
  transaction(db, () => {
    db.prepare('UPDATE activities SET device_name = ?, details_state = 1, updated_at = ? WHERE id = ?')
      .run(a.device_name ?? null, now(), a.id);
    db.prepare('DELETE FROM best_efforts WHERE activity_id = ?').run(a.id);
    const ins = db.prepare(`INSERT OR REPLACE INTO best_efforts
      (activity_id, name, distance_m, elapsed_time_s, moving_time_s, start_date, start_date_local, pr_rank)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const e of a.best_efforts ?? []) {
      ins.run(a.id, e.name, e.distance, e.elapsed_time, e.moving_time ?? null, e.start_date, e.start_date_local ?? null,
        e.pr_rank ?? null);
    }
  });
}

export function markDetailsSkipped(db: DatabaseSync, id: number): void {
  db.prepare('UPDATE activities SET details_state = 2 WHERE id = ?').run(id);
}

export function listBestEfforts(db: DatabaseSync): BestEffort[] {
  const rows = db.prepare('SELECT * FROM best_efforts ORDER BY distance_m, elapsed_time_s').all() as Row[];
  return rows.map((r) => ({
    name: String(r.name),
    distanceM: Number(r.distance_m),
    elapsedTimeS: Number(r.elapsed_time_s),
    activityId: Number(r.activity_id),
    startDate: String(r.start_date),
    prRank: r.pr_rank === 1 || r.pr_rank === 2 || r.pr_rank === 3 ? (r.pr_rank as 1 | 2 | 3) : undefined,
  }));
}

// ---------------------------------------------------------------- streams

export function saveActivityStreams(db: DatabaseSync, activityId: number, set: StravaStreamSet): void {
  transaction(db, () => {
    db.prepare('DELETE FROM streams WHERE activity_id = ?').run(activityId);
    const ins = db.prepare('INSERT INTO streams (activity_id, key, original_size, data) VALUES (?, ?, ?, ?)');
    let count = 0;
    for (const [key, stream] of Object.entries(set)) {
      if (!stream || !Array.isArray(stream.data)) continue;
      ins.run(activityId, key, stream.data.length, gzipSync(JSON.stringify(stream.data)));
      count++;
    }
    db.prepare('UPDATE activities SET has_streams = ?, streams_state = ?, updated_at = ? WHERE id = ?')
      .run(count > 0 ? 1 : 0, count > 0 ? 1 : 2, now(), activityId);
  });
}

export function markStreamsSkipped(db: DatabaseSync, activityId: number): void {
  db.prepare('UPDATE activities SET streams_state = 2 WHERE id = ?').run(activityId);
}

export function getActivityStreams(db: DatabaseSync, activityId: number): ActivityStreams | undefined {
  const rows = db.prepare('SELECT key, data FROM streams WHERE activity_id = ?').all(activityId) as {
    key: string; data: Uint8Array;
  }[];
  if (rows.length === 0) return undefined;
  const out: Record<string, unknown> = {};
  for (const r of rows) out[r.key] = JSON.parse(gunzipSync(r.data).toString('utf8'));
  return out as ActivityStreams;
}

export function countPendingStreams(db: DatabaseSync): number {
  return Number((db.prepare('SELECT COUNT(*) AS n FROM activities WHERE streams_state = 0').get() as Row).n);
}

/** Activities still needing streams or details, newest first. */
export function pendingDetailWork(db: DatabaseSync, limit: number): {
  id: number; sportGroup: SportGroup; needsDetails: boolean; needsStreams: boolean;
}[] {
  const rows = db.prepare(`
    SELECT id, sport_group, details_state, streams_state FROM activities
    WHERE streams_state = 0 OR (details_state = 0 AND sport_group = 'run' AND manual = 0)
    ORDER BY start_date DESC LIMIT ?`).all(limit) as Row[];
  return rows.map((r) => ({
    id: Number(r.id),
    sportGroup: r.sport_group as SportGroup,
    needsDetails: r.details_state === 0 && r.sport_group === 'run',
    needsStreams: r.streams_state === 0,
  }));
}

// ---------------------------------------------------------------- gear

function upsertGearFromAthlete(db: DatabaseSync, a: StravaAthlete): void {
  const stmt = db.prepare(`
    INSERT INTO gear (id, name, kind, distance_m, retired, is_primary, raw_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, kind = excluded.kind, distance_m = excluded.distance_m,
      retired = excluded.retired, is_primary = excluded.is_primary, raw_json = excluded.raw_json, updated_at = excluded.updated_at`);
  const seen: string[] = [];
  for (const [kind, list] of [['shoe', a.shoes ?? []], ['bike', a.bikes ?? []]] as const) {
    for (const g of list) {
      seen.push(g.id);
      stmt.run(g.id, g.nickname || g.name || g.id, kind, g.distance ?? 0, g.retired ? 1 : 0, g.primary ? 1 : 0,
        JSON.stringify(g), now());
    }
  }
  // The athlete response lists only active gear; anything we knew about that is gone has been retired.
  if (seen.length) {
    db.prepare(`UPDATE gear SET retired = 1 WHERE id NOT IN (${seen.map(() => '?').join(',')})`).run(...seen);
  }
}

export function listGear(db: DatabaseSync): Gear[] {
  const rows = db.prepare('SELECT * FROM gear ORDER BY retired, kind, distance_m DESC').all() as Row[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    kind: r.kind === 'bike' ? 'bike' : 'shoe',
    distanceM: Number(r.distance_m),
    retired: Boolean(r.retired),
  }));
}

// ---------------------------------------------------------------- settings & zones

export function getAthleteZones(db: DatabaseSync): StravaZones | undefined {
  return getSyncState<StravaZones>(db, 'athlete_zones');
}
export function saveAthleteZones(db: DatabaseSync, zones: StravaZones): void {
  setSyncState(db, 'athlete_zones', zones);
}

/** Settings with defaults filled from the Strava profile and zones when the user has not set them. */
export function getSettings(db: DatabaseSync): AthleteSettings {
  const saved = kvGet<Partial<AthleteSettings>>(db, 'settings', 'athlete') ?? {};
  const athlete = getAthlete(db);
  return {
    theme: 'glass',
    units: athlete?.measurementPreference === 'feet' ? 'imperial' : 'metric',
    ftpWatts: athlete?.ftpWatts,
    ...stripUndefined(saved),
  };
}

const SETTINGS_KEYS: (keyof AthleteSettings)[] = [
  'maxHr', 'restingHr', 'lthr', 'ftpWatts', 'thresholdPaceSecPerKm', 'swimCssSecPer100m', 'theme', 'units',
];

/** Merges a partial update into the saved settings. `null` clears a value back to its default. */
export function saveSettings(db: DatabaseSync, patch: Record<string, unknown>): AthleteSettings {
  const saved = kvGet<Record<string, unknown>>(db, 'settings', 'athlete') ?? {};
  for (const k of SETTINGS_KEYS) {
    if (!(k in patch)) continue;
    if (patch[k] === null) delete saved[k];
    else saved[k] = patch[k];
  }
  kvSet(db, 'settings', 'athlete', saved);
  return getSettings(db);
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as Partial<T>;
}
