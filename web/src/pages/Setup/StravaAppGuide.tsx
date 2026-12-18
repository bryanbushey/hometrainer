/**
 * Step 1 of the wizard: how to create your own Strava API application.
 * Instead of screenshots that go stale, it draws a replica of the Strava
 * form with the exact values to type highlighted.
 */
import { CopyValue } from './ui';

interface Row {
  label: string;
  value: string;
  copy?: boolean;
  note?: string;
  key?: boolean;
}

export function StravaAppGuide(props: { callbackDomain: string; appUrl: string }) {
  const rows: Row[] = [
    { label: 'Application Name', value: 'Hometrainer', copy: true, note: 'Any name. Only you will see it.' },
    { label: 'Category', value: 'Performance Analysis', note: 'Pick it from the list.' },
    { label: 'Club', value: '(leave empty)' },
    { label: 'Website', value: props.appUrl, copy: true },
    { label: 'Application Description', value: 'My self-hosted training dashboard', copy: true, note: 'Optional.' },
    { label: 'Authorization Callback Domain', value: props.callbackDomain, copy: true, key: true, note: 'This one matters. Type exactly this, no http:// and no port.' },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <ol className="space-y-4 text-sm leading-relaxed text-white/85">
        <li className="flex gap-3">
          <Num n={1} />
          <span>
            Open{' '}
            <a className="font-semibold text-white underline decoration-white/30 underline-offset-4 hover:decoration-white" href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">
              strava.com/settings/api
            </a>{' '}
            and sign in with the Strava account you train with.
          </span>
        </li>
        <li className="flex gap-3">
          <Num n={2} />
          <span>Fill in the form with the values shown on the right, tick the agreement box, and click <b>Create</b>.</span>
        </li>
        <li className="flex gap-3">
          <Num n={3} />
          <span>Strava then asks for an app icon. Upload any square image (a photo from your phone is fine) and click <b>Save</b>.</span>
        </li>
        <li className="flex gap-3">
          <Num n={4} />
          <span>
            You land on <b>My API Application</b>. Keep that tab open: the next step needs its <b>Client ID</b> and <b>Client Secret</b>.
          </span>
        </li>
        <li className="rounded-xl bg-white/5 p-3 text-xs text-white/60">
          Your app starts in Strava's "Single Player Mode", which allows one athlete: you. That is all Hometrainer needs. Your keys stay on this computer
          and are never sent anywhere except Strava.
        </li>
      </ol>

      <figure aria-label="What the Strava form should look like" className="overflow-hidden rounded-2xl border border-white/10 bg-white text-[13px] text-neutral-800 shadow-2xl">
        <div className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#FC4C02]" aria-hidden />
          <span className="font-semibold">My API Application</span>
          <span className="ml-auto text-[11px] text-neutral-400">strava.com/settings/api</span>
        </div>
        <dl className="divide-y divide-neutral-100">
          {rows.map((r) => (
            <div key={r.label} className={r.key ? 'bg-amber-50 px-4 py-3 ring-2 ring-inset ring-[#FC4C02]' : 'px-4 py-3'}>
              <dt className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{r.label}</dt>
              <dd className="flex flex-wrap items-center gap-2">
                {r.copy ? (
                  <span className="[&>span]:bg-neutral-900 [&>span]:text-white">
                    <CopyValue value={r.value} />
                  </span>
                ) : (
                  <span className="text-neutral-700">{r.value}</span>
                )}
                {r.note && <span className="text-xs text-neutral-500">{r.note}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <figcaption className="border-t border-neutral-200 bg-neutral-50 px-4 py-2 text-[11px] text-neutral-500">
          Replica of Strava's form. Field names may differ slightly if Strava updates its page.
        </figcaption>
      </figure>
    </div>
  );
}

function Num(props: { n: number }) {
  return (
    <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">
      {props.n}
    </span>
  );
}
