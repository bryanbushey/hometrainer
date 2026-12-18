import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { getAthlete, getTokens, listGear } from '../db/repo.js';
import { FakeStrava, testConfig } from '../test/fakeStrava.js';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function setup(withCredentials = true) {
  const fake = new FakeStrava(Date.now);
  const built = await buildApp({ config: testConfig(withCredentials), fetch: fake.fetch });
  app = built.app;
  return { fake, ...built };
}

async function loginState(a: FastifyInstance, host = 'localhost:4100') {
  const res = await a.inject({ method: 'GET', url: '/auth/strava/login', headers: { host } });
  expect(res.statusCode).toBe(302);
  const loc = new URL(res.headers.location as string);
  return { loc, state: loc.searchParams.get('state')! };
}

describe('Strava OAuth', () => {
  it('sends the user to Strava with their own client id, scopes and a localhost callback', async () => {
    const { app: a } = await setup();
    const { loc, state } = await loginState(a);
    expect(loc.origin + loc.pathname).toBe('https://www.strava.com/oauth/authorize');
    expect(loc.searchParams.get('client_id')).toBe('98765');
    expect(loc.searchParams.get('scope')).toBe('read,activity:read_all,profile:read_all');
    expect(loc.searchParams.get('redirect_uri')).toBe('http://localhost:4100/auth/strava/callback');
    expect(loc.searchParams.get('response_type')).toBe('code');
    expect(state).toMatch(/^[0-9a-f]{32}$/);
  });

  it('asks for credentials first when none are saved', async () => {
    const { app: a } = await setup(false);
    const res = await a.inject({ method: 'GET', url: '/auth/strava/login' });
    expect(res.headers.location).toBe('/setup?error=no_credentials');
  });

  it('exchanges the code, stores tokens, athlete and gear, then redirects home', async () => {
    const { app: a, ctx } = await setup();
    const { state } = await loginState(a);
    const res = await a.inject({
      method: 'GET',
      url: `/auth/strava/callback?state=${state}&code=abc&scope=read,activity:read_all,profile:read_all`,
    });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/');
    expect(getTokens(ctx.db)).toMatchObject({ athleteId: 12345678, accessToken: 'access-abc', scope: 'read,activity:read_all,profile:read_all' });
    expect(getAthlete(ctx.db)?.firstName).toBe('Test');
    await ctx.sync.idle();
    // The first sync pulled the full profile (gear comes with it).
    expect(listGear(ctx.db).map((g) => g.id).sort()).toEqual(['b1001', 'g2001', 'g2002']);
    const status = await a.inject({ method: 'GET', url: '/api/sync/status' });
    expect(status.json()).toMatchObject({ connected: true, state: 'idle', athleteId: 12345678 });
  });

  it('rejects an unknown or reused state', async () => {
    const { app: a } = await setup();
    const { state } = await loginState(a);
    const bad = await a.inject({ method: 'GET', url: '/auth/strava/callback?state=nope&code=abc&scope=read,activity:read_all' });
    expect(bad.headers.location).toBe('/setup?error=bad_state');
    await a.inject({ method: 'GET', url: `/auth/strava/callback?state=${state}&code=abc&scope=read,activity:read_all` });
    const reused = await a.inject({ method: 'GET', url: `/auth/strava/callback?state=${state}&code=abc&scope=read,activity:read_all` });
    expect(reused.headers.location).toBe('/setup?error=bad_state');
  });

  it('explains a denied consent, a missing activity scope and wrong app credentials', async () => {
    const { app: a, fake } = await setup();
    let { state } = await loginState(a);
    let res = await a.inject({ method: 'GET', url: `/auth/strava/callback?state=${state}&error=access_denied` });
    expect(res.headers.location).toBe('/setup?error=access_denied');

    ({ state } = await loginState(a));
    res = await a.inject({ method: 'GET', url: `/auth/strava/callback?state=${state}&code=abc&scope=read` });
    expect(res.headers.location).toBe('/setup?error=missing_scope');

    fake.tokenError = {
      status: 401,
      body: { message: 'Bad Request', errors: [{ resource: 'Application', field: 'client_secret', code: 'invalid' }] },
    };
    ({ state } = await loginState(a));
    res = await a.inject({ method: 'GET', url: `/auth/strava/callback?state=${state}&code=abc&scope=read,activity:read_all` });
    expect(res.headers.location).toBe('/setup?error=invalid_client');
  });

  it('disconnects: revokes at Strava, forgets tokens and can delete data', async () => {
    const { app: a, ctx, fake } = await setup();
    const { state } = await loginState(a);
    await a.inject({ method: 'GET', url: `/auth/strava/callback?state=${state}&code=abc&scope=read,activity:read_all` });
    await ctx.sync.idle();
    const res = await a.inject({ method: 'POST', url: '/auth/logout', payload: { deleteData: true } });
    expect(res.json()).toEqual({ ok: true });
    expect(fake.deauthorized).toBe(true);
    expect(getTokens(ctx.db)).toBeUndefined();
    expect(getAthlete(ctx.db)).toBeUndefined();
    const status = await a.inject({ method: 'GET', url: '/api/sync/status' });
    expect(status.json()).toMatchObject({ connected: false, state: 'needs_auth' });
  });
});
