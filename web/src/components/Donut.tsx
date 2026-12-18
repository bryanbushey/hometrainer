import { useState } from 'react';

export interface DonutSegment {
  label: string;
  value: number;
  /** Defaults to the categorical sport palette in order. */
  color?: string;
}

const fallback = ['var(--sport-run)', 'var(--sport-ride)', 'var(--sport-swim)', 'var(--sport-strength)', 'var(--sport-other)'];

/** Donut with a 2px gap between segments, centre label and a legend with percentages. */
export function Donut({ segments, size = 140, thickness = 16, centerLabel }: { segments: DonutSegment[]; size?: number; thickness?: number; centerLabel?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = segments.length > 1 ? 2 : 0;
  let offset = 0;
  const active = hover !== null ? segments[hover] : undefined;
  return (
    <div className="flex items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={segments.map((s) => `${s.label} ${Math.round((s.value / total) * 100)}%`).join(', ')}>
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {segments.map((s, i) => {
              const len = (s.value / total) * c;
              const el = (
                <circle
                  key={s.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color ?? fallback[i % fallback.length]}
                  strokeWidth={hover === i ? thickness + 3 : thickness}
                  strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                  strokeDashoffset={-offset}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  style={{ transition: 'stroke-width 120ms ease' }}
                />
              );
              offset += len;
              return el;
            })}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-xl font-semibold tabular">
            {active ? `${Math.round((active.value / total) * 100)}%` : centerLabel}
          </span>
          {active && <span className="text-[11px] text-ink-muted">{active.label}</span>}
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {segments.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: s.color ?? fallback[i % fallback.length] }} />
            <span className="truncate text-ink-muted">{s.label}</span>
            <span className="ml-auto font-medium tabular">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
