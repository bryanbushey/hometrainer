import { Fragment } from 'react';

/**
 * Renders the reel's two-weight headline. Wrap the strong words in **double
 * asterisks**: "**Recovery is** on track. **Readiness is** 57."
 */
export function Headline({ text, className = '' }: { text: string; className?: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <h1
      className={`font-display text-[clamp(1.9rem,4.2vw,3.4rem)] leading-[1.05] tracking-tight ${className}`}
      style={{ fontWeight: 'var(--headline-light)' }}
    >
      {parts.map((p, i) =>
        p.startsWith('**') ? (
          <strong key={i} style={{ fontWeight: 'var(--headline-strong)', color: 'var(--text)' }}>
            {p.slice(2, -2)}
          </strong>
        ) : (
          <Fragment key={i}>
            <span style={{ color: 'var(--headline-light-color)' }}>{p}</span>
          </Fragment>
        ),
      )}
    </h1>
  );
}
