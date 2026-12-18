import { useEffect, useMemo, useRef, useState } from 'react';
import { Area, AreaChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Activity, ActivityStreams } from '@hometrainer/shared';
import { Button, RouteSketch, SportIcon } from '@/components';
import { useStreams } from '@/lib/hooks';
import { SPORT_COLOR, sportTypeLabel } from './sports';
import { clock, dayLabel, distanceUnit, duration, effortFor, elevation, elevationUnit, paceUnit, speed, speedUnit, sportDistance, swimDistanceUnit, swimPaceUnit, timeOfDay, type Units } from './format';

type Row = { x: number; hr?: number; pace?: number; speed?: number; watts?: number; alt?: number };

/** Downsample to at most n points so long rides stay fast to draw. */
function thin<T>(arr: T[], n = 400): T[] {
  if (arr.length <= n) return arr;
  const step = arr.length / n;
  return Array.from({ length: n }, (_, i) => arr[Math.floor(i * step)]);
}

function rowsFrom(s: ActivityStreams, a: Activity, units: Units): { rows: Row[]; xIsDistance: boolean } {
  const time = (s.time as number[] | undefined) ?? [];
  const dist = s.distance as number[] | undefined;
  const xIsDistance = !!dist?.length && a.distanceM > 0;
  const n = (xIsDistance ? dist! : time).length;
  const hr = s.heartrate as number[] | undefined;
  const vel = s.velocity_smooth as number[] | undefined;
  const watts = s.watts as number[] | undefined;
  const alt = s.altitude as number[] | undefined;
  const swim = a.sportGroup === 'swim';
  // x axis: yd/m for swims, mi/km otherwise. Pace: per 100 yd/m for swims, per mi/km otherwise.
  const conv = swim ? (units === 'imperial' ? 0.9144 : 1) : units === 'imperial' ? 1609.344 : 1000;
  const paceDist = swim ? (units === 'imperial' ? 91.44 : 100) : conv;
  const rows: Row[] = [];
  for (let i = 0; i < n; i++) {
    const r: Row = { x: xIsDistance ? +(dist![i] / conv).toFixed(3) : +(time[i] / 60).toFixed(2) };
    if (hr) r.hr = hr[i];
    // Pool swims stream noisy speeds; nobody swims faster than ~2.2 m/s (under 0:42 /100 m), so drop those.
    if (vel && a.distanceM > 0 && vel[i] > 0.5 && !(swim && vel[i] > 2.2)) {
      if (a.sportGroup === 'ride') r.speed = Number(speed(vel[i], units));
      else r.pace = paceDist / vel[i] / 60; // minutes per unit (per 100 for swims)
    }
    if (watts) r.watts = watts[i];
    if (alt && !a.trainer && a.distanceM > 0) r.alt = Math.round(units === 'imperial' ? alt[i] / 0.3048 : alt[i]);
    rows.push(r);
  }
  return { rows: thin(rows), xIsDistance };
}

const tick = { fill: 'var(--text-faint, rgba(255,255,255,.42))', fontSize: 10 };
const mmss = (min: number) => clock(min * 60);

function StreamChart({ rows, dataKey, name, color, unit, fmt, xLabel, invert, area }: {
  rows: Row[]; dataKey: keyof Row; name: string; color: string; unit: string; fmt: (v: number) => string; xLabel: (x: number) => string; invert?: boolean; area?: boolean;
}) {
  const vals = rows.map((r) => r[dataKey]).filter((v): v is number => typeof v === 'number');
  if (vals.length < 2) return null;
  const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
  const max = invert ? Math.min(...vals) : Math.max(...vals);
  const sorted = [...vals].sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.98)];
  const pad = (hi - lo) * 0.15 || 1;
  const domain: [number, number] = [lo - pad, hi + pad];
  const tip = (
    <Tooltip cursor={{ stroke: 'var(--text-faint)' }} content={({ active, payload }) =>
      active && payload?.length ? <div className="c2-tip"><b>{fmt(Number(payload[0].value))} {unit}</b> · {xLabel(Number((payload[0].payload as Row).x))}</div> : null} />
  );
  const common = { data: rows, syncId: 'c2-activity', margin: { top: 4, right: 0, bottom: 0, left: 0 } };
  const x = <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tick={tick} tickLine={false} axisLine={false} tickFormatter={xLabel} minTickGap={40} />;
  const y = <YAxis hide domain={domain} reversed={invert} />;
  return (
    <div>
      <p className="c2-chart-label"><span>{name}</span><span className="c2-num">avg {fmt(avg)} · {invert ? 'best' : 'max'} {fmt(max)} {unit}</span></p>
      <ResponsiveContainer width="100%" height={area ? 70 : 90}>
        {area ? (
          <AreaChart {...common}>{x}{y}{tip}<Area dataKey={dataKey} name={name} stroke={color} fill={color} fillOpacity={0.18} strokeWidth={1.4} dot={false} isAnimationActive={false} /></AreaChart>
        ) : (
          <LineChart {...common}>{x}{y}{tip}<Line dataKey={dataKey} name={name} stroke={color} strokeWidth={1.4} dot={false} isAnimationActive={false} connectNulls /></LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export function ActivityDrawer({ activity, units, onClose }: { activity: Activity; units: Units; onClose: () => void }) {
  const a = activity;
  const streams = useStreams(a.hasStreams ? a.id : undefined);
  const panel = useRef<HTMLDivElement>(null);
  const [opener] = useState(() => document.activeElement as HTMLElement | null);

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, [onClose, opener]);

  const { rows, xIsDistance } = useMemo(() => (streams.data ? rowsFrom(streams.data, a, units) : { rows: [], xIsDistance: false }), [streams.data, a, units]);
  const xLabel = (x: number) => (!xIsDistance ? `${Math.round(x)} min`
    : a.sportGroup === 'swim' ? `${Math.round(x).toLocaleString()} ${swimDistanceUnit(units)}` : `${x.toFixed(1)} ${distanceUnit(units)}`);
  const eff = effortFor(a.sportGroup, a.averageSpeedMps, units);
  const color = SPORT_COLOR[a.sportGroup];

  const stats: [string, string, string?][] = [];
  if (a.distanceM > 0) { const d = sportDistance(a.sportGroup, a.distanceM, units, 2); stats.push(['Distance', d.value, d.unit]); }
  stats.push(['Moving time', clock(a.movingTimeS)]);
  if (eff) stats.push([a.sportGroup === 'ride' ? 'Avg speed' : 'Avg pace', eff.value, eff.unit]);
  if (a.elevationGainM > 0) stats.push(['Elevation', elevation(a.elevationGainM, units), elevationUnit(units)]);
  if (a.averageHr) stats.push(['Avg HR', String(Math.round(a.averageHr)), 'bpm']);
  if (a.maxHr) stats.push(['Max HR', String(Math.round(a.maxHr)), 'bpm']);
  if (a.averageWatts) stats.push(['Avg power', String(Math.round(a.averageWatts)), 'W']);
  if (a.weightedAverageWatts) stats.push(['Weighted power', String(Math.round(a.weightedAverageWatts)), 'W']);
  if (a.trainingLoad !== undefined) stats.push(['Training load', String(Math.round(a.trainingLoad))]);
  if (a.intensityFactor !== undefined) stats.push(['Intensity', a.intensityFactor.toFixed(2)]);
  if (a.averageCadence) stats.push(['Cadence', String(Math.round(a.sportGroup === 'run' ? a.averageCadence * 2 : a.averageCadence)), a.sportGroup === 'run' ? 'spm' : 'rpm']);
  if (a.kilojoules) stats.push(['Work', String(Math.round(a.kilojoules)), 'kJ']);
  if (a.elapsedTimeS > a.movingTimeS + 60) stats.push(['Elapsed', duration(a.elapsedTimeS)]);

  return (
    <div className="c2-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="c2-drawer" role="dialog" aria-modal="true" aria-labelledby="c2-drawer-title" tabIndex={-1} ref={panel}>
        <div className="c2-drawer-head">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
            <SportIcon group={a.sportGroup} size={42} />
            <div style={{ minWidth: 0 }}>
              <h2 id="c2-drawer-title">{a.name}</h2>
              <div className="c2-sub">{dayLabel(a.startDateLocal)} · {timeOfDay(a.startDateLocal)} · {sportTypeLabel(a.sportType)}{a.trainer ? ' · indoor' : ''}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <a className="c2-link" href={`https://www.strava.com/activities/${a.id}`} target="_blank" rel="noreferrer">View on Strava</a>
            <Button variant="ghost" onClick={onClose} aria-label="Close">Close</Button>
          </div>
        </div>

        <dl className="c2-stats">
          {stats.map(([k, v, u]) => <div key={k}><dt>{k}</dt><dd>{v}{u && <small>{u}</small>}</dd></div>)}
        </dl>

        {a.summaryPolyline && <RouteSketch polyline={a.summaryPolyline} height={180} />}

        {streams.isLoading && <p className="c2-empty">Loading streams…</p>}
        {!a.hasStreams && <p className="c2-empty">Detailed streams for this session haven't synced yet. They fill in newest first.</p>}
        {streams.error && <p className="c2-empty">Couldn't load streams ({streams.error.message}).</p>}
        {rows.length > 1 && (
          <div className="c2-stack">
            <StreamChart rows={rows} dataKey="hr" name="Heart rate" unit="bpm" color="var(--hr, #ff5a5f)" fmt={(v) => String(Math.round(v))} xLabel={xLabel} />
            {a.sportGroup === 'ride'
              ? <StreamChart rows={rows} dataKey="speed" name="Speed" unit={speedUnit(units)} color={color} fmt={(v) => v.toFixed(1)} xLabel={xLabel} />
              : <StreamChart rows={rows} dataKey="pace" name="Pace" unit={a.sportGroup === 'swim' ? swimPaceUnit(units) : paceUnit(units)} color={color} fmt={mmss} xLabel={xLabel} invert />}
            <StreamChart rows={rows} dataKey="watts" name="Power" unit="W" color="var(--power, #ffd166)" fmt={(v) => String(Math.round(v))} xLabel={xLabel} />
            <StreamChart rows={rows} dataKey="alt" name="Elevation" unit={elevationUnit(units)} color="var(--chart-muted, rgba(255,255,255,.55))" fmt={(v) => Math.round(v).toLocaleString()} xLabel={xLabel} area />
          </div>
        )}
        <div className="c2-faint c2-small">
          {a.deviceName ? `Recorded on ${a.deviceName} · ` : ''}Strava{eff && a.sportGroup !== 'ride' ? ` · ${eff.value}${eff.unit} average` : ''}
        </div>
      </div>
    </div>
  );
}

