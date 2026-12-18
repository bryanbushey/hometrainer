import { useEffect, useState } from 'react';
import type { RaceGoal, TrainingPhase } from '@hometrainer/shared';
import { Button } from '@/components';
import { useDelete, useSave } from '../hooks';
import {
  daysBetween,
  distanceUnit,
  formatDuration,
  fromDistanceInput,
  generateBlock,
  parseDuration,
  toDistanceInput,
  type Units,
} from '../lib';
import { Dialog, Field, errorText, inputClass } from './Dialog';

export function RaceDialog(props: {
  race: Partial<RaceGoal> | null;
  units: Units;
  today: string;
  onClose: () => void;
}) {
  const { race, units, today, onClose } = props;
  const save = useSave<RaceGoal>('races');
  const savePhase = useSave<TrainingPhase>('phases');
  const del = useDelete('races');
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [sport, setSport] = useState<RaceGoal['sport']>('run');
  const [priority, setPriority] = useState<RaceGoal['priority']>('A');
  const [distance, setDistance] = useState('');
  const [target, setTarget] = useState('');
  const [buildBlock, setBuildBlock] = useState(true);
  const [weeks, setWeeks] = useState('16');
  const [localError, setLocalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!race) return;
    setName(race.name ?? '');
    setDate(race.date ?? '');
    setSport(race.sport ?? 'run');
    setPriority(race.priority ?? 'A');
    setDistance(race.distanceM ? String(Math.round(toDistanceInput(race.distanceM, units) * 100) / 100) : '');
    setTarget(race.targetTimeS ? formatDuration(race.targetTimeS) : '');
    setBuildBlock(race.id == null);
    setLocalError(null);
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [race]);

  // Suggest block length from weeks to race day (4 to 30).
  useEffect(() => {
    if (race?.id == null && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setWeeks(String(Math.min(30, Math.max(4, Math.floor(daysBetween(today, date) / 7) + 1))));
    }
  }, [date, race?.id, today]);

  const isEdit = race?.id != null;

  const submit = async () => {
    setLocalError(null);
    if (!name.trim()) return setLocalError('Give the race a name.');
    if (!date) return setLocalError('Pick the race date.');
    const targetS = target.trim() ? parseDuration(target.includes(':') ? target : `${target}:00:00`) : undefined;
    if (target.trim() && !targetS) return setLocalError('Target time should look like 5:00:00 or 1:45:00.');
    const dist = distance.trim() ? Number(distance) : undefined;
    if (dist != null && !(dist > 0)) return setLocalError('Distance should be a number.');
    const w = Number(weeks);
    if (!isEdit && buildBlock && !(w >= 4 && w <= 52)) return setLocalError('Block length should be 4 to 52 weeks.');
    setBusy(true);
    try {
      const saved = await save.mutateAsync({
        id: race?.id,
        name: name.trim(),
        date,
        sport,
        priority,
        distanceM: dist != null ? Math.round(fromDistanceInput(dist, units)) : undefined,
        targetTimeS: targetS,
      });
      if (!isEdit && buildBlock) {
        for (const phase of generateBlock(saved, w)) await savePhase.mutateAsync(phase);
      }
      onClose();
    } catch (e) {
      setLocalError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={race != null}
      title={isEdit ? 'Edit race' : 'Add a race'}
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={localError ?? errorText(del.error)}
      extraActions={
        isEdit && (
          <Button type="button" variant="ghost" onClick={() => del.mutate(race!.id!, { onSuccess: onClose })}>
            Delete race
          </Button>
        )
      }
    >
      <Field label="Race">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Gulf Coast 70.3" autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <input type="date" className={inputClass} value={date} min={isEdit ? undefined : today} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Priority" hint="A is the race your block builds to">
          <select className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value as RaceGoal['priority'])}>
            <option value="A">A race</option>
            <option value="B">B race</option>
            <option value="C">C race</option>
          </select>
        </Field>
        <Field label="Sport">
          <select className={inputClass} value={sport} onChange={(e) => setSport(e.target.value as RaceGoal['sport'])}>
            <option value="run">Run</option>
            <option value="ride">Bike</option>
            <option value="triathlon">Triathlon</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label={`Distance (${distanceUnit(units)})`}>
          <input className={inputClass} value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="Optional" inputMode="decimal" />
        </Field>
        <Field label="Target time" hint="h:mm:ss, shown in the headline">
          <input className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)} placeholder="5:00:00" />
        </Field>
      </div>
      {!isEdit && (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-[var(--card-border)] p-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={buildBlock} onChange={(e) => setBuildBlock(e.target.checked)} />
            Build a training block ending on race day
          </label>
          {buildBlock && (
            <Field label="Weeks" className="w-24">
              <input className={inputClass} value={weeks} onChange={(e) => setWeeks(e.target.value)} inputMode="numeric" />
            </Field>
          )}
          {buildBlock && (
            <p className="w-full text-xs text-ink-faint">
              Splits into Base, Build, Peak and Taper. You can change every phase afterwards.
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}
