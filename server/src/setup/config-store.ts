/**
 * Reads and writes the Strava API credentials that the first-run wizard
 * collects. They live in DATA_DIR/config.json as
 *   { "strava": { "clientId": "12345", "clientSecret": "..." } }
 * Other top-level keys in that file are preserved. STRAVA_CLIENT_ID and
 * STRAVA_CLIENT_SECRET in the environment (or .env) win over the file.
 *
 * Uses only node:fs and node:path so it behaves the same on Windows,
 * macOS and Linux.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';

export interface StravaCredentials {
  clientId: string;
  clientSecret: string;
  source: 'env' | 'file';
}

export const CONFIG_FILE = 'config.json';

export function resolveDataDir(dataDir?: string): string {
  return path.resolve(dataDir ?? process.env.DATA_DIR ?? './data');
}

export function configPath(dataDir: string): string {
  return path.join(dataDir, CONFIG_FILE);
}

/** Strava client IDs are short integers. */
export function isValidClientId(value: string): boolean {
  return /^\d{1,12}$/.test(value);
}

/** Strava client secrets are 40 hex characters today; accept any plain token to be safe. */
export function isValidClientSecret(value: string): boolean {
  return /^[A-Za-z0-9]{20,128}$/.test(value);
}

export function maskSecret(secret: string): string {
  if (secret.length <= 4) return '••••';
  return `••••${secret.slice(-4)}`;
}

async function readConfigFile(dataDir: string): Promise<Record<string, unknown>> {
  try {
    const raw = await fs.readFile(configPath(dataDir), 'utf8');
    // Strip a UTF-8 BOM: Notepad on Windows adds one when people hand-edit the file.
    const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {};
    if (err instanceof SyntaxError) {
      throw new Error(`${configPath(dataDir)} is not valid JSON. Fix or delete it, then try again.`);
    }
    throw err;
  }
}

export function readEnvCredentials(env: NodeJS.ProcessEnv = process.env): StravaCredentials | undefined {
  const clientId = env.STRAVA_CLIENT_ID?.trim();
  const clientSecret = env.STRAVA_CLIENT_SECRET?.trim();
  if (clientId && clientSecret) return { clientId, clientSecret, source: 'env' };
  return undefined;
}

export async function readStravaCredentials(
  dataDir: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<StravaCredentials | undefined> {
  const fromEnv = readEnvCredentials(env);
  if (fromEnv) return fromEnv;
  const config = await readConfigFile(dataDir);
  const strava = config.strava as { clientId?: unknown; clientSecret?: unknown } | undefined;
  const clientId = strava?.clientId != null ? String(strava.clientId).trim() : '';
  const clientSecret = typeof strava?.clientSecret === 'string' ? strava.clientSecret.trim() : '';
  if (clientId && clientSecret) return { clientId, clientSecret, source: 'file' };
  return undefined;
}

/**
 * Write JSON atomically: write a temp file, then rename over the target.
 * On Windows the rename can fail with EPERM/EBUSY for a moment when antivirus
 * or OneDrive has the file open, so retry briefly before writing in place.
 */
async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const body = `${JSON.stringify(data, null, 2)}\n`;
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, body, { encoding: 'utf8', mode: 0o600 });
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await fs.rename(tmp, file);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') throw err;
      await new Promise((r) => setTimeout(r, 100 * (attempt + 1)));
    }
  }
  await fs.writeFile(file, body, { encoding: 'utf8', mode: 0o600 });
  await fs.rm(tmp, { force: true });
}

export async function saveStravaCredentials(
  dataDir: string,
  creds: { clientId: string; clientSecret: string },
): Promise<void> {
  const config = await readConfigFile(dataDir);
  const existing = (config.strava as Record<string, unknown> | undefined) ?? {};
  config.strava = { ...existing, clientId: creds.clientId, clientSecret: creds.clientSecret };
  await writeJsonAtomic(configPath(dataDir), config);
}

export async function clearStravaCredentials(dataDir: string): Promise<void> {
  const config = await readConfigFile(dataDir);
  if (!('strava' in config)) return;
  const { strava, ...rest } = config;
  const kept = { ...(strava as Record<string, unknown>) };
  delete kept.clientId;
  delete kept.clientSecret;
  await writeJsonAtomic(configPath(dataDir), Object.keys(kept).length ? { ...rest, strava: kept } : rest);
}
