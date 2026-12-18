import { useEffect, useState } from 'react';
import type { RaceGoal, TrainingPhase } from '@hometrainer/shared';
import { Button } from '@/components';
import { useDelete, useSave } from '../hooks';
import { addDays, phaseColor } from '../lib';
import { Dialog, errorText, inputClass } from './Dialog';

type Row = Partial<TrainingPhase> & { key: string };

export function PhasesDialog(props: {
  open: boolean;
  race: RaceGoal | undefined;
  phases: TrainingPhase[];
  onClose: () => void;
}) {
  const { open, race, phases, onClose } = props;
  const save = useSave<TrainingPhase>('phases');
  const del = useDelete('phases');
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setRows(phases.map((p) => ({ ...p, key: String(p.id) })));
      setError(null);
    }
  }, [open, phases]);

  const set = (key: string, patch: Partial<TrainingPhase>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRow = () => {
    const last = rows[rows.length - 1];
    const start = last?.endDate ? addDays(last.endDate, 1) : race?.date ?? '';
    setRows((rs) => [...rs, { key: `new-${Date.now()}`, name: 'Recovery', startDate: start, endDate: start ? addDays(start, 6) : '' }]);
  };

  const submit = async () => {
    if (!race) return;
    for (const r of rows) {
      if (!r.name?.trim() || !r.startDate || !r.endDate) return setError('Every phase needs a name, start and end.');
      if (r.endDate < r.startDate) return setError(`${r.name} ends before it starts.`);
    }
    setBusy(true);
    setError(null);
    try {
      const keep = new Set(rows.map((r) => r.id).filter(Boolean));
      for (const p of phases) if (!keep.has(p.id)) await del.mutateAsync(p.id);
      for (const r of rows) {
        const before = phases.find((p) => p.id === r.id);
        const changed =
          !before || before.name !== r.name || before.startDate !== r.startDate || before.endDate !== r.endDate || (before.focus ?? '') !== (r.focus ?? '');
        if (changed)
          await save.mutateAsync({
            id: r.id,
            raceGoalId: race.id,
            name: r.name!.trim(),
            startDate: r.startDate,
            endDate: r.endDate,
            focus: r.focus?.trim() || undefined,
          });
      }
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} title={`Phases · ${race?.name ?? ''}`} onClose={onClose} onSubmit={submit} busy={busy} error={error}
      extraActions={<Button type="button" variant="ghost" onClick={addRow}>Add phase</Button>}>
      <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto pr-1">
        {rows.length === 0 && <p className="text-sm text-ink-muted">No phases yet. Add one, or delete and re-add the race to build a block.</p>}
        {rows.map((r) => (
          <div key={r.key} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-lg border border-[var(--card-border)] p-2">
            <span className="h-8 w-1.5 rounded-full" style={{ background: phaseColor(r.name ?? '') }} aria-hidden />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
              <input aria-label="Phase name" className={inputClass} value={r.name ?? ''} onChange={(e) => set(r.key, { name: e.target.value })} />
              <input aria-label="Start date" type="date" className={inputClass} value={r.startDate ?? ''} onChange={(e) => set(r.key, { startDate: e.target.value })} />
              <input aria-label="End date" type="date" className={inputClass} value={r.endDate ?? ''} onChange={(e) => set(r.key, { endDate: e.target.value })} />
              <input aria-label="Focus" className={`${inputClass} col-span-2 sm:col-span-3`} value={r.focus ?? ''} placeholder="Focus (optional)" onChange={(e) => set(r.key, { focus: e.target.value })} />
            </div>
            <Button type="button" variant="ghost" aria-label={`Remove ${r.name}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
              ✕
            </Button>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
