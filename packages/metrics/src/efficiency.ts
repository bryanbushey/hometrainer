import type { Activity, ActivityStreams, SportGroup } from '@hometrainer/shared';
import { addDays, localDate, mondayOf } from './dates.ts';
import { normalizedGradedSpeed, normalizedPower } from './load.ts';
import { numStream, sampleDurations } from './streams.ts';

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Efficiency factor (Friel / Allen): output per heartbeat.
 *   ride: Normalized Power (W) / average HR
 *   run:  normalized graded speed (m/min) / average HR
 * Higher at the same effort means better aerobic fitness.
 */
export function efficiencyFactor(activity: Activity, streams?: ActivityStreams): number | undefined {
  const hr = activity.averageHr;
  if (!hr || hr < 60) return undefined;
  if (activity.sportGroup === 'ride') {
    const np = normalizedPower(activity, streams);
    return np ? round3(np / hr) : undefined;
  }
  if (activity.sportGroup === 'run') {
    const s = normalizedGradedSpeed(activity, streams);
    return s ? round3((s * 60) / hr) : undefined;
  }
  return undefined;
}

/** Sessions that say something about aerobic efficiency: >= 20 min, with HR, not a hard session. */
export function isSteadyAerobic(a: Activity): boolean {
  return a.movingTimeS >= 20 * 60 && !!a.averageHr && (a.intensityFactor === undefined || a.intensityFactor < 0.85);
}

/** Weekly mean efficiency factor for one sport, oldest first. Weeks with no qualifying session are left out. */
export function weeklyEfficiency(
  activities: Activity[],
  sport: SportGroup,
  weeks: number,
  endDate: string,
): { weekStart: string; efficiencyFactor: number }[] {
  const first = addDays(mondayOf(endDate), -7 * (weeks - 1));
  const sums = new Map<string, { sum: number; n: number }>();
  for (const a of activities) {
    if (a.sportGroup !== sport || !isSteadyAerobic(a)) continue;
    const d = localDate(a.startDateLocal);
    if (d < first || d > endDate) continue;
    const ef = efficiencyFactor(a);
    if (ef === undefined) continue;
    const ws = mondayOf(d);
    const cur = sums.get(ws) ?? { sum: 0, n: 0 };
    cur.sum += ef;
    cur.n += 1;
    sums.set(ws, cur);
  }
  return [...sums.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([weekStart, { sum, n }]) => ({ weekStart, efficiencyFactor: round3(sum / n) }));
}

/**
 * Aerobic decoupling (Pa:Hr or Pw:Hr), percent: how much output per heartbeat
 * fell from the first half to the second half of a steady session.
 * Under 5% is usually read as good aerobic endurance. Needs >= 20 min of data.
 */
export function aerobicDecoupling(activity: Activity, streams: ActivityStreams | undefined): number | undefined {
  const hr = numStream(streams, 'heartrate');
  const out = numStream(streams, activity.sportGroup === 'ride' ? 'watts' : 'velocity_smooth');
  if (!hr || !out || hr.length !== out.length || hr.length < 60) return undefined;
  const dts = sampleDurations(streams, hr.length);
  const total = dts.reduce((s, v) => s + v, 0);
  if (total < 20 * 60) return undefined;

  const half = { out: [0, 0], hr: [0, 0] };
  let t = 0;
  for (let i = 0; i < hr.length; i++) {
    const dt = dts[i]!;
    if (!dt || !hr[i]) {
      t += dt;
      continue;
    }
    const h = t < total / 2 ? 0 : 1;
    half.out[h]! += out[i]! * dt;
    half.hr[h]! += hr[i]! * dt;
    t += dt;
  }
  if (!half.hr[0] || !half.hr[1] || !half.out[0]) return undefined;
  const ef1 = half.out[0]! / half.hr[0]!;
  const ef2 = half.out[1]! / half.hr[1]!;
  return Math.round(((ef1 - ef2) / ef1) * 1000) / 10;
}
