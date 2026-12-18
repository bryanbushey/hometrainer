/**
 * Data helpers for the Training and Fitness pages. Single-resource data comes
 * from C1's hooks in @/lib/hooks; this file adds what those don't cover.
 */
import { useQuery } from '@tanstack/react-query';
import type { Activity } from '@hometrainer/shared';
import { api, isUsingFixtures, withQuery } from '@/lib/api';
import { isoDate } from '@/lib/format';

/** The date the demo fixtures end on (web/scripts/gen-fixtures.mjs TODAY). */
const FIXTURE_TODAY = '2026-12-15';

/** "Today" for the page: the fixture date in demo mode, otherwise the real local date. */
export function today(): string {
  return isUsingFixtures() ? FIXTURE_TODAY : isoDate(new Date());
}

/** Every activity since `from`, following nextCursor across pages (200 per page). */
export function useActivitiesSince(from: string) {
  return useQuery({
    queryKey: ['activities', 'since', from],
    queryFn: async () => {
      const items: Activity[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 50; page++) {
        const r = await api.get<{ items: Activity[]; nextCursor?: string }>(withQuery('/api/activities', { from, limit: 200, cursor }));
        items.push(...r.items);
        cursor = r.nextCursor;
        if (!cursor) break;
      }
      return items.sort((a, b) => b.startDate.localeCompare(a.startDate));
    },
  });
}
