/**
 * Date, format and block helpers for the Race plan page.
 * Dates are YYYY-MM-DD in the athlete's local time; arithmetic is done in UTC
 * on those strings so it is the same in every timezone. Mirrors the pure
 * functions in server/src/plan/logic.ts.
 */
import type { PlannedSession, RaceGoal, SportGroup, TrainingPhase } from '@hometrainer/shared';

const DAY_MS = 86_400_000;

export function toDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}
export const fmtIso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => fmtIso(new Date(toDate(iso).getTime() + n * DAY_MS));
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY_MS);
export const weekStart = (iso: string) => addDays(iso, -((toDate(iso).getUTCDay() + 6) % 7));

export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(undefined, { ...o, timeZone: 'UTC' }).format(toDate(iso));
export const weekday = (iso: string) => fmt(iso, { weekday: 'short' });
export const weekdayLong = (iso: string) => fmt(iso, { weekday: 'long' });
export const monthDay = (iso: string) => fmt(iso, { month: 'short', day: 'numeric' });
export const dayOfMonth = (iso: string) => fmt(iso, { day: 'numeric' });

export function formatDuration(totalS: number, opts: { short?: boolean } = {}): string {
  const h = Math.floor(totalS / 3600);
  const m = Math.floor((totalS % 3600) / 60);
  const s = Math.round(totalS % 60);
  if (opts.short) return h > 0 ? (m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`) : `${m}m`;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}${s ? `:${String(s).padStart(2, '0')}` : ''}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** "1:23:45" / "83:00" / "45" (minutes) -> seconds. */
export function parseDuration(text: string): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const parts = t.split(':').map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return undefined;
  if (parts.length === 1) return Math.round(parts[0]! * 60);
  if (parts.length === 2) return parts[0]! * 60 + parts[1]!; // mm:ss
  if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  return undefined;
}

export type Units = 'metric' | 'imperial';
const M_PER_MI = 1609.344;

const M_PER_YD = 0.9144;
const isSwim = (group?: SportGroup) => group === 'swim';

/** Swims use yards (imperial) or metres (metric); everything else miles or km. */
export function formatDistance(m: number, units: Units, group?: SportGroup): string {
  if (isSwim(group)) return `${Math.round(units === 'imperial' ? m / M_PER_YD : m).toLocaleString()} ${distanceUnit(units, group)}`;
  const v = units === 'imperial' ? m / M_PER_MI : m / 1000;
  return `${v >= 100 ? Math.round(v) : Math.round(v * 10) / 10} ${units === 'imperial' ? 'mi' : 'km'}`;
}
export const distanceUnit = (units: Units, group?: SportGroup) =>
  isSwim(group) ? (units === 'imperial' ? 'yd' : 'm') : units === 'imperial' ? 'mi' : 'km';
export const toDistanceInput = (m: number, units: Units, group?: SportGroup) =>
  isSwim(group) ? (units === 'imperial' ? m / M_PER_YD : m) : units === 'imperial' ? m / M_PER_MI : m / 1000;
export const fromDistanceInput = (v: number, units: Units, group?: SportGroup) =>
  isSwim(group) ? (units === 'imperial' ? v * M_PER_YD : v) : units === 'imperial' ? v * M_PER_MI : v * 1000;

/** Swim CSS is stored per 100 m; imperial athletes see and type it per 100 yd. */
export const swimCssUnit = (units: Units) => (units === 'imperial' ? '/100 yd' : '/100 m');
export function formatSwimCss(secPer100m: number, units: Units): string {
  return formatDuration(Math.round(units === 'imperial' ? secPer100m * M_PER_YD : secPer100m));
}
export function parseSwimCss(text: string, units: Units): number | undefined {
  const sec = parseDuration(text.includes(':') ? text : `${text}:00`);
  if (!sec) return undefined;
  return units === 'imperial' ? Math.round((sec / M_PER_YD) * 10) / 10 : sec;
}

/** Threshold pace from sec/km to "7:06" in the athlete's unit. */
export function formatPace(secPerKm: number, units: Units): string {
  const s = units === 'imperial' ? secPerKm * (M_PER_MI / 1000) : secPerKm;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s % 60)).padStart(2, '0')}`;
}
export const paceUnit = (units: Units) => (units === 'imperial' ? '/mi' : '/km');
export function parsePace(text: string, units: Units): number | undefined {
  const sec = parseDuration(text.includes(':') ? text : `${text}:00`);
  if (!sec) return undefined;
  return units === 'imperial' ? sec / (M_PER_MI / 1000) : sec;
}

export const SPORT_LABEL: Record<SportGroup, string> = {
  run: 'Run', ride: 'Bike', swim: 'Swim', strength: 'Strength', other: 'Other',
};

/** The race the page is built around: next A race, else the next race. */
export function focusRace(races: RaceGoal[], today: string): RaceGoal | undefined {
  const up = races.filter((r) => r.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const rank = { A: 0, B: 1, C: 2 } as const;
  return up.find((r) => r.priority === 'A') ?? [...up].sort((a, b) => rank[a.priority] - rank[b.priority])[0];
}

export interface BlockInfo {
  weekNumber: number;
  totalWeeks: number;
  startDate: string;
  endDate: string;
  currentPhase?: TrainingPhase;
}

/** "Week 7 of 27": block runs from the Monday of the first phase to race day. */
export function blockInfo(phases: TrainingPhase[], race: RaceGoal | undefined, today: string): BlockInfo | undefined {
  if (phases.length === 0 && !race) return undefined;
  const starts = phases.map((p) => p.startDate).sort();
  const ends = [...phases.map((p) => p.endDate), ...(race ? [race.date] : [])].sort();
  const startDate = weekStart(starts[0] ?? today);
  const endDate = ends[ends.length - 1]!;
  const totalWeeks = Math.max(1, Math.floor(daysBetween(startDate, endDate) / 7) + 1);
  const weekNumber = Math.min(Math.max(Math.floor(daysBetween(startDate, today) / 7) + 1, 0), totalWeeks);
  const currentPhase = phases.find((p) => p.startDate <= today && today <= p.endDate);
  return { weekNumber, totalWeeks, startDate, endDate, currentPhase };
}

/** Headline as C1's PageHeader markup: "**Sub-5:00** at Gulf Coast." */
export function raceHeadline(race: RaceGoal | undefined): string {
  if (!race) return '**No race yet.** Add one to build your block.';
  const where =
    race.name.replace(/\s+(70\.3|140\.6|ironman|marathon|half marathon|half|10k|5k)$/i, '').trim() || race.name;
  if (race.targetTimeS) return `**Sub-${formatDuration(race.targetTimeS)}** at ${where}.`;
  return `**${race.name}.** Every week counts.`;
}

/**
 * A starting block of phases ending on race day. Proportions follow a common
 * base / build / peak / taper split; the user edits them afterwards.
 */
export function generateBlock(race: Pick<RaceGoal, 'id' | 'date'>, weeks: number): Omit<TrainingPhase, 'id'>[] {
  const w = Math.max(4, Math.round(weeks));
  const taper = w >= 16 ? 2 : 1;
  const peak = Math.max(1, Math.round(w * 0.15));
  const build = Math.max(1, Math.round(w * 0.35));
  const base = Math.max(1, w - taper - peak - build);
  const raceMonday = weekStart(race.date);
  let start = addDays(raceMonday, -7 * (w - 1));
  const out: Omit<TrainingPhase, 'id'>[] = [];
  const push = (name: string, n: number, focus: string) => {
    const end = addDays(start, n * 7 - 1);
    out.push({ raceGoalId: race.id, name, startDate: start, endDate: end, focus });
    start = addDays(end, 1);
  };
  push('Base', base, 'Aerobic volume, technique, strength');
  push('Build', build, 'Threshold and race-specific work');
  push('Peak', peak, 'Race simulations, sharpen');
  push('Taper', taper, 'Cut volume, keep intensity');
  out[out.length - 1]!.endDate = race.date;
  return out;
}

export type SessionStatus = 'done' | 'missed' | 'today' | 'planned';
export function sessionStatus(s: PlannedSession, today: string): SessionStatus {
  if (s.completedActivityId != null) return 'done';
  if (s.date < today) return 'missed';
  if (s.date === today) return 'today';
  return 'planned';
}

export const PHASE_TONES: Record<string, string> = {
  base: 'var(--sport-ride, #60a5fa)',
  build: 'var(--sport-run, #f97316)',
  peak: 'var(--accent, #6366f1)',
  taper: 'var(--sport-swim, #22d3ee)',
  recovery: 'var(--sport-strength, #a3e635)',
};
export const phaseColor = (name: string) =>
  PHASE_TONES[name.trim().toLowerCase().split(/\s+/)[0] ?? ''] ?? 'var(--chart-muted, #94a3b8)';
