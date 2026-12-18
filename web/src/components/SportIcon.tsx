import { Bike, Dumbbell, Footprints, Activity as ActivityIcon, Waves } from 'lucide-react';
import type { SportGroup } from '@hometrainer/shared';

const icons = { run: Footprints, ride: Bike, swim: Waves, strength: Dumbbell, other: ActivityIcon } as const;

export const sportColor = (group: SportGroup) => `var(--sport-${group})`;

/** Sport icon in a soft tile tinted with the sport's colour. */
export function SportIcon({ group, size = 32, title }: { group: SportGroup; size?: number; title?: string }) {
  const Icon = icons[group] ?? ActivityIcon;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg"
      style={{ width: size, height: size, background: `color-mix(in srgb, ${sportColor(group)} 22%, transparent)` }}
      title={title}
      aria-label={title}
      role={title ? 'img' : undefined}
    >
      <Icon aria-hidden size={size * 0.55} style={{ color: 'var(--text)' }} strokeWidth={1.8} />
    </span>
  );
}
