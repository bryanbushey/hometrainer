import { ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import { TooltipPill } from './TooltipPill';

export interface BubblePoint {
  x: number;
  y: number;
  /** Bubble size. */
  z?: number;
  label?: string;
}

export interface BubbleSeries {
  name: string;
  color?: string;
  points: BubblePoint[];
}

/** Dot/bubble scatter. Keep to three series or fewer so colours stay distinguishable. */
export function BubbleScatter({
  series,
  height = 160,
  formatX = (v) => String(v),
  formatY = (v) => String(v),
  ariaLabel,
}: {
  series: BubbleSeries[];
  height?: number;
  formatX?: (v: number) => string;
  formatY?: (v: number) => string;
  ariaLabel?: string;
}) {
  const palette = ['var(--sport-run)', 'var(--sport-ride)', 'var(--sport-swim)'];
  return (
    <div style={{ height }} role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis type="number" dataKey="x" tickLine={false} axisLine={false} tick={{ fill: 'var(--text-faint)', fontSize: 11 }} tickFormatter={formatX} domain={['auto', 'auto']} />
          <YAxis type="number" dataKey="y" hide domain={['auto', 'auto']} />
          <ZAxis type="number" dataKey="z" range={[40, 400]} />
          <Tooltip
            cursor={false}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as BubblePoint;
              return <TooltipPill title={p.label} rows={[{ label: 'x', value: formatX(p.x) }, { label: 'y', value: formatY(p.y) }]} />;
            }}
          />
          {series.map((s, i) => (
            <Scatter key={s.name} name={s.name} data={s.points} fill={s.color ?? palette[i % palette.length]} fillOpacity={0.8} stroke="var(--card-bg)" strokeWidth={2} isAnimationActive={false} />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
