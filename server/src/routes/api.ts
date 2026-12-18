import type { FastifyInstance } from 'fastify';
import type { ThemeName } from '@hometrainer/shared';
import type { PluginContext } from '../context.js';
import {
  getActivity, getActivityStreams, getAthlete, getSettings, listActivities, listGear, saveActivityStreams,
  saveSettings,
} from '../db/repo.js';
import { RateLimitedError, StravaAuthError, StravaError } from '../strava/errors.js';
import { STREAM_KEYS } from '../sync/engine.js';
import type { StravaStreamSet } from '../strava/types.js';
import { appVersion } from '../version.js';

const THEMES: ThemeName[] = ['glass', 'calm', 'editorial', 'night', 'kinetic'];
const NUMERIC_SETTINGS = ['maxHr', 'restingHr', 'lthr', 'ftpWatts', 'thresholdPaceSecPerKm', 'swimCssSecPer100m'];

export default async function apiRoutes(app: FastifyInstance, ctx: PluginContext): Promise<void> {
  const { db, sync, strava } = ctx;

  app.get('/api/health', async () => ({ ok: true as const, version: appVersion }));

  app.get('/api/athlete', async (_req, reply) => {
    const athlete = getAthlete(db);
    if (!athlete) return reply.code(404).send({ error: 'not_connected', message: 'Connect with Strava first.' });
    return athlete;
  });

  app.get('/api/settings', async () => getSettings(db));

  app.put<{ Body: Record<string, unknown> }>('/api/settings', async (req, reply) => {
    const body = req.body ?? {};
    if (typeof body !== 'object' || Array.isArray(body)) return reply.code(400).send({ error: 'invalid_body' });
    for (const k of NUMERIC_SETTINGS) {
      const v = body[k];
      if (v !== undefined && v !== null && !(typeof v === 'number' && Number.isFinite(v) && v > 0)) {
        return reply.code(400).send({ error: 'invalid_value', field: k, message: `${k} must be a positive number` });
      }
    }
    if (body.theme !== undefined && body.theme !== null && !THEMES.includes(body.theme as ThemeName)) {
      return reply.code(400).send({ error: 'invalid_value', field: 'theme' });
    }
    if (body.units !== undefined && body.units !== null && body.units !== 'metric' && body.units !== 'imperial') {
      return reply.code(400).send({ error: 'invalid_value', field: 'units' });
    }
    const before = getSettings(db);
    const after = saveSettings(db, body);
    // Thresholds feed training load: let the metrics engine recompute everything.
    if (NUMERIC_SETTINGS.some((k) => before[k as keyof typeof before] !== after[k as keyof typeof after])) {
      void sync.notifyActivitiesChanged();
    }
    return after;
  });

  app.get('/api/sync/status', async () => sync.status());

  app.post('/api/sync/run', async (_req, reply) => {
    void sync.run();
    return reply.code(202).send(sync.status());
  });

  app.get<{ Querystring: { from?: string; to?: string; sport?: string; limit?: string; cursor?: string } }>(
    '/api/activities',
    async (req) => {
      const { from, to, sport, cursor } = req.query;
      const limit = req.query.limit ? Number.parseInt(req.query.limit, 10) : undefined;
      return listActivities(db, { from, to, sport, cursor, limit: Number.isFinite(limit) ? limit : undefined });
    },
  );

  app.get<{ Params: { id: string } }>('/api/activities/:id', async (req, reply) => {
    const activity = getActivity(db, Number(req.params.id));
    if (!activity) return reply.code(404).send({ error: 'not_found' });
    return activity;
  });

  /** Streams from the database, or fetched from Strava on demand if the sync has not reached this activity yet. */
  app.get<{ Params: { id: string } }>('/api/activities/:id/streams', async (req, reply) => {
    const id = Number(req.params.id);
    const stored = getActivityStreams(db, id);
    if (stored) return stored;
    const row = db.prepare('SELECT streams_state FROM activities WHERE id = ?').get(id) as
      | { streams_state: number }
      | undefined;
    if (!row) return reply.code(404).send({ error: 'not_found' });
    if (row.streams_state !== 0 || !strava.isConnected()) return reply.code(404).send({ error: 'no_streams' });
    try {
      const set = await strava.get<StravaStreamSet>(
        `/activities/${id}/streams`, { keys: STREAM_KEYS, key_by_type: 'true' }, 'interactive',
      );
      saveActivityStreams(db, id, set);
      return getActivityStreams(db, id) ?? reply.code(404).send({ error: 'no_streams' });
    } catch (err) {
      if (err instanceof RateLimitedError) {
        return reply.code(503).send({ error: 'rate_limited', resumesAt: new Date(err.resumesAt).toISOString() });
      }
      if (err instanceof StravaAuthError) return reply.code(401).send({ error: 'needs_auth' });
      if (err instanceof StravaError && err.status === 404) return reply.code(404).send({ error: 'no_streams' });
      throw err;
    }
  });

  app.get('/api/gear', async () => listGear(db));
}
