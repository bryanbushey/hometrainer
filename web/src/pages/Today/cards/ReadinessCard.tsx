import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import type { Readiness } from '@hometrainer/shared';
import { Chip, GlassCard, RingGauge, StatRow, type ChipTone } from '@/components';

const tone: Record<Readiness['label'], ChipTone> = {
  fresh: 'good',
  'on track': 'good',
  tired: 'warn',
  overreaching: 'bad',
  detraining: 'warn',
};

const impactIcon = {
  up: { Icon: ArrowUp, text: 'helps readiness' },
  down: { Icon: ArrowDown, text: 'lowers readiness' },
  neutral: { Icon: Minus, text: 'neutral' },
} as const;

export function ReadinessCard({ readiness, className }: { readiness: Readiness; className?: string }) {
  return (
    <GlassCard
      label="Readiness"
      chip={<Chip tone={tone[readiness.label] ?? 'default'}>{readiness.label[0].toUpperCase() + readiness.label.slice(1)}</Chip>}
      source="Estimated from training load, not HRV · Strava"
      className={className}
    >
      <div className="flex flex-1 items-center justify-center py-2">
        <RingGauge value={readiness.score} size={184} label="of 100" title={`Readiness ${readiness.score} out of 100`} />
      </div>
      <div className="mt-4">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-faint">What moves it</p>
        {readiness.factors.map((f) => {
          const { Icon, text } = impactIcon[f.impact] ?? impactIcon.neutral;
          return (
            <StatRow
              key={f.name}
              label={f.name}
              value={f.value}
              icon={
                <span className="flex size-5 items-center justify-center rounded-full bg-accent-soft" title={text}>
                  <Icon aria-hidden size={12} />
                  <span className="sr-only">{text}</span>
                </span>
              }
            />
          );
        })}
      </div>
    </GlassCard>
  );
}
