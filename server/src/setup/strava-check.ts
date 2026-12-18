/**
 * Checks a Strava Client ID and Secret without the user's sign-in.
 *
 * Strava has no client-credentials grant, so we send a token exchange with a
 * deliberately fake authorization code. Strava validates the application
 * first, so the error tells us which part is wrong:
 *   errors[].field === 'client_id'      -> unknown Client ID
 *   errors[].field === 'client_secret'  -> wrong Client Secret
 *   errors[].resource === 'AuthorizationCode' (field 'code') -> the app is
 *     fine; only our fake code was rejected, which is what we expect.
 */
import type { CredentialCheck } from '@hometrainer/shared';

export const STRAVA_TOKEN_URL = 'https://www.strava.com/oauth/token';
const PROBE_CODE = 'hometrainer-credential-check';

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ status: number; text(): Promise<string> }>;

interface StravaError { resource?: string; field?: string; code?: string }

export function interpretTokenResponse(status: number, bodyText: string): CredentialCheck {
  let body: { message?: string; errors?: StravaError[] } = {};
  try {
    body = JSON.parse(bodyText);
  } catch {
    /* not JSON: fall through */
  }
  const errors = Array.isArray(body.errors) ? body.errors : [];
  const has = (pred: (e: StravaError) => boolean) => errors.some(pred);

  if (has((e) => e.field === 'client_id')) {
    return { result: 'invalid_client_id', message: 'Strava does not recognise that Client ID. Copy the number shown as "Client ID" on strava.com/settings/api.' };
  }
  if (has((e) => e.field === 'client_secret')) {
    return { result: 'invalid_client_secret', message: 'The Client Secret is wrong. On strava.com/settings/api click "show" next to Client Secret and copy the whole value.' };
  }
  if (has((e) => e.resource === 'AuthorizationCode' || e.field === 'code')) {
    return { result: 'ok', message: 'Strava accepted your Client ID and Secret.' };
  }
  if (status === 429) {
    return { result: 'unreachable', message: 'Strava is rate limiting requests right now. Your keys were not checked; try again in 15 minutes.' };
  }
  if (status >= 500) {
    return { result: 'unreachable', message: `Strava returned an error (${status}). Your keys were not checked.` };
  }
  return { result: 'unknown', message: `Strava answered in a way we did not expect (${status}${body.message ? `: ${body.message}` : ''}).` };
}

export async function checkStravaCredentials(
  clientId: string,
  clientSecret: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs = 10_000,
): Promise<CredentialCheck> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(STRAVA_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code: PROBE_CODE,
        grant_type: 'authorization_code',
      }).toString(),
      signal: controller.signal,
    });
    return interpretTokenResponse(res.status, await res.text());
  } catch (err) {
    const reason = (err as Error).name === 'AbortError' ? 'timed out' : (err as Error).message;
    return {
      result: 'unreachable',
      message: `Could not reach strava.com (${reason}). Check your internet connection, VPN or firewall.`,
    };
  } finally {
    clearTimeout(timer);
  }
}
