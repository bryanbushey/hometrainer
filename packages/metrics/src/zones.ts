import type { ActivityStreams, ZoneDistribution } from '@hometrainer/shared';
import { numStream, sampleDurations } from './streams.ts';
import type { Thresholds } from './thresholds.ts';

export type ZoneKind = ZoneDistribution['kind'];
export interface ZoneBound { min: number; max: number | null }

/** Strava GET /athlete/zones response (only the parts we use). */
export interface StravaZones {
  heart_rate?: { custom_zones?: boolean; zones?: { min: number; max: number }[] };
  power?: { zones?: { min: number; max: number }[] };
}

/** Strava marks the open top zone with max = -1. */
export function zonesFromStrava(raw: StravaZones | undefined): Partial<Record<'heartrate' | 'power', ZoneBound[]>> {
  const conv = (zs?: { min: number; max: number }[]) =>
    zs && zs.length ? zs.map((z) => ({ min: z.min, max: z.max < 0 ? null : z.max })) : undefined;
  const out: Partial<Record<'heartrate' | 'power', ZoneBound[]>> = {};
  const hr = conv(raw?.heart_rate?.zones);
  const pw = conv(raw?.power?.zones);
  if (hr) out.heartrate = hr;
  if (pw) out.power = pw;
  return out;
}

function fromFractions(threshold: number, fractions: number[], digits = 0): ZoneBound[] {
  const f = 10 ** digits;
  const cuts = fractions.map((x) => Math.round(threshold * x * f) / f);
  const zones: ZoneBound[] = [];
  let lo = 0;
  for (const c of cuts) {
    zones.push({ min: lo, max: c });
    lo = c;
  }
  zones.push({ min: lo, max: null });
  return zones;
}

/** Friel-style 5 heart-rate zones from LTHR: <85%, 85-90%, 90-95%, 95-100%, >=100%. */
export function defaultHrZones(t: Thresholds): ZoneBound[] {
  return fromFractions(t.lthr, [0.85, 0.9, 0.95, 1.0]);
}

/** Coggan 7 power zones from FTP: 55, 75, 90, 105, 120, 150%. */
export function defaultPowerZones(t: Thresholds): ZoneBound[] | undefined {
  return t.ftpWatts ? fromFractions(t.ftpWatts, [0.55, 0.75, 0.9, 1.05, 1.2, 1.5]) : undefined;
}

/** 5 run pace zones as speed (m/s) relative to threshold speed: 78, 88, 95, 102%. */
export function defaultPaceZones(t: Thresholds): ZoneBound[] | undefined {
  return t.thresholdSpeedMps ? fromFractions(t.thresholdSpeedMps, [0.78, 0.88, 0.95, 1.02], 3) : undefined;
}

const STREAM_FOR: Record<ZoneKind, 'heartrate' | 'watts' | 'velocity_smooth'> = {
  heartrate: 'heartrate',
  power: 'watts',
  pace: 'velocity_smooth',
};

export function zoneIndex(zones: ZoneBound[], v: number): number {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]!;
    if (z.max === null || v < z.max) return i;
  }
  return zones.length - 1;
}

/** Seconds spent in each zone for one activity's streams. Zero / missing samples are skipped. */
export function zoneSeconds(streams: ActivityStreams | undefined, kind: ZoneKind, zones: ZoneBound[]): number[] {
  const out = zones.map(() => 0);
  const values = numStream(streams, STREAM_FOR[kind]);
  if (!values) return out;
  const dts = sampleDurations(streams, values.length);
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (!(v > 0)) continue;
    out[zoneIndex(zones, v)]! += dts[i]!;
  }
  return out;
}

/** Total zone time across many activities. */
export function zoneDistribution(
  allStreams: (ActivityStreams | undefined)[],
  kind: ZoneKind,
  zones: ZoneBound[],
): ZoneDistribution {
  const totals = zones.map(() => 0);
  for (const s of allStreams) {
    zoneSeconds(s, kind, zones).forEach((sec, i) => (totals[i]! += sec));
  }
  return { kind, zones: zones.map((z, i) => ({ min: z.min, max: z.max, seconds: Math.round(totals[i]!) })) };
}
