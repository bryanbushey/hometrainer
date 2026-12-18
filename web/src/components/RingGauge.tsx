import { useId, type ReactNode } from 'react';

export interface RingGaugeProps {
  /** 0 to 100. */
  value: number;
  size?: number;
  thickness?: number;
  /** Text under the number inside the ring. */
  label?: ReactNode;
  /** Accessible description, e.g. "Readiness 57 out of 100". */
  title?: string;
}

/** Gradient arc gauge (270 degrees) with the value in the middle. */
export function RingGauge({ value, size = 168, thickness = 12, label, title }: RingGaugeProps) {
  const id = useId();
  const v = Math.max(0, Math.min(100, value));
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const sweep = 0.75; // 270 degrees
  const track = c * sweep;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title ?? `${Math.round(v)} out of 100`}>
        <defs>
          <linearGradient id={`${id}-g`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="var(--ring-from)" />
            <stop offset="1" stopColor="var(--ring-to)" />
          </linearGradient>
        </defs>
        <g transform={`rotate(135 ${size / 2} ${size / 2})`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--chart-muted)"
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${track} ${c}`}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#${id}-g)`}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${(track * v) / 100} ${c}`}
            style={{ transition: 'stroke-dasharray 600ms ease' }}
          />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-5xl font-semibold leading-none tracking-tight tabular">{Math.round(v)}</span>
        {label && <span className="mt-1 text-xs text-ink-muted">{label}</span>}
      </div>
    </div>
  );
}
