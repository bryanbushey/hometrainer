/**
 * Small display-side calculations for the Fitness page. The heavy metrics
 * (load, CTL/ATL/TSB, predictions, efficiency, zones) come from workstream
 * B's API; these only label and summarise what it returns.
 */
import type { BestEffort, DailyLoad } from '@hometrainer/shared';
import { addDays } from '../Training/format';

/**
 * Jack Daniels' VDOT from one race-like effort. Returns an estimate of VO2 max
 * in ml/kg/min. Valid for efforts of about 1.5 km to marathon.
 */
export function vdot(distanceM: number, timeS: number): number {
  const t = timeS / 60;
  const v = distanceM / t; // metres per minute
  const vo2 = -4.6 + 0.182258 * v + 0.000104 * v * v;
  const pct = 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  return vo2 / pct;
}

/** Best VDOT among efforts from 1 mile up, preferring the last 180 days. */
export function vo2Estimate(records: BestEffort[], today: string): { value: number; from: BestEffort; recent: boolean } | null {
  const eligible = records.filter((r) => r.distanceM >= 1600 && r.distanceM <= 42300 && r.elapsedTimeS > 0);
  if (!eligible.length) return null;
  const cutoff = addDays(today, -180);
  const recent = eligible.filter((r) => r.startDate.slice(0, 10) >= cutoff);
  const pool = recent.length ? recent : eligible;
  let best = pool[0], bestV = vdot(best.distanceM, best.elapsedTimeS);
  for (const r of pool) { const v = vdot(r.distanceM, r.elapsedTimeS); if (v > bestV) { best = r; bestV = v; } }
  return { value: bestV, from: best, recent: recent.length > 0 };
}

/** CTL change over the last 7 days, in load points per week. */
export function rampRate(load: DailyLoad[]): number | null {
  if (load.length < 8) return null;
  return load[load.length - 1].ctl - load[load.length - 8].ctl;
}

export function rampLabel(r: number): { label: string; tone: 'good' | 'warn' | 'bad' | 'default' } {
  if (r > 8) return { label: 'Too steep', tone: 'bad' };
  if (r > 5) return { label: 'Aggressive', tone: 'warn' };
  if (r > 1) return { label: 'Productive', tone: 'good' };
  if (r >= -1) return { label: 'Maintaining', tone: 'default' };
  return { label: 'Detraining', tone: 'warn' };
}

/** Form (TSB) bands, as commonly used with the CTL/ATL model. */
export function formLabel(tsb: number): { label: string; tone: 'good' | 'warn' | 'bad' | 'default'; note: string } {
  if (tsb > 25) return { label: 'Very fresh', tone: 'warn', note: 'Fitness may be slipping. Good for race day, not for weeks.' };
  if (tsb > 5) return { label: 'Fresh', tone: 'good', note: 'Ready for a hard session or a race.' };
  if (tsb >= -10) return { label: 'Neutral', tone: 'default', note: 'Balanced load. Fitness holds or builds slowly.' };
  if (tsb >= -30) return { label: 'Optimal training', tone: 'good', note: 'Productive fatigue. Keep recovery honest.' };
  return { label: 'High risk', tone: 'bad', note: 'Deep fatigue. Plan easy days soon.' };
}

export function headline(ramp: number | null, tsb: number | undefined): string {
  if (ramp === null || tsb === undefined) return '**Your fitness** will appear here.';
  if (ramp > 1) return '**Your fitness is** building.';
  if (ramp < -1 && tsb > 5) return '**You are** fresh and sharpening.';
  if (ramp < -1) return '**Your fitness is** easing off.';
  return '**Your fitness is** holding steady.';
}
