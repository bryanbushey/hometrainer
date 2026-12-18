import type { DailyLoad } from '@hometrainer/shared';
import { Chip, GlassCard, type ChipTone } from '@/components';
import { signed } from '@/lib/format';

/** Common TSB bands (Coggan / TrainingPeaks style). */
export function formZone(tsb: number): { label: string; tone: ChipTone; note: string } {
  if (tsb > 25) return { label: 'Very fresh', tone: 'warn', note: 'Fitness may be fading.' };
  if (tsb > 5) return { label: 'Fresh', tone: 'good', note: 'Good day to race or test.' };
  if (tsb >= -10) return { label: 'Neutral', tone: 'good', note: 'Balanced training and recovery.' };
  if (tsb >= -30) return { label: 'Productive', tone: 'good', note: 'Building fitness. Watch sleep.' };
  return { label: 'High risk', tone: 'bad', note: 'Deep fatigue. Plan rest.' };
}

export function FormCard({ form, className }: { form: DailyLoad; className?: string }) {
  const z = formZone(form.tsb);
  // Map TSB -40..+30 onto the bar.
  const pct = Math.max(0, Math.min(100, ((form.tsb + 40) / 70) * 100));
  return (
    <GlassCard label="Form" chip={<Chip tone={z.tone}>{z.label}</Chip>} hero={signed(form.tsb)} unit="TSB" sub={z.note} className={className}>
      <div className="relative mt-auto h-2 rounded-full" style={{ background: 'var(--chart-muted)' }} aria-hidden>
        <div className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: `${pct}%`, background: 'var(--chart-ink)', borderColor: 'var(--card-bg)' }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-ink-faint" aria-hidden>
        <span>Fatigued</span>
        <span>Fresh</span>
      </div>
    </GlassCard>
  );
}
