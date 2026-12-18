import type { Activity } from '@hometrainer/shared';
import { sportGroupOf } from '../src/sport.ts';

let nextId = 1;
export function act(p: Partial<Activity> & { date?: string; sportType?: string }): Activity {
  const sportType = p.sportType ?? 'Run';
  const date = p.date ?? '2026-12-01';
  return {
    id: p.id ?? nextId++,
    name: p.name ?? 'Activity',
    sportType,
    sportGroup: p.sportGroup ?? sportGroupOf(sportType),
    startDate: p.startDate ?? `${date}T12:00:00Z`,
    startDateLocal: p.startDateLocal ?? `${date}T06:00:00Z`,
    timezone: p.timezone ?? '(GMT-06:00) America/Chicago',
    distanceM: p.distanceM ?? 10000,
    movingTimeS: p.movingTimeS ?? 3600,
    elapsedTimeS: p.elapsedTimeS ?? p.movingTimeS ?? 3600,
    elevationGainM: p.elevationGainM ?? 0,
    trainer: p.trainer ?? false,
    commute: p.commute ?? false,
    hasStreams: p.hasStreams ?? false,
    ...p,
  } as Activity;
}

export const constant = (v: number, n: number) => Array.from({ length: n }, () => v);
export const seconds = (n: number) => Array.from({ length: n }, (_, i) => i);
