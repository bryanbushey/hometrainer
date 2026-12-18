import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import setupPlugin from './index.js';
import { readStravaCredentials, saveStravaCredentials, clearStravaCredentials } from './config-store.js';
import { checkStravaCredentials, interpretTokenResponse } from './strava-check.js';
import type { CredentialCheck } from '@hometrainer/shared';

type Check = (id: string, secret: string) => Promise<CredentialCheck>;
import { syncedFolderWarning, nodeVersionWarning } from './system-info.js';

const SECRET = '0123456789abcdef0123456789abcdef01234567';
let dataDir: string;

beforeEach(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ht-setup-'));
  vi.stubEnv('STRAVA_CLIENT_ID', '');
  vi.stubEnv('STRAVA_CLIENT_SECRET', '');
  vi.stubEnv('ALLOW_REMOTE_SETUP', '');
  vi.stubEnv('PUBLIC_URL', undefined as unknown as string);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await fs.rm(dataDir, { recursive: true, force: true });
});

describe('config store', () => {
  it('round-trips credentials and keeps other keys', async () => {
    await fs.writeFile(path.join(dataDir, 'config.json'), '\uFEFF{"other":1,"strava":{"extra":true}}');
    await saveStravaCredentials(dataDir, { clientId: '123', clientSecret: SECRET });
    expect(await readStravaCredentials(dataDir, {})).toEqual({ clientId: '123', clientSecret: SECRET, source: 'file' });
    const raw = JSON.parse(await fs.readFile(path.join(dataDir, 'config.json'), 'utf8'));
    expect(raw.other).toBe(1);
    expect(raw.strava.extra).toBe(true);
    await clearStravaCredentials(dataDir);
    expect(await readStravaCredentials(dataDir, {})).toBeUndefined();
  });

  it('prefers environment variables', async () => {
    await saveStravaCredentials(dataDir, { clientId: '123', clientSecret: SECRET });
    const creds = await readStravaCredentials(dataDir, { STRAVA_CLIENT_ID: '9', STRAVA_CLIENT_SECRET: 'x' });
    expect(creds?.source).toBe('env');
    expect(creds?.clientId).toBe('9');
  });

  it('accepts a numeric clientId in the file', async () => {
    await fs.writeFile(path.join(dataDir, 'config.json'), JSON.stringify({ strava: { clientId: 42, clientSecret: SECRET } }));
    expect((await readStravaCredentials(dataDir, {}))?.clientId).toBe('42');
  });
});

describe('interpretTokenResponse', () => {
  const body = (errors: object[]) => JSON.stringify({ message: 'Bad Request', errors });
  it('maps Strava errors', () => {
    expect(interpretTokenResponse(400, body([{ resource: 'Application', field: 'client_id', code: 'invalid' }])).result).toBe('invalid_client_id');
    expect(interpretTokenResponse(401, body([{ resource: 'Application', field: 'client_secret', code: 'invalid' }])).result).toBe('invalid_client_secret');
    expect(interpretTokenResponse(400, body([{ resource: 'AuthorizationCode', field: 'code', code: 'invalid' }])).result).toBe('ok');
    expect(interpretTokenResponse(503, 'oops').result).toBe('unreachable');
    expect(interpretTokenResponse(418, '{}').result).toBe('unknown');
  });
  it('reports network failures as unreachable', async () => {
    const r = await checkStravaCredentials('1', SECRET, async () => { throw new Error('getaddrinfo ENOTFOUND'); });
    expect(r.result).toBe('unreachable');
  });
});

describe('system info', () => {
  it('warns about OneDrive folders on Windows-style paths', () => {
    expect(syncedFolderWarning('/home/a/OneDrive/hometrainer/data', {})).toMatch(/OneDrive/);
    expect(syncedFolderWarning('/home/a/OneDrive - Contoso/x', {})).toMatch(/OneDrive/);
    expect(syncedFolderWarning('/home/a/code/hometrainer/data', {})).toBeUndefined();
    expect(syncedFolderWarning('/srv/od/data', { OneDrive: '/srv/od' })).toMatch(/OneDrive/);
  });
  it('checks the Node version', () => {
    expect(nodeVersionWarning('22.12.0')).toMatch(/too old/);
    expect(nodeVersionWarning('22.13.0')).toBeUndefined();
    expect(nodeVersionWarning('24.1.0')).toBeUndefined();
  });
});

describe('setup routes', () => {
  async function build(check = vi.fn<Check>(async () => ({ result: 'ok', message: 'ok' })), connected = false) {
    const app = Fastify();
    const onCredentialsChanged = vi.fn();
    await app.register(setupPlugin, { dataDir, isConnected: () => connected, checkCredentials: check, onCredentialsChanged });
    return { app, check, onCredentialsChanged };
  }

  it('walks through first run', async () => {
    const { app, onCredentialsChanged } = await build();
    let res = await app.inject({ url: '/api/setup/status', headers: { host: 'localhost:4100' } });
    expect(res.json()).toMatchObject({ hasCredentials: false, connected: false, callbackDomain: 'localhost', redirectUri: 'http://localhost:4100/auth/strava/callback' });

    res = await app.inject({ method: 'POST', url: '/api/setup/credentials', headers: { host: 'localhost:4100' }, payload: { clientId: ' 123 ', clientSecret: SECRET } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ saved: true, check: { result: 'ok' }, status: { hasCredentials: true, clientId: '123', clientSecretMasked: '••••4567', credentialsSource: 'file' } });
    expect(onCredentialsChanged).toHaveBeenCalledOnce();
    expect(JSON.stringify(res.json())).not.toContain(SECRET);

    res = await app.inject({ method: 'DELETE', url: '/api/setup/credentials', headers: { host: 'localhost:4100' } });
    expect(res.json().status.hasCredentials).toBe(false);
  });

  it('does not save keys Strava rejects', async () => {
    const { app } = await build(vi.fn<Check>(async () => ({ result: 'invalid_client_secret', message: 'bad' })));
    const res = await app.inject({ method: 'POST', url: '/api/setup/credentials', headers: { host: 'localhost' }, payload: { clientId: '123', clientSecret: SECRET } });
    expect(res.statusCode).toBe(400);
    expect(res.json().saved).toBe(false);
    expect(await readStravaCredentials(dataDir, {})).toBeUndefined();
  });

  it('saves when Strava cannot be reached', async () => {
    const { app } = await build(vi.fn<Check>(async () => ({ result: 'unreachable', message: 'offline' })));
    const res = await app.inject({ method: 'POST', url: '/api/setup/credentials', headers: { host: 'localhost' }, payload: { clientId: '123', clientSecret: SECRET } });
    expect(res.json()).toMatchObject({ saved: true, check: { result: 'unreachable' } });
  });

  it('validates the format before calling Strava', async () => {
    const { app, check } = await build();
    const res = await app.inject({ method: 'POST', url: '/api/setup/test', headers: { host: 'localhost' }, payload: { clientId: 'abc', clientSecret: SECRET } });
    expect(res.statusCode).toBe(400);
    expect(check).not.toHaveBeenCalled();
  });

  it('refuses to overwrite .env credentials', async () => {
    vi.stubEnv('STRAVA_CLIENT_ID', '9');
    vi.stubEnv('STRAVA_CLIENT_SECRET', SECRET);
    const { app } = await build();
    const res = await app.inject({ method: 'POST', url: '/api/setup/credentials', headers: { host: 'localhost' }, payload: { clientId: '123', clientSecret: SECRET } });
    expect(res.statusCode).toBe(409);
  });

  it('refuses cross-site and non-local requests', async () => {
    const { app } = await build();
    let res = await app.inject({ method: 'POST', url: '/api/setup/credentials', headers: { host: 'localhost:4100', origin: 'https://evil.example' }, payload: { clientId: '1', clientSecret: SECRET } });
    expect(res.statusCode).toBe(403);
    res = await app.inject({ url: '/api/setup/export', headers: { host: 'evil.example' } });
    expect(res.statusCode).toBe(403);
    res = await app.inject({ url: '/api/setup/info', headers: { host: 'localhost' }, remoteAddress: '192.168.1.20' });
    expect(res.statusCode).toBe(403);
  });

  it('reports connected only with credentials', async () => {
    const { app } = await build(undefined, true);
    let res = await app.inject({ url: '/api/setup/status', headers: { host: 'localhost' } });
    expect(res.json().connected).toBe(false);
    await saveStravaCredentials(dataDir, { clientId: '1', clientSecret: SECRET });
    res = await app.inject({ url: '/api/setup/status', headers: { host: 'localhost' } });
    expect(res.json().connected).toBe(true);
  });

  it('returns info and exports the database without tokens', async () => {
    const dbPath = path.join(dataDir, 'hometrainer.sqlite');
    const db = new DatabaseSync(dbPath);
    db.exec("CREATE TABLE tokens (access TEXT); INSERT INTO tokens VALUES ('secret-token'); CREATE TABLE activities (id INTEGER); INSERT INTO activities VALUES (1),(2);");
    const { app } = await build();

    const info = await app.inject({ url: '/api/setup/info', headers: { host: 'localhost' } });
    expect(info.json()).toMatchObject({ dataDir, dbPath });
    expect(info.json().dbSizeBytes).toBeGreaterThan(0);

    const res = await app.inject({ url: '/api/setup/export', headers: { host: 'localhost' } });
    db.close();
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/hometrainer-export-\d{4}-\d{2}-\d{2}\.sqlite/);
    const out = path.join(dataDir, 'out.sqlite');
    await fs.writeFile(out, res.rawPayload);
    const copy = new DatabaseSync(out);
    expect(copy.prepare('SELECT count(*) AS n FROM activities').get()).toEqual({ n: 2 });
    expect(copy.prepare('SELECT count(*) AS n FROM tokens').get()).toEqual({ n: 0 });
    copy.close();
    // The live database still has its token.
    const live = new DatabaseSync(dbPath);
    expect(live.prepare('SELECT count(*) AS n FROM tokens').get()).toEqual({ n: 1 });
    live.close();
  });

  it('404s export before the first sync', async () => {
    const { app } = await build();
    const res = await app.inject({ url: '/api/setup/export', headers: { host: 'localhost' } });
    expect(res.statusCode).toBe(404);
  });
});
