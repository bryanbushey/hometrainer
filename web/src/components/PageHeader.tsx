import { Fragment, type ReactNode } from 'react';
import { Headline } from './Headline';

export interface PageHeaderProps {
  /** Small line above the headline, e.g. "Tuesday · Dec 15 · Week 7 of 27". */
  eyebrow?: ReactNode;
  /** Two-weight headline with **strong** markup. */
  headline: string;
  /** Items joined with dots under the headline. */
  meta?: ReactNode[];
  /** Buttons shown on the right, next to the shell's theme switcher. */
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, headline, meta, actions }: PageHeaderProps) {
  const items = (meta ?? []).filter((m) => m !== undefined && m !== null && m !== false && m !== '');
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-3 text-sm text-ink-muted">{eyebrow}</p>}
        <Headline text={headline} />
        {items.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
            {items.map((m, i) => (
              <Fragment key={i}>
                {i > 0 && <span aria-hidden className="text-ink-faint">·</span>}
                <span>{m}</span>
              </Fragment>
            ))}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
