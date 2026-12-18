/**
 * Typed TanStack Query hooks, one per contract endpoint (docs/PLAN.md section 3).
 * Pages should use these rather than calling fetch directly.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Activity,
  ActivityStreams,
  Athlete,
  AthleteSettings,
  BestEffort,
  DailyLoad,
  Gear,
  PlannedSession,
  RaceGoal,
  RacePrediction,
  Readiness,
  SportGroup,
  SyncStatus,
  TodayView,
  TrainingPhase,
  WeeklySummary,
  ZoneDistribution,
} from '@hometrainer/shared';
import { api, withQuery } from './api';

export interface SetupStatus {
  hasCredentials: boolean;
  connected: boolean;
}

export const useHealth = () =>
  useQuery({ queryKey: ['health'], queryFn: () => api.get<{ ok: boolean; version: string }>('/api/health') });

export const useSetupStatus = () =>
  useQuery({ queryKey: ['setup-status'], queryFn: () => api.get<SetupStatus>('/api/setup/status') });

export const useAthlete = () => useQuery({ queryKey: ['athlete'], queryFn: () => api.get<Athlete>('/api/athlete') });

export const useSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: () => api.get<AthleteSettings>('/api/settings') });

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    // Send only what changed: the server merges, and echoing back its derived
    // defaults (units, FTP from Strava) would pin them as if the user chose them.
    mutationFn: (patch: Partial<AthleteSettings>) => api.put<AthleteSettings>('/api/settings', patch),
    onSuccess: (data) => {
      if (data && typeof data === 'object') qc.setQueryData(['settings'], data);
    },
  });
}

export const useSyncStatus = (opts?: { poll?: boolean }) =>
  useQuery({
    queryKey: ['sync-status'],
    queryFn: () => api.get<SyncStatus>('/api/sync/status'),
    refetchInterval: (q) => {
      const s = q.state.data?.state;
      if (s === 'backfilling' || s === 'syncing') return 5_000;
      return opts?.poll ? 60_000 : false;
    },
  });

export function useRunSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<SyncStatus>('/api/sync/run'),
    onSuccess: (data) => {
      qc.setQueryData(['sync-status'], data);
      qc.invalidateQueries();
    },
  });
}

export interface ActivityQuery {
  from?: string;
  to?: string;
  sport?: SportGroup;
  limit?: number;
  cursor?: string;
}
export const useActivities = (q: ActivityQuery = {}) =>
  useQuery({
    queryKey: ['activities', q],
    queryFn: () => api.get<{ items: Activity[]; nextCursor?: string }>(withQuery('/api/activities', { ...q })),
  });

export const useActivity = (id: number | undefined) =>
  useQuery({
    queryKey: ['activity', id],
    enabled: id !== undefined,
    queryFn: () => api.get<Activity>(`/api/activities/${id}`),
  });

export const useStreams = (id: number | undefined) =>
  useQuery({
    queryKey: ['streams', id],
    enabled: id !== undefined,
    queryFn: () => api.get<ActivityStreams>(`/api/activities/${id}/streams`),
  });

export const useGear = () => useQuery({ queryKey: ['gear'], queryFn: () => api.get<Gear[]>('/api/gear') });

export const useToday = () =>
  useQuery({ queryKey: ['today'], queryFn: () => api.get<TodayView>('/api/dashboard/today') });

export const useLoad = (from?: string, to?: string) =>
  useQuery({
    queryKey: ['load', from, to],
    queryFn: () => api.get<DailyLoad[]>(withQuery('/api/insights/load', { from, to })),
  });

export const useReadiness = (date?: string) =>
  useQuery({
    queryKey: ['readiness', date],
    queryFn: () => api.get<Readiness>(withQuery('/api/insights/readiness', { date })),
  });

export const useWeekly = (weeks = 12) =>
  useQuery({
    queryKey: ['weekly', weeks],
    queryFn: () => api.get<WeeklySummary[]>(withQuery('/api/insights/weekly', { weeks })),
  });

export const useZones = (kind: ZoneDistribution['kind'], from?: string, to?: string) =>
  useQuery({
    queryKey: ['zones', kind, from, to],
    queryFn: () => api.get<ZoneDistribution>(withQuery('/api/insights/zones', { kind, from, to })),
  });

export const useRecords = () =>
  useQuery({ queryKey: ['records'], queryFn: () => api.get<BestEffort[]>('/api/insights/records') });

export const usePredictions = () =>
  useQuery({ queryKey: ['predictions'], queryFn: () => api.get<RacePrediction[]>('/api/insights/predictions') });

export const useEfficiency = (sport?: SportGroup, weeks?: number) =>
  useQuery({
    queryKey: ['efficiency', sport, weeks],
    queryFn: () =>
      api.get<{ weekStart: string; efficiencyFactor: number }[]>(withQuery('/api/insights/efficiency', { sport, weeks })),
  });

export const useRaces = () => useQuery({ queryKey: ['plan', 'races'], queryFn: () => api.get<RaceGoal[]>('/api/plan/races') });

export const usePhases = () =>
  useQuery({ queryKey: ['plan', 'phases'], queryFn: () => api.get<TrainingPhase[]>('/api/plan/phases') });

export const usePlannedSessions = (from?: string, to?: string) =>
  useQuery({
    queryKey: ['plan', 'sessions', from, to],
    queryFn: () => api.get<PlannedSession[]>(withQuery('/api/plan/sessions', { from, to })),
  });
