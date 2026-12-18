import type { DatabaseSync } from 'node:sqlite';

/**
 * plan_* tables for the Race plan (workstream C3).
 * Idempotent: safe to run on every start. Bump PLAN_SCHEMA_VERSION and add a
 * step below when the shape changes; never edit an earlier step.
 */
export const PLAN_SCHEMA_VERSION = 1;

const steps: Record<number, string> = {
  1: `
    CREATE TABLE IF NOT EXISTS plan_races (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      date TEXT NOT NULL,
      sport TEXT NOT NULL DEFAULT 'other',
      distance_m REAL,
      target_time_s INTEGER,
      priority TEXT NOT NULL DEFAULT 'A'
    );
    CREATE TABLE IF NOT EXISTS plan_phases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      race_goal_id INTEGER NOT NULL REFERENCES plan_races(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      focus TEXT
    );
    CREATE INDEX IF NOT EXISTS plan_phases_race ON plan_phases(race_goal_id, start_date);
    CREATE TABLE IF NOT EXISTS plan_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      sport_group TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      planned_duration_s INTEGER,
      planned_distance_m REAL,
      completed_activity_id INTEGER,
      kind TEXT NOT NULL DEFAULT 'session',
      intensity TEXT
    );
    CREATE INDEX IF NOT EXISTS plan_sessions_date ON plan_sessions(date);
  `,
};

export function migratePlan(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS plan_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  const row = db.prepare(`SELECT value FROM plan_meta WHERE key = 'schema_version'`).get() as
    | { value: string }
    | undefined;
  let current = row ? Number(row.value) : 0;
  while (current < PLAN_SCHEMA_VERSION) {
    const next = current + 1;
    db.exec('BEGIN');
    try {
      db.exec(steps[next]!);
      db.prepare(
        `INSERT INTO plan_meta (key, value) VALUES ('schema_version', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      ).run(String(next));
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    current = next;
  }
}
