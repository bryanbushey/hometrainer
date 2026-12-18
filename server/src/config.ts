import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repo root, found from this file's location (works for src/ under tsx and dist/ under node). */
export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export interface AppConfig {
  host: string;
  port: number;
  /** Absolute path to the data folder (SQLite database, config.json). */
  dataDir: string;
  dbPath: string;
  configPath: string;
  /** Absolute path to the built web app, served in production if it exists. */
  webDist: string;
  /** Optional fixed public origin, e.g. http://localhost:4100. Otherwise taken from the request Host header. */
  publicUrl?: string;
  /** Minutes between background syncs. 0 disables polling. */
  syncIntervalMinutes: number;
  /** Start a sync as soon as the server boots (when connected). */
  syncOnStart: boolean;
}

export interface StravaCredentials {
  clientId: string;
  clientSecret: string;
  source: 'env' | 'file';
}

/** Loads `.env` from the repo root (if present) into process.env without overwriting existing values. */
export function loadDotEnv(file = path.join(repoRoot, '.env')): void {
  if (!fs.existsSync(file)) return;
  try {
    // Node >= 21.7. Does not override variables that are already set.
    process.loadEnvFile(file);
  } catch (err) {
    console.warn(`[config] Could not read ${file}: ${(err as Error).message}`);
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const dataDir = path.resolve(repoRoot, env.DATA_DIR?.trim() || 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const port = Number.parseInt(env.PORT ?? '', 10);
  const interval = Number.parseInt(env.SYNC_INTERVAL_MINUTES ?? '', 10);
  return {
    host: env.HOST?.trim() || '127.0.0.1',
    port: Number.isFinite(port) && port > 0 ? port : 4100,
    dataDir,
    dbPath: path.join(dataDir, 'hometrainer.sqlite'),
    configPath: path.join(dataDir, 'config.json'),
    webDist: path.resolve(repoRoot, env.WEB_DIST?.trim() || path.join('web', 'dist')),
    publicUrl: env.PUBLIC_URL?.trim().replace(/\/+$/, '') || undefined,
    syncIntervalMinutes: Number.isFinite(interval) && interval >= 0 ? interval : 15,
    syncOnStart: env.SYNC_ON_START !== '0',
  };
}

type ConfigFile = { strava?: { clientId?: string | number; clientSecret?: string }; [key: string]: unknown };

function readConfigFile(config: Pick<AppConfig, 'configPath'>): ConfigFile {
  try {
    return JSON.parse(fs.readFileSync(config.configPath, 'utf8')) as ConfigFile;
  } catch {
    return {};
  }
}

/**
 * Strava API credentials. Read at call time (the setup wizard can save them while the server runs).
 * Environment variables win over DATA_DIR/config.json.
 */
export function getCredentials(
  config: Pick<AppConfig, 'configPath'>,
  env: NodeJS.ProcessEnv = process.env,
): StravaCredentials | undefined {
  const envId = env.STRAVA_CLIENT_ID?.trim();
  const envSecret = env.STRAVA_CLIENT_SECRET?.trim();
  if (envId && envSecret) return { clientId: envId, clientSecret: envSecret, source: 'env' };
  const file = readConfigFile(config);
  const id = file.strava?.clientId != null ? String(file.strava.clientId).trim() : '';
  const secret = file.strava?.clientSecret?.trim() ?? '';
  if (id && secret) return { clientId: id, clientSecret: secret, source: 'file' };
  return undefined;
}

/** Saves credentials to DATA_DIR/config.json, keeping any other keys in the file. */
export function saveCredentials(
  config: Pick<AppConfig, 'configPath'>,
  creds: { clientId: string; clientSecret: string },
): void {
  const file = readConfigFile(config);
  file.strava = { clientId: creds.clientId.trim(), clientSecret: creds.clientSecret.trim() };
  fs.mkdirSync(path.dirname(config.configPath), { recursive: true });
  const tmp = `${config.configPath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(file, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, config.configPath);
}
