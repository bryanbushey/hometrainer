// Generates web/src/fixtures/*.json: deterministic demo data shaped exactly
// like the types in packages/shared/src/index.ts. Run: npm run fixtures -w web
// The demo athlete is fictional. "Today" is fixed so screenshots are stable.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'fixtures');
const TODAY = '2026-12-15';
const DAYS = 160;

// ---- helpers -------------------------------------------------------------
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const r = (min, max) => min + rand() * (max - min);
const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const dow = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 Sun
function encodePolyline(points) {
  let out = '';
  let pLat = 0;
  let pLng = 0;
  const enc = (v) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    let s = '';
    while (v >= 0x20) {
      s += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return s + String.fromCharCode(v + 63);
  };
  for (const [lat, lng] of points) {
    const a = Math.round(lat * 1e5);
    const b = Math.round(lng * 1e5);
    out += enc(a - pLat) + enc(b - pLng);
    pLat = a;
    pLng = b;
  }
  return out;
}
function loopRoute(km, seedAngle) {
  const pts = [];
  const n = 120;
  const radius = km / (2 * Math.PI) / 111; // degrees
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const wobble = 1 + 0.25 * Math.sin(3 * t + seedAngle) + 0.12 * Math.cos(7 * t);
    pts.push([30.27 + radius * wobble * Math.sin(t), -97.74 + radius * 1.3 * wobble * Math.cos(t + 0.4)]);
  }
  return encodePolyline(pts);
}
const write = (name, data) => writeFileSync(join(OUT, `${name}.json`), JSON.stringify(data, null, 2) + '\n');

// ---- weekly template -----------------------------------------------------
// dow: [sportType, group, minutes, intensity(0..1), name]
const template = {
  1: [['Swim', 'swim', 50, 0.65, 'Masters swim']],
  2: [['VirtualRide', 'ride', 60, 0.85, 'Zwift VO2 6x3'], ['WeightTraining', 'strength', 40, 0.5, 'Strength A']],
  3: [['Run', 'run', 50, 0.72, 'Easy run']],
  4: [['Swim', 'swim', 45, 0.7, 'CSS swim'], ['Run', 'run', 45, 0.88, 'Threshold intervals']],
  5: [['WeightTraining', 'strength', 40, 0.5, 'Strength B']],
  6: [['Ride', 'ride', 150, 0.72, 'Saturday long ride']],
  0: [['Run', 'run', 95, 0.75, 'Sunday long run']],
};

const activities = [];
const loadByDay = new Map();
let id = 16_400_000_000;
const start = addDays(TODAY, -DAYS + 1);
for (let i = 0; i < DAYS; i++) {
  const date = addDays(start, i);
  const growth = 0.75 + 0.35 * (i / DAYS); // volume builds over the block
  const recoveryWeek = Math.floor(i / 7) % 4 === 3;
  for (const [sportType, group, mins, intensity, name] of template[dow(date)] ?? []) {
    if (rand() < 0.08 && date < addDays(TODAY, -7)) continue; // missed session (never in the last week, so the demo looks complete)
    if (date === TODAY && group !== 'strength') continue; // today: only the morning strength session so far
    const scale = growth * (recoveryWeek ? 0.65 : 1) * r(0.9, 1.1);
    const movingTimeS = Math.round(mins * 60 * scale);
    const speed = { run: r(2.9, 3.4), ride: r(8.2, 9.4), swim: r(0.78, 0.86), strength: 0, other: 1.4 }[group];
    const distanceM = group === 'strength' ? 0 : Math.round(movingTimeS * speed);
    const avgHr = group === 'strength' ? Math.round(r(105, 120)) : Math.round(118 + intensity * 50 + r(-4, 4));
    const load = Math.round((movingTimeS / 3600) * intensity * intensity * 100);
    const hour = { swim: 6, strength: 7, ride: 17, run: 6 }[group] ?? 7;
    const local = `${date}T${String(hour).padStart(2, '0')}:${String(Math.floor(r(0, 50))).padStart(2, '0')}:00`;
    const a = {
      id: id++,
      name,
      sportType,
      sportGroup: group,
      startDate: new Date(`${local}-06:00`).toISOString().replace('.000', ''),
      startDateLocal: `${local}Z`,
      timezone: '(GMT-06:00) America/Chicago',
      distanceM,
      movingTimeS,
      elapsedTimeS: Math.round(movingTimeS * r(1.0, 1.08)),
      elevationGainM: group === 'run' || sportType === 'Ride' ? Math.round(distanceM / 1000 * r(4, 9)) : 0,
      averageSpeedMps: speed ? round(speed, 3) : undefined,
      maxSpeedMps: speed ? round(speed * r(1.3, 1.6), 3) : undefined,
      averageHr: avgHr,
      maxHr: Math.round(avgHr + r(12, 22)),
      averageWatts: group === 'ride' ? Math.round(150 + intensity * 70) : undefined,
      weightedAverageWatts: group === 'ride' ? Math.round(160 + intensity * 75) : undefined,
      kilojoules: group === 'ride' ? Math.round((150 + intensity * 70) * movingTimeS / 1000) : undefined,
      averageCadence: group === 'run' ? Math.round(r(84, 90)) : group === 'ride' ? Math.round(r(84, 94)) : undefined,
      sufferScore: Math.round(load * 0.9),
      trainer: sportType === 'VirtualRide',
      commute: false,
      gearId: group === 'run' ? (i % 3 ? 'g101' : 'g102') : group === 'ride' ? 'b201' : undefined,
      summaryPolyline: sportType === 'Run' || sportType === 'Ride' ? loopRoute(distanceM / 1000, i) : undefined,
      deviceName: 'Garmin Forerunner 965',
      hasStreams: true,
      trainingLoad: load,
      intensityFactor: round(intensity, 2),
    };
    for (const k of Object.keys(a)) if (a[k] === undefined) delete a[k];
    activities.push(a);
    loadByDay.set(date, (loadByDay.get(date) ?? 0) + load);
  }
}
activities.sort((a, b) => (a.startDate < b.startDate ? 1 : -1)); // newest first

// ---- daily load (CTL/ATL/TSB) --------------------------------------------
const daily = [];
let ctl = 38;
let atl = 40;
for (let i = 0; i < DAYS; i++) {
  const date = addDays(start, i);
  const load = loadByDay.get(date) ?? 0;
  const tsb = round(ctl - atl, 1); // yesterday's values
  ctl = ctl + (load - ctl) / 42;
  atl = atl + (load - atl) / 7;
  daily.push({ date, load, ctl: round(ctl, 1), atl: round(atl, 1), tsb });
}
const todayLoad = daily[daily.length - 1];

// ---- weekly summaries ----------------------------------------------------
const mondayOf = (iso) => addDays(iso, -((dow(iso) + 6) % 7));
const emptyGroup = () => ({ count: 0, distanceM: 0, movingTimeS: 0, load: 0 });
const weeksMap = new Map();
for (const a of activities) {
  const wk = mondayOf(a.startDateLocal.slice(0, 10));
  if (!weeksMap.has(wk)) {
    weeksMap.set(wk, {
      weekStart: wk,
      bySport: { run: emptyGroup(), ride: emptyGroup(), swim: emptyGroup(), strength: emptyGroup(), other: emptyGroup() },
      total: emptyGroup(),
    });
  }
  const w = weeksMap.get(wk);
  for (const g of [w.bySport[a.sportGroup], w.total]) {
    g.count += 1;
    g.distanceM += a.distanceM;
    g.movingTimeS += a.movingTimeS;
    g.load += a.trainingLoad;
  }
}
const weekly = [...weeksMap.values()].sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1));

// ---- readiness -----------------------------------------------------------
const last7 = daily.slice(-7);
const last28 = daily.slice(-28);
const ramp = round(todayLoad.ctl - daily[daily.length - 8].ctl, 1);
const mean7 = last7.reduce((s, d) => s + d.load, 0) / 7;
const sd7 = Math.sqrt(last7.reduce((s, d) => s + (d.load - mean7) ** 2, 0) / 7) || 1;
const monotony = round(mean7 / sd7, 2);
const readiness = {
  date: TODAY,
  score: 57,
  label: 'on track',
  headline: 'Recovery is on track.',
  factors: [
    { name: 'Form (TSB)', value: `${todayLoad.tsb > 0 ? '+' : ''}${todayLoad.tsb}`, impact: todayLoad.tsb < -15 ? 'down' : 'neutral' },
    { name: 'Ramp rate', value: `${ramp > 0 ? '+' : ''}${ramp} / wk`, impact: ramp > 6 ? 'down' : 'up' },
    { name: 'Monotony', value: String(monotony), impact: monotony > 2 ? 'down' : 'up' },
    { name: 'Last hard session', value: '1 day ago', impact: 'down' },
  ],
};
void last28;

// ---- plan ----------------------------------------------------------------
const race = { id: 1, name: 'Gulf Coast 70.3', date: '2027-05-09', sport: 'triathlon', distanceM: 113000, targetTimeS: 5 * 3600 - 60, priority: 'A' };
const blockStart = '2026-11-03';
const phases = [
  { id: 1, raceGoalId: 1, name: 'Base', startDate: blockStart, endDate: '2026-12-28', focus: 'Aerobic volume, strength' },
  { id: 2, raceGoalId: 1, name: 'Build 1', startDate: '2026-12-29', endDate: '2027-02-22', focus: 'Threshold, bike FTP' },
  { id: 3, raceGoalId: 1, name: 'Build 2', startDate: '2027-02-23', endDate: '2027-04-05', focus: 'Race-specific bricks' },
  { id: 4, raceGoalId: 1, name: 'Peak', startDate: '2027-04-06', endDate: '2027-04-26', focus: 'Race simulation' },
  { id: 5, raceGoalId: 1, name: 'Taper', startDate: '2027-04-27', endDate: '2027-05-09', focus: 'Freshen up' },
];
const sessions = [];
let sid = 1;
const weekStart = mondayOf(TODAY);
for (let d = 0; d < 14; d++) {
  const date = addDays(weekStart, d);
  for (const [, group, mins, , title] of template[dow(date)] ?? []) {
    const done = activities.find((a) => a.startDateLocal.startsWith(date) && a.name === title);
    const s = { id: sid++, date, sportGroup: group, title, plannedDurationS: mins * 60 };
    if (done) s.completedActivityId = done.id;
    sessions.push(s);
  }
}
const daysOut = Math.round((Date.parse(race.date) - Date.parse(TODAY)) / 86400000);
const nextSession = sessions.find((s) => s.date >= TODAY && !s.completedActivityId);

// ---- today view ----------------------------------------------------------
const latest = activities.find((a) => a.summaryPolyline);
const thisWeek = weeksMap.get(mondayOf(TODAY)) ?? weekly[weekly.length - 1];
// The week in progress is short; show the last full week + this one in the card via last7Days.
let streak = 0;
for (let i = daily.length - 1; i >= 0 && daily[i].load > 0; i--) streak++;
const today = {
  date: TODAY,
  readiness,
  form: todayLoad,
  weekVolume: thisWeek,
  last7Days: last7.map((d) => ({
    date: d.date,
    load: d.load,
    distanceM: activities.filter((a) => a.startDateLocal.startsWith(d.date)).reduce((s, a) => s + a.distanceM, 0),
  })),
  latestActivity: latest,
  latestActivityPolyline: latest.summaryPolyline,
  nextSession,
  nextRace: { ...race, daysOut },
  streakDays: streak,
};

// ---- streams for the latest activity ---------------------------------------
const n = Math.floor(latest.movingTimeS / 10);
const streams = { time: [], distance: [], heartrate: [], altitude: [], velocity_smooth: [], cadence: [] };
for (let i = 0; i < n; i++) {
  const t = i * 10;
  const warm = Math.min(1, t / 900);
  streams.time.push(t);
  streams.distance.push(round((latest.distanceM * i) / n, 1));
  streams.heartrate.push(Math.round(115 + warm * 30 + 6 * Math.sin(i / 25) + (i / n) * 8 + r(-2, 2)));
  streams.altitude.push(round(160 + 18 * Math.sin(i / 40) + 9 * Math.sin(i / 11), 1));
  streams.velocity_smooth.push(round(latest.averageSpeedMps * (0.92 + 0.1 * Math.sin(i / 30)) + r(-0.05, 0.05), 3));
  streams.cadence.push(Math.round(86 + r(-2, 2)));
}

// ---- write -----------------------------------------------------------------
mkdirSync(OUT, { recursive: true });
write('health', { ok: true, version: '0.0.1' });
write('setup-status', { hasCredentials: true, connected: true });
write('athlete', {
  id: 98765432,
  firstName: 'Alex',
  lastName: 'Rivera',
  measurementPreference: 'feet',
  weightKg: 79.3,
  ftpWatts: 226,
});
write('settings', {
  maxHr: 188,
  restingHr: 47,
  lthr: 167,
  ftpWatts: 226,
  thresholdPaceSecPerKm: 265,
  swimCssSecPer100m: 127,
  theme: 'glass',
  units: 'imperial',
});
write('sync-status', {
  connected: true,
  athleteId: 98765432,
  lastSyncAt: `${TODAY}T13:05:00Z`,
  state: 'idle',
  backfill: { activitiesTotal: activities.length, activitiesSynced: activities.length, streamsPending: 0 },
  rateLimit: { shortUsed: 12, shortLimit: 100, dailyUsed: 140, dailyLimit: 1000 },
});
write('activities', { items: activities });
write('activity-detail', latest);
write('activity-streams', streams);
write('gear', [
  { id: 'g101', name: 'Daily trainer', kind: 'shoe', distanceM: 612000, retired: false },
  { id: 'g102', name: 'Race shoe', kind: 'shoe', distanceM: 188000, retired: false },
  { id: 'b201', name: 'Tri bike', kind: 'bike', distanceM: 4810000, retired: false },
]);
write('dashboard-today', today);
write('insights-load', daily);
write('insights-readiness', readiness);
write('insights-weekly', weekly.slice(-12));
write('insights-zones', {
  kind: 'heartrate',
  zones: [
    { min: 0, max: 125, seconds: 41000 },
    { min: 125, max: 145, seconds: 98000 },
    { min: 145, max: 158, seconds: 36000 },
    { min: 158, max: 168, seconds: 14000 },
    { min: 168, max: null, seconds: 4200 },
  ],
});
const best = (name, distanceM, t, pr) => {
  const a = activities.find((x) => x.sportGroup === 'run');
  return { name, distanceM, elapsedTimeS: t, activityId: a.id, startDate: a.startDate, ...(pr ? { prRank: pr } : {}) };
};
write('insights-records', [
  best('1 mile', 1609, 352, 1),
  best('5k', 5000, 1188, 2),
  best('10k', 10000, 2490),
  best('Half-Marathon', 21097, 5980, 1),
]);
const a0 = activities.find((x) => x.sportGroup === 'run');
write('insights-predictions', [
  { distanceName: '5k', distanceM: 5000, predictedTimeS: 1170, basedOn: { activityId: a0.id, effortName: 'Half-Marathon' } },
  { distanceName: '10k', distanceM: 10000, predictedTimeS: 2440, basedOn: { activityId: a0.id, effortName: 'Half-Marathon' } },
  { distanceName: 'Half Marathon', distanceM: 21097, predictedTimeS: 6006, basedOn: { activityId: a0.id, effortName: 'Half-Marathon' } },
  { distanceName: 'Marathon', distanceM: 42195, predictedTimeS: 13311, basedOn: { activityId: a0.id, effortName: 'Half-Marathon' } },
]);
write(
  'insights-efficiency',
  weekly.slice(-12).map((w, i) => ({ weekStart: w.weekStart, efficiencyFactor: round(1.42 + i * 0.012 + r(-0.02, 0.02), 3) })),
);
write('plan-races', [race]);
write('plan-phases', phases);
write('plan-sessions', sessions);
console.log(`Wrote fixtures to ${OUT} (${activities.length} activities, today ${TODAY})`);
