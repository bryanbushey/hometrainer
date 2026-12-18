import type { Activity, DailyLoad, Readiness } from '@hometrainer/shared';
import { addDays, daysBetween, localDate } from './dates.ts';
import { rampRate, rowFor } from './fitness.ts';

type Factor = Readiness['factors'][number];

export interface LoadStats {
  /** Foster monotony: mean / standard deviation of the last 7 daily loads. */
  monotony?: number;
  /** Foster strain: weekly load x monotony. */
  strain?: number;
  weekLoad: number;
}

/** Foster monotony and strain over the 7 days ending on `date` (inclusive). */
export function monotonyStrain(series: DailyLoad[], date: string): LoadStats {
  const byDate = new Map(series.map((r) => [r.date, r.load]));
  const loads: number[] = [];
  for (let i = 6; i >= 0; i--) loads.push(byDate.get(addDays(date, -i)) ?? 0);
  const weekLoad = loads.reduce((s, v) => s + v, 0);
  if (weekLoad === 0) return { weekLoad };
  const mean = weekLoad / 7;
  const sd = Math.sqrt(loads.reduce((s, v) => s + (v - mean) ** 2, 0) / 7);
  // Identical non-zero load every day: monotony is unbounded; cap it.
  const monotony = sd === 0 ? 10 : Math.min(mean / sd, 10);
  return { monotony: round2(monotony), strain: Math.round(weekLoad * monotony), weekLoad: Math.round(weekLoad) };
}

/** A session is "hard" if IF >= 0.85 or its load is >= max(100, 1.5 x fitness). */
export function isHardSession(a: Pick<Activity, 'trainingLoad' | 'intensityFactor'>, ctl: number): boolean {
  if ((a.intensityFactor ?? 0) >= 0.85) return true;
  return (a.trainingLoad ?? 0) >= Math.max(100, 1.5 * ctl);
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export const READINESS_HEADLINES: Record<Readiness['label'], string> = {
  fresh: 'You are fresh.',
  'on track': 'Recovery is on track.',
  tired: 'Fatigue is building.',
  overreaching: 'Time to back off.',
  detraining: 'Fitness is slipping.',
};

/**
 * Readiness for the morning of `date` (training on `date` itself is not
 * counted against it). Estimated from training load only: no HRV or sleep.
 *
 *   start      70 + 1.5 x TSB, clamped to 5..95
 *   ramp       -2.5 per CTL point/week above 6 (max -20)
 *   monotony   -8 if > 2.0, -3 if > 1.5
 *   recency    -8 if the last hard session was yesterday, -3 if two days ago
 *
 * Labels: detraining (CTL down 25%+ in 28 days, or 10+ days without
 * training), else fresh >= 75, on track >= 55, tired >= 35, overreaching.
 */
export function readiness(
  series: DailyLoad[],
  activities: Pick<Activity, 'startDateLocal' | 'trainingLoad' | 'intensityFactor'>[],
  date: string,
): Readiness {
  const yesterday = addDays(date, -1);
  const today = rowFor(series, date);
  const tsb = today.tsb; // form going into today
  const ctl = rowFor(series, yesterday).ctl;
  const ramp = rampRate(series, yesterday) ?? 0;
  const { monotony } = monotonyStrain(series, yesterday);

  const past = activities
    .filter((a) => localDate(a.startDateLocal) < date)
    .sort((a, b) => (a.startDateLocal < b.startDateLocal ? 1 : -1));
  const lastHard = past.find((a) => isHardSession(a, ctl));
  const daysSinceHard = lastHard ? daysBetween(localDate(lastHard.startDateLocal), date) : undefined;
  const daysSinceAny = past[0] ? daysBetween(localDate(past[0].startDateLocal), date) : undefined;

  let score = clamp(70 + 1.5 * tsb, 5, 95);
  if (ramp > 6) score -= Math.min(20, (ramp - 6) * 2.5);
  if (monotony !== undefined) score -= monotony > 2 ? 8 : monotony > 1.5 ? 3 : 0;
  if (daysSinceHard === 1) score -= 8;
  else if (daysSinceHard === 2) score -= 3;
  score = Math.round(clamp(score, 1, 99));

  let label: Readiness['label'];
  // Detraining: fitness down 25%+ over 4 weeks (a 1 to 3 week taper drops it
  // less than that), or nothing logged for over 10 days.
  const ctl28 = rowFor(series, addDays(yesterday, -28)).ctl;
  const detraining = (ctl28 > 10 && ctl < ctl28 * 0.75) || (daysSinceAny !== undefined && daysSinceAny > 10);
  if (detraining) label = 'detraining';
  else if (score >= 75) label = 'fresh';
  else if (score >= 55) label = 'on track';
  else if (score >= 35) label = 'tired';
  else label = 'overreaching';

  const tsbR = Math.round(tsb);
  const acwr = ctl > 0 ? round2(rowFor(series, yesterday).atl / ctl) : undefined;

  const factors: Factor[] = [
    { name: 'Form (TSB)', value: signed(tsbR), impact: tsb > 5 ? 'up' : tsb < -15 ? 'down' : 'neutral' },
    {
      name: 'Fitness ramp',
      value: `${signed(round1(ramp))} / wk`,
      impact: ramp > 6 || ramp < -3 ? 'down' : ramp > 0 ? 'up' : 'neutral',
    },
    {
      name: 'Load ratio (acute:chronic)',
      value: acwr === undefined ? 'n/a' : acwr.toFixed(2),
      impact: acwr === undefined ? 'neutral' : acwr > 1.5 ? 'down' : acwr >= 0.8 && acwr <= 1.3 ? 'up' : 'neutral',
    },
    {
      name: 'Monotony',
      value: monotony === undefined ? 'n/a' : monotony.toFixed(1),
      impact: monotony !== undefined && monotony > 1.5 ? 'down' : 'neutral',
    },
    {
      name: 'Last hard session',
      value: daysSinceHard === undefined ? 'none recently' : daysSinceHard === 1 ? 'yesterday' : `${daysSinceHard} days ago`,
      impact: daysSinceHard === undefined ? 'neutral' : daysSinceHard <= 1 ? 'down' : daysSinceHard >= 3 ? 'up' : 'neutral',
    },
    { name: 'Based on', value: 'Training load (estimated)', impact: 'neutral' },
  ];

  return { date, score, label, headline: READINESS_HEADLINES[label], factors };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
