import type { DailyLoad, TodayView } from '@hometrainer/shared';
import { Chip, GlassCard } from '@/components';
import { localDate } from '@/lib/format';

export function StreakCard({ today, series, className }: { today: TodayView; series?: DailyLoad[]; className?: string }) {
  const days = (series ?? []).slice(-14);
  return (
    <GlassCard
      label="Streak"
      chip={<Chip>14 days</Chip>}
      hero={today.streakDays}
      unit={today.streakDays === 1 ? 'day' : 'days'}
      sub="in a row with training"
      className={className}
    >
      {days.length > 0 && (
        <ol className="mt-auto flex gap-1" aria-label="Training days, last 14 days">
          {days.map((d) => {
            const on = d.load > 0;
            const label = `${localDate(d.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}: ${on ? 'trained' : 'rest'}`;
            return (
              <li
                key={d.date}
                title={label}
                aria-label={label}
                className="h-6 flex-1 rounded-[4px]"
                style={{ background: on ? 'var(--chart-ink)' : 'var(--chart-muted)', opacity: on ? 0.9 : 1 }}
              />
            );
          })}
        </ol>
      )}
    </GlassCard>
  );
}
