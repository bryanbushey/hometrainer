import type { RaceGoal } from '@hometrainer/shared';
import { Button, Chip, GlassCard } from '@/components';
import { daysBetween, formatDistance, formatDuration, monthDay, type Units } from '../lib';

/** Season races: A/B/C priority, days to go, target time. */
export function RacesCard(props: {
  races: RaceGoal[];
  focusId?: number;
  today: string;
  units: Units;
  onAdd: () => void;
  onOpen: (r: RaceGoal) => void;
}) {
  const { races, today, units } = props;
  const upcoming = races.filter((r) => r.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = races.filter((r) => r.date < today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
  const focus = races.find((r) => r.id === props.focusId);

  return (
    <GlassCard
      label="Races"
      chip={<Chip>{`${upcoming.length} upcoming`}</Chip>}
      hero={focus ? String(daysBetween(today, focus.date)) : undefined}
      unit={focus ? `days to ${focus.name}` : undefined}
      source={
        <span className="flex items-center justify-between gap-2">
          <span>A race sets the block · B and C are tune-ups</span>
          <Button variant="ghost" onClick={props.onAdd}>Add race</Button>
        </span>
      }
    >
      <ul className="mt-3 flex flex-col divide-y divide-[var(--card-border)]">
        {[...upcoming, ...past].map((r) => {
          const isPast = r.date < today;
          return (
            <li key={r.id}>
              <button type="button" onClick={() => props.onOpen(r)} className={`flex w-full items-center gap-3 py-2.5 text-left hover:bg-white/5 ${isPast ? 'opacity-50' : ''}`}>
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold ${
                    r.priority === 'A' ? 'bg-[var(--accent)] text-[var(--accent-contrast,#fff)]' : 'bg-white/10 text-ink-muted'
                  }`}
                >
                  {r.priority}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-ink">{r.name}</span>
                  <span className="truncate text-xs text-ink-muted">
                    {monthDay(r.date)}
                    {r.distanceM ? ` · ${formatDistance(r.distanceM, units)}` : ''}
                    {r.targetTimeS ? ` · goal ${formatDuration(r.targetTimeS)}` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                  {isPast ? 'done' : `${daysBetween(today, r.date)} d`}
                </span>
              </button>
            </li>
          );
        })}
        {races.length === 0 && <li className="py-3 text-sm text-ink-muted">No races yet.</li>}
      </ul>
    </GlassCard>
  );
}
