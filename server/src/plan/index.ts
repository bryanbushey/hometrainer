/**
 * Race plan routes (workstream C3): /api/plan/races, /api/plan/phases, /api/plan/sessions.
 * Registered by server/src/index.ts with opts.db (node:sqlite DatabaseSync).
 */
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { DatabaseSync } from 'node:sqlite';
import type { PlannedSession, RaceGoal, TrainingPhase } from '@hometrainer/shared';
import { isIsoDate, localToday } from './logic.js';
import { PlanRepo } from './repo.js';
import { migratePlan } from './schema.js';

export { migratePlan } from './schema.js';
export { PlanRepo } from './repo.js';
export * as planLogic from './logic.js';

export interface PlanPluginOptions {
  db: DatabaseSync;
}

/** For B's Today endpoint: next not-yet-done planned session from `today` on. */
export function getNextSession(db: DatabaseSync, today = localToday()): PlannedSession | undefined {
  migratePlan(db);
  return new PlanRepo(db).nextSession(today);
}

/** For B's Today endpoint: next race with days to go. */
export function getNextRace(db: DatabaseSync, today = localToday()): (RaceGoal & { daysOut: number }) | undefined {
  migratePlan(db);
  return new PlanRepo(db).nextRace(today);
}

/**
 * The shape B's insights plugin takes as opts.plan. Wire it in server/src/index.ts:
 *   app.register(insightsPlugin, { ...ctx, plan: createPlanHelpers(ctx.db) })
 */
export function createPlanHelpers(db: DatabaseSync) {
  migratePlan(db);
  const repo = new PlanRepo(db);
  return {
    getNextSession: (date: string) => repo.nextSession(date),
    getNextRace: (date: string) => repo.nextRace(date),
  };
}

class BadRequest extends Error {}

type Body = Record<string, unknown>;
const SPORTS = ['run', 'ride', 'triathlon', 'other'];
const PRIORITIES = ['A', 'B', 'C'];
const GROUPS = ['run', 'ride', 'swim', 'strength', 'other'];
const KINDS = ['session', 'test'];
const INTENSITIES = ['easy', 'moderate', 'hard'];

function check(body: Body, key: string, ok: (v: unknown) => boolean, msg: string, required: boolean) {
  const v = body[key];
  if (v === undefined) {
    if (required) throw new BadRequest(`${key} is required`);
    return;
  }
  if (v === null && !required) return;
  if (!ok(v)) throw new BadRequest(`${key} ${msg}`);
}
const isText = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const isPosNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isId = (v: unknown) => Number.isInteger(v) && (v as number) > 0;
const oneOf = (xs: string[]) => (v: unknown) => typeof v === 'string' && xs.includes(v);

function validateRace(body: Body, partial: boolean): Partial<RaceGoal> {
  const req = !partial;
  check(body, 'name', isText, 'must be 1 to 200 characters', req);
  check(body, 'date', isIsoDate, 'must be YYYY-MM-DD', req);
  check(body, 'sport', oneOf(SPORTS), `must be one of ${SPORTS.join(', ')}`, false);
  check(body, 'priority', oneOf(PRIORITIES), 'must be A, B or C', false);
  check(body, 'distanceM', isPosNum, 'must be a number of metres', false);
  check(body, 'targetTimeS', isPosNum, 'must be a number of seconds', false);
  return body as Partial<RaceGoal>;
}

function validatePhase(body: Body, partial: boolean): Partial<TrainingPhase> {
  const req = !partial;
  check(body, 'raceGoalId', isId, 'must be a race id', req);
  check(body, 'name', isText, 'must be 1 to 200 characters', req);
  check(body, 'startDate', isIsoDate, 'must be YYYY-MM-DD', req);
  check(body, 'endDate', isIsoDate, 'must be YYYY-MM-DD', req);
  check(body, 'focus', (v) => typeof v === 'string' && v.length <= 500, 'must be text', false);
  if (typeof body.startDate === 'string' && typeof body.endDate === 'string' && body.endDate < body.startDate)
    throw new BadRequest('endDate must be on or after startDate');
  return body as Partial<TrainingPhase>;
}

function validateSession(body: Body, partial: boolean): Partial<PlannedSession> {
  const req = !partial;
  check(body, 'date', isIsoDate, 'must be YYYY-MM-DD', req);
  check(body, 'sportGroup', oneOf(GROUPS), `must be one of ${GROUPS.join(', ')}`, req);
  check(body, 'title', isText, 'must be 1 to 200 characters', req);
  check(body, 'description', (v) => typeof v === 'string' && v.length <= 2000, 'must be text', false);
  check(body, 'plannedDurationS', isPosNum, 'must be a number of seconds', false);
  check(body, 'plannedDistanceM', isPosNum, 'must be a number of metres', false);
  check(body, 'completedActivityId', isId, 'must be an activity id', false);
  check(body, 'kind', oneOf(KINDS), 'must be session or test', false);
  check(body, 'intensity', oneOf(INTENSITIES), 'must be easy, moderate or hard', false);
  // matchedBy is computed, never stored.
  const { matchedBy: _ignored, ...rest } = body;
  return rest as Partial<PlannedSession>;
}

function parseId(raw: unknown): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new BadRequest('id must be a positive integer');
  return id;
}

/** Both keys: `message` is what the web api client shows, `error` for curl users. */
const fail = (msg: string) => ({ error: msg, message: msg });
const notFound = (reply: FastifyReply, what: string) => reply.code(404).send(fail(`${what} not found`));

export default async function planPlugin(app: FastifyInstance, opts: PlanPluginOptions): Promise<void> {
  migratePlan(opts.db);
  const repo = new PlanRepo(opts.db);

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof BadRequest) return reply.code(400).send(fail(err.message));
    app.log.error(err);
    return reply.code(500).send(fail('Something went wrong in the race plan.'));
  });

  // Races
  app.get('/api/plan/races', async () => repo.listRaces());
  app.get<{ Params: { id: string } }>('/api/plan/races/:id', async (req, reply) =>
    repo.getRace(parseId(req.params.id)) ?? notFound(reply, 'Race'));
  app.post<{ Body: Body }>('/api/plan/races', async (req, reply) =>
    reply.code(201).send(repo.createRace(validateRace(req.body ?? {}, false))));
  app.put<{ Params: { id: string }; Body: Body }>('/api/plan/races/:id', async (req, reply) =>
    repo.updateRace(parseId(req.params.id), validateRace(req.body ?? {}, true)) ?? notFound(reply, 'Race'));
  app.delete<{ Params: { id: string } }>('/api/plan/races/:id', async (req, reply) =>
    repo.deleteRace(parseId(req.params.id)) ? reply.code(204).send() : notFound(reply, 'Race'));

  // Phases
  app.get<{ Querystring: { raceGoalId?: string } }>('/api/plan/phases', async (req) =>
    repo.listPhases(req.query.raceGoalId ? parseId(req.query.raceGoalId) : undefined));
  app.get<{ Params: { id: string } }>('/api/plan/phases/:id', async (req, reply) =>
    repo.getPhase(parseId(req.params.id)) ?? notFound(reply, 'Phase'));
  app.post<{ Body: Body }>('/api/plan/phases', async (req, reply) => {
    const body = validatePhase(req.body ?? {}, false);
    if (!repo.getRace(body.raceGoalId!)) throw new BadRequest('raceGoalId does not match a race');
    return reply.code(201).send(repo.createPhase(body));
  });
  app.put<{ Params: { id: string }; Body: Body }>('/api/plan/phases/:id', async (req, reply) =>
    repo.updatePhase(parseId(req.params.id), validatePhase(req.body ?? {}, true)) ?? notFound(reply, 'Phase'));
  app.delete<{ Params: { id: string } }>('/api/plan/phases/:id', async (req, reply) =>
    repo.deletePhase(parseId(req.params.id)) ? reply.code(204).send() : notFound(reply, 'Phase'));

  // Sessions
  app.get<{ Querystring: { from?: string; to?: string; kind?: string } }>('/api/plan/sessions', async (req) => {
    const { from, to, kind } = req.query;
    if (from && !isIsoDate(from)) throw new BadRequest('from must be YYYY-MM-DD');
    if (to && !isIsoDate(to)) throw new BadRequest('to must be YYYY-MM-DD');
    if (kind && !KINDS.includes(kind)) throw new BadRequest('kind must be session or test');
    return repo.listSessions(from, to, { kind: kind as 'session' | 'test' | undefined });
  });
  app.get<{ Params: { id: string } }>('/api/plan/sessions/:id', async (req, reply) =>
    repo.getSession(parseId(req.params.id)) ?? notFound(reply, 'Session'));
  app.post<{ Body: Body }>('/api/plan/sessions', async (req, reply) =>
    reply.code(201).send(repo.createSession(validateSession(req.body ?? {}, false))));
  app.put<{ Params: { id: string }; Body: Body }>('/api/plan/sessions/:id', async (req, reply) =>
    repo.updateSession(parseId(req.params.id), validateSession(req.body ?? {}, true)) ?? notFound(reply, 'Session'));
  app.delete<{ Params: { id: string } }>('/api/plan/sessions/:id', async (req, reply) =>
    repo.deleteSession(parseId(req.params.id)) ? reply.code(204).send() : notFound(reply, 'Session'));
}
