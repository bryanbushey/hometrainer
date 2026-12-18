import type { Migration } from './index.js';

export const coreMigrations: Migration[] = [
  {
    id: 1,
    name: 'initial schema',
    up: `
      CREATE TABLE athlete (
        id INTEGER PRIMARY KEY,
        first_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        profile_image_url TEXT,
        measurement_preference TEXT NOT NULL DEFAULT 'meters',
        weight_kg REAL,
        ftp_watts REAL,
        raw_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- One row: the signed-in athlete's OAuth tokens.
      CREATE TABLE tokens (
        athlete_id INTEGER PRIMARY KEY,
        access_token TEXT NOT NULL,
        refresh_token TEXT NOT NULL,
        expires_at INTEGER NOT NULL,      -- unix seconds
        scope TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL               -- JSON
      );

      CREATE TABLE activities (
        id INTEGER PRIMARY KEY,
        athlete_id INTEGER,
        name TEXT NOT NULL DEFAULT '',
        sport_type TEXT NOT NULL,
        sport_group TEXT NOT NULL,
        start_date TEXT NOT NULL,         -- UTC ISO-8601
        start_date_local TEXT NOT NULL,   -- local wall time as Strava sends it (ends in Z, but is local)
        timezone TEXT NOT NULL DEFAULT '',
        distance_m REAL NOT NULL DEFAULT 0,
        moving_time_s INTEGER NOT NULL DEFAULT 0,
        elapsed_time_s INTEGER NOT NULL DEFAULT 0,
        elevation_gain_m REAL NOT NULL DEFAULT 0,
        average_speed_mps REAL,
        max_speed_mps REAL,
        average_hr REAL,
        max_hr REAL,
        average_watts REAL,
        weighted_average_watts REAL,
        device_watts INTEGER NOT NULL DEFAULT 0,
        kilojoules REAL,
        average_cadence REAL,
        suffer_score REAL,
        trainer INTEGER NOT NULL DEFAULT 0,
        commute INTEGER NOT NULL DEFAULT 0,
        manual INTEGER NOT NULL DEFAULT 0,
        gear_id TEXT,
        summary_polyline TEXT,
        device_name TEXT,
        has_heartrate INTEGER NOT NULL DEFAULT 0,
        has_streams INTEGER NOT NULL DEFAULT 0,
        -- Sync bookkeeping: 0 = not fetched yet, 1 = fetched, 2 = nothing to fetch / skipped.
        details_state INTEGER NOT NULL DEFAULT 0,
        streams_state INTEGER NOT NULL DEFAULT 0,
        -- Written by the metrics engine (workstream B).
        training_load REAL,
        intensity_factor REAL,
        load_method TEXT,
        raw_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX activities_start_date ON activities (start_date DESC, id DESC);
      CREATE INDEX activities_start_date_local ON activities (start_date_local);
      CREATE INDEX activities_sport_group ON activities (sport_group, start_date DESC);
      CREATE INDEX activities_pending_streams ON activities (streams_state, start_date DESC);

      CREATE TABLE streams (
        activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
        key TEXT NOT NULL,
        original_size INTEGER NOT NULL,
        data BLOB NOT NULL,               -- gzip of the JSON array
        PRIMARY KEY (activity_id, key)
      );

      CREATE TABLE best_efforts (
        activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        distance_m REAL NOT NULL,
        elapsed_time_s INTEGER NOT NULL,
        moving_time_s INTEGER,
        start_date TEXT NOT NULL,
        start_date_local TEXT,
        pr_rank INTEGER,
        PRIMARY KEY (activity_id, name)
      );
      CREATE INDEX best_efforts_name ON best_efforts (name, elapsed_time_s);

      CREATE TABLE gear (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,               -- 'shoe' | 'bike'
        distance_m REAL NOT NULL DEFAULT 0,
        retired INTEGER NOT NULL DEFAULT 0,
        is_primary INTEGER NOT NULL DEFAULT 0,
        raw_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE sync_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL               -- JSON
      );

      -- Written by the metrics engine (workstream B).
      CREATE TABLE daily_load (
        date TEXT PRIMARY KEY,            -- YYYY-MM-DD, athlete local
        load REAL NOT NULL DEFAULT 0,
        ctl REAL NOT NULL DEFAULT 0,
        atl REAL NOT NULL DEFAULT 0,
        tsb REAL NOT NULL DEFAULT 0
      );
    `,
  },
];
