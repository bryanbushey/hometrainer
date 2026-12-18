import type { Activity, ActivityStreams, AthleteSettings, BestEffort, DailyLoad, PlannedSession, RaceGoal } from '@hometrainer/shared';
import { localDate } from './dates.ts';
import type { ActivityLoadRow, DateRange, MetricsStore } from './store.ts';
import type { StravaZones } from './zones.ts';

const inRange = (d: string, r?: DateRange) => (!r?.from || d >= r.from) && (!r?.to || d <= r.to);

/** In-memory MetricsStore for tests, fixtures and demo mode. */
export class MemoryStore implements MetricsStore {
  activities: Activity[];
  streams: Map<number, ActivityStreams>;
  settings: Partial<AthleteSettings>;
  bestEfforts: BestEffort[];
  dailyLoads: DailyLoad[] = [];
  zones?: StravaZones;
  sessions: PlannedSession[];
  races: RaceGoal[];
  loadMethods = new Map<number, string>();

  constructor(init: {
    activities?: Activity[];
    streams?: Record<number, ActivityStreams>;
    settings?: Partial<AthleteSettings>;
    bestEfforts?: BestEffort[];
    zones?: StravaZones;
    sessions?: PlannedSession[];
    races?: RaceGoal[];
  } = {}) {
    this.activities = (init.activities ?? []).map((a) => ({ ...a }));
    this.streams = new Map(Object.entries(init.streams ?? {}).map(([k, v]) => [Number(k), v]));
    this.settings = init.settings ?? {};
    this.bestEfforts = init.bestEfforts ?? [];
    this.zones = init.zones;
    this.sessions = init.sessions ?? [];
    this.races = init.races ?? [];
  }

  getActivities(range?: DateRange) {
    return this.activities.filter((a) => inRange(localDate(a.startDateLocal), range)).map((a) => ({ ...a }));
  }
  getStreams(id: number) { return this.streams.get(id); }
  getSettings() { return this.settings; }
  getBestEfforts() { return this.bestEfforts; }
  getAthleteZones() { return this.zones; }
  updateActivityLoads(rows: ActivityLoadRow[]) {
    const byId = new Map(this.activities.map((a) => [a.id, a]));
    for (const r of rows) {
      const a = byId.get(r.id);
      if (!a) continue;
      a.trainingLoad = r.trainingLoad;
      a.intensityFactor = r.intensityFactor;
      this.loadMethods.set(r.id, r.loadMethod);
    }
  }
  getDailyLoads(range?: DateRange) { return this.dailyLoads.filter((r) => inRange(r.date, range)); }
  replaceDailyLoads(fromDate: string, rows: DailyLoad[]) {
    this.dailyLoads = [...this.dailyLoads.filter((r) => r.date < fromDate), ...rows].sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  getNextSession(date: string) {
    return this.sessions.filter((s) => s.date >= date && !s.completedActivityId).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  }
  getNextRace(date: string) {
    return this.races.filter((r) => r.date >= date).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  }
}
