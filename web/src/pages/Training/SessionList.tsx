import { useMemo, useState } from 'react';
import type { Activity, SportGroup } from '@hometrainer/shared';
import { GlassCard, Chip, SportIcon } from '@/components';
import { SPORT_COLOR, SPORT_GROUPS, SPORT_LABEL, sportTypeLabel } from './sports';
import { dayLabel, distance, distanceUnit, duration, effortFor, timeOfDay, type Units } from './format';

const PAGE = 12;

export function SessionList({ activities, units, onOpen, rangeLabel }: {
  activities: Activity[]; units: Units; onOpen: (a: Activity) => void; rangeLabel: string;
}) {
  const [sport, setSport] = useState<SportGroup | 'all'>('all');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);

  const present = useMemo(() => SPORT_GROUPS.filter((g) => activities.some((a) => a.sportGroup === g)), [activities]);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return activities.filter((a) => (sport === 'all' || a.sportGroup === sport) && (!needle || a.name.toLowerCase().includes(needle)));
  }, [activities, sport, q]);

  return (
    <GlassCard label="Recent sessions" chip={<Chip>{rangeLabel}</Chip>}>
      <div className="c2-toolbar">
        <div className="c2-seg" role="group" aria-label="Filter by sport">
          <button aria-pressed={sport === 'all'} onClick={() => { setSport('all'); setShown(PAGE); }}>All</button>
          {present.map((g) => (
            <button key={g} aria-pressed={sport === g} onClick={() => { setSport(g); setShown(PAGE); }}>{SPORT_LABEL[g]}</button>
          ))}
        </div>
        <input className="c2-search" type="search" placeholder="Search sessions" aria-label="Search sessions" value={q}
          onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} />
      </div>
      {filtered.length === 0 ? (
        <p className="c2-empty">No sessions match.</p>
      ) : (
        <ul className="c2-list">
          {filtered.slice(0, shown).map((a) => {
            const eff = effortFor(a.sportGroup, a.averageSpeedMps, units);
            return (
              <li key={a.id}>
                <button className="c2-row" onClick={() => onOpen(a)} aria-label={`Open ${a.name}, ${dayLabel(a.startDateLocal)}`}>
                  <span className="c2-icon" style={{ color: SPORT_COLOR[a.sportGroup] }}><SportIcon group={a.sportGroup} size={18} /></span>
                  <span style={{ minWidth: 0 }}>
                    <div className="c2-title">{a.name}</div>
                    <div className="c2-sub">{dayLabel(a.startDateLocal)} · {timeOfDay(a.startDateLocal)} · {sportTypeLabel(a.sportType)}{a.deviceName ? ` · ${a.deviceName}` : ''}</div>
                  </span>
                  <span className="c2-stat">
                    {a.distanceM > 0 ? <>{distance(a.distanceM, units, a.sportGroup === 'swim' ? 2 : 1)} {distanceUnit(units)}</> : duration(a.movingTimeS)}
                    <small>{a.distanceM > 0 ? duration(a.movingTimeS) : 'time'}</small>
                  </span>
                  <span className="c2-stat c2-hide-sm" style={{ minWidth: 72 }}>
                    {eff ? <>{eff.value}<small>{eff.unit}{a.averageHr ? ` · ${Math.round(a.averageHr)} bpm` : ''}</small></>
                      : a.averageHr ? <>{Math.round(a.averageHr)}<small>bpm avg</small></> : <>–<small>&nbsp;</small></>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {filtered.length > shown && (
        <button className="c2-link" onClick={() => setShown((n) => n + PAGE * 2)}>Show more ({filtered.length - shown} older)</button>
      )}
    </GlassCard>
  );
}
