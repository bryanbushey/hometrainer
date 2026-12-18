import { GlassCard, PageHeader } from '@/components';

/** Placeholder. Workstream C2 owns this folder and replaces this file. */
export default function TrainingPage() {
  return (
    <div className="space-y-6">
      <PageHeader headline="**Training.** Every session, logged." meta={['Coming soon']} />
      <GlassCard label="Training" source="This page is being built.">
        <p className="text-sm text-ink-muted">Nothing here yet.</p>
      </GlassCard>
    </div>
  );
}
