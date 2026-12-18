import type { ReactNode } from 'react';

export type ChipTone = 'default' | 'accent' | 'good' | 'warn' | 'bad';

const tones: Record<ChipTone, string> = {
  default: 'border-line text-ink-muted',
  accent: 'border-transparent bg-accent text-accent-contrast',
  good: 'border-line text-ink',
  warn: 'border-line text-ink',
  bad: 'border-line text-ink',
};
const dots: Partial<Record<ChipTone, string>> = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad' };

/** Small rounded pill. Status tones add a coloured dot; the text always stays in text colours. */
export function Chip({ children, tone = 'default', className = '' }: { children: ReactNode; tone?: ChipTone; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tones[tone]} ${className}`}
    >
      {dots[tone] && <span aria-hidden className={`size-1.5 rounded-full ${dots[tone]}`} />}
      {children}
    </span>
  );
}
