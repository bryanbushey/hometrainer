import { buildApp } from './app.js';
import { loadConfig, loadDotEnv } from './config.js';

export async function start(): Promise<void> {
  loadDotEnv();
  const config = loadConfig();
  const { app, ctx } = await buildApp({
    config,
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      // Readable console output; set LOG_FORMAT=json for machine-readable logs.
      transport: process.env.LOG_FORMAT === 'json'
        ? undefined
        : { target: 'pino-pretty', options: { translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,reqId' } },
    },
  });

  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'EADDRINUSE') {
      app.log.error(`Port ${config.port} is already in use. Close the other program or set PORT in .env.`);
    } else {
      app.log.error(err);
    }
    process.exit(1);
  }

  const shown = config.host === '127.0.0.1' || config.host === '0.0.0.0' || config.host === '::' ? 'localhost' : config.host;
  app.log.info(`Hometrainer is running at http://${shown}:${config.port}`);
  if (config.host === '0.0.0.0' || config.host === '::') {
    app.log.warn('HOST is set to listen on all network interfaces: anyone on your network can open this dashboard.');
  }

  ctx.sync.start(config.syncOnStart && ctx.strava.isConnected());

  const shutdown = async (signal: string) => {
    app.log.info(`${signal} received, shutting down`);
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  // Windows: Ctrl+Break and closing the console window.
  process.on('SIGBREAK', () => void shutdown('SIGBREAK'));
}
