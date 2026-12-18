import type { Activity, AthleteSettings } from '@hometrainer/shared';

/** The athlete thresholds every metric needs, with documented fallbacks. */
export interface Thresholds {
  ftpWatts?: number;
  maxHr: number;
  restingHr: number;
  lthr: number;
  /** Run threshold speed in m/s (from threshold pace). */
  thresholdSpeedMps?: number;
  /** Swim critical swim speed in m/s (from CSS pace per 100 m). */
  cssSpeedMps?: number;
  /** Which values were guessed rather than set by the athlete. */
  estimated: ('maxHr' | 'restingHr' | 'lthr')[];
}

export const DEFAULT_MAX_HR = 190;
export const DEFAULT_RESTING_HR = 60;
/** LTHR is commonly about 90% of max HR when no test result exists. */
export const LTHR_FRACTION_OF_MAX = 0.9;

/**
 * Resolve thresholds from settings, then the Strava athlete, then the
 * activity history (highest plausible recorded max HR), then defaults.
 */
export function resolveThresholds(
  settings: Partial<AthleteSettings> = {},
  opts: { athleteFtpWatts?: number; activities?: Pick<Activity, 'maxHr'>[] } = {},
): Thresholds {
  const estimated: Thresholds['estimated'] = [];

  let maxHr = settings.maxHr;
  if (!maxHr) {
    const observed = (opts.activities ?? [])
      .map((a) => a.maxHr ?? 0)
      .filter((hr) => hr >= 120 && hr <= 225);
    maxHr = observed.length ? Math.max(...observed) : DEFAULT_MAX_HR;
    estimated.push('maxHr');
  }

  let restingHr = settings.restingHr;
  if (!restingHr) {
    restingHr = DEFAULT_RESTING_HR;
    estimated.push('restingHr');
  }

  let lthr = settings.lthr;
  if (!lthr) {
    lthr = Math.round(maxHr * LTHR_FRACTION_OF_MAX);
    estimated.push('lthr');
  }

  const ftpWatts = settings.ftpWatts ?? opts.athleteFtpWatts;
  const thresholdSpeedMps = settings.thresholdPaceSecPerKm ? 1000 / settings.thresholdPaceSecPerKm : undefined;
  const cssSpeedMps = settings.swimCssSecPer100m ? 100 / settings.swimCssSecPer100m : undefined;

  return { ftpWatts: ftpWatts || undefined, maxHr, restingHr, lthr, thresholdSpeedMps, cssSpeedMps, estimated };
}
