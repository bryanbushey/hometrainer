import type { FastifyInstance } from 'fastify';
import { recomputeFrom } from '@hometrainer/metrics';
import type { PluginContext } from '../context.ts';
import { getActivityStreams, getAthleteZones, getSettings } from '../db/repo.ts';
import { registerInsightsRoutes } from './routes.ts';
import { createSqliteStore, type SqliteStoreDeps } from './store.ts';

/**
 * Workstream B: training metrics and insights routes.
 * Register without a prefix; routes are under /api/dashboard and /api/insights.
 * Race plan helpers (next session, next race) are picked up from
 * `opts.plan` when workstream C3 provides them.
 */
export default async function insights(
  app: FastifyInstance,
  opts: PluginContext & { plan?: Pick<SqliteStoreDeps, 'getNextSession' | 'getNextRace'> },
) {
  const store = createSqliteStore(opts.db, {
    getStreams: getActivityStreams,
    getSettings,
    getAthleteZones,
    ...opts.plan,
  });

  opts.sync.onActivitiesChanged(async (fromDate: string) => {
    await recomputeFrom(store, fromDate);
  });

  registerInsightsRoutes(app, () => store);
}
