import { describe, expect, it, beforeAll } from 'vitest';
import Fastify from 'fastify';
import { MemoryStore, recomputeFrom } from '@hometrainer/metrics';
import type { Activity } from '@hometrainer/shared';
import { registerInsightsRoutes } from './routes.ts';

const base = { timezone: '(GMT+00:00) UTC', trainer: false, commute: false, elevationGainM: 0, hasStreams: false } as const;
const today = new Date().toISOString().slice(0, 10);
const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const acts: Activity[] = [0, 1, 3, 6, 9].map((n, i) => ({
  ...base, id: i + 1, name: `Run ${i}`, sportType: 'Run', sportGroup: 'run',
  startDate: `${day(n)}T07:00:00Z`, startDateLocal: `${day(n)}T07:00:00Z`,
  distanceM: 10000, movingTimeS: 3000, elapsedTimeS: 3100, averageHr: 150,
}));

const store = new MemoryStore({
  activities: acts,
  settings: { maxHr: 190, restingHr: 50, lthr: 170 },
  bestEfforts: [{ name: '5k', distanceM: 5000, elapsedTimeS: 1200, activityId: 1, startDate: `${today}T07:00:00Z` }],
});
const app = Fastify();
registerInsightsRoutes(app, () => store);

beforeAll(async () => {
  await recomputeFrom(store, '2000-01-01');
});

const get = async (url: string) => {
  const r = await app.inject({ method: 'GET', url });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : undefined };
};

describe('insights routes', () => {
  it('GET /api/dashboard/today', async () => {
    const { status, body } = await get('/api/dashboard/today');
    expect(status).toBe(200);
    expect(body.date).toBe(today);
    expect(body.streakDays).toBe(2);
    expect(body.readiness.headline).toMatch(/\.$/);
  });
  it('GET /api/insights/load', async () => {
    const { body } = await get(`/api/insights/load?from=${day(9)}&to=${today}`);
    expect(body).toHaveLength(10);
    expect(body[0].load).toBeGreaterThan(0);
  });
  it('rejects bad dates', async () => {
    expect((await get('/api/insights/load?from=yesterday')).status).toBe(400);
    expect((await get('/api/insights/weekly?weeks=0')).status).toBe(400);
  });
  it('GET weekly, mix, readiness, zones, records, predictions, vo2max, efficiency', async () => {
    expect((await get('/api/insights/weekly?weeks=4')).body).toHaveLength(4);
    expect((await get('/api/insights/mix?days=28')).body[0]).toMatchObject({ sportGroup: 'run', pct: 100 });
    expect((await get('/api/insights/readiness')).body.score).toBeGreaterThan(0);
    expect((await get('/api/insights/zones?kind=heartrate')).body.zones).toHaveLength(5);
    expect((await get('/api/insights/zones?kind=power')).status).toBe(409);
    expect((await get('/api/insights/records')).body[0].prRank).toBe(1);
    expect((await get('/api/insights/predictions')).body).toHaveLength(4);
    expect((await get('/api/insights/vo2max')).body.vo2max).toBeCloseTo(49.8, 1);
    expect((await get('/api/insights/efficiency?sport=run&weeks=4')).body.length).toBeGreaterThan(0);
  });
  it('GET /api/insights/activities/:id', async () => {
    const { body } = await get('/api/insights/activities/1');
    expect(body.loadMethod).toBe('hr');
    expect((await get('/api/insights/activities/999')).status).toBe(404);
  });
});
