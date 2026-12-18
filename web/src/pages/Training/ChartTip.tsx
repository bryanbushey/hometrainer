import type { ReactNode } from 'react';

type Payload = { name?: string; value?: number | string; color?: string; dataKey?: string | number; payload?: Record<string, unknown> };

/** Small light pill used as Recharts tooltip content, matching the reel's hover labels. */
export function ChartTip({ active, payload, title, format }: {
  active?: boolean; payload?: Payload[]; title?: (p: Record<string, unknown>) => ReactNode; format?: (v: number, p: Payload) => ReactNode;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload ?? {};
  return (
    <div className="c2-tip">
      {title && <div><b>{title(row)}</b></div>}
      {payload.filter((p) => p.value !== undefined && p.value !== null).map((p) => (
        <div key={String(p.dataKey)}>
          <span className="c2-dot" style={{ display: 'inline-block', background: p.color, marginRight: 6 }} />
          {p.name}: {format ? format(Number(p.value), p) : p.value}
        </div>
      ))}
    </div>
  );
}
