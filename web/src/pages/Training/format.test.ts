import { describe, expect, it } from 'vitest';
import { addDays, clock, distance, duration, pace, timeOfDay } from './format';
import { decodePolyline, encodePolyline } from './polyline';
import { headlineFor } from './index';

describe('format', () => {
  it('formats clocks and durations', () => {
    expect(clock(3725)).toBe('1:02:05');
    expect(clock(725)).toBe('12:05');
    expect(duration(3725)).toBe('1h 02m');
    expect(duration(1500)).toBe('25m');
  });
  it('converts units', () => {
    expect(distance(1609.344, 'imperial')).toBe('1.0');
    expect(distance(5000, 'metric')).toBe('5.0');
    expect(pace(1000 / 300, 'metric')).toBe('5:00');
    expect(pace(1609.344 / 426, 'imperial')).toBe('7:06');
  });
  it('handles dates without timezone drift', () => {
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09'); // US DST change
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(timeOfDay('2026-12-15T18:05:00Z')).toBe('6:05pm');
  });
});

describe('polyline', () => {
  it('round-trips', () => {
    const pts: [number, number][] = [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]];
    expect(encodePolyline(pts)).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual(pts);
  });
});

describe('headline', () => {
  it('pluralises', () => {
    expect(headlineFor(12)).toBe('**12 sessions.** Every one logged.');
    expect(headlineFor(1)).toBe('**1 session.** Logged.');
    expect(headlineFor(0)).toContain('No sessions');
  });
});
