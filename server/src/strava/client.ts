import type { DatabaseSync } from 'node:sqlite';
import { getCredentials, type AppConfig } from '../config.js';
import {
  deleteTokens, getSyncState, getTokens, saveTokens, setSyncState, upsertAthlete, type StoredTokens,
} from '../db/repo.js';
import { RateLimitedError, StravaAuthError, StravaCredentialsError, StravaError } from './errors.js';
import { blockedUntil, currentUsage, parseRateLimitHeaders, type RateLimitSnapshot } from './rateLimit.js';
import type { StravaTokenResponse } from './types.js';

export const STRAVA_API = 'https://www.strava.com/api/v3';
export const STRAVA_OAUTH = 'https://www.strava.com/oauth';
export const STRAVA_SCOPES = 'read,activity:read_all,profile:read_all';

/** Refresh this long before expiry (Strava access tokens last 6 hours). */
const REFRESH_MARGIN_S = 5 * 60;

export type Priority = 'background' | 'interactive';

export interface StravaClientOptions {
  db: DatabaseSync;
  config: Pick<AppConfig, 'configPath'>;
  fetch?: typeof fetch;
  now?: () => number;
}

/** Talks to Strava for the one signed-in athlete: OAuth, token refresh and rate-limited GETs. */
export class StravaClient {
  private readonly db: DatabaseSync;
  private readonly config: Pick<AppConfig, 'configPath'>;
  private readonly fetchImpl: typeof fetch;
  readonly now: () => number;
  private refreshing?: Promise<StoredTokens>;
  private rate?: RateLimitSnapshot;

  constructor(opts: StravaClientOptions) {
    this.db = opts.db;
    this.config = opts.config;
    this.fetchImpl = opts.fetch ?? globalThis.fetch.bind(globalThis);
    this.now = opts.now ?? Date.now;
    this.rate = getSyncState<RateLimitSnapshot>(this.db, 'rate_limit');
  }

  hasCredentials(): boolean {
    return getCredentials(this.config) !== undefined;
  }

  isConnected(): boolean {
    return getTokens(this.db) !== undefined;
  }

  grantedScopes(): string[] {
    return (getTokens(this.db)?.scope ?? '').split(',').filter(Boolean);
  }

  rateLimit(): RateLimitSnapshot {
    return currentUsage(this.rate, this.now());
  }

  /** When background requests may resume, or undefined if they may run now. */
  backgroundBlockedUntil(): number | undefined {
    return blockedUntil(this.rate, this.now(), 'background');
  }

  // ------------------------------------------------------------ OAuth

  authorizeUrl(redirectUri: string, state: string): string {
    const creds = getCredentials(this.config);
    if (!creds) throw new StravaCredentialsError('Strava Client ID and Secret are not set');
    const u = new URL(`${STRAVA_OAUTH}/authorize`);
    u.searchParams.set('client_id', creds.clientId);
    u.searchParams.set('redirect_uri', redirectUri);
    u.searchParams.set('response_type', 'code');
    u.searchParams.set('approval_prompt', 'auto');
    u.searchParams.set('scope', STRAVA_SCOPES);
    u.searchParams.set('state', state);
    return u.toString();
  }

  /** Exchanges an authorization code for tokens and stores them with the athlete profile. */
  async exchangeCode(code: string, grantedScope: string): Promise<StoredTokens> {
    const res = await this.tokenRequest({ grant_type: 'authorization_code', code });
    if (!res.athlete) throw new StravaError('Token response did not include the athlete');
    const tokens: StoredTokens = {
      athleteId: res.athlete.id,
      accessToken: res.access_token,
      refreshToken: res.refresh_token,
      expiresAt: res.expires_at,
      scope: grantedScope,
    };
    saveTokens(this.db, tokens);
    upsertAthlete(this.db, res.athlete);
    return tokens;
  }

  /** A valid access token, refreshed if it expires within 5 minutes. */
  async accessToken(): Promise<string> {
    const t = getTokens(this.db);
    if (!t) throw new StravaAuthError('Not connected to Strava');
    if (t.expiresAt - REFRESH_MARGIN_S > this.now() / 1000) return t.accessToken;
    this.refreshing ??= this.refresh(t).finally(() => {
      this.refreshing = undefined;
    });
    return (await this.refreshing).accessToken;
  }

  private async refresh(t: StoredTokens): Promise<StoredTokens> {
    let res: StravaTokenResponse;
    try {
      res = await this.tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refreshToken });
    } catch (err) {
      // A rejected refresh token means the athlete revoked access: they must sign in again.
      if (err instanceof StravaError && (err.status === 400 || err.status === 401) && !(err instanceof StravaCredentialsError)) {
        throw new StravaAuthError('Strava refused the refresh token; sign in again', err.status, err.body);
      }
      throw err;
    }
    const next: StoredTokens = {
      ...t,
      accessToken: res.access_token,
      refreshToken: res.refresh_token || t.refreshToken,
      expiresAt: res.expires_at,
    };
    saveTokens(this.db, next);
    return next;
  }

  private async tokenRequest(params: Record<string, string>): Promise<StravaTokenResponse> {
    const creds = getCredentials(this.config);
    if (!creds) throw new StravaCredentialsError('Strava Client ID and Secret are not set');
    const body = new URLSearchParams({ client_id: creds.clientId, client_secret: creds.clientSecret, ...params });
    const res = await this.fetchImpl(`${STRAVA_OAUTH}/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errors = JSON.stringify(json.errors ?? json.message ?? '');
      // Strava answers 401 with field "client_id" or "client_secret" when the app credentials are wrong.
      if (/client_id|client_secret|Application/i.test(errors)) {
        throw new StravaCredentialsError(`Strava rejected the Client ID or Secret: ${errors}`, res.status, json);
      }
      throw new StravaError(`Strava token request failed (${res.status}): ${errors}`, res.status, json);
    }
    return json as unknown as StravaTokenResponse;
  }

  /** Revokes this app's access at Strava and forgets the tokens locally. */
  async deauthorize(): Promise<void> {
    const t = getTokens(this.db);
    if (t) {
      try {
        const token = await this.accessToken();
        await this.fetchImpl(`${STRAVA_OAUTH}/deauthorize`, {
          method: 'POST',
          headers: { authorization: `Bearer ${token}` },
        });
      } catch {
        // Already revoked or offline: forgetting the tokens locally is what matters.
      }
    }
    deleteTokens(this.db);
  }

  // ------------------------------------------------------------ API

  /** GET a Strava API path. Throws RateLimitedError before sending if the budget for this priority is used up. */
  async get<T>(path: string, query: Record<string, string | number | undefined> = {}, priority: Priority = 'background'): Promise<T> {
    const wait = blockedUntil(this.rate, this.now(), priority);
    if (wait) throw new RateLimitedError(wait);

    const url = new URL(`${STRAVA_API}${path}`);
    for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));

    let token = await this.accessToken();
    let res = await this.send(url, token);
    if (res.status === 401) {
      // The token may have been revoked or expired early: refresh once and retry.
      const t = getTokens(this.db);
      if (t) {
        saveTokens(this.db, { ...t, expiresAt: 0 });
        token = await this.accessToken();
        res = await this.send(url, token);
      }
      if (res.status === 401) throw new StravaAuthError('Strava rejected the access token; sign in again', 401);
    }
    if (res.status === 429) {
      // send() has marked the window as used up; daily exhaustion wins over the 15-minute window.
      throw new RateLimitedError(blockedUntil(this.rate, this.now(), 'interactive') ?? this.now() + 15 * 60 * 1000);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new StravaError(`Strava GET ${path} failed (${res.status})`, res.status, body);
    }
    return (await res.json()) as T;
  }

  private async send(url: URL, token: string): Promise<Response> {
    const res = await this.fetchImpl(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' } });
    const snap = parseRateLimitHeaders(res.headers, this.now());
    if (snap) {
      if (res.status === 429) snap.shortUsed = Math.max(snap.shortUsed, snap.shortLimit);
      this.rate = snap;
      setSyncState(this.db, 'rate_limit', snap);
    } else if (res.status === 429) {
      const u = this.rateLimit();
      this.rate = { ...u, shortUsed: u.shortLimit, observedAt: this.now() };
      setSyncState(this.db, 'rate_limit', this.rate);
    }
    return res;
  }
}
