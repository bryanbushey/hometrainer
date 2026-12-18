import { Link } from 'react-router-dom';
import type { TodayView } from '@hometrainer/shared';
import { Chip, GlassCard, SportIcon } from '@/components';
import { addDays, duration, localDate, sportDistanceText, sportLabel } from '@/lib/format';
import { useUnits } from '@/lib/units';

function dayName(date: string, today: string) {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return localDate(date).toLocaleDateString(undefined, { weekday: 'long' });
}

export function NextSessionCard({ today, className }: { today: TodayView; className?: string }) {
  const units = useUnits();
  const s = today.nextSession;
  if (!s) {
    return (
      <GlassCard label="Next session" className={className}>
        <p className="text-sm text-ink-muted">Nothing planned yet.</p>
        <Link to="/plan" className="mt-2 text-sm font-medium text-ink underline underline-offset-4">
          Plan your week
        </Link>
      </GlassCard>
    );
  }
  const bits = [s.plannedDurationS ? duration(s.plannedDurationS) : undefined, s.plannedDistanceM ? sportDistanceText(s.sportGroup, s.plannedDistanceM, units) : undefined].filter(Boolean);
  return (
    <GlassCard label="Next session" chip={<Chip tone="accent">{dayName(s.date, today.date)}</Chip>} className={className}>
      <div className="flex items-start gap-3">
        <SportIcon group={s.sportGroup} size={40} title={sportLabel[s.sportGroup]} />
        <div className="min-w-0">
          <p className="font-display text-xl font-semibold leading-tight">{s.title}</p>
          <p className="mt-1 text-sm text-ink-muted">{[sportLabel[s.sportGroup], ...bits].join(' · ')}</p>
        </div>
      </div>
      {s.description && <p className="mt-3 line-clamp-2 text-sm text-ink-muted">{s.description}</p>}
    </GlassCard>
  );
}
