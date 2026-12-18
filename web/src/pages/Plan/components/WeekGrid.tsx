import type { PlannedSession } from '@hometrainer/shared';
import { Chip, GlassCard } from '@/components';
import {
  SPORT_LABEL,
  addDays,
  dayOfMonth,
  formatDistance,
  formatDuration,
  monthDay,
  sessionStatus,
  weekday,
  type Units,
} from '../lib';

const STATUS_TEXT = { done: 'Done', missed: 'Missed', today: 'Today', planned: 'Planned' } as const;

/** The reel's "This week" 7-column grid. Click a day to add, a session to edit. */
export function WeekGrid(props: {
  weekStart: string;
  sessions: PlannedSession[];
  today: string;
  units: Units;
  phaseName?: string;
  onAdd: (date: string) => void;
  onOpen: (s: PlannedSession) => void;
  onShiftWeek: (delta: number) => void;
}) {
  const { weekStart, sessions, today, units } = props;
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const done = sessions.filter((s) => s.completedActivityId != null);
  const plannedS = sessions.reduce((t, s) => t + (s.plannedDurationS ?? 0), 0);
  const doneS = done.reduce((t, s) => t + (s.plannedDurationS ?? 0), 0);
  const isThisWeek = today >= weekStart && today <= addDays(weekStart, 6);

  return (
    <GlassCard
      label={isThisWeek ? 'This week' : `Week of ${monthDay(weekStart)}`}
      chip={<Chip tone={sessions.length && done.length === sessions.length ? 'good' : 'default'}>{`${done.length} of ${sessions.length} done`}</Chip>}
      hero={plannedS ? (doneS / 3600).toFixed(1) : String(sessions.length)}
      unit={plannedS ? `of ${(plannedS / 3600).toFixed(1)} hrs` : 'sessions'}
      source={
        <span className="flex items-center justify-between gap-2">
          <span>{props.phaseName ? `${props.phaseName} phase · ` : ''}Ticked off from Strava by day and sport</span>
          <span className="flex gap-1">
            <button type="button" className="rounded-full px-2 py-0.5 hover:bg-white/10" onClick={() => props.onShiftWeek(-1)} aria-label="Previous week">‹</button>
            {!isThisWeek && (
              <button type="button" className="rounded-full px-2 py-0.5 text-xs hover:bg-white/10" onClick={() => props.onShiftWeek(0)}>This week</button>
            )}
            <button type="button" className="rounded-full px-2 py-0.5 hover:bg-white/10" onClick={() => props.onShiftWeek(1)} aria-label="Next week">›</button>
          </span>
        </span>
      }
    >
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-7">
        {days.map((d) => {
          const daySessions = sessions.filter((s) => s.date === d);
          const isToday = d === today;
          return (
            <div
              key={d}
              className={`group flex flex-col sm:min-h-36 gap-1.5 rounded-xl border p-2 transition-colors ${
                isToday ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_18%,transparent)]' : 'border-[var(--card-border)] bg-white/[0.03]'
              }`}
            >
              <div className="flex items-baseline justify-between px-1">
                <span className={`text-xs uppercase tracking-wider ${isToday ? 'text-ink' : 'text-ink-muted'}`}>{weekday(d)}</span>
                <span className={`text-sm font-semibold ${isToday ? 'text-ink' : 'text-ink-muted'}`}>{dayOfMonth(d)}</span>
              </div>
              {daySessions.map((s) => (
                <SessionTile key={s.id} s={s} today={today} units={units} onClick={() => props.onOpen(s)} />
              ))}
              {daySessions.length === 0 && <span className="px-1 text-xs text-ink-faint">Rest</span>}
              <button
                type="button"
                onClick={() => props.onAdd(d)}
                className="mt-auto rounded-lg py-1 text-xs text-ink-faint opacity-60 hover:bg-white/10 hover:text-ink group-hover:opacity-100 focus:opacity-100"
                aria-label={`Add session on ${weekday(d)} ${monthDay(d)}`}
              >
                + Add
              </button>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}

function SessionTile(props: { s: PlannedSession; today: string; units: Units; onClick: () => void }) {
  const { s, today, units } = props;
  const status = sessionStatus(s, today);
  const detail = [
    s.plannedDurationS ? formatDuration(s.plannedDurationS, { short: true }) : null,
    s.plannedDistanceM ? formatDistance(s.plannedDistanceM, units, s.sportGroup) : null,
  ].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      onClick={props.onClick}
      title={`${SPORT_LABEL[s.sportGroup]} · ${s.title} · ${STATUS_TEXT[status]}`}
      className={`relative flex flex-col gap-0.5 overflow-hidden rounded-lg bg-white/[0.07] py-1.5 pr-2 pl-3 text-left hover:bg-white/[0.12] ${
        status === 'missed' ? 'opacity-55' : ''
      }`}
    >
      <span className="absolute inset-y-1 left-1 w-1 rounded-full" style={{ background: `var(--sport-${s.sportGroup}, var(--chart-muted))` }} aria-hidden />
      <span className="flex items-start justify-between gap-1">
        <span className={`text-[13px] leading-tight font-medium text-ink ${status === 'missed' ? 'line-through decoration-white/40' : ''}`}>
          {s.kind === 'test' && <span className="mr-1 text-[var(--accent)]" aria-label="Test">◆</span>}
          {s.title}
        </span>
        {status === 'done' && (
          <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[var(--good,#4ade80)] text-[10px] font-bold text-slate-900" aria-label="Done">
            ✓
          </span>
        )}
      </span>
      <span className="text-[11px] text-ink-muted">
        {SPORT_LABEL[s.sportGroup]}
        {detail ? ` · ${detail}` : ''}
        {s.intensity === 'hard' ? ' · hard' : ''}
      </span>
      <span className="sr-only">{STATUS_TEXT[status]}</span>
    </button>
  );
}
