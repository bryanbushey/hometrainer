import { useAthlete, useSettings } from './hooks';
import type { Units } from './format';

/** The athlete's units: settings first, then their Strava preference, then metric. */
export function useUnits(): Units {
  const settings = useSettings();
  const athlete = useAthlete();
  if (settings.data?.units) return settings.data.units;
  if (athlete.data?.measurementPreference === 'feet') return 'imperial';
  return 'metric';
}
