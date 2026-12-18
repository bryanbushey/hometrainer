import { describe, expect, it } from 'vitest';
import { defaultHrZones, defaultPowerZones, zoneDistribution, zoneSeconds, zonesFromStrava } from '../src/zones.ts';
import { resolveThresholds } from '../src/thresholds.ts';
import { constant, seconds } from './helpers.ts';

const t = resolveThresholds({ lthr: 170, maxHr: 190, restingHr: 50, ftpWatts: 200 });

describe('zones', () => {
  it('builds default HR zones from LTHR', () => {
    expect(defaultHrZones(t)).toEqual([
      { min: 0, max: 145 }, { min: 145, max: 153 }, { min: 153, max: 162 }, { min: 162, max: 170 }, { min: 170, max: null },
    ]);
  });
  it('builds Coggan power zones from FTP', () => {
    expect(defaultPowerZones(t)!.map((z) => z.max)).toEqual([110, 150, 180, 210, 240, 300, null]);
  });
  it('parses Strava zones with an open top zone', () => {
    const z = zonesFromStrava({ heart_rate: { zones: [{ min: 0, max: 120 }, { min: 120, max: -1 }] } });
    expect(z.heartrate).toEqual([{ min: 0, max: 120 }, { min: 120, max: null }]);
    expect(z.power).toBeUndefined();
  });
  it('counts seconds per zone, skipping zeros', () => {
    const hr = [...constant(140, 600), ...constant(165, 300), ...constant(0, 100)];
    const s = zoneSeconds({ time: seconds(1000), heartrate: hr }, 'heartrate', defaultHrZones(t));
    expect(s).toEqual([600, 0, 0, 300, 0]);
  });
  it('sums across activities', () => {
    const one = { time: seconds(100), watts: constant(250, 100) };
    const d = zoneDistribution([one, one, undefined], 'power', defaultPowerZones(t)!);
    expect(d.kind).toBe('power');
    expect(d.zones[5]!.seconds).toBe(200);
  });
});
