import { GlassCard, PageHeader } from '@/components';

/** Placeholder. Workstream C2 owns this folder and replaces this file. */
export default function FitnessPage() {
  return (
    <div className="space-y-6">
      <PageHeader headline="**Your fitness is** building." meta={['Coming soon']} />
      <GlassCard label="Fitness" source="This page is being built.">
        <p className="text-sm text-ink-muted">Nothing here yet.</p>
      </GlassCard>
    </div>
  );
}
