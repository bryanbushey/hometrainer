import { GlassCard, Headline } from '@/components';

/** Placeholder. Workstream D owns this folder and replaces this file. Rendered full screen, without the rail. */
export default function SetupPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 p-6">
      <Headline text="**Welcome.** Let's connect Strava." />
      <GlassCard label="Setup" source="The first-run wizard is being built.">
        <p className="text-sm text-ink-muted">Add your Strava API keys to .env, then restart the server.</p>
      </GlassCard>
    </main>
  );
}
