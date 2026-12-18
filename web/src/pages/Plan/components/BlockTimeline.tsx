import type { PlannedSession, RaceGoal, TrainingPhase } from '@hometrainer/shared';
import { Button, Chip, GlassCard } from '@/components';
import { daysBetween, monthDay, phaseColor, type BlockInfo } from '../lib';

/** The reel's block timeline: phases as segments, a "now" marker, test diamonds and the race flag. */
export function BlockTimeline(props: {
  race: RaceGoal;
  phases: TrainingPhase[];
  tests: PlannedSession[];
  block: BlockInfo;
  today: string;
  onEditPhases: () => void;
  onOpenSession: (s: PlannedSession) => void;
}) {
  const { race, phases, tests, block, today } = props;
  const span = Math.max(1, daysBetween(block.startDate, block.endDate) + 1);
  const pos = (iso: string) => Math.min(100, Math.max(0, (daysBetween(block.startDate, iso) / span) * 100));
  const nowPct = pos(today);
  const showNow = today >= block.startDate && today <= block.endDate;
  const weekOf = (iso: string) => Math.floor(daysBetween(block.startDate, iso) / 7) + 1;
  const tickEvery = block.totalWeeks > 20 ? 4 : block.totalWeeks > 10 ? 2 : 1;
  const ticks = Array.from({ length: block.totalWeeks }, (_, i) => i + 1).filter((w) => w === 1 || (w - 1) % tickEvery === 0);

  return (
    <GlassCard
      label="Block timeline"
      chip={<Chip tone="accent">{`${block.totalWeeks} weeks`}</Chip>}
      source={
        <span className="flex items-center justify-between gap-2">
          <span>
            {monthDay(block.startDate)} to {monthDay(race.date)} · {tests.length} test{tests.length === 1 ? '' : 's'} planned
          </span>
          <Button variant="ghost" onClick={props.onEditPhases}>
            Edit phases
          </Button>
        </span>
      }
    >
      <div className="relative mt-6 mb-2 select-none" role="img" aria-label={`Training block, week ${block.weekNumber} of ${block.totalWeeks}`}>
        {/* Phase labels */}
        <div className="relative h-6 sm:h-10">
          {phases.map((p) => {
            const left = pos(p.startDate);
            const width = pos(p.endDate) - left + 100 / span;
            return (
              <div key={p.id} className="absolute top-0 overflow-hidden pr-2" style={{ left: `${left}%`, width: `${width}%` }}>
                <div className={`truncate text-sm font-semibold ${block.currentPhase?.id === p.id ? 'text-ink' : 'text-ink-muted'}`}>{p.name}</div>
                <div className="hidden truncate text-xs text-ink-faint sm:block">
                  W{weekOf(p.startDate)}–{weekOf(p.endDate)}
                  {p.focus ? ` · ${p.focus}` : ''}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bar */}
        <div className="relative mt-2 h-3 rounded-full bg-white/10">
          {phases.map((p) => {
            const left = pos(p.startDate);
            const width = pos(p.endDate) - left + 100 / span;
            const past = p.endDate < today;
            return (
              <div
                key={p.id}
                title={`${p.name}: ${monthDay(p.startDate)} to ${monthDay(p.endDate)}`}
                className="absolute inset-y-0 rounded-full"
                style={{
                  left: `calc(${left}% + 1px)`,
                  width: `calc(${width}% - 2px)`,
                  background: phaseColor(p.name),
                  opacity: past ? 0.45 : block.currentPhase?.id === p.id ? 1 : 0.75,
                }}
              />
            );
          })}
          {showNow && (
            <div className="absolute inset-y-0 rounded-l-full bg-white/25" style={{ left: 0, width: `${nowPct}%` }} aria-hidden />
          )}

          {/* Test markers */}
          {tests.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => props.onOpenSession(t)}
              title={`${t.title} · ${monthDay(t.date)}${t.completedActivityId != null ? ' · done' : ''}`}
              aria-label={`Test: ${t.title}, ${monthDay(t.date)}`}
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] border-2 border-[var(--card-bg-solid,#0f172a)] shadow"
              style={{ left: `${pos(t.date)}%`, background: t.completedActivityId != null ? 'var(--good,#4ade80)' : 'var(--text,#fff)' }}
            />
          ))}

          {/* Race flag */}
          <div className="absolute top-1/2 -translate-y-1/2" style={{ left: `${pos(race.date)}%` }}>
            <div className="h-5 w-5 -translate-x-1/2 rounded-full border-2 border-white bg-[var(--accent)]" title={`${race.name} · ${monthDay(race.date)}`} />
          </div>
        </div>

        {/* Now marker */}
        {showNow && (
          <div className="pointer-events-none absolute top-10 bottom-[-6px]" style={{ left: `${nowPct}%` }}>
            <div className="absolute -top-7 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-900 shadow">
              now W{block.weekNumber}
            </div>
            <div className="h-full w-px -translate-x-1/2 bg-white" />
          </div>
        )}

        {/* Week ticks */}
        <div className="relative mt-3 hidden h-4 text-[11px] text-ink-faint sm:block">
          {ticks.map((w) => (
            <span key={w} className="absolute -translate-x-1/2" style={{ left: `${((w - 1) * 7 * 100) / span + 3.5 * (100 / span)}%` }}>
              W{w}
            </span>
          ))}
          <span className="absolute right-0 translate-x-1/2 font-medium text-ink-muted">Race</span>
        </div>
      </div>
    </GlassCard>
  );
}
