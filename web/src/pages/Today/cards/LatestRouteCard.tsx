import type { TodayView } from '@hometrainer/shared';
import { Chip, GlassCard, RouteSketch, SportIcon } from '@/components';
import { clock, distance, elevation, localDate, paceOrSpeed } from '@/lib/format';
import { useUnits } from '@/lib/units';

export function LatestRouteCard({ today, className }: { today: TodayView; className?: string }) {
  const units = useUnits();
  const a = today.latestActivity;
  if (!a) {
    return (
      <GlassCard label="Latest route" className={className} source="Strava">
        <p className="text-sm text-ink-muted">No activities with a route yet. They show up here after your first sync.</p>
      </GlassCard>
    );
  }
  const polyline = today.latestActivityPolyline ?? a.summaryPolyline;
  const d = distance(a.distanceM, units, 2);
  const when = localDate(a.startDateLocal).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <GlassCard
      label="Latest route"
      chip={<Chip>{when}</Chip>}
      hero={d.value}
      unit={d.unit}
      sub={
        <span className="flex items-center gap-2">
          <SportIcon group={a.sportGroup} size={18} />
          <span className="truncate">{a.name}</span>
        </span>
      }
      source={[a.deviceName, 'Strava'].filter(Boolean).join(' · ')}
      className={className}
    >
      {polyline ? <RouteSketch polyline={polyline} height={120} title={`Route of ${a.name}`} /> : null}
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-ink-faint">Time</dt>
          <dd className="font-medium tabular">{clock(a.movingTimeS)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-faint">{a.sportGroup === 'ride' ? 'Speed' : 'Pace'}</dt>
          <dd className="font-medium tabular">{paceOrSpeed(a.sportGroup, a.averageSpeedMps, units) ?? '–'}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-faint">{a.averageHr ? 'Avg HR' : 'Climb'}</dt>
          <dd className="font-medium tabular">{a.averageHr ? `${Math.round(a.averageHr)} bpm` : elevation(a.elevationGainM, units)}</dd>
        </div>
      </dl>
    </GlassCard>
  );
}
