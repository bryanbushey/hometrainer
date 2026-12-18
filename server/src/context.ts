import type { DatabaseSync } from 'node:sqlite';
import type { AppConfig } from './config.js';
import type { StravaClient } from './strava/client.js';
import type { SyncEngine } from './sync/engine.js';

/**
 * Options passed to every folder plugin (insights, plan, setup):
 *   app.register(plugin, ctx)
 * Register routes with full paths (e.g. '/api/plan/races'); no prefix is applied.
 */
export interface PluginContext {
  db: DatabaseSync;
  config: AppConfig;
  strava: StravaClient;
  /** sync.onActivitiesChanged(fromDate => ...) runs after every sync batch. */
  sync: SyncEngine;
  /** Same as config.dataDir / config.dbPath; kept flat for the setup plugin. */
  dataDir: string;
  dbPath: string;
  isConnected: () => boolean;
}
