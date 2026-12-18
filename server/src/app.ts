import fs from 'node:fs';
import path from 'node:path';
import Fastify, { LogController, type FastifyInstance, type FastifyServerOptions } from 'fastify';
import fastifyStatic from '@fastify/static';
import type { AppConfig } from './config.js';
import type { PluginContext } from './context.js';
import { openDatabase } from './db/index.js';
import { StravaClient } from './strava/client.js';
import { SyncEngine } from './sync/engine.js';
import apiRoutes from './routes/api.js';
import authRoutes from './routes/auth.js';
import insightsPlugin from './insights/index.js';
import * as planModule from './plan/index.js';
import setupPlugin from './setup/index.js';

export interface BuildAppOptions {
  config: AppConfig;
  /** Override for tests: a database path or ':memory:'. */
  dbPath?: string;
  /** Override for tests: a fake fetch for Strava. */
  fetch?: typeof fetch;
  now?: () => number;
  logger?: FastifyServerOptions['logger'];
}

export async function buildApp(opts: BuildAppOptions): Promise<{ app: FastifyInstance; ctx: PluginContext }> {
  const { config } = opts;
  const app = Fastify({
    logger: opts.logger ?? false,
    // Per-request lines only with LOG_LEVEL=debug, so the console shows what matters.
    logController: new LogController({ disableRequestLogging: process.env.LOG_LEVEL !== 'debug' }),
    // Proxies (Vite in dev) pass the original Host header through.
    trustProxy: false,
  });

  const db = openDatabase(opts.dbPath ?? config.dbPath);
  const strava = new StravaClient({ db, config, fetch: opts.fetch, now: opts.now });
  const sync = new SyncEngine({
    db,
    strava,
    intervalMinutes: config.syncIntervalMinutes,
    logger: {
      info: (m) => app.log.info(m),
      warn: (m) => app.log.warn(m),
      error: (m) => app.log.error(m),
    },
  });
  const ctx: PluginContext = {
    db, config, strava, sync,
    dataDir: config.dataDir,
    dbPath: opts.dbPath ?? config.dbPath,
    isConnected: () => strava.isConnected(),
  };

  app.addHook('onClose', async () => {
    sync.stop();
    await sync.cancel();
    db.close();
  });

  app.setErrorHandler((err: Error & { statusCode?: number; validation?: unknown }, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ err }, 'request failed');
    reply.code(status).send({ error: status >= 500 ? 'internal_error' : 'bad_request', message: err.message });
  });

  await app.register(authRoutes, ctx);
  await app.register(apiRoutes, ctx);
  await app.register(setupPlugin, ctx);
  // C3's plan module may export createPlanHelpers(db) (next session / next race) for B's Today view.
  const { default: planPlugin, createPlanHelpers } = planModule as typeof planModule & {
    createPlanHelpers?: (db: PluginContext['db']) => unknown;
  };
  await app.register(planPlugin, ctx);
  await app.register(insightsPlugin, { ...ctx, plan: createPlanHelpers?.(db) } as PluginContext);

  // Production: serve the built web app, with index.html for client-side routes.
  const hasWeb = fs.existsSync(path.join(config.webDist, 'index.html'));
  if (hasWeb) {
    await app.register(fastifyStatic, { root: config.webDist, wildcard: false });
  }
  app.setNotFoundHandler((req, reply) => {
    const isApi = req.url.startsWith('/api/') || req.url.startsWith('/auth/');
    if (hasWeb && req.method === 'GET' && !isApi) return reply.sendFile('index.html');
    if (!hasWeb && req.method === 'GET' && req.url === '/') {
      return reply.type('text/html').send(
        '<!doctype html><title>Hometrainer</title><p>The API is running. Build the web app with <code>npm run build</code>, ' +
          'or use <code>npm run dev</code> and open the address Vite prints.</p>',
      );
    }
    return reply.code(404).send({ error: 'not_found' });
  });

  return { app, ctx };
}
