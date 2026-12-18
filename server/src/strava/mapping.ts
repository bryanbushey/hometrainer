import type { SportGroup } from '@hometrainer/shared';

const GROUPS: Record<string, SportGroup> = {
  Run: 'run', TrailRun: 'run', VirtualRun: 'run',
  Ride: 'ride', VirtualRide: 'ride', GravelRide: 'ride', MountainBikeRide: 'ride', EBikeRide: 'ride',
  EMountainBikeRide: 'ride', Velomobile: 'ride', Handcycle: 'ride',
  Swim: 'swim',
  WeightTraining: 'strength', Workout: 'strength', Crossfit: 'strength', HighIntensityIntervalTraining: 'strength',
};

/** Maps a Strava sport_type (or legacy type) to the dashboard's sport group. Unknown types become 'other'. */
export function sportGroupOf(sportType: string | undefined): SportGroup {
  if (!sportType) return 'other';
  return GROUPS[sportType] ?? 'other';
}
