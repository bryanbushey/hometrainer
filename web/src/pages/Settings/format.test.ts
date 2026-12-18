import { describe, expect, it } from 'vitest';
import { formatBytes, formatMinSec, formatRelative, paceFromDisplay, paceToDisplay, parseIntOrUndefined, parseMinSec } from './format';

describe('settings format helpers', () => {
  it('parses and formats min:sec', () => {
    expect(parseMinSec('4:05')).toBe(245);
    expect(parseMinSec('245')).toBe(245);
    expect(parseMinSec('4:75')).toBeUndefined();
    expect(parseMinSec('')).toBeUndefined();
    expect(formatMinSec(245)).toBe('4:05');
    expect(formatMinSec(undefined)).toBe('');
  });
  it('converts threshold pace for imperial users', () => {
    expect(paceToDisplay(265, 'metric')).toBe('4:25');
    expect(paceToDisplay(265, 'imperial')).toBe('7:06');
    expect(paceFromDisplay('7:06', 'imperial')).toBeCloseTo(264.7, 1);
    expect(paceFromDisplay('4:25', 'metric')).toBe(265);
  });
  it('validates integers', () => {
    expect(parseIntOrUndefined('', 1, 10)).toBeUndefined();
    expect(parseIntOrUndefined('5', 1, 10)).toBe(5);
    expect(parseIntOrUndefined('11', 1, 10)).toBe('invalid');
    expect(parseIntOrUndefined('5.5', 1, 10)).toBe('invalid');
  });
  it('formats sizes and times', () => {
    expect(formatBytes(undefined)).toBe('not created yet');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    const now = Date.parse('2026-12-18T12:00:00Z');
    expect(formatRelative('2026-12-18T11:55:00Z', now)).toBe('5 min ago');
    expect(formatRelative('2026-12-18T12:10:00Z', now)).toBe('in 10 min');
    expect(formatRelative(undefined, now)).toBe('never');
  });
});
