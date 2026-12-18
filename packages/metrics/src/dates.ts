/**
 * Calendar helpers. All metric days are the athlete's local calendar days,
 * taken from Strava's `start_date_local` (which Strava writes as a local
 * wall-clock time with a misleading "Z" suffix). We never convert through the
 * machine's time zone, so results are the same on any computer.
 */

const DAY_MS = 86_400_000;

/** "2026-12-15T06:30:00Z" -> "2026-12-15". Accepts a bare date too. */
export function localDate(isoLocal: string): string {
  return isoLocal.slice(0, 10);
}

function toUtcMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

/** Monday of the ISO week containing date. */
export function mondayOf(date: string): string {
  const dow = new Date(toUtcMs(date)).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

/** Inclusive list of dates from a to b. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Today's date in a given IANA time zone (defaults to the machine's zone). */
export function todayIn(timeZone?: string, now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/** Strava timezone strings look like "(GMT-06:00) America/Chicago". */
export function ianaFromStrava(tz: string | undefined): string | undefined {
  if (!tz) return undefined;
  const m = tz.match(/\)\s*(.+)$/);
  return (m ? m[1] : tz).trim() || undefined;
}

export function isDate(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}
