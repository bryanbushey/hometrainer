import { useMemo } from 'react';
import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BestEffort, DailyLoad, RacePrediction, ZoneDistribution } from '@hometrainer/shared';
import { Chip, GlassCard, LineSpark } from '@/components';
import { ChartTip } from '../Training/ChartTip';
import { addDays, clock, duration, pace, paceUnit, shortDate, signed, type Units } from '../Training/format';
import { formLabel, rampLabel, rampRate, vo2Estimate } from './fitness';

const tick = { fill: 'var(--text-faint, rgba(255,255,255,.42))', fontSize: 10 };

/* ---------- Fitness / fatigue / form ---------- */

export const RANGES = [
  { key: '6w', label: '6W', days: 42 },
  { key: '3m', label: '3M', days: 91 },
  { key: '6m', label: '6M', days: 182 },
  { key: '1y', label: '1Y', days: 365 },
] as const;
export type RangeKey = (typeof RANGES)[number]['key'];

export function LoadChartCard({ load, range, onRange }: { load: DailyLoad[]; range: RangeKey; onRange: (r: RangeKey) => void }) {
  const days = RANGES.find((r) => r.key === range)!.days;
  const rows = load.slice(-days);
  const last = rows.at(-1);
  const first = rows[0];
  const delta = last && first ? last.ctl - first.ctl : 0;
  return (
    <GlassCard
      label="Fitness, fatigue and form"
      chip={<Chip>{RANGES.find((r) => r.key === range)!.label === '1Y' ? '12 months' : `${days} days`}</Chip>}
      hero={last ? Math.round(last.ctl) : '–'}
      unit={last ? `fitness · ${signed(delta)} over ${days} days` : undefined}
      source="Fitness = 42-day average load (CTL). Fatigue = 7-day (ATL). Form = fitness minus fatigue (TSB)."
    >
      <div className="c2-toolbar">
        <ul className="c2-legend" style={{ display: 'flex', gap: 14 }}>
          <li style={{ display: 'flex', gap: 6 }}><span className="c2-dot" style={{ background: 'var(--chart-ink, #fff)' }} />Fitness</li>
          <li style={{ display: 'flex', gap: 6 }}><span className="c2-dot" style={{ background: 'var(--fatigue, #ff8a8a)' }} />Fatigue</li>
          <li style={{ display: 'flex', gap: 6 }}><span className="c2-dot" style={{ background: 'var(--accent, #5b6cff)' }} />Form</li>
        </ul>
        <div className="c2-seg" role="group" aria-label="Date range">
          {RANGES.map((r) => <button key={r.key} aria-pressed={range === r.key} onClick={() => onRange(r.key)}>{r.label}</button>)}
        </div>
      </div>
      {rows.length < 2 ? <p className="c2-empty">Not enough history yet. This fills in as activities sync.</p> : (
        <ResponsiveContainer width="100%" height={250}>
          <ComposedChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <XAxis dataKey="date" tick={tick} tickLine={false} axisLine={false} tickFormatter={shortDate} minTickGap={48} />
            <YAxis hide domain={[(min: number) => Math.min(-10, Math.floor(min - 5)), (max: number) => Math.ceil(max + 5)]} />
            <ReferenceLine y={0} stroke="rgba(255,255,255,.18)" strokeDasharray="3 4" />
            <Tooltip cursor={{ stroke: 'rgba(255,255,255,.35)' }}
              content={<ChartTip title={(p) => shortDate(String(p.date))} format={(v) => Math.round(v)} />} />
            <Area dataKey="tsb" name="Form" type="monotone" stroke="var(--accent, #5b6cff)" fill="var(--accent, #5b6cff)" fillOpacity={0.22} strokeWidth={1.2} dot={false} isAnimationActive={false} />
            <Line dataKey="atl" name="Fatigue" type="monotone" stroke="var(--fatigue, #ff8a8a)" strokeWidth={1.2} strokeOpacity={0.8} dot={false} isAnimationActive={false} />
            <Line dataKey="ctl" name="Fitness" type="monotone" stroke="var(--chart-ink, #fff)" strokeWidth={2.2} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </GlassCard>
  );
}

/* ---------- Form and ramp rate ---------- */

export function FormCard({ load }: { load: DailyLoad[] }) {
  const last = load.at(-1);
  const ramp = rampRate(load);
  if (!last) return <GlassCard label="Form"><p className="c2-empty">No load data yet.</p></GlassCard>;
  const f = formLabel(last.tsb);
  const r = ramp === null ? null : rampLabel(ramp);
  return (
    <GlassCard label="Form" chip={<Chip tone={f.tone}>{f.label}</Chip>} hero={signed(last.tsb)} unit="TSB"
      source="Ramp rate = change in fitness over the last 7 days">
      <p className="c2-muted c2-small" style={{ margin: '2px 0 12px' }}>{f.note}</p>
      <div className="c2-stack" style={{ gap: 8 }}>
        <div className="c2-kv"><span className="c2-muted">Fitness</span><span className="c2-num">{Math.round(last.ctl)}</span></div>
        <div className="c2-kv"><span className="c2-muted">Fatigue</span><span className="c2-num">{Math.round(last.atl)}</span></div>
        {ramp !== null && r && (
          <div className="c2-kv"><span className="c2-muted">Ramp rate</span><span className="c2-num">{signed(ramp, 1)} / wk <Chip tone={r.tone}>{r.label}</Chip></span></div>
        )}
      </div>
    </GlassCard>
  );
}

/* ---------- VO2 max estimate ---------- */

/** Rough VO2 max bands for adults (ml/kg/min), for the meter only. */
const VO2_SCALE = { min: 30, max: 75 };

export function Vo2Card({ records, today }: { records: BestEffort[]; today: string }) {
  const est = useMemo(() => vo2Estimate(records, today), [records, today]);
  if (!est) {
    return <GlassCard label="VO2 max" chip={<Chip>Estimated</Chip>}><p className="c2-empty">Run a hard mile or longer and it will appear here.</p></GlassCard>;
  }
  const pct = (est.value - VO2_SCALE.min) / (VO2_SCALE.max - VO2_SCALE.min);
  return (
    <GlassCard label="VO2 max" chip={<Chip>Estimated</Chip>} hero={est.value.toFixed(0)} unit="ml/kg/min"
      source={`From your ${est.from.name} best effort (${clock(est.from.elapsedTimeS)}, ${shortDate(est.from.startDate)}) using Daniels' VDOT${est.recent ? '' : '. No effort in the last 6 months, so this may be out of date'}`}>
      <div className="c2-meter" style={{ marginTop: 10 }} role="meter" aria-label="VO2 max on a 30 to 75 scale"
        aria-valuemin={VO2_SCALE.min} aria-valuemax={VO2_SCALE.max} aria-valuenow={Math.round(est.value)}>
        <span style={{ width: `${Math.min(100, Math.max(3, pct * 100))}%`, background: 'linear-gradient(90deg, var(--sport-swim, #3fd0c9), var(--accent, #5b6cff), var(--sport-run, #ff8a3d))' }} />
      </div>
      <div className="c2-kv c2-faint c2-small" style={{ marginTop: 4 }}><span>{VO2_SCALE.min}</span><span>{VO2_SCALE.max}</span></div>
    </GlassCard>
  );
}

/* ---------- Race predictor ---------- */

export function PredictorCard({ predictions, units }: { predictions: RacePrediction[]; units: Units }) {
  const based = predictions[0]?.basedOn;
  return (
    <GlassCard label="Race predictor" chip={<Chip>Riegel</Chip>} source={based ? `Based on your ${based.effortName} best effort` : undefined}>
      {predictions.length === 0 ? <p className="c2-empty">Predictions need at least one running best effort.</p> : (
        <table className="c2-table">
          <thead><tr><th>Race</th><th>Time</th><th>Pace</th></tr></thead>
          <tbody>
            {[...predictions].sort((a, b) => a.distanceM - b.distanceM).map((p) => (
              <tr key={p.distanceName}>
                <td>{p.distanceName}</td>
                <td style={{ fontWeight: 600 }}>{clock(p.predictedTimeS)}</td>
                <td className="c2-muted">{pace(p.distanceM / p.predictedTimeS, units)}{paceUnit(units)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </GlassCard>
  );
}

/* ---------- Aerobic efficiency trend ---------- */

export function EfficiencyCard({ data, sport, onSport }: {
  data: { weekStart: string; efficiencyFactor: number }[]; sport: 'run' | 'ride'; onSport: (s: 'run' | 'ride') => void;
}) {
  const rows = data.filter((d) => d.efficiencyFactor > 0);
  const last = rows.at(-1)?.efficiencyFactor;
  const firstAvg = rows.slice(0, 4).reduce((s, d) => s + d.efficiencyFactor, 0) / Math.max(1, Math.min(4, rows.length));
  const lastAvg = rows.slice(-4).reduce((s, d) => s + d.efficiencyFactor, 0) / Math.max(1, Math.min(4, rows.length));
  const change = rows.length >= 8 ? ((lastAvg - firstAvg) / firstAvg) * 100 : null;
  return (
    <GlassCard label="Aerobic efficiency" chip={change !== null ? <Chip tone={change >= 0 ? 'good' : 'warn'}>{signed(change, 1)}%</Chip> : <Chip>{rows.length} weeks</Chip>}
      hero={last !== undefined ? last.toFixed(2) : '–'} unit={sport === 'run' ? 'speed per heartbeat' : 'watts per heartbeat'}
      source="Weekly average for steady sessions. Higher means more output at the same heart rate.">
      <div className="c2-toolbar">
        <div className="c2-seg" role="group" aria-label="Sport">
          <button aria-pressed={sport === 'run'} onClick={() => onSport('run')}>Run</button>
          <button aria-pressed={sport === 'ride'} onClick={() => onSport('ride')}>Ride</button>
        </div>
      </div>
      {rows.length < 2 ? <p className="c2-empty">Needs a few weeks of {sport === 'run' ? 'runs' : 'rides'} with heart rate.</p> : (
        <LineSpark data={rows} xKey="weekStart" series={[{ key: 'efficiencyFactor', name: 'Efficiency' }]} height={110}
          formatY={(v: number) => v.toFixed(2)} formatX={(x: string) => shortDate(x)} />
      )}
    </GlassCard>
  );
}

/* ---------- Zone distribution ---------- */

const ZONE_COLORS = ['var(--zone-1, #7dd3fc)', 'var(--zone-2, #5b8cff)', 'var(--zone-3, #a78bfa)', 'var(--zone-4, #ff8a3d)', 'var(--zone-5, #ff5a5f)', 'var(--zone-6, #e11d48)', 'var(--zone-7, #9f1239)'];
const ZONE_RANGES = [{ key: '28', label: '28D', days: 28 }, { key: '90', label: '90D', days: 90 }] as const;

export function ZonesCard({ zones, kind, onKind, days, onDays, today }: {
  zones: ZoneDistribution | undefined; kind: ZoneDistribution['kind']; onKind: (k: ZoneDistribution['kind']) => void;
  days: number; onDays: (d: number) => void; today: string;
}) {
  const list = zones?.zones ?? [];
  const total = list.reduce((s, z) => s + z.seconds, 0);
  const lowShare = total ? (list.slice(0, 2).reduce((s, z) => s + z.seconds, 0) / total) * 100 : 0;
  const unit = kind === 'power' ? 'W' : 'bpm';
  const fmtRange = (z: { min: number; max: number | null }) => (z.max === null ? `${z.min}+ ${unit}` : `${z.min}–${z.max} ${unit}`);
  return (
    <GlassCard label="Time in zones" chip={<Chip>{shortDate(addDays(today, -days + 1))} – {shortDate(today)}</Chip>}
      hero={total ? Math.round(lowShare) : '–'} unit={total ? '% easy (zones 1–2)' : undefined}
      source={kind === 'power' ? 'Power zones from your FTP' : 'Heart rate zones from Strava or your settings'}>
      <div className="c2-toolbar">
        <div className="c2-seg" role="group" aria-label="Zone type">
          <button aria-pressed={kind === 'heartrate'} onClick={() => onKind('heartrate')}>Heart rate</button>
          <button aria-pressed={kind === 'power'} onClick={() => onKind('power')}>Power</button>
        </div>
        <div className="c2-seg" role="group" aria-label="Zone date range">
          {ZONE_RANGES.map((r) => <button key={r.key} aria-pressed={days === r.days} onClick={() => onDays(r.days)}>{r.label}</button>)}
        </div>
      </div>
      {!total ? <p className="c2-empty">No {kind === 'power' ? 'power' : 'heart rate'} data in this range.</p> : (
        <div className="c2-stack" style={{ gap: 9 }}>
          {list.map((z, i) => {
            const pct = (z.seconds / total) * 100;
            return (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 64px 40px', gap: 10, alignItems: 'center', fontSize: 13 }}>
                <span style={{ fontWeight: 600 }}>Z{i + 1}</span>
                <div>
                  <div className="c2-meter" style={{ height: 8 }}><span style={{ width: `${Math.max(1.5, pct)}%`, background: ZONE_COLORS[i] }} /></div>
                  <div className="c2-faint" style={{ fontSize: 11, marginTop: 3 }}>{fmtRange(z)}</div>
                </div>
                <span className="c2-num c2-muted" style={{ textAlign: 'right' }}>{duration(z.seconds)}</span>
                <span className="c2-num" style={{ textAlign: 'right' }}>{Math.round(pct)}%</span>
              </div>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
}
