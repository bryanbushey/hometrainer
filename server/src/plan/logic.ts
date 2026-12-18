/**
 * Pure race-plan logic (no I/O). Dates are YYYY-MM-DD strings in the athlete's
 * local time; all arithmetic is done in UTC on those strings so it behaves the
 * same on every OS and timezone.
 */
import type { PlannedSession, RaceGoal, SportGroup, TrainingPhase } from '@hometrainer/shared';

const DAY_MS = 86_400_000;

export function toDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

export function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  return fmtDate(new Date(toDate(iso).getTime() + n * DAY_MS));
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toDate(toIso).getTime() - toDate(fromIso).getTime()) / DAY_MS);
}

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  const dow = (toDate(iso).getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  return addDays(iso, -dow);
}

/** Today's date on this machine, in local time. */
export function localToday(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toDate(v).getTime());
}

/** Map a Strava sport_type to our coarse group. Unknown types fall to 'other'. */
export function sportGroupOf(sportType: string | undefined | null): SportGroup {
  const t = (sportType ?? '').toLowerCase();
  if (t.includes('run')) return 'run';
  if (t.includes('ride') || t.includes('cycl') || t === 'velomobile' || t === 'handcycle') return 'ride';
  if (t.includes('swim')) return 'swim';
  if (['weighttraining', 'workout', 'crossfit', 'pilates', 'yoga'].includes(t)) return 'strength';
  return 'other';
}

/** The minimum an activity needs to be matched to a planned session. */
export interface ActivityLite {
  id: number;
  date: string;          // local YYYY-MM-DD
  sportGroup: SportGroup;
  movingTimeS?: number;
  distanceM?: number;
  name?: string;
}

/**
 * Tick planned sessions off against completed activities.
 * - A session the user linked by hand keeps its link (matchedBy 'manual').
 * - Otherwise each session takes the unused activity on the same day and sport
 *   whose duration (else distance) is closest to the plan. One activity fills
 *   at most one session.
 */
export function matchSessions(sessions: PlannedSession[], activities: ActivityLite[]): PlannedSession[] {
  const used = new Set<number>();
  const out = sessions.map((s) => ({ ...s }));
  for (const s of out) {
    if (s.completedActivityId != null) {
      s.matchedBy = 'manual';
      used.add(s.completedActivityId);
    }
  }
  // Longest planned sessions pick first so a long ride isn't stolen by a short spin.
  const order = out
    .map((s, i) => i)
    .filter((i) => out[i]!.completedActivityId == null)
    .sort((a, b) => (out[b]!.plannedDurationS ?? 0) - (out[a]!.plannedDurationS ?? 0));
  for (const i of order) {
    const s = out[i]!;
    const candidates = activities.filter(
      (a) => !used.has(a.id) && a.date === s.date && a.sportGroup === s.sportGroup,
    );
    if (candidates.length === 0) continue;
    const score = (a: ActivityLite) => {
      if (s.plannedDurationS && a.movingTimeS != null) return Math.abs(a.movingTimeS - s.plannedDurationS);
      if (s.plannedDistanceM && a.distanceM != null) return Math.abs(a.distanceM - s.plannedDistanceM);
      return -(a.movingTimeS ?? 0); // no target: take the biggest effort that day
    };
    candidates.sort((a, b) => score(a) - score(b));
    const best = candidates[0]!;
    s.completedActivityId = best.id;
    s.matchedBy = 'auto';
    used.add(best.id);
  }
  return out;
}

const PRIORITY_RANK: Record<RaceGoal['priority'], number> = { A: 0, B: 1, C: 2 };

/** Upcoming races, soonest first. */
export function upcomingRaces(races: RaceGoal[], today: string): RaceGoal[] {
  return races.filter((r) => r.date >= today).sort((a, b) => a.date.localeCompare(b.date));
}

/** The race the page is built around: the next A race, else the next race of any priority. */
export function focusRace(races: RaceGoal[], today: string): RaceGoal | undefined {
  const up = upcomingRaces(races, today);
  return up.find((r) => r.priority === 'A') ?? [...up].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])[0];
}

/** Next race of any priority with days to go (for the Today page countdown). */
export function nextRace(races: RaceGoal[], today: string): (RaceGoal & { daysOut: number }) | undefined {
  const r = upcomingRaces(races, today)[0];
  return r ? { ...r, daysOut: daysBetween(today, r.date) } : undefined;
}

/** Next planned session that is today or later and not yet done. */
export function nextSession(sessions: PlannedSession[], today: string): PlannedSession | undefined {
  return sessions
    .filter((s) => s.date >= today && s.completedActivityId == null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)[0];
}

/**
 * Where we are in the block: "Week 7 of 27". The block runs from the Monday of
 * the first phase to race day (or the last phase's end if that is later).
 */
export function blockInfo(phases: TrainingPhase[], race: RaceGoal | undefined, today: string) {
  if (phases.length === 0 && !race) return undefined;
  const starts = phases.map((p) => p.startDate).sort();
  const ends = [...phases.map((p) => p.endDate), ...(race ? [race.date] : [])].sort();
  const startDate = weekStart(starts[0] ?? weekStart(today));
  const endDate = ends[ends.length - 1]!;
  const totalWeeks = Math.max(1, Math.floor(daysBetween(startDate, endDate) / 7) + 1);
  const raw = Math.floor(daysBetween(startDate, today) / 7) + 1;
  const weekNumber = Math.min(Math.max(raw, 0), totalWeeks);
  const current = phases.find((p) => p.startDate <= today && today <= p.endDate);
  return { weekNumber, totalWeeks, startDate, endDate, currentPhaseId: current?.id };
}

export function formatDuration(totalS: number): string {
  const h = Math.floor(totalS / 3600);
  const m = Math.floor((totalS % 3600) / 60);
  const s = Math.round(totalS % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}${s ? `:${String(s).padStart(2, '0')}` : ''}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** Headline parts for the page header: bold lead and lighter rest, e.g. ["Sub-5:00", "at Gulf Coast."]. */
export function raceHeadline(race: RaceGoal | undefined): [string, string] {
  if (!race) return ['No race yet.', 'Add one to build your block.'];
  const where = race.name.replace(/\s+(70\.3|140\.6|ironman|marathon|half marathon|half|10k|5k)$/i, '').trim() || race.name;
  if (race.targetTimeS) return [`Sub-${formatDuration(race.targetTimeS)}`, `at ${where}.`];
  return [race.name + '.', 'Every week counts.'];
}
