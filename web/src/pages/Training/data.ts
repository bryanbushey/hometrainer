/**
 * Data access for the Training and Fitness pages.
 *
 * Every hook takes the same path the real API serves (see docs/PLAN.md,
 * section 3). With VITE_USE_FIXTURES=1 the path is answered from ./fixtures;
 * in dev, if the server isn't reachable yet, it falls back to fixtures too and
 * reports `sample: true` so the page can say so.
 */
import { useEffect, useState } from 'react';
import type {
  Activity, ActivityStreams, AthleteSettings, BestEffort, DailyLoad, Gear,
  RacePrediction, WeeklySummary, ZoneDistribution,
} from '@hometrainer/shared';
import { FIXTURE_TODAY, fixtureFor } from './fixtures';
import { addDays, isoDay } from './format';

const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ?? {};
const FORCE_FIXTURES = env.VITE_USE_FIXTURES === '1' || env.VITE_USE_FIXTURES === 'true';
const DEV = !!env.DEV;

export interface Query<T> { data?: T; loading: boolean; error?: string; sample: boolean }

let serverDown = false;

async function getJson<T>(path: string): Promise<{ data: T; sample: boolean }> {
  if (FORCE_FIXTURES || serverDown) return { data: fixtureFor(path) as T, sample: true };
  try {
    const res = await fetch(path, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return { data: (await res.json()) as T, sample: false };
  } catch (e) {
    const fx = DEV ? fixtureFor(path) : undefined;
    if (fx !== undefined) { serverDown = true; return { data: fx as T, sample: true }; }
    throw e;
  }
}

const cache = new Map<string, Promise<{ data: unknown; sample: boolean }>>();

export function useApi<T>(path: string | null): Query<T> {
  const [state, setState] = useState<Query<T>>({ loading: !!path, sample: false });
  useEffect(() => {
    if (!path) { setState({ loading: false, sample: false }); return; }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    let p = cache.get(path);
    if (!p) { p = getJson<unknown>(path); cache.set(path, p); p.catch(() => cache.delete(path)); }
    p.then(
      (r) => live && setState({ data: r.data as T, loading: false, sample: r.sample }),
      (e: unknown) => live && setState({ loading: false, sample: false, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => { live = false; };
  }, [path]);
  return state;
}

/** Pages through /api/activities until every activity since `from` is loaded. */
export function useActivitiesSince(from: string): Query<Activity[]> {
  const [state, setState] = useState<Query<Activity[]>>({ loading: true, sample: false });
  useEffect(() => {
    let live = true;
    (async () => {
      const items: Activity[] = [];
      let cursor: string | undefined;
      let sample = false;
      for (let page = 0; page < 50; page++) {
        const qs = new URLSearchParams({ from, limit: '200' });
        if (cursor) qs.set('cursor', cursor);
        const r = await getJson<{ items: Activity[]; nextCursor?: string }>(`/api/activities?${qs}`);
        sample ||= r.sample;
        items.push(...r.data.items);
        cursor = r.data.nextCursor;
        if (!cursor) break;
      }
      items.sort((a, b) => b.startDate.localeCompare(a.startDate));
      if (live) setState({ data: items, loading: false, sample });
    })().catch((e: unknown) => live && setState({ loading: false, sample: false, error: e instanceof Error ? e.message : String(e) }));
    return () => { live = false; };
  }, [from]);
  return state;
}

/** "Today" for the page: the fixture date in sample mode, otherwise the real local date. */
export function today(sample: boolean): string {
  return sample || FORCE_FIXTURES ? FIXTURE_TODAY : isoDay(new Date());
}

export const useSettings = () => useApi<AthleteSettings>('/api/settings');
export const useGear = () => useApi<Gear[]>('/api/gear');
export const useRecords = () => useApi<BestEffort[]>('/api/insights/records');
export const usePredictions = () => useApi<RacePrediction[]>('/api/insights/predictions');
export const useWeekly = (weeks: number) => useApi<WeeklySummary[]>(`/api/insights/weekly?weeks=${weeks}`);
export const useStreams = (id: number | null) => useApi<ActivityStreams>(id ? `/api/activities/${id}/streams` : null);
export const useLoad = (from: string, to: string) => useApi<DailyLoad[]>(`/api/insights/load?from=${from}&to=${to}`);
export const useEfficiency = (sport: string, weeks: number) =>
  useApi<{ weekStart: string; efficiencyFactor: number }[]>(`/api/insights/efficiency?sport=${sport}&weeks=${weeks}`);
export const useZones = (kind: ZoneDistribution['kind'], from: string, to: string) =>
  useApi<ZoneDistribution>(`/api/insights/zones?kind=${kind}&from=${from}&to=${to}`);

export { addDays };
