import { describe, expect, it } from 'vitest';
import { decodePolyline, projectRoute } from './polyline';
import { clock, distance, pace, signed } from './format';
import { emphasise } from '../pages/Today/helpers';

describe('polyline', () => {
  it('decodes the Google reference example', () => {
    const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(pts).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ]);
  });
  it('projects into the box', () => {
    const { path, start } = projectRoute(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), 100, 50);
    expect(path.startsWith('M')).toBe(true);
    expect(start![0]).toBeGreaterThanOrEqual(0);
    expect(start![1]).toBeLessThanOrEqual(50);
  });
});

describe('format', () => {
  it('formats clocks, distances and pace', () => {
    expect(clock(3725)).toBe('1:02:05');
    expect(clock(725)).toBe('12:05');
    expect(distance(1609.344, 'imperial').value).toBe('1.0');
    expect(pace(1000 / 300, 'metric')).toBe('5:00 /km');
    expect(signed(-6.8)).toBe('−7');
  });
});

describe('headline', () => {
  it('bolds the subject', () => {
    expect(emphasise('Recovery is on track.')).toBe('**Recovery is** on track.');
    expect(emphasise('Rest day.')).toBe('**Rest day.**');
  });
});
