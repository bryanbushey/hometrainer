import { Link } from 'react-router-dom';
import type { TodayView } from '@hometrainer/shared';
import { Chip, GlassCard } from '@/components';
import { clock, localDate } from '@/lib/format';

export function RaceCountdownCard({ today, className }: { today: TodayView; className?: string }) {
  const r = today.nextRace;
  if (!r) {
    return (
      <GlassCard label="Next race" className={className}>
        <p className="text-sm text-ink-muted">No race on the calendar.</p>
        <Link to="/plan" className="mt-2 text-sm font-medium text-ink underline underline-offset-4">
          Add a goal race
        </Link>
      </GlassCard>
    );
  }
  const when = localDate(r.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <GlassCard
      label="Next race"
      chip={<Chip>{`${r.priority} race`}</Chip>}
      hero={r.daysOut}
      unit={r.daysOut === 1 ? 'day' : 'days'}
      sub={
        <>
          <span className="font-medium text-ink">{r.name}</span> · {when}
        </>
      }
      source={r.targetTimeS ? `Goal ${clock(r.targetTimeS)}` : undefined}
      className={className}
    />
  );
}
