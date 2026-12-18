/** Pure helpers for the Settings page (unit-tested). */

export const KM_PER_MILE = 1.609344;

/** "4:05" -> 245. Accepts m:ss or plain seconds. Returns undefined for empty or invalid input. */
export function parseMinSec(text: string): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  if (/^\d+$/.test(t)) return Number(t);
  return undefined;
}

export function formatMinSec(totalSeconds: number | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds)) return '';
  const s = Math.round(totalSeconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Threshold pace is stored per km; imperial users type it per mile. */
export function paceToDisplay(secPerKm: number | undefined, units: 'metric' | 'imperial'): string {
  if (secPerKm == null) return '';
  return formatMinSec(units === 'imperial' ? secPerKm * KM_PER_MILE : secPerKm);
}

export function paceFromDisplay(text: string, units: 'metric' | 'imperial'): number | undefined {
  const sec = parseMinSec(text);
  if (sec == null) return undefined;
  return units === 'imperial' ? Math.round((sec / KM_PER_MILE) * 10) / 10 : sec;
}

/** Swim CSS is stored per 100 m; imperial users see and type it per 100 yd. */
const M_PER_YD = 0.9144;
export function cssToDisplay(secPer100m: number | undefined, units: 'metric' | 'imperial'): string {
  if (secPer100m == null) return '';
  return formatMinSec(units === 'imperial' ? secPer100m * M_PER_YD : secPer100m);
}

export function cssFromDisplay(text: string, units: 'metric' | 'imperial'): number | undefined {
  const sec = parseMinSec(text);
  if (sec == null) return undefined;
  return units === 'imperial' ? Math.round((sec / M_PER_YD) * 10) / 10 : sec;
}

export function formatBytes(bytes: number | undefined): string {
  if (bytes == null) return 'not created yet';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

export function formatRelative(iso: string | undefined, now = Date.now()): string {
  if (!iso) return 'never';
  const diff = Math.round((now - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(diff)) return 'unknown';
  if (diff < 0) {
    const ahead = -diff;
    if (ahead < 60) return 'in under a minute';
    if (ahead < 3600) return `in ${Math.round(ahead / 60)} min`;
    return `in ${Math.round(ahead / 3600)} h`;
  }
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  return `${Math.round(diff / 86400)} days ago`;
}

/** Parse a whole-number input; empty means "not set". */
export function parseIntOrUndefined(text: string, min: number, max: number): number | undefined | 'invalid' {
  const t = text.trim();
  if (!t) return undefined;
  if (!/^\d+$/.test(t)) return 'invalid';
  const n = Number(t);
  return n < min || n > max ? 'invalid' : n;
}
