import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Activity } from '@hometrainer/shared';
import { buildApp } from '../app.js';
import { saveTokens, upsertActivities, upsertAthlete } from '../db/repo.js';
import { FakeStrava, fixture, testConfig } from '../test/fakeStrava.js';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function seeded(n = 9, configure?: (dir: string) => void) {
  const now = Date.parse('2026-12-18T10:00:00Z');
  const fake = new FakeStrava(() => now, { activityCount: n });
  const config = testConfig();
  configure?.(config.dataDir);
  if (configure) config.webDist = path.join(config.dataDir, 'web');
  const built = await buildApp({ config, fetch: fake.fetch, now: () => now });
  app = built.app;
  upsertAthlete(built.ctx.db, fixture('athlete.json'));
  upsertActivities(built.ctx.db, fake.activities);
  saveTokens(built.ctx.db, {
    athleteId: 12345678, accessToken: fake.accessToken, refreshToken: fake.refreshToken,
    expiresAt: fake.tokenExpiresAt, scope: 'read,activity:read_all',
  });
  return { ...built, fake, app: built.app };
}

describe('API', () => {
  it('reports health', async () => {
    const { app: a } = await seeded(0);
    const res = await a.inject('/api/health');
    expect(res.json()).toMatchObject({ ok: true });
  });

  it('returns the athlete in the contract shape', async () => {
    const { app: a } = await seeded(0);
    expect((await a.inject('/api/athlete')).json()).toEqual({
      id: 12345678, firstName: 'Test', lastName: 'Athlete',
      profileImageUrl: 'https://dgalywyr863hv.cloudfront.net/pictures/athletes/12345678/large.jpg',
      measurementPreference: 'feet', weightKg: 79.3, ftpWatts: 226,
    });
  });

  it('lists activities newest first with a cursor, and filters by sport and date', async () => {
    const { app: a } = await seeded(9);
    const first = (await a.inject('/api/activities?limit=4')).json() as { items: Activity[]; nextCursor?: string };
    expect(first.items.map((x) => x.id)).toEqual([16000000000, 16000000001, 16000000002, 16000000003]);
    expect(first.nextCursor).toBeTruthy();
    const second = (await a.inject(`/api/activities?limit=4&cursor=${first.nextCursor}`)).json() as { items: Activity[]; nextCursor?: string };
    expect(second.items.map((x) => x.id)).toEqual([16000000004, 16000000005, 16000000006, 16000000007]);
    const third = (await a.inject(`/api/activities?limit=4&cursor=${second.nextCursor}`)).json() as { items: Activity[]; nextCursor?: string };
    expect(third.items).toHaveLength(1);
    expect(third.nextCursor).toBeUndefined();

    const runs = (await a.inject('/api/activities?sport=run')).json() as { items: Activity[] };
    expect(runs.items.every((x) => x.sportGroup === 'run')).toBe(true);
    expect(runs.items).toHaveLength(3);
    const virtual = (await a.inject('/api/activities?sport=VirtualRide,WeightTraining')).json() as { items: Activity[] };
    expect(virtual.items).toHaveLength(6);

    const ranged = (await a.inject('/api/activities?from=2026-12-15&to=2026-12-16')).json() as { items: Activity[] };
    expect(ranged.items.map((x) => x.startDateLocal.slice(0, 10))).toEqual(['2026-12-16', '2026-12-15']);
  });

  it('maps a Strava ride to the shared Activity type', async () => {
    const { app: a } = await seeded(3);
    const ride = (await a.inject('/api/activities/16000000001')).json() as Activity;
    expect(ride).toMatchObject({
      id: 16000000001, sportType: 'VirtualRide', sportGroup: 'ride', trainer: true, commute: false,
      averageWatts: 211.3, weightedAverageWatts: 238, averageHr: 151.2, distanceM: 31876.2, movingTimeS: 3721,
      gearId: 'b1001', hasStreams: false,
    });
    expect((await a.inject('/api/activities/1')).statusCode).toBe(404);
  });

  it('fetches streams on demand when the sync has not reached them, then serves them from the database', async () => {
    const { app: a, fake } = await seeded(3);
    const res = await a.inject('/api/activities/16000000000/streams');
    expect(res.statusCode).toBe(200);
    expect(res.json().heartrate).toHaveLength(10);
    expect(fake.requests.filter((r) => r.includes('/streams'))).toHaveLength(1);
    await a.inject('/api/activities/16000000000/streams');
    expect(fake.requests.filter((r) => r.includes('/streams'))).toHaveLength(1);
    // A manual activity has no streams and Strava is not asked.
    expect((await a.inject('/api/activities/16000000002/streams')).statusCode).toBe(404);
    expect(fake.requests.filter((r) => r.includes('/streams'))).toHaveLength(1);
  });

  it('returns 503 with a resume time when streams are rate limited', async () => {
    const { app: a, fake } = await seeded(3);
    fake.shortUsed = fake.shortLimit;
    const res = await a.inject('/api/activities/16000000000/streams');
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ error: 'rate_limited', resumesAt: '2026-12-18T10:15:00.000Z' });
  });

  it('reads defaults from Strava and saves settings', async () => {
    const { app: a, ctx } = await seeded(0);
    expect((await a.inject('/api/settings')).json()).toEqual({ theme: 'glass', units: 'imperial', ftpWatts: 226 });
    let changed = 0;
    ctx.sync.onActivitiesChanged(() => {
      changed++;
    });
    const put = await a.inject({ method: 'PUT', url: '/api/settings', payload: { lthr: 167, theme: 'night', ftpWatts: 230 } });
    expect(put.json()).toEqual({ theme: 'night', units: 'imperial', ftpWatts: 230, lthr: 167 });
    const cleared = await a.inject({ method: 'PUT', url: '/api/settings', payload: { ftpWatts: null } });
    expect(cleared.json().ftpWatts).toBe(226);
    expect((await a.inject({ method: 'PUT', url: '/api/settings', payload: { lthr: 'high' } })).statusCode).toBe(400);
    expect((await a.inject({ method: 'PUT', url: '/api/settings', payload: { theme: 'neon' } })).statusCode).toBe(400);
    expect(changed).toBe(0); // no activities stored, so nothing to recompute
  });

  it('lists gear from the athlete profile', async () => {
    const { app: a } = await seeded(0);
    const gear = (await a.inject('/api/gear')).json();
    expect(gear).toContainEqual({ id: 'b1001', name: 'TT bike', kind: 'bike', distanceM: 4123456, retired: false });
    expect(gear).toHaveLength(3);
  });

  it('serves the built web app with client-side routes, but not for unknown API paths', async () => {
    const { app: a } = await seeded(0, (dir) => {
      fs.mkdirSync(path.join(dir, 'web'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'web', 'index.html'), '<!doctype html><div id="root"></div>');
    });
    expect((await a.inject('/training')).body).toContain('id="root"');
    expect((await a.inject('/api/nope')).statusCode).toBe(404);
    expect((await a.inject('/api/nope')).json()).toEqual({ error: 'not_found' });
  });
});

