/**
 * An in-memory stand-in for the Strava API, built from recorded response shapes
 * in ./fixtures. Tests pass `fake.fetch` to buildApp/StravaClient; nothing
 * reaches the network.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppConfig } from '../config.js';
import type { StravaSummaryActivity } from '../strava/types.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
export const fixture = <T = any>(name: string): T => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')) as T;

export interface FakeOptions {
  activityCount?: number;
  shortLimit?: number;
  dailyLimit?: number;
  /** Starting usage, e.g. to simulate a nearly used-up window. */
  shortUsed?: number;
  dailyUsed?: number;
}

export class FakeStrava {
  activities: StravaSummaryActivity[] = [];
  requests: string[] = [];
  shortLimit: number;
  dailyLimit: number;
  shortUsed: number;
  dailyUsed: number;
  accessToken = 'access-abc';
  refreshToken = 'refresh-abc';
  tokenExpiresAt: number;
  /** Respond to the token endpoint with this error, if set. */
  tokenError?: { status: number; body: unknown };
  refreshCount = 0;
  deauthorized = false;

  constructor(readonly now: () => number, opts: FakeOptions = {}) {
    this.shortLimit = opts.shortLimit ?? 100;
    this.dailyLimit = opts.dailyLimit ?? 1000;
    this.shortUsed = opts.shortUsed ?? 0;
    this.dailyUsed = opts.dailyUsed ?? 0;
    this.tokenExpiresAt = Math.floor(now() / 1000) + 6 * 3600;
    this.activities = makeActivities(opts.activityCount ?? 0, now());
  }

  /** Adds a new activity, newer than all others. */
  addActivity(overrides: Partial<StravaSummaryActivity> = {}): StravaSummaryActivity {
    const base = fixture<StravaSummaryActivity>('summary-run.json');
    const start = new Date(this.now() - 60 * 60 * 1000);
    const a = {
      ...base,
      id: 17000000000 + this.activities.length,
      start_date: start.toISOString().replace(/\.\d+Z$/, 'Z'),
      start_date_local: start.toISOString().replace(/\.\d+Z$/, 'Z'),
      ...overrides,
    };
    this.activities.unshift(a);
    return a;
  }

  fetch: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const method = init?.method ?? 'GET';
    this.requests.push(`${method} ${url.pathname}${url.search}`);

    if (url.pathname === '/oauth/token') return this.token(init);
    if (url.pathname === '/oauth/deauthorize') {
      this.deauthorized = true;
      return json(200, { access_token: this.accessToken });
    }

    const auth = new Headers(init?.headers).get('authorization');
    if (auth !== `Bearer ${this.accessToken}`) return json(401, { message: 'Authorization Error' });
    if (this.shortUsed >= this.shortLimit || this.dailyUsed >= this.dailyLimit) {
      return json(429, { message: 'Rate Limit Exceeded' }, this.rateHeaders());
    }
    this.shortUsed++;
    this.dailyUsed++;
    const h = this.rateHeaders();

    const p = url.pathname.replace('/api/v3', '');
    if (p === '/athlete') return json(200, fixture('athlete.json'), h);
    if (p === '/athlete/zones') return json(200, fixture('zones.json'), h);
    if (p === '/athlete/activities') return json(200, this.list(url.searchParams), h);
    let m = /^\/activities\/(\d+)\/streams$/.exec(p);
    if (m) {
      const a = this.activities.find((x) => x.id === Number(m![1]));
      if (!a) return json(404, { message: 'Record Not Found' }, h);
      return json(200, fixture('streams-run.json'), h);
    }
    m = /^\/activities\/(\d+)$/.exec(p);
    if (m) {
      const a = this.activities.find((x) => x.id === Number(m![1]));
      if (!a) return json(404, { message: 'Record Not Found' }, h);
      return json(200, { ...a, resource_state: 3, device_name: 'Garmin Forerunner 965', best_efforts: fixture('detail-run-best-efforts.json') }, h);
    }
    return json(404, { message: 'Record Not Found' }, h);
  };

  private list(q: URLSearchParams): StravaSummaryActivity[] {
    const before = q.get('before') ? Number(q.get('before')) : undefined;
    const after = q.get('after') ? Number(q.get('after')) : undefined;
    const page = Number(q.get('page') ?? 1);
    const per = Number(q.get('per_page') ?? 30);
    const epoch = (a: StravaSummaryActivity) => Date.parse(a.start_date) / 1000;
    const filtered = this.activities
      .filter((a) => (before === undefined || epoch(a) < before) && (after === undefined || epoch(a) > after))
      .sort((a, b) => epoch(b) - epoch(a));
    return filtered.slice((page - 1) * per, page * per);
  }

  private async token(init?: RequestInit): Promise<Response> {
    if (this.tokenError) return json(this.tokenError.status, this.tokenError.body);
    const body = new URLSearchParams(String(init?.body ?? ''));
    if (body.get('grant_type') === 'refresh_token') {
      if (body.get('refresh_token') !== this.refreshToken) {
        return json(400, { message: 'Bad Request', errors: [{ resource: 'RefreshToken', field: 'refresh_token', code: 'invalid' }] });
      }
      this.refreshCount++;
      this.accessToken = `access-${this.refreshCount}`;
      this.tokenExpiresAt = Math.floor(this.now() / 1000) + 6 * 3600;
      return json(200, {
        token_type: 'Bearer', access_token: this.accessToken, refresh_token: this.refreshToken,
        expires_at: this.tokenExpiresAt, expires_in: 21600,
      });
    }
    return json(200, { ...fixture<Record<string, unknown>>('token-exchange.json'), access_token: this.accessToken, expires_at: this.tokenExpiresAt });
  }

  private rateHeaders(): Record<string, string> {
    return {
      'x-ratelimit-limit': `${this.shortLimit * 2},${this.dailyLimit * 2}`,
      'x-ratelimit-usage': `${this.shortUsed},${this.dailyUsed}`,
      'x-readratelimit-limit': `${this.shortLimit},${this.dailyLimit}`,
      'x-readratelimit-usage': `${this.shortUsed},${this.dailyUsed}`,
    };
  }
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

/** N activities, one per day going back from `now`, cycling run / ride / manual strength. */
export function makeActivities(n: number, now: number): StravaSummaryActivity[] {
  const templates = ['summary-run.json', 'summary-ride.json', 'summary-manual.json'].map((f) => fixture<StravaSummaryActivity>(f));
  const out: StravaSummaryActivity[] = [];
  for (let i = 0; i < n; i++) {
    const t = templates[i % templates.length]!;
    const start = new Date(now - (i + 1) * 24 * 3600 * 1000);
    const iso = start.toISOString().replace(/\.\d+Z$/, 'Z');
    out.push({ ...t, id: 16000000000 + i, name: `${t.name} #${i}`, start_date: iso, start_date_local: iso });
  }
  return out;
}

/** A config pointing at a fresh temp folder, with Strava credentials saved. */
export function testConfig(withCredentials = true): AppConfig {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hometrainer-test-'));
  const configPath = path.join(dataDir, 'config.json');
  if (withCredentials) {
    fs.writeFileSync(configPath, JSON.stringify({ strava: { clientId: '98765', clientSecret: 'secret-xyz' } }));
  }
  return {
    host: '127.0.0.1',
    port: 0,
    dataDir,
    dbPath: path.join(dataDir, 'hometrainer.sqlite'),
    configPath,
    webDist: path.join(dataDir, 'no-web'),
    syncIntervalMinutes: 0,
    syncOnStart: false,
  };
}
