/**
 * Race plan page (workstream C3): the reel's "Sub-5:00 at Gulf Coast." screen.
 * Block timeline, this week's grid, zones as tested, and season races.
 */
import { useMemo, useState } from 'react';
import type { PlannedSession, RaceGoal } from '@hometrainer/shared';
import { Button, GlassCard, PageHeader } from '@/components';
import { BlockTimeline } from './components/BlockTimeline';
import { PhasesDialog } from './components/PhasesDialog';
import { RaceDialog } from './components/RaceDialog';
import { RacesCard } from './components/RacesCard';
import { SessionDialog, type SessionDraft } from './components/SessionDialog';
import { WeekGrid } from './components/WeekGrid';
import { ZonesCard } from './components/ZonesCard';
import { usePhases, usePlanSettings, useRaces, useSessions } from './hooks';
import {
  addDays,
  blockInfo,
  daysBetween,
  focusRace,
  localToday,
  monthDay,
  raceHeadline,
  weekStart,
  weekdayLong,
  type Units,
} from './lib';

export default function PlanPage() {
  const today = localToday();
  const [weekOffset, setWeekOffset] = useState(0);
  const [sessionDraft, setSessionDraft] = useState<SessionDraft | null>(null);
  const [raceDraft, setRaceDraft] = useState<Partial<RaceGoal> | null>(null);
  const [phasesOpen, setPhasesOpen] = useState(false);

  const races = useRaces();
  const settings = usePlanSettings();
  const units: Units = settings.data?.units ?? 'metric';
  const race = useMemo(() => focusRace(races.data ?? [], today), [races.data, today]);
  const phases = usePhases(race?.id);
  const block = useMemo(() => blockInfo(phases.data ?? [], race, today), [phases.data, race, today]);

  const shownWeek = addDays(weekStart(today), weekOffset * 7);
  const week = useSessions(shownWeek, addDays(shownWeek, 6));
  const tests = useSessions(block?.startDate ?? today, block?.endDate ?? today, 'test');

  const openSession = (s: PlannedSession) => setSessionDraft(s);
  const addSession = (date: string) => setSessionDraft({ date, sportGroup: 'run', kind: 'session' });

  const eyebrow = [weekdayLong(today), monthDay(today), block && block.weekNumber > 0 ? `Week ${block.weekNumber} of ${block.totalWeeks}` : null]
    .filter(Boolean)
    .join(' · ');
  const meta = race
    ? [
        race.name,
        monthDay(race.date),
        `${daysBetween(today, race.date)} days out`,
        block?.currentPhase ? `${block.currentPhase.name} phase` : block && today < block.startDate ? `Block starts ${monthDay(block.startDate)}` : null,
      ].filter((x): x is string => Boolean(x))
    : ['Set an A race and a block, then plan each week'];

  const loading = races.isLoading || settings.isLoading;
  const loadError = races.error ?? week.error;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={eyebrow}
        headline={loading ? '**Race plan**' : raceHeadline(race)}
        meta={meta}
        actions={
          <>
            <Button variant="ghost" onClick={() => setRaceDraft({ priority: race ? 'B' : 'A' })}>Add race</Button>
            <Button variant="primary" onClick={() => addSession(today)}>Add session</Button>
          </>
        }
      />

      {loadError && (
        <GlassCard label="Race plan">
          <p className="mt-2 text-sm text-ink-muted">Could not load your plan: {String((loadError as Error).message ?? loadError)}</p>
        </GlassCard>
      )}

      {!loading && !race && (
        <GlassCard label="Get started">
          <div className="mt-2 flex flex-col items-start gap-3">
            <p className="max-w-prose text-ink-muted">
              Add the race you are training for. Hometrainer builds a block of Base, Build, Peak and Taper weeks ending on race day, then
              ticks off each planned session when a matching Strava activity comes in.
            </p>
            <Button variant="primary" onClick={() => setRaceDraft({ priority: 'A' })}>Add your race</Button>
          </div>
        </GlassCard>
      )}

      {race && block && (
        <BlockTimeline
          race={race}
          phases={phases.data ?? []}
          tests={tests.data ?? []}
          block={block}
          today={today}
          onEditPhases={() => setPhasesOpen(true)}
          onOpenSession={openSession}
        />
      )}

      <WeekGrid
        weekStart={shownWeek}
        sessions={week.data ?? []}
        today={today}
        units={units}
        phaseName={block?.currentPhase?.name}
        onAdd={addSession}
        onOpen={openSession}
        onShiftWeek={(d) => setWeekOffset((o) => (d === 0 ? 0 : o + d))}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ZonesCard settings={settings.data} units={units} />
        <RacesCard races={races.data ?? []} focusId={race?.id} today={today} units={units} onAdd={() => setRaceDraft({ priority: race ? 'B' : 'A' })} onOpen={setRaceDraft} />
      </div>

      <SessionDialog draft={sessionDraft} units={units} onClose={() => setSessionDraft(null)} />
      <RaceDialog race={raceDraft} units={units} today={today} onClose={() => setRaceDraft(null)} />
      <PhasesDialog open={phasesOpen} race={race} phases={phases.data ?? []} onClose={() => setPhasesOpen(false)} />
    </div>
  );
}
