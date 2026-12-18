import type { DatabaseSync } from 'node:sqlite';
import type { PlannedSession, RaceGoal, TrainingPhase } from '@hometrainer/shared';
import {
  addDays,
  matchSessions,
  nextRace,
  nextSession,
  sportGroupOf,
  type ActivityLite,
} from './logic.js';

type Row = Record<string, unknown>;
const num = (v: unknown) => (v == null ? undefined : Number(v));
const str = (v: unknown) => (v == null ? undefined : String(v));

function toRace(r: Row): RaceGoal {
  return {
    id: Number(r.id),
    name: String(r.name),
    date: String(r.date),
    sport: String(r.sport) as RaceGoal['sport'],
    distanceM: num(r.distance_m),
    targetTimeS: num(r.target_time_s),
    priority: String(r.priority) as RaceGoal['priority'],
  };
}

function toPhase(r: Row): TrainingPhase {
  return {
    id: Number(r.id),
    raceGoalId: Number(r.race_goal_id),
    name: String(r.name),
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    focus: str(r.focus),
  };
}

function toSession(r: Row): PlannedSession {
  return {
    id: Number(r.id),
    date: String(r.date),
    sportGroup: String(r.sport_group) as PlannedSession['sportGroup'],
    title: String(r.title),
    description: str(r.description),
    plannedDurationS: num(r.planned_duration_s),
    plannedDistanceM: num(r.planned_distance_m),
    completedActivityId: num(r.completed_activity_id),
    kind: (str(r.kind) as PlannedSession['kind']) ?? 'session',
    intensity: str(r.intensity) as PlannedSession['intensity'],
  };
}

/** Columns that may be written for each resource, API field -> DB column. */
export const RACE_FIELDS = { name: 'name', date: 'date', sport: 'sport', distanceM: 'distance_m', targetTimeS: 'target_time_s', priority: 'priority' } as const;
export const PHASE_FIELDS = { raceGoalId: 'race_goal_id', name: 'name', startDate: 'start_date', endDate: 'end_date', focus: 'focus' } as const;
export const SESSION_FIELDS = {
  date: 'date', sportGroup: 'sport_group', title: 'title', description: 'description',
  plannedDurationS: 'planned_duration_s', plannedDistanceM: 'planned_distance_m',
  completedActivityId: 'completed_activity_id', kind: 'kind', intensity: 'intensity',
} as const;

type FieldMap = Record<string, string>;
type SqlValue = string | number | null;

function insert(db: DatabaseSync, table: string, fields: FieldMap, body: Record<string, unknown>): number {
  const keys = Object.keys(fields).filter((k) => body[k] !== undefined);
  const cols = keys.map((k) => fields[k]);
  const res = db
    .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .run(...keys.map((k) => body[k] as SqlValue));
  return Number(res.lastInsertRowid);
}

function update(db: DatabaseSync, table: string, fields: FieldMap, id: number, body: Record<string, unknown>): boolean {
  const keys = Object.keys(fields).filter((k) => body[k] !== undefined);
  if (keys.length === 0) return exists(db, table, id);
  const res = db
    .prepare(`UPDATE ${table} SET ${keys.map((k) => `${fields[k]} = ?`).join(', ')} WHERE id = ?`)
    .run(...keys.map((k) => body[k] as SqlValue), id);
  return Number(res.changes) > 0;
}

function exists(db: DatabaseSync, table: string, id: number): boolean {
  return db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(id) !== undefined;
}

function remove(db: DatabaseSync, table: string, id: number): boolean {
  return Number(db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id).changes) > 0;
}

export class PlanRepo {
  constructor(private db: DatabaseSync) {}

  // Races
  listRaces(): RaceGoal[] {
    return (this.db.prepare(`SELECT * FROM plan_races ORDER BY date`).all() as Row[]).map(toRace);
  }
  getRace(id: number): RaceGoal | undefined {
    const r = this.db.prepare(`SELECT * FROM plan_races WHERE id = ?`).get(id) as Row | undefined;
    return r && toRace(r);
  }
  createRace(body: Partial<RaceGoal>): RaceGoal {
    return this.getRace(insert(this.db, 'plan_races', RACE_FIELDS, body))!;
  }
  updateRace(id: number, body: Partial<RaceGoal>): RaceGoal | undefined {
    return update(this.db, 'plan_races', RACE_FIELDS, id, body) ? this.getRace(id) : undefined;
  }
  deleteRace(id: number): boolean {
    this.db.prepare(`DELETE FROM plan_phases WHERE race_goal_id = ?`).run(id);
    return remove(this.db, 'plan_races', id);
  }

  // Phases
  listPhases(raceGoalId?: number): TrainingPhase[] {
    const rows = (raceGoalId == null
      ? this.db.prepare(`SELECT * FROM plan_phases ORDER BY start_date`).all()
      : this.db.prepare(`SELECT * FROM plan_phases WHERE race_goal_id = ? ORDER BY start_date`).all(raceGoalId)) as Row[];
    return rows.map(toPhase);
  }
  getPhase(id: number): TrainingPhase | undefined {
    const r = this.db.prepare(`SELECT * FROM plan_phases WHERE id = ?`).get(id) as Row | undefined;
    return r && toPhase(r);
  }
  createPhase(body: Partial<TrainingPhase>): TrainingPhase {
    return this.getPhase(insert(this.db, 'plan_phases', PHASE_FIELDS, body))!;
  }
  updatePhase(id: number, body: Partial<TrainingPhase>): TrainingPhase | undefined {
    return update(this.db, 'plan_phases', PHASE_FIELDS, id, body) ? this.getPhase(id) : undefined;
  }
  deletePhase(id: number): boolean {
    return remove(this.db, 'plan_phases', id);
  }

  // Sessions (always returned with planned-vs-done matching applied)
  listSessions(from?: string, to?: string, opts: { kind?: 'session' | 'test' } = {}): PlannedSession[] {
    const where: string[] = [];
    const args: SqlValue[] = [];
    if (from) { where.push('date >= ?'); args.push(from); }
    if (to) { where.push('date <= ?'); args.push(to); }
    if (opts.kind) { where.push('kind = ?'); args.push(opts.kind); }
    const sql = `SELECT * FROM plan_sessions ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY date, id`;
    const sessions = (this.db.prepare(sql).all(...args) as Row[]).map(toSession);
    if (sessions.length === 0) return sessions;
    const lo = sessions[0]!.date;
    const hi = sessions[sessions.length - 1]!.date;
    return matchSessions(sessions, this.activitiesBetween(lo, hi));
  }
  getSession(id: number): PlannedSession | undefined {
    const r = this.db.prepare(`SELECT * FROM plan_sessions WHERE id = ?`).get(id) as Row | undefined;
    if (!r) return undefined;
    const s = toSession(r);
    return matchSessions([s], this.activitiesBetween(s.date, s.date))[0];
  }
  createSession(body: Partial<PlannedSession>): PlannedSession {
    return this.getSession(insert(this.db, 'plan_sessions', SESSION_FIELDS, body))!;
  }
  updateSession(id: number, body: Partial<PlannedSession>): PlannedSession | undefined {
    return update(this.db, 'plan_sessions', SESSION_FIELDS, id, body) ? this.getSession(id) : undefined;
  }
  deleteSession(id: number): boolean {
    return remove(this.db, 'plan_sessions', id);
  }

  /**
   * Completed Strava activities in a local-date range, from workstream A's
   * `activities` table. Returns [] if that table isn't there yet.
   */
  activitiesBetween(from: string, to: string): ActivityLite[] {
    try {
      const rows = this.db
        .prepare(
          `SELECT id, name, sport_type, sport_group, start_date_local, moving_time_s, distance_m
           FROM activities WHERE substr(start_date_local, 1, 10) BETWEEN ? AND ?`,
        )
        .all(from, to) as Row[];
      return rows.map((r) => ({
        id: Number(r.id),
        name: str(r.name),
        date: String(r.start_date_local).slice(0, 10),
        sportGroup: (str(r.sport_group) as ActivityLite['sportGroup']) ?? sportGroupOf(str(r.sport_type)),
        movingTimeS: num(r.moving_time_s),
        distanceM: num(r.distance_m),
      }));
    } catch {
      return [];
    }
  }

  nextSession(today: string): PlannedSession | undefined {
    return nextSession(this.listSessions(today, addDays(today, 60)), today);
  }
  nextRace(today: string) {
    return nextRace(this.listRaces(), today);
  }
}
