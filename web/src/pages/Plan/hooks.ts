/**
 * Data hooks for the Race plan page. They go through the shared `api` client,
 * so VITE_USE_FIXTURES=1 serves web/src/fixtures/plan-*.json and keeps edits in memory.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AthleteSettings, PlannedSession, RaceGoal, TrainingPhase } from '@hometrainer/shared';
import { api } from '@/lib/api';

const KEY = ['plan'] as const;

export function useRaces() {
  return useQuery({ queryKey: [...KEY, 'races'], queryFn: () => api.get<RaceGoal[]>('/api/plan/races') });
}

export function usePhases(raceGoalId: number | undefined) {
  return useQuery({
    queryKey: [...KEY, 'phases', raceGoalId],
    enabled: raceGoalId != null,
    queryFn: async () => {
      const all = await api.get<TrainingPhase[]>(`/api/plan/phases?raceGoalId=${raceGoalId}`);
      // Filter again client-side: fixture mode may ignore the query string.
      return all.filter((p) => p.raceGoalId === raceGoalId).sort((a, b) => a.startDate.localeCompare(b.startDate));
    },
  });
}

export function useSessions(from: string, to: string, kind?: 'session' | 'test') {
  return useQuery({
    queryKey: [...KEY, 'sessions', from, to, kind],
    queryFn: async () => {
      const q = new URLSearchParams({ from, to, ...(kind ? { kind } : {}) });
      const all = await api.get<PlannedSession[]>(`/api/plan/sessions?${q}`);
      return all
        .filter((s) => s.date >= from && s.date <= to && (!kind || (s.kind ?? 'session') === kind))
        .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    },
  });
}

export function usePlanSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: () => api.get<AthleteSettings>('/api/settings') });
}

type Resource = 'races' | 'phases' | 'sessions';

/** Create (no id), update (with id) or delete a plan item, then refresh the page's data. */
export function useSave<T extends { id: number }>(resource: Resource) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (item: Partial<T>) =>
      item.id != null
        ? api.put<T>(`/api/plan/${resource}/${item.id}`, item)
        : api.post<T>(`/api/plan/${resource}`, item),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDelete(resource: Resource) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.del(`/api/plan/${resource}/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<AthleteSettings>) => api.put<AthleteSettings>('/api/settings', patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  });
}
