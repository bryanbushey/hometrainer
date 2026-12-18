import { useEffect, useState } from 'react';
import type { PlannedSession, SportGroup } from '@hometrainer/shared';
import { Button } from '@/components';
import { useDelete, useSave } from '../hooks';
import {
  SPORT_LABEL,
  distanceUnit,
  formatDuration,
  fromDistanceInput,
  parseDuration,
  toDistanceInput,
  weekdayLong,
  monthDay,
  type Units,
} from '../lib';
import { Dialog, Field, errorText, inputClass } from './Dialog';

const GROUPS: SportGroup[] = ['run', 'ride', 'swim', 'strength', 'other'];

export type SessionDraft = Partial<PlannedSession> & { date: string };

export function SessionDialog(props: { draft: SessionDraft | null; units: Units; onClose: () => void }) {
  const { draft, units, onClose } = props;
  const save = useSave<PlannedSession>('sessions');
  const del = useDelete('sessions');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [sport, setSport] = useState<SportGroup>('run');
  const [kind, setKind] = useState<'session' | 'test'>('session');
  const [intensity, setIntensity] = useState<'' | 'easy' | 'moderate' | 'hard'>('');
  const [duration, setDuration] = useState('');
  const [distance, setDistance] = useState('');
  const [description, setDescription] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!draft) return;
    setTitle(draft.title ?? '');
    setDate(draft.date);
    setSport(draft.sportGroup ?? 'run');
    setKind(draft.kind ?? 'session');
    setIntensity(draft.intensity ?? '');
    setDuration(draft.plannedDurationS ? formatDuration(draft.plannedDurationS) : '');
    setDistance(draft.plannedDistanceM ? String(Math.round(toDistanceInput(draft.plannedDistanceM, units, draft.sportGroup) * 10) / 10) : '');
    setDescription(draft.description ?? '');
    setLocalError(null);
    save.reset();
    del.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const isEdit = draft?.id != null;

  const submit = () => {
    const durS = duration.trim() ? parseDuration(duration) : undefined;
    if (duration.trim() && durS == null) return setLocalError('Duration should look like 45, 1:15:00 or 75:00.');
    const dist = distance.trim() ? Number(distance) : undefined;
    if (dist != null && !(dist >= 0)) return setLocalError('Distance should be a number.');
    if (!title.trim()) return setLocalError('Give the session a name.');
    save.mutate(
      {
        id: draft?.id,
        date,
        title: title.trim(),
        sportGroup: sport,
        kind,
        intensity: intensity || undefined,
        plannedDurationS: durS,
        plannedDistanceM: dist != null ? Math.round(fromDistanceInput(dist, units, sport)) : undefined,
        description: description.trim() || undefined,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog
      open={draft != null}
      title={isEdit ? 'Edit session' : `Add session · ${draft ? `${weekdayLong(draft.date)} ${monthDay(draft.date)}` : ''}`}
      onClose={onClose}
      onSubmit={submit}
      busy={save.isPending}
      error={localError ?? errorText(save.error) ?? errorText(del.error)}
      extraActions={
        isEdit && (
          <Button type="button" variant="ghost" onClick={() => del.mutate(draft!.id!, { onSuccess: onClose })}>
            Delete
          </Button>
        )
      }
    >
      <Field label="Session">
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Zwift VO2 6x3" autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Sport">
          <select className={inputClass} value={sport} onChange={(e) => setSport(e.target.value as SportGroup)}>
            {GROUPS.map((g) => (
              <option key={g} value={g}>
                {SPORT_LABEL[g]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Duration" hint="Minutes, or h:mm:ss">
          <input className={inputClass} value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="1:00:00" inputMode="numeric" />
        </Field>
        <Field label={`Distance (${distanceUnit(units, sport)})`}>
          <input className={inputClass} value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="Optional" inputMode="decimal" />
        </Field>
        <Field label="Effort">
          <select className={inputClass} value={intensity} onChange={(e) => setIntensity(e.target.value as typeof intensity)}>
            <option value="">Not set</option>
            <option value="easy">Easy</option>
            <option value="moderate">Moderate</option>
            <option value="hard">Hard</option>
          </select>
        </Field>
        <Field label="Type">
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as 'session' | 'test')}>
            <option value="session">Training session</option>
            <option value="test">Test (FTP, time trial, CSS)</option>
          </select>
        </Field>
      </div>
      <Field label="Notes">
        <textarea className={`${inputClass} min-h-20`} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="6 x 3 min at 120% FTP, 3 min easy between" />
      </Field>
      {isEdit && draft?.completedActivityId != null && (
        <p className="text-xs text-ink-muted">
          Done: matched to a Strava activity {draft.matchedBy === 'auto' ? 'on the same day and sport' : 'you picked'}.
        </p>
      )}
    </Dialog>
  );
}
