import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { DatabaseSync } from 'node:sqlite';
import planPlugin, { createPlanHelpers, getNextRace, getNextSession } from './index.js';
import { blockInfo, focusRace, matchSessions, raceHeadline, sportGroupOf, weekStart, type ActivityLite } from './logic.js';
import { migratePlan } from './schema.js';
import type { PlannedSession, RaceGoal, TrainingPhase } from '@hometrainer/shared';

const session = (over: Partial<PlannedSession>): PlannedSession => ({
  id: 1, date: '2026-12-15', sportGroup: 'run', title: 'Easy run', ...over,
});

describe('logic', () => {
  it('finds Monday for any day, across a year boundary', () => {
    expect(weekStart('2026-12-18')).toBe('2026-12-14'); // Friday
    expect(weekStart('2026-12-14')).toBe('2026-12-14'); // Monday
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // Sunday
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });

  it('maps Strava sport types to groups', () => {
    expect(sportGroupOf('VirtualRide')).toBe('ride');
    expect(sportGroupOf('TrailRun')).toBe('run');
    expect(sportGroupOf('Swim')).toBe('swim');
    expect(sportGroupOf('WeightTraining')).toBe('strength');
    expect(sportGroupOf('Kitesurf')).toBe('other');
  });

  it('matches by day and sport, closest duration first, one activity per session', () => {
    const acts: ActivityLite[] = [
      { id: 10, date: '2026-12-15', sportGroup: 'ride', movingTimeS: 3600 },
      { id: 11, date: '2026-12-15', sportGroup: 'ride', movingTimeS: 1800 },
      { id: 12, date: '2026-12-16', sportGroup: 'run', movingTimeS: 2400 },
    ];
    const out = matchSessions(
      [
        session({ id: 1, sportGroup: 'ride', plannedDurationS: 1800 }),
        session({ id: 2, sportGroup: 'ride', plannedDurationS: 4000 }),
        session({ id: 3, sportGroup: 'run' }),
        session({ id: 4, date: '2026-12-16', sportGroup: 'run', completedActivityId: 99 }),
      ],
      acts,
    );
    expect(out.map((s) => [s.completedActivityId, s.matchedBy])).toEqual([
      [11, 'auto'],
      [10, 'auto'],
      [undefined, undefined],
      [99, 'manual'],
    ]);
  });

  it('works out the block week like the reel ("Week 7 of 27")', () => {
    const race: RaceGoal = { id: 1, name: 'Gulf Coast 70.3', date: '2027-05-09', sport: 'triathlon', priority: 'A', targetTimeS: 5 * 3600 };
    const phases: TrainingPhase[] = [
      { id: 1, raceGoalId: 1, name: 'Base', startDate: '2026-11-02', endDate: '2026-12-27' },
      { id: 2, raceGoalId: 1, name: 'Build', startDate: '2026-12-28', endDate: '2027-03-21' },
    ];
    const b = blockInfo(phases, race, '2026-12-15')!;
    expect(b).toMatchObject({ weekNumber: 7, totalWeeks: 27, currentPhaseId: 1 });
    expect(raceHeadline(race)).toEqual(['Sub-5:00', 'at Gulf Coast.']);
  });

  it('prefers the next A race for the headline', () => {
    const races: RaceGoal[] = [
      { id: 1, name: 'Tune-up 10k', date: '2027-01-10', sport: 'run', priority: 'C' },
      { id: 2, name: 'Gulf Coast 70.3', date: '2027-05-09', sport: 'triathlon', priority: 'A' },
      { id: 3, name: 'Old race', date: '2026-01-01', sport: 'run', priority: 'A' },
    ];
    expect(focusRace(races, '2026-12-15')?.id).toBe(2);
  });
});

describe('routes', () => {
  async function setup() {
    const db = new DatabaseSync(':memory:');
    db.exec(`CREATE TABLE activities (id INTEGER PRIMARY KEY, name TEXT, sport_type TEXT, sport_group TEXT,
      start_date_local TEXT, moving_time_s INTEGER, distance_m REAL)`);
    db.prepare(`INSERT INTO activities VALUES (501, 'Morning Run', 'Run', 'run', '2026-12-15T06:30:00Z', 2700, 8000)`).run();
    const app = Fastify();
    await app.register(planPlugin, { db });
    return { app, db };
  }

  it('creates, lists, edits and deletes races, phases and sessions', async () => {
    const { app, db } = await setup();
    const race = await app.inject({ method: 'POST', url: '/api/plan/races', payload: { name: 'Gulf Coast 70.3', date: '2027-05-09', sport: 'triathlon', priority: 'A', targetTimeS: 18000 } });
    expect(race.statusCode).toBe(201);
    const raceId = race.json().id;

    const phase = await app.inject({ method: 'POST', url: '/api/plan/phases', payload: { raceGoalId: raceId, name: 'Base', startDate: '2026-11-02', endDate: '2026-12-27' } });
    expect(phase.statusCode).toBe(201);

    const s = await app.inject({ method: 'POST', url: '/api/plan/sessions', payload: { date: '2026-12-15', sportGroup: 'run', title: 'Easy 45', plannedDurationS: 2700 } });
    expect(s.statusCode).toBe(201);
    expect(s.json()).toMatchObject({ completedActivityId: 501, matchedBy: 'auto', kind: 'session' });

    const list = await app.inject({ url: '/api/plan/sessions?from=2026-12-14&to=2026-12-20' });
    expect(list.json()).toHaveLength(1);

    const upd = await app.inject({ method: 'PUT', url: `/api/plan/races/${raceId}`, payload: { targetTimeS: 17400 } });
    expect(upd.json().targetTimeS).toBe(17400);

    expect(getNextRace(db, '2026-12-15')).toMatchObject({ id: raceId, daysOut: 145 });
    expect(getNextSession(db, '2026-12-15')).toBeUndefined(); // the only session is done
    expect(createPlanHelpers(db).getNextRace('2026-12-15')?.id).toBe(raceId);

    const del = await app.inject({ method: 'DELETE', url: `/api/plan/races/${raceId}` });
    expect(del.statusCode).toBe(204);
    expect((await app.inject({ url: '/api/plan/phases' })).json()).toHaveLength(0);
  });

  it('rejects bad input with a 400 and a readable message', async () => {
    const { app } = await setup();
    const r = await app.inject({ method: 'POST', url: '/api/plan/sessions', payload: { date: '12/15/2026', sportGroup: 'run', title: 'x' } });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toMatch(/date/);
    const p = await app.inject({ method: 'POST', url: '/api/plan/phases', payload: { raceGoalId: 42, name: 'Base', startDate: '2026-11-02', endDate: '2026-12-27' } });
    expect(p.statusCode).toBe(400);
    expect((await app.inject({ url: '/api/plan/races/abc' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/plan/races/9' })).statusCode).toBe(404);
  });

  it('migrates idempotently', () => {
    const db = new DatabaseSync(':memory:');
    migratePlan(db);
    migratePlan(db);
    expect(db.prepare(`SELECT value FROM plan_meta`).get()).toEqual({ value: '1' });
  });
});
