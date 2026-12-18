import type { SportGroup, SportType } from '@hometrainer/shared';

export const SPORT_GROUPS: SportGroup[] = ['run', 'ride', 'swim', 'strength', 'other'];

export const SPORT_LABEL: Record<SportGroup, string> = {
  run: 'Run', ride: 'Ride', swim: 'Swim', strength: 'Strength', other: 'Other',
};

/** Series colours for sport groups. Themes can override with --sport-<group>. */
export const SPORT_COLOR: Record<SportGroup, string> = {
  run: 'var(--sport-run, #ff8a3d)',
  ride: 'var(--sport-ride, #5b8cff)',
  swim: 'var(--sport-swim, #3fd0c9)',
  strength: 'var(--sport-strength, #c084fc)',
  other: 'var(--sport-other, #9aa4b2)',
};

/** Human label for a Strava sport_type such as "VirtualRide" -> "Virtual ride". */
export function sportTypeLabel(t: SportType): string {
  const spaced = String(t).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
