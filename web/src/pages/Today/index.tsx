import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import type { TodayView, TrainingPhase } from '@hometrainer/shared';
import { Button, ErrorCard, PageHeader, Skeleton } from '@/components';
import { useLoad, usePhases, useRunSync, useSyncStatus, useToday } from '@/lib/hooks';
import { addDays, localDate, relativeTime, signed } from '@/lib/format';
import { ReadinessCard } from './cards/ReadinessCard';
import { WeeklyVolumeCard } from './cards/WeeklyVolumeCard';
import { LatestRouteCard } from './cards/LatestRouteCard';
import { TrainingLoadCard } from './cards/TrainingLoadCard';
import { FormCard } from './cards/FormCard';
import { NextSessionCard } from './cards/NextSessionCard';
import { RaceCountdownCard } from './cards/RaceCountdownCard';
import { StreakCard } from './cards/StreakCard';
import { blockWeek, emphasise } from './helpers';

function eyebrow(today: TodayView, phases: TrainingPhase[] | undefined) {
  const d = localDate(today.date);
  return [
    d.toLocaleDateString(undefined, { weekday: 'long' }),
    d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    blockWeek(today, phases),
  ]
    .filter(Boolean)
    .join(' · ');
}

const statusText: Record<TodayView['readiness']['label'], string> = {
  fresh: 'fresh',
  'on track': 'productive',
  tired: 'strained',
  overreaching: 'overreaching',
  detraining: 'detraining',
};

export default function TodayPage() {
  const today = useToday();
  const date = today.data?.date;
  const load = useLoad(date ? addDays(date, -41) : undefined, date);
  const phases = usePhases();
  const sync = useSyncStatus({ poll: true });
  const runSync = useRunSync();

  if (today.isPending) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-28" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
          <Skeleton className="xl:col-span-4 xl:row-span-2" />
          <Skeleton className="xl:col-span-4" />
          <Skeleton className="xl:col-span-4" />
          <Skeleton className="md:col-span-2 xl:col-span-8" />
        </div>
      </div>
    );
  }
  if (today.isError) return <ErrorCard error={today.error} />;

  const t = today.data;
  const syncing = runSync.isPending || sync.data?.state === 'syncing' || sync.data?.state === 'backfilling';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={eyebrow(t, phases.data)}
        headline={`${emphasise(t.readiness.headline)} **Readiness is** ${t.readiness.score}.`}
        meta={[
          `Fitness ${Math.round(t.form.ctl)}`,
          `Fatigue ${Math.round(t.form.atl)}`,
          `Form ${signed(t.form.tsb)}`,
          `Training status: ${statusText[t.readiness.label] ?? t.readiness.label}`,
          sync.data?.lastSyncAt ? `Synced ${relativeTime(sync.data.lastSyncAt)}` : undefined,
        ]}
        actions={
          <>
            <Button
              onClick={() => runSync.mutate()}
              disabled={syncing}
              icon={<RefreshCw aria-hidden size={15} className={syncing ? 'animate-spin' : ''} />}
            >
              {syncing ? 'Syncing…' : 'Sync now'}
            </Button>
            {t.nextSession && (
              <Link
                to="/plan"
                className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-medium text-accent-contrast transition hover:brightness-110"
              >
                Next: {t.nextSession.title}
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <ReadinessCard readiness={t.readiness} className="md:row-span-2 xl:col-span-4" />
        <WeeklyVolumeCard today={t} className="xl:col-span-4" />
        <LatestRouteCard today={t} className="xl:col-span-4" />
        <TrainingLoadCard series={load.data} today={t} className="md:col-span-2 xl:col-span-8" />
        <FormCard form={t.form} className="xl:col-span-3" />
        <NextSessionCard today={t} className="xl:col-span-3" />
        <RaceCountdownCard today={t} className="xl:col-span-3" />
        <StreakCard today={t} series={load.data} className="xl:col-span-3" />
      </div>
    </div>
  );
}
