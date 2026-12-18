/**
 * Training page (workstream C2): the reel's "Workouts" page rebuilt from
 * Strava data. "12 sessions. Every one logged."
 */
import { useCallback, useMemo, useState } from 'react';
import type { Activity } from '@hometrainer/shared';
import { ErrorCard, PageHeader } from '@/components';
import { ActivityDrawer } from './ActivityDrawer';
import { GearCard, LoadMixCard, RecordsCard, VolumeCard } from './cards';
import { headlineFor } from './headline';
import { SessionList } from './SessionList';
import { useGear, useRecords, useWeekly } from '@/lib/hooks';
import { useUnits } from '@/lib/units';
import { today, useActivitiesSince } from './data';
import { addDays, distance, distanceUnit, elevation, elevationUnit, hours, localDate } from './format';
import './c2.css';

const EYEBROW = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

export default function TrainingPage() {
  const units = useUnits();
  const now = today();
  const from28 = addDays(now, -27);
  const yearAgo = addDays(now, -365);

  const acts = useActivitiesSince(yearAgo);
  const weekly = useWeekly(16);
  const records = useRecords();
  const gear = useGear();

  const [open, setOpen] = useState<Activity | null>(null);
  const close = useCallback(() => setOpen(null), []);

  const all = acts.data ?? [];
  const last28 = useMemo(() => all.filter((a) => a.startDateLocal.slice(0, 10) >= from28), [all, from28]);
  const totals = useMemo(() => last28.reduce((t, a) => ({
    time: t.time + a.movingTimeS, dist: t.dist + a.distanceM, elev: t.elev + a.elevationGainM, load: t.load + (a.trainingLoad ?? 0),
  }), { time: 0, dist: 0, elev: 0, load: 0 }), [last28]);

  const openById = (id: number) => { const a = all.find((x) => x.id === id); if (a) setOpen(a); };

  const eyebrow = `${EYEBROW.format(localDate(from28))} – ${EYEBROW.format(localDate(now))} · Last 28 days`;
  const meta = acts.data ? [
    `${hours(totals.time)} hrs`,
    `${Number(distance(totals.dist, units, 0)).toLocaleString()} ${distanceUnit(units)}`,
    `${elevation(totals.elev, units)} ${elevationUnit(units)} climbed`,
    ...(totals.load > 0 ? [`Load ${Math.round(totals.load).toLocaleString()}`] : []),
  ] : undefined;

  return (
    <div className="c2-page">
      <PageHeader eyebrow={eyebrow} headline={acts.data ? headlineFor(last28.length) : '**Training** loading…'} meta={meta} />
      {acts.error && <ErrorCard error={acts.error} />}

      <div className="c2-grid">
        <div className="c2-span-7 c2-col">
          {acts.data && <SessionList activities={all} units={units} onOpen={setOpen} rangeLabel="Last 12 months" />}
          {records.data && <RecordsCard records={records.data} units={units} onOpen={openById} />}
        </div>
        <div className="c2-span-5 c2-col">
          {acts.data && <LoadMixCard activities={last28} />}
          {weekly.data && acts.data && <VolumeCard weekly={weekly.data} activities={all} units={units} />}
          {gear.data && <GearCard gear={gear.data} units={units} />}
        </div>
      </div>

      {open && <ActivityDrawer activity={open} units={units} onClose={close} />}
    </div>
  );
}
