import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../src/memoryStore.ts';
import { buildTodayView, recomputeFrom, zoneTimeInRange } from '../src/service.ts';
import { act, constant, seconds } from './helpers.ts';

const NOW = new Date('2026-12-18T15:00:00Z'); // 09:00 in Chicago

function store() {
  return new MemoryStore({
    settings: { maxHr: 190, restingHr: 50, lthr: 170, ftpWatts: 250, theme: 'glass', units: 'imperial' },
    activities: [
      act({ id: 1, date: '2026-12-10', sportType: 'Run', averageHr: 170, summaryPolyline: 'old' }),
      act({ id: 2, date: '2026-12-15', sportType: 'Ride', weightedAverageWatts: 250 }),
      act({ id: 3, date: '2026-12-17', sportType: 'Ride', hasStreams: true, summaryPolyline: 'abc' }),
    ],
    streams: { 3: { time: seconds(3600), watts: constant(200, 3600), heartrate: constant(150, 3600) } },
    races: [{ id: 1, name: 'Gulf Coast 70.3', date: '2027-04-24', sport: 'triathlon', priority: 'A' }],
    sessions: [{ id: 7, date: '2026-12-19', sportGroup: 'ride', title: 'Zwift VO2 6x3' }],
  });
}

describe('recomputeFrom', () => {
  it('writes activity loads and a daily series through today', async () => {
    const s = store();
    const r = await recomputeFrom(s, '2026-12-01', NOW);
    expect(r.activities).toBe(3);
    expect(s.activities.map((a) => a.trainingLoad)).toEqual([100, 100, 64]);
    expect(s.loadMethods.get(3)).toBe('power');
    expect(s.dailyLoads[0]!.date).toBe('2026-12-10');
    expect(s.dailyLoads.at(-1)!.date).toBe('2026-12-18');
  });

  it('incremental recompute matches a full one', async () => {
    const full = store();
    await recomputeFrom(full, '2026-12-01', NOW);
    const inc = store();
    await recomputeFrom(inc, '2026-12-01', NOW);
    inc.activities.push(act({ id: 4, date: '2026-12-18', sportType: 'Run', averageHr: 170 }));
    await recomputeFrom(inc, '2026-12-18', NOW);
    full.activities.push(act({ id: 4, date: '2026-12-18', sportType: 'Run', averageHr: 170 }));
    await recomputeFrom(full, '2026-12-01', NOW);
    expect(inc.dailyLoads).toEqual(full.dailyLoads);
  });
});

describe('buildTodayView', () => {
  it('assembles the Today page', async () => {
    const s = store();
    await recomputeFrom(s, '2026-12-01', NOW);
    const v = await buildTodayView(s, undefined, NOW);
    expect(v.date).toBe('2026-12-18');
    expect(v.latestActivity?.id).toBe(3);
    expect(v.latestActivityPolyline).toBe('abc');
    expect(v.weekVolume.weekStart).toBe('2026-12-14');
    expect(v.weekVolume.total.count).toBe(2);
    expect(v.last7Days).toHaveLength(7);
    expect(v.nextSession?.title).toBe('Zwift VO2 6x3');
    expect(v.nextRace).toMatchObject({ name: 'Gulf Coast 70.3', daysOut: 127 });
    expect(v.streakDays).toBe(1);
    expect(v.readiness.score).toBeGreaterThan(0);
    expect(v.form.date).toBe('2026-12-18');
  });
});

describe('zoneTimeInRange', () => {
  it('uses default zones when Strava has none', async () => {
    const z = await zoneTimeInRange(store(), 'power', '2026-12-01', '2026-12-31');
    expect(z!.zones).toHaveLength(7);
    expect(z!.zones[2]!.seconds).toBe(3600); // 200 W = 80% FTP = Z3
  });
});
