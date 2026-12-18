import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { TooltipPill } from './TooltipPill';

export interface LineSeries {
  key: string;
  name: string;
  /** Any CSS colour; defaults to --chart-ink for the first series and --chart-muted after. */
  color?: string;
  dashed?: boolean;
}

export interface LineSparkProps<T> {
  data: T[];
  series: LineSeries[];
  xKey: keyof T & string;
  height?: number;
  formatY?: (v: number) => string;
  formatX?: (v: string) => string;
  /** Show a small y-axis with 3 ticks. Off by default (reel style). */
  showYAxis?: boolean;
  ariaLabel?: string;
}

/** Thin lines, no grid, crosshair + tooltip pill on hover. One y-scale only. */
export function LineSpark<T extends object>({
  data,
  series,
  xKey,
  height = 160,
  formatY = (v) => String(Math.round(v)),
  formatX = (v) => v,
  showYAxis = false,
  ariaLabel,
}: LineSparkProps<T>) {
  const colorOf = (s: LineSeries, i: number) => s.color ?? (i === 0 ? 'var(--chart-ink)' : 'var(--text-faint)');
  return (
    <div style={{ height }} role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: showYAxis ? 0 : 4 }}>
          <XAxis
            dataKey={xKey as string}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
            tickFormatter={formatX}
            minTickGap={32}
          />
          <YAxis
            hide={!showYAxis}
            width={32}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
            tickFormatter={(v: number) => formatY(v)}
            tickCount={3}
            domain={['auto', 'auto']}
          />
          <Tooltip
            cursor={{ stroke: 'var(--text-faint)', strokeWidth: 1, strokeDasharray: '3 3' }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              return (
                <TooltipPill
                  title={formatX(String(label))}
                  rows={payload.map((p, i) => ({
                    label: series.find((s) => s.key === p.dataKey)?.name ?? String(p.dataKey),
                    value: formatY(Number(p.value)),
                    color: colorOf(series.find((s) => s.key === p.dataKey) ?? series[i], i),
                  }))}
                />
              );
            }}
          />
          {series.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={colorOf(s, i)}
              strokeWidth={2}
              strokeDasharray={s.dashed ? '4 4' : undefined}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card-bg)', fill: colorOf(s, i) }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
