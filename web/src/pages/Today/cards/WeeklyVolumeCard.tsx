import type { SportGroup, TodayView } from '@hometrainer/shared';
import { BarSpark, Chip, GlassCard, SportIcon } from '@/components';
import { distanceText, duration, hours, localDate, sportLabel, weekday } from '@/lib/format';
import { useUnits } from '@/lib/units';

const groups: SportGroup[] = ['run', 'ride', 'swim', 'strength', 'other'];

export function WeeklyVolumeCard({ today, className }: { today: TodayView; className?: string }) {
  const units = useUnits();
  const w = today.weekVolume;
  const todayIdx = today.last7Days.findIndex((d) => d.date === today.date);
  const active = groups.filter((g) => w.bySport[g]?.count);
  return (
    <GlassCard
      label="Weekly volume"
      chip={<Chip>Since Monday</Chip>}
      hero={hours(w.total.movingTimeS)}
      unit="hrs"
      sub={`${distanceText(w.total.distanceM, units)} · ${w.total.count} session${w.total.count === 1 ? '' : 's'}`}
      className={className}
    >
      <p className="mb-1 text-xs text-ink-faint">Daily load, last 7 days</p>
      <BarSpark
        data={today.last7Days}
        valueKey="load"
        labelKey="date"
        height={110}
        highlightIndex={todayIdx >= 0 ? todayIdx : undefined}
        formatLabel={(d) => weekday(d, 'narrow')}
        formatTitle={(r) => localDate(r.date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
        formatValue={(v) => `Load ${Math.round(v)}`}
        ariaLabel="Daily training load, last 7 days"
      />
      {active.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-muted">
          {active.map((g) => (
            <li key={g} className="flex items-center gap-1.5">
              <SportIcon group={g} size={20} />
              <span>
                {sportLabel[g]} <span className="font-medium text-ink tabular">{duration(w.bySport[g].movingTimeS)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}
