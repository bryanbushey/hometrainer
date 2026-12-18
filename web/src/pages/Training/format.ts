/**
 * Unit formatting shared by the Training and Fitness pages (workstream C2).
 * The contract stores metres, seconds and m/s; these helpers convert to the
 * athlete's preferred units for display only.
 */
import type { SportGroup } from '@hometrainer/shared';

export type Units = 'metric' | 'imperial';

const M_PER_MI = 1609.344;
const M_PER_FT = 0.3048;

export function distance(m: number, units: Units, digits = 1): string {
  return units === 'imperial' ? (m / M_PER_MI).toFixed(digits) : (m / 1000).toFixed(digits);
}
export const distanceUnit = (units: Units) => (units === 'imperial' ? 'mi' : 'km');

export function elevation(m: number, units: Units): string {
  return Math.round(units === 'imperial' ? m / M_PER_FT : m).toLocaleString();
}
export const elevationUnit = (units: Units) => (units === 'imperial' ? 'ft' : 'm');

/** 3725 -> "1:02:05", 725 -> "12:05". */
export function clock(totalS: number): string {
  const s = Math.max(0, Math.round(totalS));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

/** 3725 -> "1h 02m", 1500 -> "25m". */
export function duration(totalS: number): string {
  const m = Math.round(totalS / 60);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}

export const hours = (totalS: number, digits = 1) => (totalS / 3600).toFixed(digits);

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

/** Parses "2026-12-15" or "2026-12-15T07:12:00Z" as a local calendar date, so dates never shift a day on Windows/any TZ. */
export function localDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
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

export const signed = (n: number, digits = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(iso: string, n: number): string {
  const d = localDate(iso);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}
