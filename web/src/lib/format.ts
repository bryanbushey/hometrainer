/** Unit-aware formatting. All inputs are SI (metres, seconds, m/s), as in the shared contract. */
import type { SportGroup } from '@hometrainer/shared';

export type Units = 'metric' | 'imperial';

const M_PER_MI = 1609.344;
const M_PER_FT = 0.3048;

export function distance(m: number, units: Units, digits = 1) {
  const v = units === 'imperial' ? m / M_PER_MI : m / 1000;
  return { value: v.toFixed(digits), unit: units === 'imperial' ? 'mi' : 'km' };
}
export const distanceText = (m: number, units: Units, digits = 1) => {
  const d = distance(m, units, digits);
  return `${d.value} ${d.unit}`;
};

/** Distance in the unit a sport uses: swims in yd (imperial) or m (metric), the rest in mi or km. */
export function sportDistanceText(group: SportGroup, m: number, units: Units, digits = 1) {
  if (group === 'swim') return `${Math.round(units === 'imperial' ? m / 0.9144 : m).toLocaleString()} ${units === 'imperial' ? 'yd' : 'm'}`;
  return distanceText(m, units, digits);
}

export function elevation(m: number, units: Units) {
  return units === 'imperial' ? `${Math.round(m / M_PER_FT).toLocaleString()} ft` : `${Math.round(m).toLocaleString()} m`;
}

/** 3725 -> "1:02:05", 725 -> "12:05" */
export function clock(totalS: number) {
  const s = Math.round(totalS);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

/** 3725 -> "1h 02m", 725 -> "12m" */
export function duration(totalS: number) {
  const h = Math.floor(totalS / 3600);
  const m = Math.round((totalS % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/** Hours with one decimal: 21600 -> "6.0" */
export const hours = (totalS: number) => (totalS / 3600).toFixed(1);

/** Running pace from m/s, e.g. "7:06 /mi". */
export function pace(mps: number, units: Units) {
  if (!mps) return '–';
  const secPer = (units === 'imperial' ? M_PER_MI : 1000) / mps;
  return `${clock(secPer)} /${units === 'imperial' ? 'mi' : 'km'}`;
}

/** Speed for rides, e.g. "18.4 mph". */
export function speed(mps: number, units: Units) {
  return units === 'imperial' ? `${(mps * 2.236936).toFixed(1)} mph` : `${(mps * 3.6).toFixed(1)} km/h`;
}

/** Pace for runs and walks, speed for rides, /100 for swims. */
export function paceOrSpeed(group: SportGroup, mps: number | undefined, units: Units) {
  if (!mps) return undefined;
  if (group === 'ride') return speed(mps, units);
  if (group === 'swim') {
    const per100 = units === 'imperial' ? 91.44 / mps : 100 / mps;
    return `${clock(per100)} /100${units === 'imperial' ? 'yd' : 'm'}`;
  }
  return pace(mps, units);
}

export const signed = (n: number, digits = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;

/** Parses "YYYY-MM-DD" (or a full ISO string) as a local calendar date. */
export function localDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const weekday = (iso: string, style: 'short' | 'long' | 'narrow' = 'short') =>
  localDate(iso).toLocaleDateString(undefined, { weekday: style });

export const monthDay = (iso: string) => localDate(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function isoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number) {
  const d = localDate(iso);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function relativeTime(iso: string, now = new Date()) {
  const diff = (now.getTime() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  return `${Math.round(diff / 86400)} d ago`;
}

export const sportLabel: Record<SportGroup, string> = {
  run: 'Run',
  ride: 'Ride',
  swim: 'Swim',
  strength: 'Strength',
  other: 'Other',
};
