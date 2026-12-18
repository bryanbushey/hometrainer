import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { PluginContext } from '../context.js';
import { deleteAllStravaData } from '../db/repo.js';
import { StravaCredentialsError, StravaError } from '../strava/errors.js';

const STATE_TTL_MS = 10 * 60 * 1000;

/** Error codes the setup page explains (see web/src/pages/Setup). */
export type OAuthErrorCode =
  | 'no_credentials' | 'access_denied' | 'bad_state' | 'missing_scope' | 'invalid_client' | 'token_exchange_failed';

/** The origin Strava redirects back to. Strava only accepts it if its host matches the app's callback domain. */
export function publicOrigin(req: FastifyRequest, publicUrl?: string): string {
  if (publicUrl) return publicUrl;
  const host = req.host;
  const safeHost = /^[A-Za-z0-9.\-:[\]]+$/.test(host) ? host : 'localhost';
  return `${req.protocol}://${safeHost}`;
}

export default async function authRoutes(app: FastifyInstance, ctx: PluginContext): Promise<void> {
  const { strava, sync, db, config } = ctx;
  const pendingStates = new Map<string, number>();

  const fail = (code: OAuthErrorCode) => `/setup?error=${code}`;

  app.get('/auth/strava/login', async (req, reply) => {
    if (!strava.hasCredentials()) return reply.redirect(fail('no_credentials'));
    const now = Date.now();
    for (const [s, exp] of pendingStates) if (exp < now) pendingStates.delete(s);
    const state = randomBytes(16).toString('hex');
    pendingStates.set(state, now + STATE_TTL_MS);
    const redirectUri = `${publicOrigin(req, config.publicUrl)}/auth/strava/callback`;
    return reply.redirect(strava.authorizeUrl(redirectUri, state));
  });

  app.get<{ Querystring: { code?: string; state?: string; scope?: string; error?: string } }>(
    '/auth/strava/callback',
    async (req, reply) => {
      const { code, state, scope = '', error } = req.query;
      if (error) return reply.redirect(fail(error === 'access_denied' ? 'access_denied' : 'token_exchange_failed'));
      const expires = state ? pendingStates.get(state) : undefined;
      if (!state || !expires || expires < Date.now()) return reply.redirect(fail('bad_state'));
      pendingStates.delete(state);
      if (!code) return reply.redirect(fail('token_exchange_failed'));
      // The athlete can untick boxes on Strava's consent page; without activity access there is nothing to show.
      const scopes = scope.split(',');
      if (!scopes.includes('activity:read_all') && !scopes.includes('activity:read')) {
        return reply.redirect(fail('missing_scope'));
      }
      try {
        await strava.exchangeCode(code, scope);
      } catch (err) {
        req.log.warn({ err }, 'Strava token exchange failed');
        if (err instanceof StravaCredentialsError) return reply.redirect(fail('invalid_client'));
        if (err instanceof StravaError) return reply.redirect(fail('token_exchange_failed'));
        throw err;
      }
      sync.reset();
      void sync.run();
      return reply.redirect('/');
    },
  );

  /** Disconnects: revokes access at Strava, forgets tokens, and optionally deletes all synced data. */
  app.post<{ Body: { deleteData?: boolean } | undefined }>('/auth/logout', async (req) => {
    await sync.cancel();
    await strava.deauthorize();
    if (req.body?.deleteData) deleteAllStravaData(db);
    sync.reset();
    return { ok: true };
  });
}
