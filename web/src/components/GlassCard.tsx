import type { ReactNode } from 'react';

export interface GlassCardProps {
  /** Small uppercase label, top left. */
  label: string;
  /** Chip or other small element, top right (period or status). */
  chip?: ReactNode;
  /** Big number. */
  hero?: ReactNode;
  /** Small unit next to the hero number. */
  unit?: string;
  /** Line under the hero number. */
  sub?: ReactNode;
  /** Muted footer, e.g. "Strava · estimated from training load". */
  source?: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** The frosted card every dashboard tile sits in. */
export function GlassCard({ label, chip, hero, unit, sub, source, className = '', children }: GlassCardProps) {
  return (
    <section className={`glass rise flex min-w-0 flex-col p-5 ${className}`} aria-label={label}>
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{label}</h2>
        {chip}
      </header>
      {hero !== undefined && (
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-display text-4xl font-semibold leading-none tracking-tight tabular">{hero}</span>
          {unit && <span className="text-sm text-ink-muted">{unit}</span>}
        </div>
      )}
      {sub && <div className="mt-1.5 text-sm text-ink-muted">{sub}</div>}
      {children && <div className="mt-4 flex min-h-0 flex-1 flex-col">{children}</div>}
      {source && <footer className="mt-4 text-xs text-ink-faint">{source}</footer>}
    </section>
  );
}
