/**
 * Make a consistent copy of the SQLite database for "Export my data".
 * VACUUM INTO works while the server keeps its own connection open, and the
 * copy has the Strava sign-in tokens removed so it is safe to keep or share.
 */
import { promises as fs } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const SECRET_TABLES = ['tokens', 'oauth_tokens'];

export async function snapshotDatabase(dbPath: string, outPath: string): Promise<void> {
  await fs.rm(outPath, { force: true });
  const src = new DatabaseSync(dbPath, { readOnly: true });
  try {
    src.exec(`VACUUM INTO '${outPath.replace(/'/g, "''")}'`);
  } finally {
    src.close();
  }
  const copy = new DatabaseSync(outPath);
  try {
    const tables = copy
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((r) => String((r as { name: unknown }).name));
    for (const t of tables) {
      if (SECRET_TABLES.includes(t.toLowerCase())) copy.exec(`DELETE FROM "${t.replace(/"/g, '""')}"`);
    }
    copy.exec('VACUUM');
  } finally {
    copy.close();
  }
}
