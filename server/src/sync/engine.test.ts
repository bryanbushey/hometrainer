import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import {
  countActivities, getActivityStreams, getAthleteZones, getSyncState, getTokens, listBestEfforts, saveTokens,
} from '../db/repo.js';
import { FakeStrava, testConfig, type FakeOptions } from '../test/fakeStrava.js';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

/** A connected app whose clock the test controls. */
async function connected(opts: FakeOptions, startIso = '2026-12-18T10:01:00Z') {
  let clock = Date.parse(startIso);
  const now = () => clock;
  const fake = new FakeStrava(now, opts);
  const built = await buildApp({ config: testConfig(), fetch: fake.fetch, now });
  app = built.app;
  saveTokens(built.ctx.db, {
    athleteId: 12345678, accessToken: fake.accessToken, refreshToken: fake.refreshToken,
    expiresAt: fake.tokenExpiresAt, scope: 'read,activity:read_all,profile:read_all',
  });
  const changed: string[] = [];
  built.ctx.sync.onActivitiesChanged((d) => {
    changed.push(d);
  });
  return { fake, ...built, changed, advance: (ms: number) => (clock += ms), setClock: (iso: string) => (clock = Date.parse(iso)) };
}

describe('sync engine', () => {
  it('backfills summaries, then details and streams, and notifies the metrics hook', async () => {
    const { ctx, fake, changed } = await connected({ activityCount: 12 });
    await ctx.sync.run();

    const status = ctx.sync.status();
    expect(status.state).toBe('idle');
    expect(status.backfill).toEqual({ activitiesTotal: 12, activitiesSynced: 12, streamsPending: 0 });
    expect(countActivities(ctx.db)).toBe(12);
    expect(getAthleteZones(ctx.db)?.heart_rate?.zones).toHaveLength(5);

    // Manual strength sessions have no streams and are never requested.
    const streamRequests = fake.requests.filter((r) => r.includes('/streams'));
    expect(streamRequests).toHaveLength(8);
    // Details (best efforts) are fetched for runs only: ids 0, 3, 6, 9.
    const detailRequests = fake.requests.filter((r) => /\/activities\/\d+\?/.test(r));
    expect(detailRequests).toHaveLength(4);
    expect(listBestEfforts(ctx.db).filter((e) => e.name === '5k')).toHaveLength(4);
    expect(getActivityStreams(ctx.db, 16000000000)?.heartrate).toHaveLength(10);

    // Streams are fetched newest first.
    expect(streamRequests[0]).toContain('/activities/16000000000/streams');
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.some((d) => d === '2026-12-06')).toBe(true); // oldest activity day
  });

  it('pages through a long history with `before` and resumes after the 15-minute rate limit', async () => {
    // 450 activities = 3 summary pages (+1 empty), then 300 stream + 150 detail requests.
    const { ctx, fake, setClock } = await connected({ activityCount: 450 });
    await ctx.sync.run();

    let status = ctx.sync.status();
    expect(status.state).toBe('rate_limited');
    // Background work stops 5 short of the limit, leaving room for pages the user opens.
    expect(fake.shortUsed).toBe(95);
    expect(status.rateLimit?.resumesAt).toBe('2026-12-18T10:15:00.000Z');
    expect(getSyncState<boolean>(ctx.db, 'backfill_complete')).toBe(true);
    expect(status.backfill.activitiesSynced).toBe(450);
    const summaryRequests = fake.requests.filter((r) => r.startsWith('GET /api/v3/athlete/activities'));
    expect(summaryRequests).toHaveLength(4);
    expect(summaryRequests[1]).toMatch(/before=\d+/);

    // Next window: Strava's counter resets and the sync carries on where it stopped.
    setClock('2026-12-18T10:15:06Z');
    fake.shortUsed = 0;
    const pendingBefore = status.backfill.streamsPending;
    await ctx.sync.run();
    status = ctx.sync.status();
    expect(status.backfill.streamsPending).toBeLessThan(pendingBefore);
    // No summary page was fetched again except the incremental "after" check.
    const again = fake.requests.filter((r) => r.startsWith('GET /api/v3/athlete/activities')).slice(4);
    expect(again).toHaveLength(1);
    expect(again[0]).toMatch(/after=\d+/);
  });

  it('pauses until midnight UTC when the daily limit is used up', async () => {
    const { ctx } = await connected({ activityCount: 30, dailyUsed: 980 }, '2026-12-18T22:40:00Z');
    await ctx.sync.run();
    const status = ctx.sync.status();
    expect(status.state).toBe('rate_limited');
    expect(status.rateLimit?.resumesAt).toBe('2026-12-19T00:00:00.000Z');
  });

  it('treats a 429 from Strava as a pause, not an error', async () => {
    const { ctx, fake } = await connected({ activityCount: 30 });
    // Our view says plenty is left, but Strava (e.g. another app using the same key) says no.
    fake.shortUsed = fake.shortLimit;
    await ctx.sync.run();
    const status = ctx.sync.status();
    expect(status.state).toBe('rate_limited');
    expect(status.rateLimit?.resumesAt).toBe('2026-12-18T10:15:00.000Z');
  });

  it('picks up new activities on the next poll', async () => {
    const { ctx, fake, changed } = await connected({ activityCount: 5 });
    await ctx.sync.run();
    changed.length = 0;
    const added = fake.addActivity({ name: 'Morning run' });
    await ctx.sync.run();
    expect(countActivities(ctx.db)).toBe(6);
    expect(changed[0]).toBe(added.start_date_local.slice(0, 10));
  });

  it('refreshes an expired access token before calling Strava', async () => {
    const { ctx, fake, advance } = await connected({ activityCount: 2 });
    advance(7 * 3600 * 1000);
    await ctx.sync.run();
    expect(fake.refreshCount).toBe(1);
    expect(getTokens(ctx.db)?.accessToken).toBe('access-1');
    expect(ctx.sync.status().state).toBe('idle');
  });

  it('asks the user to sign in again when the refresh token is revoked', async () => {
    const { ctx, fake, advance } = await connected({ activityCount: 2 });
    fake.refreshToken = 'something-else';
    advance(7 * 3600 * 1000);
    await ctx.sync.run();
    expect(ctx.sync.status().state).toBe('needs_auth');
  });
});
