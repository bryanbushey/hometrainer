/**
 * Settings: Strava connection, sync status, thresholds, units and theme, data folder and export.
 * Route: /settings
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Athlete, AthleteSettings, SetupInfo, SetupStatus, SyncStatus, ThemeName } from '@hometrainer/shared';
import { ApiError, appApi, setupApi } from '../Setup/api';
import { Button, Card, Chip, Field, LinkButton, Notice, PageHeader, cx } from '../Setup/ui';
import { cssFromDisplay, cssToDisplay, formatBytes, formatRelative, paceFromDisplay, paceToDisplay, parseIntOrUndefined } from './format';

const THEMES: { id: ThemeName; label: string; hint: string }[] = [
  { id: 'glass', label: 'Glass', hint: 'Frosted cards over a landscape' },
  { id: 'calm', label: 'Calm', hint: 'Soft and light' },
  { id: 'editorial', label: 'Editorial', hint: 'Serif headlines, paper tones' },
  { id: 'night', label: 'Night', hint: 'True black, high contrast' },
  { id: 'kinetic', label: 'Kinetic', hint: 'Bold colour and motion' },
];

const DEFAULT_SETTINGS: AthleteSettings = { theme: 'glass', units: 'metric' };

/** Tell the shell (theme, units) that settings changed without a page reload. */
function announce(settings: AthleteSettings) {
  window.dispatchEvent(new CustomEvent('hometrainer:settings', { detail: settings }));
}

function errorText(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : String(e);
}

export default function SettingsPage() {
  const [setup, setSetup] = useState<SetupStatus>();
  const [athlete, setAthlete] = useState<Athlete>();
  const [settings, setSettings] = useState<AthleteSettings>();
  const [sync, setSync] = useState<SyncStatus>();
  const [info, setInfo] = useState<SetupInfo>();
  const [problem, setProblem] = useState<string>();

  const loadSync = useCallback(async () => {
    try {
      setSync(await appApi.syncStatus());
    } catch {
      /* keep the last value; sync status is optional while the server starts */
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const [s, a, st, i] = await Promise.allSettled([setupApi.status(), appApi.athlete(), appApi.settings(), setupApi.info()]);
      if (s.status === 'fulfilled') setSetup(s.value);
      else setProblem(errorText(s.reason));
      if (a.status === 'fulfilled') setAthlete(a.value);
      setSettings(st.status === 'fulfilled' ? { ...DEFAULT_SETTINGS, ...st.value } : DEFAULT_SETTINGS);
      if (i.status === 'fulfilled') setInfo(i.value);
      await loadSync();
    })();
  }, [loadSync]);

  // Poll faster while a sync is running.
  useEffect(() => {
    const busy = sync && sync.state !== 'idle' && sync.state !== 'error' && sync.state !== 'needs_setup' && sync.state !== 'needs_auth';
    const t = window.setInterval(() => void loadSync(), busy ? 5_000 : 30_000);
    return () => window.clearInterval(t);
  }, [sync, loadSync]);

  async function saveSettings(patch: Partial<AthleteSettings>) {
    const prev = settings;
    const next = { ...DEFAULT_SETTINGS, ...settings, ...patch };
    setSettings(next);
    announce(next);
    try {
      // Only the changed fields: sending the whole object would pin derived defaults.
      const saved = await appApi.saveSettings(patch);
      const merged = { ...next, ...saved };
      setSettings(merged);
      announce(merged);
    } catch (e) {
      setSettings(prev);
      if (prev) announce(prev);
      throw e;
    }
  }

  const name = athlete ? `${athlete.firstName} ${athlete.lastName}`.trim() : undefined;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 text-white sm:px-8">
      <PageHeader
        eyebrow="Settings"
        strong={setup?.connected ? 'Connected.' : 'Not connected.'}
        light={setup?.connected ? `Syncing ${name ? `${name}'s` : 'your'} Strava.` : 'Finish setup to see your training.'}
        meta={[
          sync ? `Last sync ${formatRelative(sync.lastSyncAt)}` : 'Sync status unknown',
          info ? `Hometrainer ${info.version}` : '',
          info ? `Node ${info.nodeVersion}` : '',
        ].filter(Boolean)}
      />
      {problem && (
        <div className="mb-6">
          <Notice tone="bad" title="Could not load settings.">{problem}</Notice>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <ConnectionCard setup={setup} athlete={athlete} />
        <SyncCard sync={sync} onRefresh={setSync} />
        {settings && <ThresholdsCard settings={settings} onSave={saveSettings} />}
        {settings && <DisplayCard settings={settings} onSave={saveSettings} />}
        <DataCard info={info} className="lg:col-span-2" />
      </div>
    </div>
  );
}

function ConnectionCard(props: { setup?: SetupStatus; athlete?: Athlete }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const { setup, athlete } = props;

  async function disconnect() {
    if (!window.confirm('Disconnect Strava? Your downloaded data stays on this computer. You can connect again any time.')) return;
    setBusy(true);
    try {
      await appApi.logout();
      window.location.assign('/setup?step=3');
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Card label="Strava" chip={setup?.connected ? <Chip tone="good">Connected</Chip> : <Chip tone="warn">Not connected</Chip>}>
      <div className="flex items-center gap-4">
        {athlete?.profileImageUrl ? (
          <img src={athlete.profileImageUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-sm font-semibold" aria-hidden>
            {athlete ? `${athlete.firstName[0] ?? ''}${athlete.lastName[0] ?? ''}` : '?'}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{athlete ? `${athlete.firstName} ${athlete.lastName}` : 'No athlete yet'}</p>
          <p className="text-sm text-white/55">
            API app {setup?.clientId ?? 'not set'}
            {setup?.credentialsSource === 'env' && ' · from .env'}
          </p>
        </div>
      </div>
      {err && <div className="mt-4"><Notice tone="bad">{err}</Notice></div>}
      <div className="mt-5 flex flex-wrap gap-3">
        {setup?.connected ? (
          <Button variant="danger" busy={busy} onClick={() => void disconnect()}>Disconnect</Button>
        ) : (
          <LinkButton href="/setup" variant="strava">Finish setup</LinkButton>
        )}
        {setup?.credentialsSource !== 'env' && <LinkButton href="/setup?step=2" variant="ghost">Change API keys</LinkButton>}
      </div>
    </Card>
  );
}

const STATE_LABEL: Record<SyncStatus['state'], { text: string; tone: 'neutral' | 'good' | 'warn' | 'bad' }> = {
  idle: { text: 'Up to date', tone: 'good' },
  backfilling: { text: 'Loading history', tone: 'neutral' },
  syncing: { text: 'Syncing', tone: 'neutral' },
  rate_limited: { text: 'Paused by Strava limit', tone: 'warn' },
  error: { text: 'Error', tone: 'bad' },
  needs_setup: { text: 'Needs setup', tone: 'warn' },
  needs_auth: { text: 'Sign in again', tone: 'warn' },
};

function Meter(props: { label: string; used: number; limit: number }) {
  const pct = props.limit > 0 ? Math.min(100, Math.round((props.used / props.limit) * 100)) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-white/60">
        <span>{props.label}</span>
        <span>{props.used} / {props.limit}</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10" role="meter" aria-label={props.label} aria-valuemin={0} aria-valuemax={props.limit} aria-valuenow={props.used}>
        <div className={cx('h-1.5 rounded-full', pct > 90 ? 'bg-amber-300' : 'bg-white/80')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function SyncCard(props: { sync?: SyncStatus; onRefresh: (s: SyncStatus) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const s = props.sync;
  const label = s ? STATE_LABEL[s.state] ?? { text: s.state, tone: 'neutral' as const } : undefined;
  const total = s?.backfill.activitiesTotal;
  const synced = s?.backfill.activitiesSynced ?? 0;

  async function syncNow() {
    setBusy(true);
    setErr(undefined);
    try {
      props.onRefresh(await appApi.syncNow());
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card label="Sync" chip={label && <Chip tone={label.tone}>{label.text}</Chip>}>
      {!s ? (
        <p className="text-sm text-white/60">Sync status is not available yet.</p>
      ) : (
        <div className="space-y-4">
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-semibold tabular-nums">{synced.toLocaleString()}</span>
            <span className="text-sm text-white/55">{total ? `of ${total.toLocaleString()} activities` : 'activities'}</span>
          </div>
          <p className="text-sm text-white/60">
            Last sync {formatRelative(s.lastSyncAt)}
            {s.backfill.streamsPending > 0 && ` · ${s.backfill.streamsPending.toLocaleString()} activities waiting for heart-rate and pace detail`}
          </p>
          {s.rateLimit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Meter label="Strava requests, 15 min" used={s.rateLimit.shortUsed} limit={s.rateLimit.shortLimit} />
              <Meter label="Strava requests, today" used={s.rateLimit.dailyUsed} limit={s.rateLimit.dailyLimit} />
            </div>
          )}
          {s.state === 'rate_limited' && s.rateLimit?.resumesAt && (
            <Notice tone="info">Strava limits how fast apps can read data. Hometrainer resumes {formatRelative(s.rateLimit.resumesAt)} on its own.</Notice>
          )}
          {s.message && <p className="text-xs text-white/50">{s.message}</p>}
          {err && <Notice tone="bad">{err}</Notice>}
          <div className="flex gap-3">
            {s.state === 'needs_auth' || s.state === 'needs_setup' ? (
              <LinkButton href="/setup">Fix connection</LinkButton>
            ) : (
              <Button variant="ghost" busy={busy} onClick={() => void syncNow()} disabled={s.state === 'syncing' || s.state === 'backfilling'}>
                Sync now
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

function toForm(s: AthleteSettings) {
  return {
    maxHr: s.maxHr?.toString() ?? '',
    restingHr: s.restingHr?.toString() ?? '',
    lthr: s.lthr?.toString() ?? '',
    ftpWatts: s.ftpWatts?.toString() ?? '',
    pace: paceToDisplay(s.thresholdPaceSecPerKm, s.units),
    css: cssToDisplay(s.swimCssSecPer100m, s.units),
  };
}

function ThresholdsCard(props: { settings: AthleteSettings; onSave: (s: Partial<AthleteSettings>) => Promise<void> }) {
  const { settings } = props;
  const units = settings.units;
  const [form, setForm] = useState(() => toForm(settings));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad'; text: string }>();

  // Re-render pace in the right unit when units change elsewhere.
  useEffect(() => setForm(toForm(settings)), [settings]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const num = (key: keyof typeof form, min: number, max: number, label: string) => {
      const v = parseIntOrUndefined(form[key], min, max);
      if (v === 'invalid') {
        errs[key] = `${label} should be a whole number between ${min} and ${max}.`;
        return undefined;
      }
      return v;
    };
    const maxHr = num('maxHr', 100, 240, 'Max HR');
    const restingHr = num('restingHr', 25, 120, 'Resting HR');
    const lthr = num('lthr', 80, 230, 'Threshold HR');
    const ftpWatts = num('ftpWatts', 50, 600, 'FTP');
    const pace = form.pace.trim() ? paceFromDisplay(form.pace, units) : undefined;
    if (form.pace.trim() && pace === undefined) errs.pace = 'Type pace as minutes:seconds, for example 4:30.';
    const css = form.css.trim() ? cssFromDisplay(form.css, units) : undefined;
    if (form.css.trim() && css === undefined) errs.css = `Type CSS as minutes:seconds per 100 ${units === 'imperial' ? 'yd' : 'm'}, for example 1:45.`;
    if (maxHr && restingHr && restingHr >= maxHr) errs.restingHr = 'Resting HR must be lower than max HR.';
    if (maxHr && lthr && lthr >= maxHr) errs.lthr = 'Threshold HR must be lower than max HR.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setMsg(undefined);
    try {
      await props.onSave({ maxHr: maxHr ?? null, restingHr: restingHr ?? null, lthr: lthr ?? null, ftpWatts: ftpWatts ?? null, thresholdPaceSecPerKm: pace ?? null, swimCssSecPer100m: css ?? null } as unknown as Partial<AthleteSettings>);
      setMsg({ tone: 'good', text: 'Saved. Training load and zones will be recalculated.' });
    } catch (err) {
      setMsg({ tone: 'bad', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Card label="Thresholds" chip={<Chip>Used for load and zones</Chip>}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Max HR" inputMode="numeric" placeholder="190" value={form.maxHr} onChange={set('maxHr')} error={errors.maxHr} hint="bpm" />
          <Field label="Resting HR" inputMode="numeric" placeholder="48" value={form.restingHr} onChange={set('restingHr')} error={errors.restingHr} hint="bpm" />
          <Field label="Threshold HR" inputMode="numeric" placeholder="167" value={form.lthr} onChange={set('lthr')} error={errors.lthr} hint="LTHR, bpm" />
          <Field label="Bike FTP" inputMode="numeric" placeholder="226" value={form.ftpWatts} onChange={set('ftpWatts')} error={errors.ftpWatts} hint="watts" />
          <Field label="Run threshold pace" placeholder={units === 'imperial' ? '7:06' : '4:25'} value={form.pace} onChange={set('pace')} error={errors.pace} hint={units === 'imperial' ? 'min per mile' : 'min per km'} />
          <Field label="Swim CSS" placeholder={units === 'imperial' ? '1:56' : '2:07'} value={form.css} onChange={set('css')} error={errors.css} hint={units === 'imperial' ? 'min per 100 yd' : 'min per 100 m'} />
        </div>
        <p className="text-xs text-white/50">Leave a box empty to let Hometrainer use your Strava zones or estimate it from your activities.</p>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <Button type="submit" busy={busy}>Save thresholds</Button>
      </form>
    </Card>
  );

}

function DisplayCard(props: { settings: AthleteSettings; onSave: (s: Partial<AthleteSettings>) => Promise<void> }) {
  const [err, setErr] = useState<string>();
  const save = (patch: Partial<AthleteSettings>) => {
    setErr(undefined);
    props.onSave(patch).catch((e) => setErr(errorText(e)));
  };
  return (
    <Card label="Display">
      <fieldset className="mb-5">
        <legend className="mb-2 text-sm font-medium text-white/85">Units</legend>
        <div className="inline-flex rounded-xl bg-white/5 p-1" role="radiogroup">
          {(['metric', 'imperial'] as const).map((u) => (
            <button
              key={u}
              type="button"
              role="radio"
              aria-checked={props.settings.units === u}
              onClick={() => save({ units: u })}
              className={cx('rounded-lg px-4 py-1.5 text-sm transition', props.settings.units === u ? 'bg-white text-neutral-900' : 'text-white/70 hover:text-white')}
            >
              {u === 'metric' ? 'Metric (km, kg)' : 'Imperial (mi, lb)'}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-white/85">Theme</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={props.settings.theme === t.id}
              onClick={() => save({ theme: t.id })}
              className={cx(
                'rounded-xl border px-3 py-2.5 text-left transition',
                props.settings.theme === t.id ? 'border-indigo-300/60 bg-indigo-500/25' : 'border-white/10 bg-white/5 hover:bg-white/10',
              )}
            >
              <span className="block text-sm font-semibold">{t.label}</span>
              <span className="block text-xs text-white/55">{t.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {err && <div className="mt-4"><Notice tone="bad">{err}</Notice></div>}
    </Card>
  );
}

function DataCard(props: { info?: SetupInfo; className?: string }) {
  const { info } = props;
  return (
    <Card label="Your data" chip={info && <Chip>{formatBytes(info.dbSizeBytes)}</Chip>} className={props.className}>
      {!info ? (
        <p className="text-sm text-white/60">Loading…</p>
      ) : (
        <div className="space-y-4">
          {info.warnings.map((w) => (
            <Notice key={w} tone="warn">{w}</Notice>
          ))}
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-white/55">Data folder</dt>
            <dd className="break-all font-mono text-[13px]">{info.dataDir}</dd>
            <dt className="text-white/55">Database</dt>
            <dd className="break-all font-mono text-[13px]">{info.dbPath}</dd>
            <dt className="text-white/55">Settings file</dt>
            <dd className="break-all font-mono text-[13px]">{info.configPath}</dd>
            <dt className="text-white/55">Running on</dt>
            <dd>{info.platform} · Node {info.nodeVersion}</dd>
          </dl>
          <p className="text-xs text-white/50">
            Everything Hometrainer knows lives in the data folder. To back up, copy it while Hometrainer is closed, or use Export. To move it, set DATA_DIR in .env.
          </p>
          <div className="flex flex-wrap gap-3">
            {info.dbSizeBytes == null ? (
              <Button variant="ghost" disabled>Export my data (.sqlite)</Button>
            ) : (
              <LinkButton href={setupApi.exportUrl} download variant="ghost">Export my data (.sqlite)</LinkButton>
            )}
          </div>
          <p className="text-xs text-white/40">The export is a standard SQLite file you can open with DB Browser for SQLite. Your Strava sign-in tokens are removed from it.</p>
        </div>
      )}
    </Card>
  );
}
