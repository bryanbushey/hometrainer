import type { SportGroup, SportType } from '@hometrainer/shared';

const RUN = new Set(['Run', 'TrailRun', 'VirtualRun']);
const RIDE = new Set([
  'Ride', 'VirtualRide', 'GravelRide', 'MountainBikeRide', 'EBikeRide', 'EMountainBikeRide',
  'Velomobile', 'Handcycle',
]);
const SWIM = new Set(['Swim', 'OpenWaterSwim']);
const STRENGTH = new Set(['WeightTraining', 'Workout', 'Crossfit', 'Pilates', 'Yoga', 'HighIntensityIntervalTraining']);

/** Map a Strava sport_type to the dashboard's sport group. Unknown types are "other". */
export function sportGroupOf(sportType: SportType): SportGroup {
  if (RUN.has(sportType)) return 'run';
  if (RIDE.has(sportType)) return 'ride';
  if (SWIM.has(sportType)) return 'swim';
  if (STRENGTH.has(sportType)) return 'strength';
  return 'other';
}

export const SPORT_GROUPS: readonly SportGroup[] = ['run', 'ride', 'swim', 'strength', 'other'];
