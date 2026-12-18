/**
 * Sample data for the Training and Fitness pages, shaped exactly like the
 * API contract in packages/shared. Generated from a fixed seed so every run
 * (and every screenshot) is identical. Used when VITE_USE_FIXTURES=1, or in
 * dev when the API isn't reachable yet.
 *
 * Replace with C1's shared web/src/fixtures/*.json once those land if they
 * cover these endpoints; this file is only read through fixtureFor().
 */
import type {
  Activity, ActivityStreams, AthleteSettings, BestEffort, DailyLoad, Gear,
  RacePrediction, SportGroup, WeeklySummary, ZoneDistribution,
} from '@hometrainer/shared';
import { addDays, isoDay, localDate } from './format';
import { encodePolyline } from './polyline';

export const FIXTURE_TODAY = '2026-12-15';
const DAYS = 400;

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Template = { type: string; group: SportGroup; name: string; minutes: number; mps: number; hr: number; watts?: number; indoor?: boolean; gear?: string };

// Weekly rhythm, Monday first. null = rest day.
const WEEK: (Template | null)[][] = [
  [{ type: 'WeightTraining', group: 'strength', name: 'Strength: lower body', minutes: 45, mps: 0, hr: 112, indoor: true }],
  [{ type: 'Run', group: 'run', name: 'Track 6x800', minutes: 55, mps: 3.75, hr: 158, gear: 'g-shoe-1' }],
  [{ type: 'VirtualRide', group: 'ride', name: 'Zwift VO2 6x3', minutes: 65, mps: 9.2, hr: 148, watts: 218, indoor: true, gear: 'b-bike-2' }],
  [{ type: 'Run', group: 'run', name: 'Easy run', minutes: 45, mps: 3.05, hr: 138, gear: 'g-shoe-2' },
   { type: 'Swim', group: 'swim', name: 'CSS 10x100', minutes: 50, mps: 0.82, hr: 132, indoor: true }],
  [{ type: 'Pilates', group: 'other', name: 'Pilates', minutes: 40, mps: 0, hr: 98, indoor: true }],
  [{ type: 'Ride', group: 'ride', name: 'Saturday long ride', minutes: 180, mps: 8.4, hr: 136, watts: 172, gear: 'b-bike-1' }],
  [{ type: 'Run', group: 'run', name: 'Sunday long run', minutes: 105, mps: 3.15, hr: 144, gear: 'g-shoe-1' }],
];

function loop(rand: () => number, km: number): string {
  const base: [number, number] = [29.76 + (rand() - 0.5) * 0.04, -95.37 + (rand() - 0.5) * 0.04];
  const pts: [number, number][] = [];
  const n = 70;
  const r = km / 2 / Math.PI / 111;
  const wob = [rand() * 0.5, rand() * 0.35, rand() * 0.25];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + wob[0] * Math.sin(2 * a) + wob[1] * Math.cos(3 * a + 1) + wob[2] * Math.sin(5 * a);
    pts.push([base[0] + Math.sin(a) * r * k, base[1] + Math.cos(a) * r * k * 1.3]);
  }
  return encodePolyline(pts);
}

function build() {
  const rand = mulberry32(20271);
  const start = addDays(FIXTURE_TODAY, -DAYS + 1);
  const activities: Activity[] = [];
  let id = 9_000_000_000;
  for (let i = 0; i < DAYS; i++) {
    const day = addDays(start, i);
    const dow = (localDate(day).getDay() + 6) % 7; // Monday = 0
    // Progressive build over the year, with a recovery week every 4th week.
    const weekIdx = Math.floor(i / 7);
    const progress = 0.7 + 0.35 * (i / DAYS);
    const recovery = weekIdx % 4 === 3 ? 0.7 : 1;
    for (const t of WEEK[dow]) {
      if (!t || rand() < 0.1) continue; // ~10% sessions missed
      const scale = progress * recovery * (0.85 + rand() * 0.3);
      const movingTimeS = Math.round(t.minutes * 60 * (t.group === 'strength' || t.group === 'other' ? 1 : scale));
      const fitness = 0.92 + 0.1 * (i / DAYS);
      const mps = t.mps * fitness * (0.97 + rand() * 0.06);
      const distanceM = Math.round(mps * movingTimeS);
      const hr = Math.round(t.hr * (0.97 + rand() * 0.05));
      const intensity = (hr - 60) / (170 - 60);
      const hourOf = t.group === 'ride' && !t.indoor ? 7 : t.group === 'swim' ? 18 : 6;
      const local = `${day}T${String(hourOf).padStart(2, '0')}:${String(Math.floor(rand() * 50)).padStart(2, '0')}:00Z`;
      const watts = t.watts ? Math.round(t.watts * fitness * (0.95 + rand() * 0.08)) : undefined;
      activities.push({
        id: id += 1 + Math.floor(rand() * 900),
        name: t.name,
        sportType: t.type,
        sportGroup: t.group,
        startDate: local, startDateLocal: local, timezone: '(GMT-06:00) America/Chicago',
        distanceM,
        movingTimeS,
        elapsedTimeS: Math.round(movingTimeS * (1.02 + rand() * 0.08)),
        elevationGainM: t.indoor ? 0 : Math.round(distanceM / 1000 * (t.group === 'ride' ? 6 : 4) * (0.5 + rand())),
        averageSpeedMps: mps || undefined,
        maxSpeedMps: mps ? mps * 1.35 : undefined,
        averageHr: hr,
        maxHr: Math.round(hr * 1.12),
        averageWatts: watts,
        weightedAverageWatts: watts ? Math.round(watts * 1.06) : undefined,
        kilojoules: watts ? Math.round(watts * movingTimeS / 1000) : undefined,
        averageCadence: t.group === 'run' ? 86 : t.group === 'ride' ? 88 : undefined,
        sufferScore: Math.round(movingTimeS / 60 * intensity * 1.2),
        trainer: !!t.indoor && t.group === 'ride',
        commute: false,
        gearId: t.gear,
        summaryPolyline: !t.indoor && distanceM > 0 ? loop(rand, distanceM / 1000) : undefined,
        deviceName: 'Garmin Forerunner 965',
        hasStreams: true,
        trainingLoad: Math.round((movingTimeS / 3600) * intensity * intensity * 100),
        intensityFactor: +intensity.toFixed(2),
      });
    }
  }
  activities.sort((a, b) => b.startDate.localeCompare(a.startDate));

  // Daily load: CTL 42-day, ATL 7-day EWMA. TSB uses yesterday's values.
  const byDay = new Map<string, number>();
  for (const a of activities) {
    const d = a.startDateLocal.slice(0, 10);
    byDay.set(d, (byDay.get(d) ?? 0) + (a.trainingLoad ?? 0));
  }
  const load: DailyLoad[] = [];
  let ctl = 38, atl = 38;
  for (let i = 0; i < DAYS; i++) {
    const date = addDays(start, i);
    const l = byDay.get(date) ?? 0;
    const tsb = ctl - atl;
    ctl += (l - ctl) / 42;
    atl += (l - atl) / 7;
    load.push({ date, load: l, ctl: +ctl.toFixed(1), atl: +atl.toFixed(1), tsb: +tsb.toFixed(1) });
  }

  const emptyBucket = () => ({ count: 0, distanceM: 0, movingTimeS: 0, load: 0 });
  const weeks = new Map<string, WeeklySummary>();
  for (const a of activities) {
    const d = localDate(a.startDateLocal);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const ws = isoDay(d);
    let w = weeks.get(ws);
    if (!w) {
      w = { weekStart: ws, bySport: { run: emptyBucket(), ride: emptyBucket(), swim: emptyBucket(), strength: emptyBucket(), other: emptyBucket() }, total: emptyBucket() };
      weeks.set(ws, w);
    }
    for (const b of [w.bySport[a.sportGroup], w.total]) {
      b.count++; b.distanceM += a.distanceM; b.movingTimeS += a.movingTimeS; b.load += a.trainingLoad ?? 0;
    }
  }
  const weekly = [...weeks.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));

  const runs = activities.filter((a) => a.sportGroup === 'run');
  const pick = (i: number) => runs[Math.min(runs.length - 1, i)];
  const effort = (name: string, distanceM: number, secPerKm: number, i: number, prRank?: 1 | 2 | 3): BestEffort =>
    ({ name, distanceM, elapsedTimeS: Math.round(distanceM / 1000 * secPerKm), activityId: pick(i).id, startDate: pick(i).startDate, prRank });
  const records: BestEffort[] = [
    effort('400m', 400, 198, 6, 1),
    effort('1/2 mile', 804.67, 214, 6),
    effort('1k', 1000, 219, 6, 2),
    effort('1 mile', 1609.34, 226, 14, 1),
    effort('2 mile', 3218.69, 236, 14),
    effort('5k', 5000, 243, 3, 1),
    effort('10k', 10000, 254, 9, 2),
    effort('15k', 15000, 263, 1, 1),
    effort('10 mile', 16093.4, 266, 1),
    effort('Half-Marathon', 21097.5, 271, 1, 1),
  ];

  const tenK = records.find((r) => r.name === '10k')!;
  const riegel = (d: number) => Math.round(tenK.elapsedTimeS * Math.pow(d / tenK.distanceM, 1.06));
  const predictions: RacePrediction[] = [
    ['5k', 5000], ['10k', 10000], ['Half Marathon', 21097.5], ['Marathon', 42195],
  ].map(([name, d]) => ({ distanceName: name as string, distanceM: d as number, predictedTimeS: riegel(d as number), basedOn: { activityId: tenK.activityId, effortName: '10k' } }));

  const efficiency = weekly.slice(-26).map((w, i) => ({
    weekStart: w.weekStart,
    efficiencyFactor: +(1.42 + i * 0.006 + (rand() - 0.5) * 0.04).toFixed(3),
  }));

  const gear: Gear[] = [
    { id: 'g-shoe-1', name: 'Nike Vaporfly 3', kind: 'shoe', distanceM: 412 * 1609.34, retired: false },
    { id: 'g-shoe-2', name: 'Hoka Clifton 9', kind: 'shoe', distanceM: 538 * 1609.34, retired: false },
    { id: 'g-shoe-3', name: 'Saucony Endorphin Speed 3', kind: 'shoe', distanceM: 611 * 1609.34, retired: true },
    { id: 'b-bike-1', name: 'Canyon Aeroad', kind: 'bike', distanceM: 6840 * 1609.34, retired: false },
    { id: 'b-bike-2', name: 'Wahoo KICKR', kind: 'bike', distanceM: 2210 * 1609.34, retired: false },
  ];

  return { activities, load, weekly, records, predictions, efficiency, gear };
}

let cache: ReturnType<typeof build> | undefined;
const data = () => (cache ??= build());

export const FIXTURE_SETTINGS: AthleteSettings = {
  maxHr: 188, restingHr: 47, lthr: 167, ftpWatts: 226, thresholdPaceSecPerKm: 265, swimCssSecPer100m: 127,
  theme: 'glass', units: 'imperial',
};

function zonesFixture(kind: string, days: number): ZoneDistribution {
  const k = Math.max(1, days / 28);
  if (kind === 'power') {
    const b = [0, 125, 170, 204, 238, 272, 340];
    const secs = [9200, 14800, 9100, 4300, 1900, 900, 300];
    return { kind: 'power', zones: secs.map((s, i) => ({ min: b[i], max: b[i + 1] ?? null, seconds: Math.round(s * k) })) };
  }
  const b = [0, 129, 149, 159, 167, 178];
  const secs = [10800, 31500, 11200, 5400, 2100];
  return { kind: 'heartrate', zones: secs.map((s, i) => ({ min: b[i], max: b[i + 1] ?? null, seconds: Math.round(s * k) })) };
}

function streamsFixture(id: number): ActivityStreams {
  const a = data().activities.find((x) => x.id === id);
  if (!a) return {};
  const rand = mulberry32(id % 100000);
  const step = 10;
  const n = Math.max(2, Math.floor(a.movingTimeS / step));
  const time: number[] = [], distance: number[] = [], hr: number[] = [], vel: number[] = [], alt: number[] = [], watts: number[] = [];
  let d = 0, h = (a.averageHr ?? 140) - 25, el = 30;
  const interval = /x\d/.test(a.name);
  for (let i = 0; i < n; i++) {
    const t = i * step;
    const phase = interval ? Math.sin((t / a.movingTimeS) * Math.PI * 12) > 0.3 : false;
    const target = (a.averageSpeedMps ?? 0) * (interval ? (phase ? 1.18 : 0.85) : 1 + 0.04 * Math.sin(t / 300)) * (0.97 + rand() * 0.06);
    vel.push(+target.toFixed(2));
    d += target * step;
    distance.push(Math.round(d));
    const hrTarget = (a.averageHr ?? 140) * (interval ? (phase ? 1.08 : 0.94) : 1) + Math.min(10, t / 600);
    h += (hrTarget - h) * 0.08 + (rand() - 0.5) * 2;
    hr.push(Math.round(h));
    el += a.elevationGainM ? Math.sin(t / 400) * 0.6 + (rand() - 0.5) * 0.4 : 0;
    alt.push(+el.toFixed(1));
    if (a.averageWatts) watts.push(Math.round(a.averageWatts * (interval ? (phase ? 1.35 : 0.75) : 1) * (0.9 + rand() * 0.2)));
    time.push(t);
  }
  const s: ActivityStreams = { time, distance, heartrate: hr, velocity_smooth: vel, altitude: alt };
  if (watts.length) s.watts = watts;
  return s;
}

/**
 * Resolves an API path (as the page would request it) to fixture data, or
 * undefined if the path isn't one these pages use.
 */
export function fixtureFor(path: string): unknown {
  const url = new URL(path, 'http://fixture.local');
  const q = url.searchParams;
  const p = url.pathname;
  const d = data();
  const today = FIXTURE_TODAY;
  if (p === '/api/settings') return FIXTURE_SETTINGS;
  if (p === '/api/activities') {
    const from = q.get('from') ?? '0000';
    const to = q.get('to') ?? '9999';
    const sport = q.get('sport');
    const limit = Number(q.get('limit') ?? 50);
    const offset = Number(q.get('cursor') ?? 0);
    const all = d.activities.filter((a) => a.startDateLocal.slice(0, 10) >= from.slice(0, 10) && a.startDateLocal.slice(0, 10) <= to.slice(0, 10) && (!sport || a.sportGroup === sport));
    const items = all.slice(offset, offset + limit);
    return { items, nextCursor: offset + limit < all.length ? String(offset + limit) : undefined };
  }
  const streams = p.match(/^\/api\/activities\/(\d+)\/streams$/);
  if (streams) return streamsFixture(Number(streams[1]));
  const one = p.match(/^\/api\/activities\/(\d+)$/);
  if (one) return d.activities.find((a) => a.id === Number(one[1]));
  if (p === '/api/gear') return d.gear;
  if (p === '/api/insights/records') return d.records;
  if (p === '/api/insights/predictions') return d.predictions;
  if (p === '/api/insights/weekly') return d.weekly.slice(-Number(q.get('weeks') ?? 12));
  if (p === '/api/insights/load') {
    const from = q.get('from') ?? '0000', to = q.get('to') ?? today;
    return d.load.filter((x) => x.date >= from && x.date <= to);
  }
  if (p === '/api/insights/efficiency') return d.efficiency.slice(-Number(q.get('weeks') ?? 26));
  if (p === '/api/insights/zones') {
    const from = q.get('from') ?? addDays(today, -27);
    const days = Math.round((localDate(q.get('to') ?? today).getTime() - localDate(from).getTime()) / 864e5) + 1;
    return zonesFixture(q.get('kind') ?? 'heartrate', days);
  }
  return undefined;
}
