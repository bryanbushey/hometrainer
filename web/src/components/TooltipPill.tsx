import type { ReactNode } from 'react';

/** Small light pill used for chart hover tooltips. */
export function TooltipPill({ title, rows }: { title?: ReactNode; rows: { label: ReactNode; value: ReactNode; color?: string }[] }) {
  return (
    <div className="pointer-events-none rounded-xl bg-white/95 px-3 py-2 text-xs text-neutral-900 shadow-lg ring-1 ring-black/5">
      {title && <div className="mb-1 font-semibold">{title}</div>}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2 tabular">
          {r.color && <span aria-hidden className="inline-block h-0.5 w-3 rounded" style={{ background: r.color }} />}
          <span className="text-neutral-600">{r.label}</span>
          <span className="ml-auto pl-3 font-semibold">{r.value}</span>
        </div>
      ))}
    </div>
  );
}
