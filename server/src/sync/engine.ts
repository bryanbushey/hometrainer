import type { DatabaseSync } from 'node:sqlite';
import type { SyncStatus } from '@hometrainer/shared';
import {
  countActivities, countPendingStreams, getSyncState, markDetailsSkipped, markStreamsSkipped, pendingDetailWork,
  saveActivityDetails, saveActivityStreams, saveAthleteZones, setSyncState, upsertActivities, upsertAthlete,
} from '../db/repo.js';
import type { StravaClient } from '../strava/client.js';
import { RateLimitedError, StravaAuthError, StravaCredentialsError, StravaError } from '../strava/errors.js';
import type {
  StravaAthlete, StravaDetailedActivity, StravaStreamSet, StravaSummaryActivity, StravaZones,
} from '../strava/types.js';

/** Called after each sync batch with the earliest local date (YYYY-MM-DD) whose activities changed. */
export type ActivitiesChangedHook = (fromDate: string) => void | Promise<void>;

export const STREAM_KEYS =
  'time,distance,latlng,altitude,velocity_smooth,heartrate,cadence,watts,temp,moving,grade_smooth';
const PAGE_SIZE = 200;
const DETAIL_BATCH = 10;
const PROFILE_REFRESH_MS = 12 * 60 * 60 * 1000;

interface Logger {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
}

export interface SyncEngineOptions {
  db: DatabaseSync;
  strava: StravaClient;
  logger?: Logger;
  /** Minutes between background syncs; 0 disables polling. */
  intervalMinutes?: number;
}

type State = SyncStatus['state'];

/**
 * Pulls the athlete's history from Strava into SQLite:
 *  1. new activities since the newest one we have (cheap, runs every poll),
 *  2. backfill of older summaries, 200 per request, until the beginning,
 *  3. details (best efforts, runs only) and streams for each activity, newest first.
 * Stops when the rate-limit budget is used and resumes at the next window.
 */
export class SyncEngine {
  private readonly db: DatabaseSync;
  private readonly strava: StravaClient;
  private readonly log: Logger;
  private readonly intervalMs: number;
  private readonly hooks = new Set<ActivitiesChangedHook>();
  private running?: Promise<void>;
  private state: State = 'idle';
  private message?: string;
  private resumesAt?: number;
  private cancelRequested = false;
  private pollTimer?: NodeJS.Timeout;
  private resumeTimer?: NodeJS.Timeout;

  constructor(opts: SyncEngineOptions) {
    this.db = opts.db;
    this.strava = opts.strava;
    this.log = opts.logger ?? console;
    this.intervalMs = (opts.intervalMinutes ?? 15) * 60 * 1000;
  }

  /** Register a hook (e.g. the metrics engine's recompute). Returns an unsubscribe function. */
  onActivitiesChanged(fn: ActivitiesChangedHook): () => void {
    this.hooks.add(fn);
    return () => this.hooks.delete(fn);
  }

  get isRunning(): boolean {
    return this.running !== undefined;
  }

  status(): SyncStatus {
    const connected = this.strava.isConnected();
    let state = this.state;
    if (!this.strava.hasCredentials()) state = 'needs_setup';
    else if (!connected) state = 'needs_auth';
    const rl = this.strava.rateLimit();
    const blocked = this.strava.backgroundBlockedUntil();
    const resumesAt = state === 'rate_limited' ? (this.resumesAt ?? blocked) : blocked;
    const backfillDone = getSyncState<boolean>(this.db, 'backfill_complete') === true;
    const synced = countActivities(this.db);
    return {
      connected,
      athleteId: getSyncState<number>(this.db, 'athlete_id'),
      lastSyncAt: getSyncState<string>(this.db, 'last_sync_at'),
      state,
      backfill: {
        activitiesTotal: backfillDone ? synced : undefined,
        activitiesSynced: synced,
        streamsPending: countPendingStreams(this.db),
      },
      rateLimit: {
        shortUsed: rl.shortUsed,
        shortLimit: rl.shortLimit,
        dailyUsed: rl.dailyUsed,
        dailyLimit: rl.dailyLimit,
        resumesAt: resumesAt ? new Date(resumesAt).toISOString() : undefined,
      },
      message: this.message,
    };
  }

  /** Starts background polling (and an immediate sync if `syncNow`). */
  start(syncNow = true): void {
    if (this.intervalMs > 0 && !this.pollTimer) {
      this.pollTimer = setInterval(() => void this.run(), this.intervalMs);
      this.pollTimer.unref();
    }
    if (syncNow) void this.run();
  }

  stop(): void {
    clearInterval(this.pollTimer);
    clearTimeout(this.resumeTimer);
    this.pollTimer = undefined;
    this.resumeTimer = undefined;
  }

  /** Waits for the current run, if any. */
  async idle(): Promise<void> {
    await this.running;
  }

  /** Runs a sync unless one is already running, in which case it returns that one. Never throws. */
  run(): Promise<void> {
    this.running ??= this.doRun().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  /** Stops the current run at the next request and waits for it to finish. */
  async cancel(): Promise<void> {
    if (!this.running) return;
    this.cancelRequested = true;
    try {
      await this.running;
    } finally {
      this.cancelRequested = false;
    }
  }

  private get<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T> {
    if (this.cancelRequested) throw new SyncCancelled();
    return this.strava.get<T>(path, query, 'background');
  }

  /** Forget sync progress (used after disconnecting with data deletion). */
  reset(): void {
    this.state = 'idle';
    this.message = undefined;
    this.resumesAt = undefined;
    clearTimeout(this.resumeTimer);
  }

  private set(state: State, message?: string): void {
    this.state = state;
    this.message = message;
  }

  private async doRun(): Promise<void> {
    if (!this.strava.hasCredentials()) return this.set('needs_setup', 'Add your Strava Client ID and Secret.');
    if (!this.strava.isConnected()) return this.set('needs_auth', 'Connect with Strava to start syncing.');
    const blocked = this.strava.backgroundBlockedUntil();
    if (blocked) return this.pauseUntil(blocked);

    clearTimeout(this.resumeTimer);
    this.resumesAt = undefined;
    try {
      await this.refreshProfile();
      await this.fetchNewActivities();
      await this.backfillSummaries();
      await this.fetchDetailsAndStreams();
      setSyncState(this.db, 'last_sync_at', new Date(this.strava.now()).toISOString());
      this.set('idle');
    } catch (err) {
      this.handleError(err);
    }
  }

  private handleError(err: unknown): void {
    if (err instanceof SyncCancelled) {
      this.set('idle', 'Sync stopped.');
    } else if (err instanceof RateLimitedError) {
      setSyncState(this.db, 'last_sync_at', new Date(this.strava.now()).toISOString());
      this.pauseUntil(err.resumesAt);
    } else if (err instanceof StravaCredentialsError) {
      this.set('needs_setup', err.message);
    } else if (err instanceof StravaAuthError) {
      this.set('needs_auth', err.message);
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      this.log.error(`[sync] ${msg}`);
      this.set('error', msg);
    }
  }

  private pauseUntil(at: number): void {
    this.resumesAt = at;
    this.set('rate_limited', `Strava rate limit reached. Sync resumes at ${new Date(at).toISOString()}.`);
    clearTimeout(this.resumeTimer);
    // A few seconds after the window opens, to be safe with clock skew.
    const delay = Math.max(at - this.strava.now(), 0) + 5_000;
    this.resumeTimer = setTimeout(() => void this.run(), delay);
    this.resumeTimer.unref();
    this.log.info(`[sync] rate limited, resuming at ${new Date(at).toISOString()}`);
  }

  /** Runs the activities-changed hooks now, e.g. after thresholds change. Defaults to the first activity's date. */
  async notifyActivitiesChanged(fromDate?: string): Promise<void> {
    const from = fromDate
      ?? (this.db.prepare('SELECT MIN(substr(start_date_local, 1, 10)) AS d FROM activities').get() as { d: string | null }).d
      ?? undefined;
    await this.notify(from);
  }

  private async notify(fromDate: string | undefined): Promise<void> {
    if (!fromDate) return;
    for (const hook of this.hooks) {
      try {
        await hook(fromDate);
      } catch (err) {
        this.log.error(`[sync] activities-changed hook failed: ${(err as Error).message}`);
      }
    }
  }

  private async refreshProfile(): Promise<void> {
    const last = getSyncState<number>(this.db, 'profile_refreshed_at') ?? 0;
    if (this.strava.now() - last < PROFILE_REFRESH_MS) return;
    this.set('syncing');
    const athlete = await this.get<StravaAthlete>('/athlete');
    upsertAthlete(this.db, athlete);
    setSyncState(this.db, 'athlete_id', athlete.id);
    if (this.strava.grantedScopes().includes('profile:read_all')) {
      try {
        const zones = await this.get<StravaZones>('/athlete/zones');
        saveAthleteZones(this.db, zones);
      } catch (err) {
        if (err instanceof RateLimitedError || err instanceof StravaAuthError) throw err;
        this.log.warn(`[sync] could not read athlete zones: ${(err as Error).message}`);
      }
    }
    setSyncState(this.db, 'profile_refreshed_at', this.strava.now());
  }

  /** Activities newer than the newest one stored. */
  private async fetchNewActivities(): Promise<void> {
    const newest = this.db.prepare('SELECT MAX(start_date) AS d FROM activities').get() as { d: string | null };
    if (!newest.d) return; // empty database: the backfill fetches everything
    this.set('syncing');
    const after = Math.floor(Date.parse(newest.d) / 1000);
    for (let page = 1; ; page++) {
      const batch = await this.get<StravaSummaryActivity[]>('/athlete/activities', {
        after, page, per_page: PAGE_SIZE,
      });
      await this.notify(upsertActivities(this.db, batch));
      if (batch.length < PAGE_SIZE) break;
    }
  }

  /** Older summaries, walking back with `before` so new uploads can't shift the pages. */
  private async backfillSummaries(): Promise<void> {
    if (getSyncState<boolean>(this.db, 'backfill_complete')) return;
    this.set('backfilling');
    let before = getSyncState<number>(this.db, 'backfill_before');
    for (;;) {
      const batch = await this.get<StravaSummaryActivity[]>('/athlete/activities', {
        before, per_page: PAGE_SIZE, page: 1,
      });
      await this.notify(upsertActivities(this.db, batch));
      if (batch.length === 0) {
        setSyncState(this.db, 'backfill_complete', true);
        setSyncState(this.db, 'backfill_before', undefined);
        return;
      }
      const oldest = Math.min(...batch.map((a) => Math.floor(Date.parse(a.start_date) / 1000)));
      // Guard against a page of activities that all share one start time.
      before = before !== undefined && oldest >= before ? before - 1 : oldest;
      setSyncState(this.db, 'backfill_before', before);
    }
  }

  /** Best efforts (runs) and streams, newest first, in small batches. */
  private async fetchDetailsAndStreams(): Promise<void> {
    for (;;) {
      const work = pendingDetailWork(this.db, DETAIL_BATCH);
      if (work.length === 0) return;
      if (this.state !== 'backfilling') this.set('syncing');
      let earliest: string | undefined;
      try {
        for (const item of work) {
          if (item.needsDetails) {
            try {
              const detail = await this.get<StravaDetailedActivity>(`/activities/${item.id}`, {
                include_all_efforts: 'false',
              });
              saveActivityDetails(this.db, detail);
            } catch (err) {
              if (!isMissing(err)) throw err;
              markDetailsSkipped(this.db, item.id);
            }
          }
          if (item.needsStreams) {
            try {
              const streams = await this.get<StravaStreamSet>(`/activities/${item.id}/streams`, {
                keys: STREAM_KEYS, key_by_type: 'true',
              });
              saveActivityStreams(this.db, item.id, streams);
            } catch (err) {
              if (!isMissing(err)) throw err;
              markStreamsSkipped(this.db, item.id);
            }
          }
          const day = (this.db.prepare('SELECT substr(start_date_local, 1, 10) AS d FROM activities WHERE id = ?')
            .get(item.id) as { d: string } | undefined)?.d;
          if (day && (!earliest || day < earliest)) earliest = day;
        }
      } finally {
        await this.notify(earliest);
      }
    }
  }
}

/** 404 (deleted or private) and 403 (not ours) mean there is nothing to fetch for this activity. */
function isMissing(err: unknown): boolean {
  return err instanceof StravaError && !(err instanceof RateLimitedError) && (err.status === 404 || err.status === 403);
}

class SyncCancelled extends Error {
  constructor() {
    super('Sync cancelled');
  }
}
