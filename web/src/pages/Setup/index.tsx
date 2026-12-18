/**
 * First-run wizard: create a Strava API app, paste its keys, connect.
 * Route: /setup  (the server's OAuth callback returns here with ?error=code on failure)
 */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { CredentialCheck, SetupStatus } from '@hometrainer/shared';
import { ApiError, OAUTH_ERRORS, appApi, setupApi } from './api';
import { StravaAppGuide } from './StravaAppGuide';
import { Button, Card, Chip, Field, LinkButton, Notice, PageHeader, cx } from './ui';

type Step = 1 | 2 | 3;
const STEPS: { n: Step; title: string }[] = [
  { n: 1, title: 'Create your Strava app' },
  { n: 2, title: 'Paste your keys' },
  { n: 3, title: 'Connect your account' },
];

function readQuery(): { error?: string; step?: Step } {
  const q = new URLSearchParams(window.location.search);
  const s = Number(q.get('step'));
  return { error: q.get('error') ?? undefined, step: s === 1 || s === 2 || s === 3 ? s : undefined };
}

export default function SetupPage() {
  const [status, setStatus] = useState<SetupStatus>();
  const [loadError, setLoadError] = useState<string>();
  const [step, setStep] = useState<Step>(1);
  const query = useMemo(readQuery, []);

  const refresh = useCallback(async () => {
    try {
      const s = await setupApi.status();
      setStatus(s);
      setLoadError(undefined);
      return s;
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
      return undefined;
    }
  }, []);

  useEffect(() => {
    void refresh().then((s) => {
      if (!s) return;
      if (query.step) setStep(query.step);
      else if (query.error === 'invalid_client' || query.error === 'no_credentials') setStep(2);
      else if (s.hasCredentials) setStep(3);
      else setStep(1);
    });
  }, [refresh, query]);

  // OAuth only works on the address registered with Strava. Send 127.0.0.1 users to localhost.
  const wrongHost =
    status && typeof window !== 'undefined' && window.location.hostname !== new URL(status.appUrl).hostname;

  return (
    <div
      className="min-h-screen w-full bg-[radial-gradient(120%_80%_at_20%_0%,#3b4a6b_0%,#1b2233_45%,#0b0f17_100%)] px-4 py-10 text-white sm:px-8"
    >
      <div className="mx-auto max-w-5xl">
        <PageHeader
          eyebrow="Hometrainer · First-run setup"
          strong={status?.connected ? 'You are connected.' : 'Three steps.'}
          light={status?.connected ? 'Your history is syncing.' : 'Then your training, in one view.'}
          meta={['About 5 minutes', 'Runs on this computer only', 'Uses your own Strava API app']}
        />

        {loadError && (
          <Notice tone="bad" title="Hometrainer's server is not responding.">
            {loadError}. Make sure the window that runs Hometrainer (start.bat) is still open, then reload this page.
          </Notice>
        )}

        {wrongHost && status && (
          <div className="mb-6">
            <Notice tone="warn" title="Open Hometrainer on localhost.">
              Strava only sends you back to the address you registered. <a className="underline" href={`${status.appUrl}/setup`}>Switch to {status.appUrl}</a>.
            </Notice>
          </div>
        )}

        {status?.connected ? (
          <Done />
        ) : (
          status && (
            <>
              <Stepper step={step} status={status} onPick={setStep} />
              <div className="mt-6">
                {step === 1 && (
                  <Card label="Step 1 · Create your Strava app" chip={<Chip>strava.com</Chip>}>
                    <StravaAppGuide callbackDomain={status.callbackDomain} appUrl={status.appUrl} />
                    <div className="mt-6 flex justify-end">
                      <Button onClick={() => setStep(2)}>I've created it</Button>
                    </div>
                  </Card>
                )}
                {step === 2 && (
                  <KeysStep
                    status={status}
                    onSaved={async () => {
                      await refresh();
                      setStep(3);
                    }}
                    onBack={() => setStep(1)}
                  />
                )}
                {step === 3 && <ConnectStep status={status} error={query.error} onBack={() => setStep(2)} />}
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}

function Stepper(props: { step: Step; status: SetupStatus; onPick: (s: Step) => void }) {
  return (
    <ol className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="Setup progress">
      {STEPS.map((s) => {
        const done = (s.n === 1 && props.status.hasCredentials) || (s.n === 2 && props.status.hasCredentials) || s.n < props.step;
        const active = s.n === props.step;
        const reachable = s.n <= 2 || props.status.hasCredentials;
        return (
          <li key={s.n}>
            <button
              type="button"
              disabled={!reachable}
              onClick={() => props.onPick(s.n)}
              aria-current={active ? 'step' : undefined}
              className={cx(
                'w-full rounded-2xl border px-3 py-3 text-left backdrop-blur-xl transition sm:px-4',
                active ? 'border-indigo-300/50 bg-indigo-500/25' : 'border-white/10 bg-black/30 hover:bg-black/40',
                !reachable && 'cursor-not-allowed opacity-50',
              )}
            >
              <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">
                Step {s.n} {done && !active ? '· done' : ''}
              </span>
              <span className="mt-0.5 block text-sm font-semibold text-white">{s.title}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function KeysStep(props: { status: SetupStatus; onSaved: () => Promise<void>; onBack: () => void }) {
  const [clientId, setClientId] = useState(props.status.clientId ?? '');
  const [clientSecret, setClientSecret] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<'test' | 'save'>();
  const [check, setCheck] = useState<CredentialCheck>();
  const [error, setError] = useState<{ field?: 'id' | 'secret'; message: string }>();

  const fromEnv = props.status.credentialsSource === 'env';

  async function run(kind: 'test' | 'save', e?: FormEvent) {
    e?.preventDefault();
    setBusy(kind);
    setError(undefined);
    setCheck(undefined);
    try {
      const body = { clientId: clientId.trim(), clientSecret: clientSecret.trim() };
      const res = kind === 'test' ? await setupApi.test(body) : await setupApi.save(body);
      setCheck(res.check);
      if (kind === 'save' && res.saved) await props.onSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        const b = err.body as { error?: string; check?: CredentialCheck } | undefined;
        if (b?.check) setCheck(b.check);
        else setError({ field: b?.error === 'invalid_client_id' ? 'id' : b?.error === 'invalid_client_secret' ? 'secret' : undefined, message: err.message });
      } else {
        setError({ message: 'Could not reach Hometrainer. Is its window still open?' });
      }
    } finally {
      setBusy(undefined);
    }
  }

  const checkTone = check?.result === 'ok' ? 'good' : check?.result === 'unreachable' || check?.result === 'unknown' ? 'warn' : 'bad';

  return (
    <Card label="Step 2 · Paste your keys" chip={props.status.hasCredentials ? <Chip tone="good">Saved · {props.status.clientSecretMasked}</Chip> : <Chip>Not saved</Chip>}>
      {fromEnv ? (
        <Notice tone="info" title="Your keys come from the .env file.">
          Hometrainer is using STRAVA_CLIENT_ID {props.status.clientId} from .env. To change them, edit .env in the Hometrainer folder and restart
          Hometrainer. <button className="underline" onClick={props.onBack} type="button">Back</button>
        </Notice>
      ) : (
        <form className="grid gap-6 lg:grid-cols-[1.2fr_1fr]" onSubmit={(e) => void run('save', e)}>
          <div className="space-y-4">
            <Field
              label="Client ID"
              inputMode="numeric"
              autoComplete="off"
              placeholder="123456"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              error={error?.field === 'id' ? error.message : check?.result === 'invalid_client_id' ? check.message : undefined}
              hint="The number next to “Client ID” on strava.com/settings/api."
              required
            />
            <Field
              label="Client Secret"
              type={show ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              placeholder={props.status.hasCredentials ? `Saved (${props.status.clientSecretMasked}). Paste again to change.` : '40 letters and numbers'}
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              error={error?.field === 'secret' ? error.message : check?.result === 'invalid_client_secret' ? check.message : undefined}
              hint="Click “show” next to Client Secret on Strava, then copy all of it. Treat it like a password."
              suffix={
                <Button type="button" variant="ghost" className="px-3" onClick={() => setShow((v) => !v)} aria-pressed={show}>
                  {show ? 'Hide' : 'Show'}
                </Button>
              }
              required
            />
            {error && !error.field && <Notice tone="bad">{error.message}</Notice>}
            {check && (check.result === 'ok' || check.result === 'unreachable' || check.result === 'unknown') && (
              <Notice tone={checkTone} title={check.result === 'ok' ? 'Keys work.' : 'Keys not checked.'}>
                {check.message}
                {check.result !== 'ok' && ' You can still save them and connect; Strava will tell us at sign-in if they are wrong.'}
              </Notice>
            )}
            <div className="flex flex-wrap gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={props.onBack}>Back</Button>
              <Button type="button" variant="ghost" busy={busy === 'test'} disabled={!clientId || !clientSecret} onClick={() => void run('test')}>
                Test keys
              </Button>
              <Button type="submit" busy={busy === 'save'} disabled={!clientId || !clientSecret}>
                Save and continue
              </Button>
            </div>
          </div>
          <aside className="space-y-3 rounded-2xl bg-white/5 p-4 text-sm text-white/70">
            <p className="font-semibold text-white">Where are they?</p>
            <p>
              On <a className="underline" href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">strava.com/settings/api</a>, under
              “My API Application”. You need the <b className="text-white">Client ID</b> (a number) and the <b className="text-white">Client Secret</b>. Not the
              access token or refresh token shown below them.
            </p>
            <p>
              They are saved in <code className="rounded bg-white/10 px-1">data\config.json</code> inside your Hometrainer folder and never leave this computer
              except to talk to Strava.
            </p>
          </aside>
        </form>
      )}
    </Card>
  );
}

function ConnectStep(props: { status: SetupStatus; error?: string; onBack: () => void }) {
  const err = props.error ? OAUTH_ERRORS[props.error] ?? { title: `Sign-in failed (${props.error}).`, fix: 'Try again. If it keeps failing, check the troubleshooting guide in docs/SETUP.md.' } : undefined;
  return (
    <Card label="Step 3 · Connect your account" chip={<Chip>Client ID {props.status.clientId}</Chip>}>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4 text-sm text-white/80">
          {err && (
            <Notice tone="bad" title={err.title}>
              {err.fix}
            </Notice>
          )}
          <p>
            Strava will ask you to authorize your own app. <b className="text-white">Leave every checkbox ticked</b>, including “View data about your private
            activities”, so Hometrainer can see all your training.
          </p>
          <p className="text-white/60">
            After you click Authorize, Strava sends you back here and Hometrainer starts downloading your history. Recent activities appear within minutes. A long
            history takes a few days to fully load because Strava limits how fast apps can read data.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={props.onBack}>Back</Button>
            <LinkButton href={appApi.loginUrl} variant="strava">Connect with Strava</LinkButton>
          </div>
        </div>
        <aside className="space-y-2 rounded-2xl bg-white/5 p-4 text-sm text-white/70">
          <p className="font-semibold text-white">If Strava shows “redirect_uri invalid”</p>
          <p>
            Your app's Authorization Callback Domain is not <code className="rounded bg-white/10 px-1">{props.status.callbackDomain}</code>. Fix it on
            strava.com/settings/api (click Edit), then try again.
          </p>
          <p className="pt-2 text-xs text-white/50">Strava sends you back to {props.status.redirectUri}</p>
        </aside>
      </div>
    </Card>
  );
}

function Done() {
  return (
    <Card label="All set" chip={<Chip tone="good">Connected</Chip>}>
      <p className="text-sm text-white/80">
        Hometrainer is signed in to Strava and downloading your activities. You can watch progress and change your heart-rate and pace thresholds in Settings.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <LinkButton href="/">Open my dashboard</LinkButton>
        <LinkButton href="/settings" variant="ghost">Settings</LinkButton>
      </div>
    </Card>
  );
}
