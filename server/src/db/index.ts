import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { coreMigrations } from './migrations.js';

export type { DatabaseSync };

export interface Migration {
  id: number;
  name: string;
  up: string | ((db: DatabaseSync) => void);
}

/** Opens (and creates) the SQLite database and applies the core migrations. Use ':memory:' in tests. */
export function openDatabase(file: string): DatabaseSync {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  // WAL keeps reads fast while sync writes. busy_timeout avoids "database is locked"
  // when antivirus or a backup tool briefly holds the file on Windows.
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
  runMigrations(db, 'core', coreMigrations);
  return db;
}

/**
 * Applies migrations once each, in id order, inside a transaction per migration.
 * Other folders (plan, insights) can call this with their own namespace.
 */
export function runMigrations(db: DatabaseSync, namespace: string, migrations: Migration[]): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    namespace TEXT NOT NULL,
    id INTEGER NOT NULL,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL,
    PRIMARY KEY (namespace, id)
  )`);
  const applied = new Set(
    (db.prepare('SELECT id FROM schema_migrations WHERE namespace = ?').all(namespace) as { id: number }[]).map(
      (r) => r.id,
    ),
  );
  const insert = db.prepare('INSERT INTO schema_migrations (namespace, id, name, applied_at) VALUES (?, ?, ?, ?)');
  for (const m of [...migrations].sort((a, b) => a.id - b.id)) {
    if (applied.has(m.id)) continue;
    transaction(db, () => {
      if (typeof m.up === 'string') db.exec(m.up);
      else m.up(db);
      insert.run(namespace, m.id, m.name, new Date().toISOString());
    });
  }
}

/** Runs fn inside BEGIN/COMMIT, rolling back on error. Not re-entrant. */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
