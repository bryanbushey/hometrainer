import { useMemo, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import type { Activity, BestEffort, Gear, SportGroup, WeeklySummary } from '@hometrainer/shared';
import { GlassCard, Chip, Donut } from '@/components';
import { ChartTip } from './ChartTip';
import { SPORT_COLOR, SPORT_GROUPS, SPORT_LABEL } from './sports';
import { clock, distance, distanceUnit, monthLabel, pace, paceUnit, shortDate, type Units } from './format';

/* ---------- Load mix donut (last 28 days) ---------- */

export function LoadMixCard({ activities }: { activities: Activity[] }) {
  const { segments, total, byLoad } = useMemo(() => {
    const anyLoad = activities.some((a) => (a.trainingLoad ?? 0) > 0);
    const sums = new Map<SportGroup, number>();
    for (const a of activities) {
      const v = anyLoad ? a.trainingLoad ?? 0 : a.movingTimeS;
      sums.set(a.sportGroup, (sums.get(a.sportGroup) ?? 0) + v);
    }
    const total = [...sums.values()].reduce((s, v) => s + v, 0);
    const segments = SPORT_GROUPS.filter((g) => (sums.get(g) ?? 0) > 0)
      .map((g) => ({ label: SPORT_LABEL[g], value: sums.get(g)!, color: SPORT_COLOR[g], group: g }));
    return { segments, total, byLoad: anyLoad };
  }, [activities]);

  return (
    <GlassCard label="Load mix" chip={<Chip>28 days</Chip>} source={byLoad ? 'Share of training load' : 'Share of moving time'}>
      {total === 0 ? <p className="c2-empty">No sessions in the last 28 days.</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 16, alignItems: 'center' }}>
          <Donut segments={segments} size={128} />
          <ul className="c2-legend">
            {segments.map((s) => (
              <li key={s.label}>
                <span className="c2-dot" style={{ background: s.color }} />
                <span>{s.label}</span>
                <span className="c2-num c2-muted">{Math.round((s.value / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </GlassCard>
  );
}

/* ---------- Weekly / monthly volume (stacked by sport) ---------- */

type Metric = 'time' | 'distance' | 'load';
type Period = 'week' | 'month';

export function VolumeCard({ weekly, activities, units }: { weekly: WeeklySummary[]; activities: Activity[]; units: Units }) {
  const [period, setPeriod] = useState<Period>('week');
  const [metric, setMetric] = useState<Metric>('time');

  const rows = useMemo(() => {
    const val = (b: { movingTimeS: number; distanceM: number; load: number }) =>
      metric === 'time' ? b.movingTimeS / 3600 : metric === 'distance' ? Number(distance(b.distanceM, units, 2)) : b.load;
    if (period === 'week') {
      return weekly.map((w) => {
        const r: Record<string, number | string> = { label: shortDate(w.weekStart), key: w.weekStart };
        for (const g of SPORT_GROUPS) r[g] = +val(w.bySport[g] ?? { movingTimeS: 0, distanceM: 0, load: 0 }).toFixed(2);
        r.total = +val(w.total).toFixed(2);
        return r;
      });
    }
    const months = new Map<string, Record<string, number | string>>();
    for (const a of activities) {
      const k = a.startDateLocal.slice(0, 7);
      const r = months.get(k) ?? { label: monthLabel(`${k}-01`), key: k, total: 0, ...Object.fromEntries(SPORT_GROUPS.map((g) => [g, 0])) };
      const v = val({ movingTimeS: a.movingTimeS, distanceM: a.distanceM, load: a.trainingLoad ?? 0 });
      r[a.sportGroup] = +((r[a.sportGroup] as number) + v).toFixed(2);
      r.total = +((r.total as number) + v).toFixed(2);
      months.set(k, r);
    }
    return [...months.values()].sort((a, b) => String(a.key).localeCompare(String(b.key))).slice(-12);
  }, [weekly, activities, period, metric, units]);

  const unit = metric === 'time' ? 'hrs' : metric === 'distance' ? distanceUnit(units) : 'load';
  const fmt = (v: number) => (metric === 'time' ? v.toFixed(1) : Math.round(v).toLocaleString());
  const latest = rows.at(-1)?.total as number | undefined;
  const avg = rows.length > 1 ? rows.slice(0, -1).reduce((s, r) => s + (r.total as number), 0) / (rows.length - 1) : undefined;
  const groups = SPORT_GROUPS.filter((g) => rows.some((r) => (r[g] as number) > 0));

  return (
    <GlassCard
      label={period === 'week' ? 'Weekly volume' : 'Monthly volume'}
      chip={<Chip>{period === 'week' ? `${rows.length} weeks` : `${rows.length} months`}</Chip>}
      hero={latest !== undefined ? fmt(latest) : '–'}
      unit={`${unit} ${period === 'week' ? 'this week' : 'this month'}`}
      source={avg !== undefined ? `Average ${fmt(avg)} ${unit} per ${period}` : undefined}
    >
      <div className="c2-toolbar">
        <div className="c2-seg" role="group" aria-label="Period">
          <button aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>Weekly</button>
          <button aria-pressed={period === 'month'} onClick={() => setPeriod('month')}>Monthly</button>
        </div>
        <div className="c2-seg" role="group" aria-label="Measure">
          <button aria-pressed={metric === 'time'} onClick={() => setMetric('time')}>Time</button>
          <button aria-pressed={metric === 'distance'} onClick={() => setMetric('distance')}>Distance</button>
          <button aria-pressed={metric === 'load'} onClick={() => setMetric('load')}>Load</button>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="22%">
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18}
            tick={{ fill: 'var(--text-faint, rgba(255,255,255,.42))', fontSize: 10 }} />
          <Tooltip cursor={{ fill: 'rgba(255,255,255,.06)' }}
            content={<ChartTip title={(p) => `${p.label} · ${fmt(p.total as number)} ${unit}`} format={(v) => `${fmt(v)} ${unit}`} />} />
          {groups.map((g, i) => (
            <Bar key={g} dataKey={g} name={SPORT_LABEL[g]} stackId="v" fill={SPORT_COLOR[g]}
              radius={i === groups.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </GlassCard>
  );
}

/* ---------- Records (best efforts and PRs) ---------- */

export function RecordsCard({ records, units, onOpen }: { records: BestEffort[]; units: Units; onOpen: (activityId: number) => void }) {
  const sorted = [...records].sort((a, b) => a.distanceM - b.distanceM);
  const prs = records.filter((r) => r.prRank === 1).length;
  return (
    <GlassCard label="Records" chip={<Chip tone="accent">{prs} PRs</Chip>} source="Strava best efforts, running">
      {sorted.length === 0 ? <p className="c2-empty">No best efforts yet. They appear after your runs sync.</p> : (
        <table className="c2-table">
          <thead><tr><th>Distance</th><th>Time</th><th>Pace</th><th>Date</th></tr></thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.name}>
                <td>
                  <button className="c2-link" style={{ padding: 0, color: 'inherit', fontSize: 13 }} onClick={() => onOpen(r.activityId)}>{r.name}</button>
                  {r.prRank && <span className="c2-pr" data-rank={r.prRank} title={r.prRank === 1 ? 'Personal record' : `${r.prRank === 2 ? '2nd' : '3rd'} best`}>{r.prRank === 1 ? 'PR' : `#${r.prRank}`}</span>}
                </td>
                <td>{clock(r.elapsedTimeS)}</td>
                <td className="c2-muted">{pace(r.distanceM / r.elapsedTimeS, units)}{paceUnit(units)}</td>
                <td className="c2-muted">{shortDate(r.startDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </GlassCard>
  );
}

/* ---------- Gear mileage ---------- */

/** Common replacement guide for running shoes. */
const SHOE_LIMIT_M = 500 * 1609.344;

export function GearCard({ gear, units }: { gear: Gear[]; units: Units }) {
  const [showRetired, setShowRetired] = useState(false);
  const list = gear.filter((g) => showRetired || !g.retired).sort((a, b) => (a.kind === b.kind ? b.distanceM - a.distanceM : a.kind === 'shoe' ? -1 : 1));
  const maxBike = Math.max(1, ...gear.filter((g) => g.kind === 'bike').map((g) => g.distanceM));
  const retired = gear.filter((g) => g.retired).length;
  return (
    <GlassCard label="Gear" chip={<Chip>{gear.filter((g) => !g.retired).length} active</Chip>}
      source={`Shoes flagged past ${distance(SHOE_LIMIT_M, units, 0)} ${distanceUnit(units)}`}>
      {list.length === 0 ? <p className="c2-empty">No gear on your Strava profile.</p> : (
        <div className="c2-stack">
          {list.map((g) => {
            const shoe = g.kind === 'shoe';
            const pct = shoe ? Math.min(1, g.distanceM / SHOE_LIMIT_M) : g.distanceM / maxBike;
            const warn = shoe && !g.retired && g.distanceM >= SHOE_LIMIT_M;
            return (
              <div key={g.id} style={{ opacity: g.retired ? 0.55 : 1 }}>
                <div className="c2-kv">
                  <span>{g.name}{g.retired && <span className="c2-faint"> · retired</span>}{warn && <span style={{ color: 'var(--warn, #ffb547)' }}> · replace soon</span>}</span>
                  <span className="c2-num">{Math.round(Number(distance(g.distanceM, units, 0))).toLocaleString()} <span className="c2-muted">{distanceUnit(units)}</span></span>
                </div>
                <div className="c2-meter" data-warn={warn} style={{ marginTop: 6 }} role="meter" aria-label={`${g.name} distance`}
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
                  <span style={{ width: `${Math.max(3, pct * 100)}%` }} />
                </div>
              </div>
            );
          })}
          {retired > 0 && (
            <button className="c2-link" style={{ padding: 0 }} onClick={() => setShowRetired((v) => !v)}>
              {showRetired ? 'Hide retired' : `Show ${retired} retired`}
            </button>
          )}
        </div>
      )}
    </GlassCard>
  );
}

