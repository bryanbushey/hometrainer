/**
 * Fitness page (workstream C2): the reel's "Health" page rebuilt from what
 * Strava can honestly give us. "Your fitness is building."
 */
import { useMemo, useState } from 'react';
import type { ZoneDistribution } from '@hometrainer/shared';
import { PageHeader } from '@/components';
import { addDays, today, useEfficiency, useLoad, usePredictions, useRecords, useSettings, useZones } from '../Training/data';
import { localDate, signed, type Units } from '../Training/format';
import { EfficiencyCard, FormCard, LoadChartCard, PredictorCard, Vo2Card, ZonesCard, type RangeKey } from './cards';
import { headline, rampRate, vo2Estimate } from './fitness';
import '../Training/c2.css';

const EYEBROW = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

export default function FitnessPage() {
  const settings = useSettings();
  const units: Units = settings.data?.units ?? 'metric';
  const now = today(settings.sample);

  const [range, setRange] = useState<RangeKey>('3m');
  const [effSport, setEffSport] = useState<'run' | 'ride'>('run');
  const [zoneKind, setZoneKind] = useState<ZoneDistribution['kind']>('heartrate');
  const [zoneDays, setZoneDays] = useState(28);

  // One year of daily load serves every range on the chart.
  const load = useLoad(addDays(now, -365), now);
  const records = useRecords();
  const predictions = usePredictions();
  const efficiency = useEfficiency(effSport, 26);
  const zones = useZones(zoneKind, addDays(now, -zoneDays + 1), now);

  const series = load.data ?? [];
  const last = series.at(-1);
  const ramp = rampRate(series);
  const vo2 = useMemo(() => (records.data ? vo2Estimate(records.data, now) : null), [records.data, now]);

  const meta = last ? [
    `Fitness ${Math.round(last.ctl)}`,
    `Fatigue ${Math.round(last.atl)}`,
    `Form ${signed(last.tsb)}`,
    ...(vo2 ? [`VO2 max ${vo2.value.toFixed(0)} (est.)`] : []),
    ...(ramp !== null ? [`Ramp ${signed(ramp, 1)}/wk`] : []),
  ] : undefined;

  return (
    <div className="c2-page">
      <PageHeader eyebrow={`${EYEBROW.format(localDate(now))} · Estimated from training load`} headline={headline(ramp, last?.tsb)} meta={meta} />
      {(settings.sample || load.sample) && <span className="c2-banner" role="status">Showing sample data. Connect Strava in Settings to see your own.</span>}
      {load.error && <p className="c2-empty" role="alert">Couldn't load fitness data: {load.error}</p>}

      <div className="c2-grid">
        <div className="c2-span-8">{load.data && <LoadChartCard load={series} range={range} onRange={setRange} />}</div>
        <div className="c2-span-4">{load.data && <FormCard load={series} />}</div>
        <div className="c2-span-4">{records.data && <Vo2Card records={records.data} today={now} />}</div>
        <div className="c2-span-4">{predictions.data && <PredictorCard predictions={predictions.data} units={units} />}</div>
        <div className="c2-span-4">{efficiency.data && <EfficiencyCard data={efficiency.data} sport={effSport} onSport={setEffSport} />}</div>
        <div className="c2-span-12">
          <ZonesCard zones={zones.data} kind={zoneKind} onKind={setZoneKind} days={zoneDays} onDays={setZoneDays} today={now} />
        </div>
      </div>
    </div>
  );
}
