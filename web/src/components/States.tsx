/** Loading placeholder shaped like a card. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`glass animate-pulse ${className}`} aria-busy="true" aria-label="Loading" style={{ minHeight: 160 }} />;
}

export function ErrorCard({ error, className = '' }: { error: unknown; className?: string }) {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div className={`glass p-5 text-sm ${className}`} role="alert">
      <p className="font-semibold">Couldn't load this.</p>
      <p className="mt-1 text-ink-muted">{msg}</p>
    </div>
  );
}
