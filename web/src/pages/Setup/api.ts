/** Small fetch helpers for the Setup and Settings pages (plain fetch, no extra deps). */
import type {
  Athlete,
  AthleteSettings,
  SetupCredentialsRequest,
  SetupCredentialsResult,
  SetupInfo,
  SetupStatus,
  SyncStatus,
} from '@hometrainer/shared';

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? { accept: 'application/json' } : { 'content-type': 'application/json', accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  const text = await res.text();
  let data: unknown = undefined;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = (data as { message?: string } | undefined)?.message ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, msg, data);
  }
  return data as T;
}

export const setupApi = {
  status: () => request<SetupStatus>('GET', '/api/setup/status'),
  test: (body: SetupCredentialsRequest) => request<SetupCredentialsResult>('POST', '/api/setup/test', body),
  save: (body: SetupCredentialsRequest) => request<SetupCredentialsResult>('POST', '/api/setup/credentials', body),
  clear: () => request<SetupCredentialsResult>('DELETE', '/api/setup/credentials'),
  info: () => request<SetupInfo>('GET', '/api/setup/info'),
  exportUrl: '/api/setup/export',
};

export const appApi = {
  athlete: () => request<Athlete>('GET', '/api/athlete'),
  settings: () => request<AthleteSettings>('GET', '/api/settings'),
  saveSettings: (s: Partial<AthleteSettings>) => request<AthleteSettings>('PUT', '/api/settings', s),
  syncStatus: () => request<SyncStatus>('GET', '/api/sync/status'),
  syncNow: () => request<SyncStatus>('POST', '/api/sync/run'),
  logout: () => request<unknown>('POST', '/auth/logout'),
  loginUrl: '/auth/strava/login',
};

/** Messages for the error codes the server's OAuth callback sends to /setup?error=... */
export const OAUTH_ERRORS: Record<string, { title: string; fix: string }> = {
  access_denied: {
    title: 'You cancelled the Strava sign-in.',
    fix: 'Click "Connect with Strava" again and choose Authorize.',
  },
  missing_scope: {
    title: 'Hometrainer needs permission to read all your activities.',
    fix: 'Click "Connect with Strava" again and leave every checkbox ticked on the Strava page, including "View data about your private activities".',
  },
  invalid_client: {
    title: 'Strava rejected your Client ID or Client Secret.',
    fix: 'Go back to step 2, copy both values again from strava.com/settings/api, and save.',
  },
  bad_redirect: {
    title: 'Strava refused the callback address.',
    fix: 'On strava.com/settings/api click Edit and set "Authorization Callback Domain" to exactly: localhost. Then open Hometrainer at http://localhost:4100 (not 127.0.0.1) and try again.',
  },
  token_exchange_failed: {
    title: 'Strava signed you in but would not hand over the access key.',
    fix: 'Wait a minute and try again. If it keeps failing, check that your computer clock is correct and that your Client Secret was not reset on Strava.',
  },
  bad_state: {
    title: 'The sign-in expired or was opened in another tab.',
    fix: 'Click "Connect with Strava" again from this page.',
  },
  no_credentials: {
    title: 'Hometrainer does not have your Strava API keys yet.',
    fix: 'Fill in step 2 first.',
  },
};
