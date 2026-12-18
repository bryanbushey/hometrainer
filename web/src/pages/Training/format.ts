/**
 * Formatting for the Training and Fitness pages (workstream C2). Re-exports
 * the shared helpers from @/lib/format and adds number-and-unit-apart
 * variants the tables and stat grids need.
 */
import type { SportGroup } from '@hometrainer/shared';
import { clock, localDate } from '@/lib/format';
import type { Units } from '@/lib/format';

export { addDays, clock, duration, hours, isoDate, localDate, signed } from '@/lib/format';
export type { Units };


const M_PER_MI = 1609.344;
const M_PER_FT = 0.3048;

export function distance(m: number, units: Units, digits = 1): string {
  return units === 'imperial' ? (m / M_PER_MI).toFixed(digits) : (m / 1000).toFixed(digits);
}
export const distanceUnit = (units: Units) => (units === 'imperial' ? 'mi' : 'km');

/** Swims are measured like pools: yards in imperial, metres in metric. */
export function swimDistance(m: number, units: Units): string {
  return Math.round(units === 'imperial' ? m / 0.9144 : m).toLocaleString();
}
export const swimDistanceUnit = (units: Units) => (units === 'imperial' ? 'yd' : 'm');

/** Distance number and unit for one activity, in the unit that sport uses. */
export function sportDistance(group: SportGroup, m: number, units: Units, digits = 1): { value: string; unit: string } {
  if (group === 'swim') return { value: swimDistance(m, units), unit: swimDistanceUnit(units) };
  return { value: distance(m, units, digits), unit: distanceUnit(units) };
}

export function elevation(m: number, units: Units): string {
  return Math.round(units === 'imperial' ? m / M_PER_FT : m).toLocaleString();
}
export const elevationUnit = (units: Units) => (units === 'imperial' ? 'ft' : 'm');

/** Pace per mile or km, e.g. "7:06". Returns "–" for zero speed. */
export function pace(mps: number | undefined, units: Units): string {
  if (!mps || mps <= 0) return '–';
  const perUnit = units === 'imperial' ? M_PER_MI / mps : 1000 / mps;
  return clock(perUnit);
}
export const paceUnit = (units: Units) => (units === 'imperial' ? '/mi' : '/km');

/** Swim pace per 100 m (or 100 yd in imperial). */
export function swimPace(mps: number | undefined, units: Units): string {
  if (!mps || mps <= 0) return '–';
  return clock((units === 'imperial' ? 91.44 : 100) / mps);
}
export const swimPaceUnit = (units: Units) => (units === 'imperial' ? '/100yd' : '/100m');

export function speed(mps: number | undefined, units: Units): string {
  if (!mps) return '–';
  return (units === 'imperial' ? mps * 2.236936 : mps * 3.6).toFixed(1);
}
export const speedUnit = (units: Units) => (units === 'imperial' ? 'mph' : 'km/h');

/** The natural "how fast" figure for a sport: pace for run/walk, speed for ride, /100 for swim. */
export function effortFor(group: SportGroup, mps: number | undefined, units: Units): { value: string; unit: string } | null {
  if (!mps) return null;
  if (group === 'run' || group === 'other') return { value: pace(mps, units), unit: paceUnit(units) };
  if (group === 'ride') return { value: speed(mps, units), unit: speedUnit(units) };
  if (group === 'swim') return { value: swimPace(mps, units), unit: swimPaceUnit(units) };
  return null;
}

const DAY_FMT = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const SHORT_FMT = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const MONTH_FMT = new Intl.DateTimeFormat(undefined, { month: 'short' });

export const dayLabel = (iso: string) => DAY_FMT.format(localDate(iso));
export const shortDate = (iso: string) => SHORT_FMT.format(localDate(iso));
export const monthLabel = (iso: string) => MONTH_FMT.format(localDate(iso));

/** Local time of day from Strava's startDateLocal (which is wall-clock time labelled Z). */
export function timeOfDay(startDateLocal: string): string {
  const t = startDateLocal.slice(11, 16);
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${suffix}`;
}
