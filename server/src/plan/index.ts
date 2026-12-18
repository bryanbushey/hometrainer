import type { FastifyInstance } from 'fastify';
import type { PluginContext } from '../context.js';

/**
 * Placeholder plugin, owned by workstream C3. Replace the body; keep the default export.
 * Registered from server/src/app.ts as app.register(plugin, ctx). Use full route paths.
 */
export default async function planPlugin(_app: FastifyInstance, _ctx: PluginContext): Promise<void> {}
