import type { FastifyInstance, FastifyReply } from 'fastify';
import type { SportGroup } from '@hometrainer/shared';
import {
  addDays, aerobicDecoupling, athleteToday, buildTodayView, efficiencyFactor, isDate, loadMix, loadThresholds,
  activityLoad, personalRecords, racePredictions, readiness, recomputeAll, vo2maxEstimate,
  weeklyEfficiency, weeklySummaries, zoneSeconds, zonesFor, zonesFromStrava, zoneTimeInRange,
  type MetricsStore, type ZoneKind,
} from '@hometrainer/metrics';

type Q = Record<string, string | undefined>;

function badRequest(reply: FastifyReply, message: string) {
  return reply.code(400).send({ error: 'bad_request', message });
}

function intParam(v: string | undefined, def: number, min: number, max: number): number | undefined {
  if (v === undefined || v === '') return def;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) return undefined;
  return n;
}

/**
 * Registers every route of workstream B. Paths are absolute (`/api/...`), so
 * register this without a prefix. `getStore` is called per request.
 */
export function registerInsightsRoutes(app: FastifyInstance, getStore: () => MetricsStore) {
  async function today(store: MetricsStore) {
    return athleteToday(await store.getActivities());
  }

  async function dateOrToday(store: MetricsStore, v: string | undefined) {
    if (v === undefined || v === '') return today(store);
    return isDate(v) ? v : undefined;
  }

  app.get('/api/dashboard/today', async (req, reply) => {
    const store = getStore();
    const q = req.query as Q;
    const date = await dateOrToday(store, q.date);
    if (!date) return badRequest(reply, 'date must be YYYY-MM-DD');
    return buildTodayView(store, date);
  });

  app.get('/api/insights/load', async (req, reply) => {
    const store = getStore();
    const q = req.query as Q;
    const to = await dateOrToday(store, q.to);
    if (!to) return badRequest(reply, 'to must be YYYY-MM-DD');
    const from = q.from ?? addDays(to, -179);
    if (!isDate(from)) return badRequest(reply, 'from must be YYYY-MM-DD');
    return store.getDailyLoads({ from, to });
  });

  app.get('/api/insights/readiness', async (req, reply) => {
    const store = getStore();
    const date = await dateOrToday(store, (req.query as Q).date);
    if (!date) return badRequest(reply, 'date must be YYYY-MM-DD');
    const [series, acts] = await Promise.all([
      store.getDailyLoads({ from: addDays(date, -60), to: date }),
      store.getActivities({ from: addDays(date, -60), to: date }),
    ]);
    return readiness(series, acts, date);
  });

  app.get('/api/insights/weekly', async (req, reply) => {
    const store = getStore();
    const q = req.query as Q;
    const weeks = intParam(q.weeks, 12, 1, 520);
    if (weeks === undefined) return badRequest(reply, 'weeks must be an integer from 1 to 520');
    const end = await dateOrToday(store, q.to);
    if (!end) return badRequest(reply, 'to must be YYYY-MM-DD');
    const acts = await store.getActivities({ from: addDays(end, -7 * weeks - 7), to: end });
    return weeklySummaries(acts, weeks, end);
  });

  app.get('/api/insights/mix', async (req, reply) => {
    const store = getStore();
    const q = req.query as Q;
    const days = intParam(q.days, 28, 1, 3650);
    if (days === undefined) return badRequest(reply, 'days must be an integer from 1 to 3650');
    const to = await today(store);
    const from = addDays(to, -(days - 1));
    return loadMix(await store.getActivities({ from, to }), from, to);
  });

  app.get('/api/insights/zones', async (req, reply) => {
    const store = getStore();
    const q = req.query as Q;
    const kind = (q.kind ?? 'heartrate') as ZoneKind;
    if (!['heartrate', 'power', 'pace'].includes(kind)) return badRequest(reply, 'kind must be heartrate, power or pace');
    const to = await dateOrToday(store, q.to);
    if (!to) return badRequest(reply, 'to must be YYYY-MM-DD');
    const from = q.from ?? addDays(to, -27);
    if (!isDate(from)) return badRequest(reply, 'from must be YYYY-MM-DD');
    const dist = await zoneTimeInRange(store, kind, from, to);
    if (!dist) return reply.code(409).send({ error: 'missing_threshold', message: `Set your ${kind === 'power' ? 'FTP' : 'threshold pace'} in Settings to see ${kind} zones.` });
    return dist;
  });

  app.get('/api/insights/records', async (req, reply) => {
    const top = intParam((req.query as Q).top, 1, 1, 3);
    if (top === undefined) return badRequest(reply, 'top must be 1, 2 or 3');
    return personalRecords(await getStore().getBestEfforts(), top);
  });

  app.get('/api/insights/predictions', async () => {
    const store = getStore();
    return racePredictions(await store.getBestEfforts(), await today(store));
  });

  app.get('/api/insights/vo2max', async (_req, reply) => {
    const store = getStore();
    const est = vo2maxEstimate(await store.getBestEfforts(), await today(store));
    return est ?? reply.code(204).send();
  });

  app.get('/api/insights/efficiency', async (req, reply) => {
    const store = getStore();
    const q = req.query as Q;
    const sport = (q.sport ?? 'run') as SportGroup;
    if (sport !== 'run' && sport !== 'ride') return badRequest(reply, 'sport must be run or ride');
    const weeks = intParam(q.weeks, 12, 1, 520);
    if (weeks === undefined) return badRequest(reply, 'weeks must be an integer from 1 to 520');
    const end = await today(store);
    const acts = await store.getActivities({ from: addDays(end, -7 * weeks - 7), to: end });
    return weeklyEfficiency(acts, sport, weeks, end);
  });

  /** Per-activity breakdown for the activity detail drawer. */
  app.get('/api/insights/activities/:id', async (req, reply) => {
    const store = getStore();
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id)) return badRequest(reply, 'id must be a number');
    const all = await store.getActivities();
    const a = all.find((x) => x.id === id);
    if (!a) return reply.code(404).send({ error: 'not_found' });
    const t = await loadThresholds(store, all);
    const streams = a.hasStreams ? await store.getStreams(id) : undefined;
    const load = activityLoad(a, t, streams);
    const stravaZones = zonesFromStrava(await store.getAthleteZones?.());
    const zones: Partial<Record<ZoneKind, { min: number; max: number | null; seconds: number }[]>> = {};
    if (streams) {
      for (const kind of ['heartrate', 'power', 'pace'] as const) {
        if (kind === 'pace' && a.sportGroup !== 'run') continue;
        if (kind === 'power' && a.sportGroup !== 'ride') continue;
        const bounds = zonesFor(kind, t, stravaZones);
        if (!bounds) continue;
        const secs = zoneSeconds(streams, kind, bounds);
        if (secs.some((s) => s > 0)) zones[kind] = bounds.map((b, i) => ({ ...b, seconds: Math.round(secs[i]!) }));
      }
    }
    return {
      activityId: id,
      trainingLoad: load.load,
      intensityFactor: load.intensityFactor,
      loadMethod: load.method,
      efficiencyFactor: efficiencyFactor(a, streams),
      decouplingPct: aerobicDecoupling(a, streams),
      zones,
    };
  });

  /** Recompute everything, e.g. after thresholds change in Settings. */
  app.post('/api/insights/recompute', async () => recomputeAll(getStore()));

}
