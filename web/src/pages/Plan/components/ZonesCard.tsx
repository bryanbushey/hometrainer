import { useState } from 'react';
import type { AthleteSettings } from '@hometrainer/shared';
import { Button, Chip, GlassCard } from '@/components';
import { useSaveSettings } from '../hooks';
import { formatDuration, formatPace, paceUnit, parseDuration, parsePace, type Units } from '../lib';
import { errorText, inputClass } from './Dialog';

type Key = 'ftpWatts' | 'thresholdPaceSecPerKm' | 'lthr' | 'swimCssSecPer100m';

/** "Zones as tested": the thresholds every zone is built from. Prefilled from Strava via settings; editable here. */
export function ZonesCard(props: { settings: AthleteSettings | undefined; units: Units }) {
  const { settings, units } = props;
  const save = useSaveSettings();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<Key, string>>({ ftpWatts: '', thresholdPaceSecPerKm: '', lthr: '', swimCssSecPer100m: '' });
  const [error, setError] = useState<string | null>(null);

  const rows: { key: Key; label: string; value?: string; unit: string; placeholder: string }[] = [
    { key: 'ftpWatts', label: 'Bike FTP', value: settings?.ftpWatts?.toString(), unit: 'W', placeholder: '226' },
    {
      key: 'thresholdPaceSecPerKm',
      label: 'Run threshold',
      value: settings?.thresholdPaceSecPerKm ? formatPace(settings.thresholdPaceSecPerKm, units) : undefined,
      unit: paceUnit(units),
      placeholder: units === 'imperial' ? '7:06' : '4:25',
    },
    { key: 'lthr', label: 'Threshold HR', value: settings?.lthr?.toString(), unit: 'bpm', placeholder: '167' },
    {
      key: 'swimCssSecPer100m',
      label: 'Swim CSS',
      value: settings?.swimCssSecPer100m ? formatDuration(settings.swimCssSecPer100m) : undefined,
      unit: '/100 m',
      placeholder: '2:07',
    },
  ];
  const known = rows.filter((r) => r.value).length;

  const startEdit = () => {
    setDraft(Object.fromEntries(rows.map((r) => [r.key, r.value ?? ''])) as Record<Key, string>);
    setError(null);
    setEditing(true);
  };

  const submit = () => {
    const out: Partial<AthleteSettings> = {};
    const int = (v: string, min: number, max: number) => {
      const n = Number(v);
      return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
    };
    if (draft.ftpWatts.trim()) out.ftpWatts = int(draft.ftpWatts, 50, 700);
    if (draft.lthr.trim()) out.lthr = int(draft.lthr, 80, 230);
    if (draft.thresholdPaceSecPerKm.trim()) out.thresholdPaceSecPerKm = parsePace(draft.thresholdPaceSecPerKm, units) ?? NaN;
    if (draft.swimCssSecPer100m.trim()) out.swimCssSecPer100m = parseDuration(draft.swimCssSecPer100m.includes(':') ? draft.swimCssSecPer100m : `${draft.swimCssSecPer100m}:00`) ?? NaN;
    const bad = Object.entries(out).find(([, v]) => Number.isNaN(v));
    if (bad) return setError(`Check ${rows.find((r) => r.key === bad[0])?.label}.`);
    if (!settings) return setError('Settings have not loaded yet.');
    save.mutate({ ...settings, ...out }, { onSuccess: () => setEditing(false), onError: (e) => setError(errorText(e)) });
  };

  return (
    <GlassCard
      label="Zones as tested"
      chip={<Chip tone={known === rows.length ? 'good' : 'warn'}>{`${known} of ${rows.length} set`}</Chip>}
      source={
        <span className="flex items-center justify-between gap-2">
          <span>Prefilled from Strava · used for training load</span>
          {editing ? (
            <span className="flex gap-1">
              <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              <Button variant="primary" onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
            </span>
          ) : (
            <Button variant="ghost" onClick={startEdit}>Edit</Button>
          )}
        </span>
      }
    >
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-5">
        {rows.map((r) => (
          <div key={r.key} className="flex flex-col gap-1">
            <dt className="text-xs uppercase tracking-wider text-ink-muted">{r.label}</dt>
            <dd className="flex items-baseline gap-1.5">
              {editing ? (
                <input
                  aria-label={r.label}
                  className={`${inputClass} w-24 py-1 text-lg`}
                  value={draft[r.key]}
                  placeholder={r.placeholder}
                  onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))}
                />
              ) : (
                <span className={`text-3xl font-semibold tabular-nums ${r.value ? 'text-ink' : 'text-ink-faint'}`}>{r.value ?? '—'}</span>
              )}
              <span className="text-sm text-ink-muted">{r.unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      {error && <p role="alert" className="mt-3 text-sm text-[var(--bad,#f87171)]">{error}</p>}
    </GlassCard>
  );
}
