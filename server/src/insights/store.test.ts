import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { recomputeFrom } from '@hometrainer/metrics';
import { createSqliteStore } from './store.ts';

function seed() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE activities (id INTEGER PRIMARY KEY, sport_type TEXT, sport_group TEXT, start_date TEXT, start_date_local TEXT,
      distance_m REAL, moving_time_s INTEGER, elapsed_time_s INTEGER, elevation_gain_m REAL, average_speed_mps REAL,
      average_hr REAL, max_hr REAL, average_watts REAL, weighted_average_watts REAL, suffer_score REAL, trainer INTEGER,
      has_streams INTEGER, training_load REAL, intensity_factor REAL, load_method TEXT, raw_json TEXT);
    CREATE TABLE best_efforts (activity_id INTEGER, name TEXT, distance_m REAL, elapsed_time_s INTEGER, start_date TEXT, pr_rank INTEGER);
    CREATE TABLE daily_load (date TEXT PRIMARY KEY, load REAL, ctl REAL, atl REAL, tsb REAL);
  `);
  const ins = db.prepare(`INSERT INTO activities (id, sport_type, sport_group, start_date, start_date_local, distance_m, moving_time_s,
    elapsed_time_s, elevation_gain_m, average_hr, trainer, has_streams, raw_json) VALUES (?, 'Run', 'run', ?, ?, 10000, 3600, 3700, 50, 170, 0, 0, ?)`);
  ins.run(1, '2026-12-10T12:00:00Z', '2026-12-10T06:00:00Z', JSON.stringify({ name: 'Easy run', timezone: '(GMT-06:00) America/Chicago', map: { summary_polyline: 'xyz' } }));
  ins.run(2, '2026-12-12T12:00:00Z', '2026-12-12T06:00:00Z', '{}');
  db.prepare(`INSERT INTO best_efforts VALUES (1, '5k', 5000, 1200, '2026-12-10T12:00:00Z', 1)`).run();
  return db;
}

describe('createSqliteStore', () => {
  it('reads activities with raw JSON fallbacks and writes loads and daily rows', async () => {
    const db = seed();
    const store = createSqliteStore(db, {
      getStreams: () => undefined,
      getSettings: () => ({ maxHr: 190, restingHr: 50, lthr: 170 }),
    });
    const acts = await store.getActivities({ from: '2026-12-10', to: '2026-12-10' });
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ name: 'Easy run', summaryPolyline: 'xyz', sportGroup: 'run', hasStreams: false, averageHr: 170 });

    await recomputeFrom(store, '2026-12-01', new Date('2026-12-14T18:00:00Z'));
    const row = db.prepare('SELECT training_load, intensity_factor, load_method FROM activities WHERE id = 1').get() as Record<string, unknown>;
    expect(row).toEqual({ training_load: 100, intensity_factor: 1, load_method: 'hr' });
    const days = await store.getDailyLoads();
    expect(days.map((d) => d.date)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
    expect((await store.getBestEfforts())[0]).toMatchObject({ name: '5k', prRank: 1 });
  });
});
