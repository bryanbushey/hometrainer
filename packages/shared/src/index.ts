/**
 * Shared contract between server (workstreams A, B, D) and web (workstream C).
 * Change this file only through the workstream that owns it (A), and note the
 * change in docs/PLAN.md "Contract changes". All distances are metres, all
 * durations seconds, all speeds m/s, all dates ISO-8601 strings. The UI
 * converts to the athlete's preferred units.
 */

export type SportType =
  | 'Run' | 'TrailRun' | 'VirtualRun'
  | 'Ride' | 'VirtualRide' | 'GravelRide' | 'MountainBikeRide' | 'EBikeRide'
  | 'Swim'
  | 'WeightTraining' | 'Workout' | 'Yoga' | 'Pilates'
  | 'Walk' | 'Hike'
  | string; // Strava adds types over time; never exhaustively switch without a default.

export type SportGroup = 'run' | 'ride' | 'swim' | 'strength' | 'other';

export interface Athlete {
  id: number;
  firstName: string;
  lastName: string;
  profileImageUrl?: string;
  measurementPreference: 'meters' | 'feet';
  weightKg?: number;
  ftpWatts?: number;
}

export interface AthleteSettings {
  maxHr?: number;
  restingHr?: number;
  lthr?: number;            // lactate threshold HR
  ftpWatts?: number;
  thresholdPaceSecPerKm?: number;
  swimCssSecPer100m?: number;
  theme: ThemeName;
  units: 'metric' | 'imperial';
}

export type ThemeName = 'glass' | 'calm' | 'editorial' | 'night' | 'kinetic';

export interface Activity {
  id: number;
  name: string;
  sportType: SportType;
  sportGroup: SportGroup;
  startDate: string;        // UTC
  startDateLocal: string;
  timezone: string;
  distanceM: number;
  movingTimeS: number;
  elapsedTimeS: number;
  elevationGainM: number;
  averageSpeedMps?: number;
  maxSpeedMps?: number;
  averageHr?: number;
  maxHr?: number;
  averageWatts?: number;
  weightedAverageWatts?: number;
  kilojoules?: number;
  averageCadence?: number;
  sufferScore?: number;     // Strava "relative effort", when present
  trainer: boolean;
  commute: boolean;
  gearId?: string;
  summaryPolyline?: string;
  deviceName?: string;
  hasStreams: boolean;
  /** Computed by the metrics engine (workstream B). */
  trainingLoad?: number;
  intensityFactor?: number;
}

export type StreamKey =
  | 'time' | 'distance' | 'latlng' | 'altitude' | 'velocity_smooth'
  | 'heartrate' | 'cadence' | 'watts' | 'temp' | 'moving' | 'grade_smooth';

export type ActivityStreams = Partial<Record<StreamKey, number[] | [number, number][]>>;

export interface BestEffort {
  name: string;             // e.g. "5k", "Half-Marathon"
  distanceM: number;
  elapsedTimeS: number;
  activityId: number;
  startDate: string;
  prRank?: 1 | 2 | 3;
}

export interface Gear {
  id: string;
  name: string;
  kind: 'shoe' | 'bike';
  distanceM: number;
  retired: boolean;
}

/** One row per calendar day (athlete local time). */
export interface DailyLoad {
  date: string;             // YYYY-MM-DD
  load: number;             // sum of activity trainingLoad that day
  ctl: number;              // fitness, 42-day EWMA
  atl: number;              // fatigue, 7-day EWMA
  tsb: number;              // form = ctl - atl (yesterday's values)
}

export interface Readiness {
  date: string;
  score: number;            // 0-100
  label: 'fresh' | 'on track' | 'tired' | 'overreaching' | 'detraining';
  headline: string;         // e.g. "Recovery is on track."
  factors: { name: string; value: string; impact: 'up' | 'down' | 'neutral' }[];
}

export interface WeeklySummary {
  weekStart: string;        // Monday, YYYY-MM-DD
  bySport: Record<SportGroup, { count: number; distanceM: number; movingTimeS: number; load: number }>;
  total: { count: number; distanceM: number; movingTimeS: number; load: number };
}

export interface ZoneDistribution {
  kind: 'heartrate' | 'power' | 'pace';
  zones: { min: number; max: number | null; seconds: number }[];
}

export interface RacePrediction {
  distanceName: string;     // "5k", "10k", "Half Marathon", "Marathon"
  distanceM: number;
  predictedTimeS: number;
  basedOn: { activityId: number; effortName: string };
}

/** User-entered race goal and training block (workstream C3 owns the routes). */
export interface RaceGoal {
  id: number;
  name: string;             // "Gulf Coast 70.3"
  date: string;             // YYYY-MM-DD
  sport: 'run' | 'ride' | 'triathlon' | 'other';
  distanceM?: number;
  targetTimeS?: number;
  priority: 'A' | 'B' | 'C';
}

export interface TrainingPhase {
  id: number;
  raceGoalId: number;
  name: string;             // "Base", "Build", "Peak", "Taper"
  startDate: string;
  endDate: string;
  focus?: string;
}

export interface PlannedSession {
  id: number;
  date: string;
  sportGroup: SportGroup;
  title: string;            // "Zwift VO2 6x3"
  description?: string;
  plannedDurationS?: number;
  plannedDistanceM?: number;
  completedActivityId?: number;
  /** Added by C3. 'test' sessions (FTP test, time trial) show as markers on the block timeline. */
  kind?: 'session' | 'test';
  /** Added by C3. How completedActivityId was set: picked by the user, or matched by date and sport. */
  matchedBy?: 'manual' | 'auto';
  /** Added by C3. Optional effort tag for the week grid. */
  intensity?: 'easy' | 'moderate' | 'hard';
}

export interface SyncStatus {
  connected: boolean;
  athleteId?: number;
  lastSyncAt?: string;
  state: 'idle' | 'backfilling' | 'syncing' | 'rate_limited' | 'error' | 'needs_setup' | 'needs_auth';
  backfill: { activitiesTotal?: number; activitiesSynced: number; streamsPending: number };
  rateLimit?: { shortUsed: number; shortLimit: number; dailyUsed: number; dailyLimit: number; resumesAt?: string };
  message?: string;
}

/** GET /api/dashboard/today */
export interface TodayView {
  date: string;
  readiness: Readiness;
  form: DailyLoad;
  weekVolume: WeeklySummary;
  last7Days: { date: string; load: number; distanceM: number }[];
  latestActivity?: Activity;
  latestActivityPolyline?: string;
  nextSession?: PlannedSession;
  nextRace?: RaceGoal & { daysOut: number };
  streakDays: number;
}

/* ---------- First-run setup (workstream D) ---------- */

/** GET /api/setup/status */
export interface SetupStatus {
  hasCredentials: boolean;
  connected: boolean;
  /** Where the credentials come from: .env/environment wins over DATA_DIR/config.json. */
  credentialsSource?: 'env' | 'file';
  clientId?: string;
  /** Secret with all but the last 4 characters hidden. */
  clientSecretMasked?: string;
  /** What to type into "Authorization Callback Domain" on strava.com/settings/api. */
  callbackDomain: string;
  /** The URL Strava redirects back to after sign-in. */
  redirectUri: string;
  /** The address the user should open the app on (OAuth needs localhost, not 127.0.0.1). */
  appUrl: string;
}

/** POST /api/setup/credentials and POST /api/setup/test */
export interface SetupCredentialsRequest {
  clientId: string;
  clientSecret: string;
  /** Check the keys with Strava before saving. Default true. */
  verify?: boolean;
}

export interface CredentialCheck {
  result: 'ok' | 'invalid_client_id' | 'invalid_client_secret' | 'unreachable' | 'unknown';
  message: string;
}

/** Response of POST /api/setup/credentials and POST /api/setup/test */
export interface SetupCredentialsResult {
  saved: boolean;
  check?: CredentialCheck;
  status: SetupStatus;
}

/** GET /api/setup/info: shown on the Settings page under "Data". */
export interface SetupInfo {
  version: string;
  dataDir: string;
  dbPath: string;
  dbSizeBytes?: number;
  configPath: string;
  nodeVersion: string;
  platform: string;
  warnings: string[];
}
