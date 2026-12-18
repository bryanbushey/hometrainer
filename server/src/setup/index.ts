/**
 * First-run setup routes (workstream D).
 *
 *   GET    /api/setup/status       SetupStatus
 *   POST   /api/setup/test         check Client ID/Secret with Strava, save nothing
 *   POST   /api/setup/credentials  check, then save to DATA_DIR/config.json
 *   DELETE /api/setup/credentials  forget the saved Client ID/Secret
 *   GET    /api/setup/info         data folder, database size, warnings
 *   GET    /api/setup/export       download a snapshot of the SQLite database
 *
 * Register without a prefix: app.register(setup, { dataDir, dbPath, isConnected }).
 * Every option is optional so the plugin also works when mounted bare.
 */
import { createReadStream, readFileSync, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type {
  SetupCredentialsRequest,
  SetupCredentialsResult,
  SetupInfo,
  SetupStatus,
} from '@hometrainer/shared';
import {
  clearStravaCredentials,
  configPath,
  isValidClientId,
  isValidClientSecret,
  maskSecret,
  readStravaCredentials,
  resolveDataDir,
  saveStravaCredentials,
} from './config-store.js';
import { checkStravaCredentials } from './strava-check.js';
import { fileSize, nodeVersionWarning, platformLabel, syncedFolderWarning } from './system-info.js';
import { snapshotDatabase } from './export.js';

export interface SetupPluginOptions {
  dataDir?: string;
  dbPath?: string;
  version?: string;
  isConnected?: () => boolean | Promise<boolean>;
  /** Workstream A passes its Strava service; we only use isConnected from it. */
  strava?: { isConnected?: () => boolean | Promise<boolean> };
  /** Called after credentials are saved or cleared, so the server can reload config. */
  onCredentialsChanged?: () => void | Promise<void>;
  /** For tests: replaces the call to strava.com. */
  checkCredentials?: typeof checkStravaCredentials;
  [key: string]: unknown;
}

/** Version from the repo's root package.json (server/src/setup -> repo root). */
function repoVersion(): string {
  try {
    const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'package.json');
    return String((JSON.parse(readFileSync(file, 'utf8')) as { version?: unknown }).version ?? 'dev');
  } catch {
    return 'dev';
  }
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

function hostnameOf(hostHeader: string | undefined): string {
  if (!hostHeader) return '';
  return hostHeader.startsWith('[') ? hostHeader.slice(0, hostHeader.indexOf(']') + 1) : hostHeader.split(':')[0];
}

function portOf(req: FastifyRequest): string {
  const host = req.headers.host ?? '';
  const m = /:(\d+)$/.exec(host);
  return m?.[1] ?? process.env.PORT ?? '4100';
}

/**
 * Setup routes can change credentials and download the database, so only
 * accept them from this computer unless ALLOW_REMOTE_SETUP=1, and refuse
 * cross-site browser requests (another website posting to localhost).
 */
function guard(req: FastifyRequest, reply: FastifyReply, mutating: boolean): boolean {
  const remote = req.socket.remoteAddress ?? '';
  const allowRemote = process.env.ALLOW_REMOTE_SETUP === '1';
  if (!allowRemote && !LOOPBACK.has(remote)) {
    reply.code(403).send({ error: 'forbidden', message: 'Setup can only be changed from the computer Hometrainer runs on. Set ALLOW_REMOTE_SETUP=1 in .env to allow it from your network.' });
    return false;
  }
  if (!allowRemote && !LOCAL_HOSTNAMES.has(hostnameOf(req.headers.host).toLowerCase())) {
    reply.code(403).send({ error: 'forbidden', message: 'Open Hometrainer at http://localhost to change setup.' });
    return false;
  }
  const origin = req.headers.origin;
  if (mutating && origin && origin !== 'null') {
    try {
      if (new URL(origin).host !== req.headers.host) {
        reply.code(403).send({ error: 'forbidden', message: 'Cross-site request refused.' });
        return false;
      }
    } catch {
      reply.code(403).send({ error: 'forbidden', message: 'Cross-site request refused.' });
      return false;
    }
  }
  return true;
}

export default async function setupPlugin(app: FastifyInstance, opts: SetupPluginOptions = {}): Promise<void> {
  const dataDir = resolveDataDir(opts.dataDir);
  const dbPath = path.resolve(opts.dbPath ?? path.join(dataDir, 'hometrainer.sqlite'));
  const check = opts.checkCredentials ?? checkStravaCredentials;
  const version = opts.version ?? repoVersion();

  async function connected(): Promise<boolean> {
    const fn = opts.isConnected ?? opts.strava?.isConnected?.bind(opts.strava);
    if (!fn) return false;
    try {
      return Boolean(await fn());
    } catch {
      return false;
    }
  }

  async function status(req: FastifyRequest): Promise<SetupStatus> {
    const creds = await readStravaCredentials(dataDir);
    const port = portOf(req);
    const appUrl = process.env.PUBLIC_URL?.replace(/\/$/, '') ?? `http://localhost:${port}`;
    let callbackDomain = 'localhost';
    try {
      callbackDomain = new URL(appUrl).hostname;
    } catch {
      /* keep localhost */
    }
    return {
      hasCredentials: !!creds,
      connected: creds ? await connected() : false,
      credentialsSource: creds?.source,
      clientId: creds?.clientId,
      clientSecretMasked: creds ? maskSecret(creds.clientSecret) : undefined,
      callbackDomain,
      redirectUri: `${appUrl}/auth/strava/callback`,
      appUrl,
    };
  }

  function parseBody(req: FastifyRequest, reply: FastifyReply): SetupCredentialsRequest | undefined {
    const body = (req.body ?? {}) as Partial<SetupCredentialsRequest>;
    const clientId = String(body.clientId ?? '').trim();
    const clientSecret = String(body.clientSecret ?? '').trim();
    if (!isValidClientId(clientId)) {
      reply.code(400).send({ error: 'invalid_client_id', message: 'The Client ID is the number shown on strava.com/settings/api, for example 123456.' });
      return undefined;
    }
    if (!isValidClientSecret(clientSecret)) {
      reply.code(400).send({ error: 'invalid_client_secret', message: 'The Client Secret is a long string of letters and numbers. Click "show" next to it on strava.com/settings/api and copy all of it.' });
      return undefined;
    }
    return { clientId, clientSecret, verify: body.verify !== false };
  }

  app.get('/api/setup/status', async (req) => status(req));

  app.post('/api/setup/test', async (req, reply) => {
    if (!guard(req, reply, true)) return reply;
    const body = parseBody(req, reply);
    if (!body) return reply;
    const result: SetupCredentialsResult = {
      saved: false,
      check: await check(body.clientId, body.clientSecret),
      status: await status(req),
    };
    return result;
  });

  app.post('/api/setup/credentials', async (req, reply) => {
    if (!guard(req, reply, true)) return reply;
    const body = parseBody(req, reply);
    if (!body) return reply;
    const current = await readStravaCredentials(dataDir);
    if (current?.source === 'env') {
      return reply.code(409).send({
        error: 'env_credentials',
        message: 'Your Strava keys are set in the .env file (STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET), which wins over this form. Edit or clear them in .env and restart Hometrainer.',
      });
    }
    const checkResult = body.verify ? await check(body.clientId, body.clientSecret) : undefined;
    if (checkResult && (checkResult.result === 'invalid_client_id' || checkResult.result === 'invalid_client_secret')) {
      const result: SetupCredentialsResult = { saved: false, check: checkResult, status: await status(req) };
      return reply.code(400).send(result);
    }
    await saveStravaCredentials(dataDir, { clientId: body.clientId, clientSecret: body.clientSecret });
    await opts.onCredentialsChanged?.();
    const result: SetupCredentialsResult = { saved: true, check: checkResult, status: await status(req) };
    return result;
  });

  app.delete('/api/setup/credentials', async (req, reply) => {
    if (!guard(req, reply, true)) return reply;
    await clearStravaCredentials(dataDir);
    await opts.onCredentialsChanged?.();
    return { saved: true, status: await status(req) } satisfies SetupCredentialsResult;
  });

  app.get('/api/setup/info', async (req, reply) => {
    if (!guard(req, reply, false)) return reply;
    const warnings = [syncedFolderWarning(dataDir), nodeVersionWarning()].filter((w): w is string => !!w);
    const info: SetupInfo = {
      version,
      dataDir,
      dbPath,
      dbSizeBytes: await fileSize(dbPath),
      configPath: configPath(dataDir),
      nodeVersion: process.versions.node,
      platform: platformLabel(),
      warnings,
    };
    return info;
  });

  app.get('/api/setup/export', async (req, reply) => {
    if (!guard(req, reply, false)) return reply;
    if ((await fileSize(dbPath)) === undefined) {
      return reply.code(404).send({ error: 'no_database', message: 'There is no data to export yet. Connect Strava and sync first.' });
    }
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hometrainer-export-'));
    const out = path.join(tmpDir, 'hometrainer.sqlite');
    try {
      await snapshotDatabase(dbPath, out);
    } catch (err) {
      await fs.rm(tmpDir, { recursive: true, force: true });
      req.log.error({ err }, 'database export failed');
      return reply.code(500).send({ error: 'export_failed', message: `Export failed: ${(err as Error).message}` });
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const stream = createReadStream(out);
    const cleanup = () => void fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    stream.on('close', cleanup);
    stream.on('error', cleanup);
    return reply
      .header('content-type', 'application/vnd.sqlite3')
      .header('content-disposition', `attachment; filename="hometrainer-export-${stamp}.sqlite"`)
      .header('cache-control', 'no-store')
      .send(stream);
  });
}

export { readStravaCredentials, saveStravaCredentials, clearStravaCredentials } from './config-store.js';
export { checkStravaCredentials } from './strava-check.js';
