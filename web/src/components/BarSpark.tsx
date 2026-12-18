import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { TooltipPill } from './TooltipPill';

export interface BarSparkProps<T> {
  data: T[];
  valueKey: keyof T & string;
  labelKey: keyof T & string;
  height?: number;
  /** Bar drawn in the accent colour (e.g. today). */
  highlightIndex?: number;
  formatValue?: (v: number) => string;
  formatLabel?: (v: string) => string;
  /** Tooltip title per bar; defaults to the label. */
  formatTitle?: (row: T) => string;
  ariaLabel?: string;
}

/** Minimal rounded bars, no grid, short labels underneath, hover pill. */
export function BarSpark<T extends object>({
  data,
  valueKey,
  labelKey,
  height = 120,
  highlightIndex,
  formatValue = (v) => String(v),
  formatLabel = (v) => v,
  formatTitle,
  ariaLabel,
}: BarSparkProps<T>) {
  return (
    <div style={{ height }} role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="22%">
          <XAxis
            dataKey={labelKey as string}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--text-faint)', fontSize: 11 }}
            tickFormatter={formatLabel}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: 'var(--chart-muted)', opacity: 0.4, radius: 6 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as T;
              return (
                <TooltipPill
                  title={formatTitle ? formatTitle(row) : formatLabel(String(row[labelKey]))}
                  rows={[{ label: '', value: formatValue(Number(row[valueKey])) }]}
                />
              );
            }}
          />
          <Bar dataKey={valueKey as string} radius={[4, 4, 4, 4]} minPointSize={3} isAnimationActive={false}>
            {data.map((_, i) => (
              <Cell key={i} fill={i === highlightIndex ? 'var(--accent)' : 'var(--chart-ink)'} fillOpacity={i === highlightIndex ? 1 : 0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
