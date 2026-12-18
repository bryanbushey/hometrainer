/** The subset of Strava API v3 response shapes this app reads. See https://developers.strava.com/docs/reference/ */

export interface StravaTokenResponse {
  token_type: 'Bearer';
  access_token: string;
  refresh_token: string;
  expires_at: number;
  expires_in: number;
  athlete?: StravaAthlete;
}

export interface StravaGearSummary {
  id: string;
  name?: string;
  nickname?: string;
  primary?: boolean;
  retired?: boolean;
  distance?: number;
  converted_distance?: number;
}

export interface StravaAthlete {
  id: number;
  firstname?: string;
  lastname?: string;
  profile?: string;
  profile_medium?: string;
  measurement_preference?: 'meters' | 'feet';
  weight?: number | null;
  ftp?: number | null;
  shoes?: StravaGearSummary[];
  bikes?: StravaGearSummary[];
  [key: string]: unknown;
}

export interface StravaSummaryActivity {
  id: number;
  name?: string;
  type?: string;
  sport_type?: string;
  start_date: string;
  start_date_local: string;
  timezone?: string;
  distance?: number;
  moving_time?: number;
  elapsed_time?: number;
  total_elevation_gain?: number;
  average_speed?: number;
  max_speed?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  has_heartrate?: boolean;
  average_watts?: number;
  weighted_average_watts?: number;
  device_watts?: boolean;
  kilojoules?: number;
  average_cadence?: number;
  suffer_score?: number | null;
  trainer?: boolean;
  commute?: boolean;
  manual?: boolean;
  gear_id?: string | null;
  map?: { id?: string; summary_polyline?: string | null; polyline?: string | null };
  device_name?: string;
  athlete?: { id: number };
  [key: string]: unknown;
}

export interface StravaBestEffort {
  name: string;
  distance: number;
  elapsed_time: number;
  moving_time?: number;
  start_date: string;
  start_date_local?: string;
  pr_rank?: number | null;
}

export interface StravaDetailedActivity extends StravaSummaryActivity {
  best_efforts?: StravaBestEffort[];
}

export interface StravaStream {
  type?: string;
  data: unknown[];
  series_type?: string;
  original_size?: number;
  resolution?: string;
}

/** Response of /activities/{id}/streams?key_by_type=true */
export type StravaStreamSet = Record<string, StravaStream>;

export interface StravaZones {
  heart_rate?: { custom_zones: boolean; zones: { min: number; max: number }[] };
  power?: { zones: { min: number; max: number }[] };
}
