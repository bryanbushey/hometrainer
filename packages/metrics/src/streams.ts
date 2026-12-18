import type { ActivityStreams } from '@hometrainer/shared';

/** Gaps longer than this (seconds) between samples are treated as pauses. */
export const MAX_SAMPLE_GAP_S = 10;

export function numStream(streams: ActivityStreams | undefined, key: keyof ActivityStreams): number[] | undefined {
  const s = streams?.[key];
  if (!s || s.length === 0) return undefined;
  if (typeof s[0] !== 'number') return undefined;
  return s as number[];
}

/**
 * Time step (seconds) that each sample represents. Uses the time stream when
 * present, else assumes 1 Hz. Pauses are capped at MAX_SAMPLE_GAP_S, and
 * samples flagged as not moving count as 0.
 */
export function sampleDurations(streams: ActivityStreams | undefined, length: number): number[] {
  const time = numStream(streams, 'time');
  const moving = streams?.moving as unknown as (boolean | number)[] | undefined;
  const out = new Array<number>(length);
  for (let i = 0; i < length; i++) {
    let dt = 1;
    if (time && time.length === length) {
      dt = i === 0 ? (length > 1 ? Math.min(time[1]! - time[0]!, MAX_SAMPLE_GAP_S) : 1) : time[i]! - time[i - 1]!;
      if (!(dt > 0)) dt = 0;
      dt = Math.min(dt, MAX_SAMPLE_GAP_S);
    }
    if (moving && moving.length === length && !moving[i]) dt = 0;
    out[i] = dt;
  }
  return out;
}

/** Resample a stream onto a 1-second grid, holding each value until the next sample. Pauses become gaps (skipped). */
export function toOneHz(values: number[], durations: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const n = Math.round(durations[i]!);
    const v = values[i] ?? 0;
    for (let k = 0; k < n; k++) out.push(v);
  }
  return out;
}

/**
 * Coggan-style normalisation: 30-second rolling average, raised to the 4th
 * power, averaged, 4th root. Used for Normalized Power and Normalized Graded Pace.
 */
export function normalized(oneHz: number[], windowS = 30): number | undefined {
  if (oneHz.length < windowS) {
    if (oneHz.length === 0) return undefined;
    return oneHz.reduce((s, v) => s + v, 0) / oneHz.length;
  }
  let sum = 0;
  for (let i = 0; i < windowS; i++) sum += oneHz[i]!;
  let acc = 0;
  let n = 0;
  for (let i = windowS - 1; i < oneHz.length; i++) {
    if (i >= windowS) sum += oneHz[i]! - oneHz[i - windowS]!;
    const avg = sum / windowS;
    acc += avg ** 4;
    n++;
  }
  return (acc / n) ** 0.25;
}

/** Minetti et al. (2002) energy cost of running on a gradient, relative to flat. */
export function gradeCostFactor(gradePct: number): number {
  const i = Math.max(-0.45, Math.min(0.45, gradePct / 100));
  const cost = 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6;
  return Math.max(cost, 1.8) / 3.6;
}
