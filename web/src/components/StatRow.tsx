import type { ReactNode } from 'react';

/** Label on the left, value on the right; used for factor lists and small tables. */
export function StatRow({ label, value, hint, icon }: { label: ReactNode; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm first:border-t-0">
      <span className="flex min-w-0 items-center gap-2 text-ink-muted">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="flex items-center gap-2 text-right font-medium tabular">
        {value}
        {hint && <span className="text-xs font-normal text-ink-faint">{hint}</span>}
      </span>
    </div>
  );
}
