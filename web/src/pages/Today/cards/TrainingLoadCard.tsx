import type { DailyLoad, TodayView } from '@hometrainer/shared';
import { Chip, GlassCard, LineSpark } from '@/components';
import { monthDay, signed } from '@/lib/format';

const series = [
  { key: 'ctl', name: 'Fitness (CTL)', color: 'var(--chart-ink)' },
  { key: 'atl', name: 'Fatigue (ATL)', color: 'var(--fatigue)', dashed: true },
];

export function TrainingLoadCard({ series: data, today, className }: { series?: DailyLoad[]; today: TodayView; className?: string }) {
  const rows = data ?? [];
  const first = rows[0];
  const change = first ? today.form.ctl - first.ctl : 0;
  return (
    <GlassCard
      label="Training load"
      chip={<Chip>{rows.length || 42} days</Chip>}
      hero={Math.round(today.form.ctl)}
      unit="fitness"
      sub={first ? `${signed(change, 1)} over ${rows.length} days` : undefined}
      source="Load from power, heart rate or pace · Strava"
      className={className}
    >
      <ul className="mb-2 flex gap-4 text-xs text-ink-muted" aria-label="Legend">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <svg width="16" height="4" aria-hidden>
              <line x1="0" y1="2" x2="16" y2="2" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '4 3' : undefined} />
            </svg>
            {s.name}
          </li>
        ))}
      </ul>
      {rows.length ? (
        <LineSpark
          data={rows}
          series={series}
          xKey="date"
          height={180}
          showYAxis
          formatX={(d) => monthDay(d)}
          formatY={(v) => String(Math.round(v))}
          ariaLabel="Fitness and fatigue over the last 42 days"
        />
      ) : (
        <div className="h-[180px] animate-pulse rounded-xl bg-accent-soft" />
      )}
    </GlassCard>
  );
}
