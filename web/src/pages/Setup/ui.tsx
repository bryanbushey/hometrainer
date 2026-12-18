/**
 * Minimal glass-styled building blocks for the Setup and Settings pages.
 * They follow the reel's look (frosted dark cards, uppercase labels, soft
 * borders) and will be swapped for the shared design system once it lands.
 */
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function Card(props: { label?: string; chip?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section
      className={cx(
        'rounded-2xl border border-white/10 bg-black/35 p-6 text-white shadow-xl backdrop-blur-xl',
        props.className,
      )}
    >
      {(props.label || props.chip) && (
        <header className="mb-4 flex items-center justify-between gap-3">
          {props.label && <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">{props.label}</h2>}
          {props.chip}
        </header>
      )}
      {props.children}
    </section>
  );
}

export function Chip(props: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' }) {
  const tone = {
    neutral: 'bg-white/10 text-white/80',
    good: 'bg-emerald-400/15 text-emerald-200',
    warn: 'bg-amber-400/15 text-amber-200',
    bad: 'bg-rose-500/15 text-rose-200',
  }[props.tone ?? 'neutral'];
  return <span className={cx('rounded-full px-2.5 py-1 text-xs font-medium', tone)}>{props.children}</span>;
}

type Variant = 'primary' | 'ghost' | 'danger' | 'strava';

export function buttonClass(variant: Variant = 'primary', className?: string): string {
  const look = {
    primary: 'bg-indigo-500 text-white hover:bg-indigo-400',
    ghost: 'bg-white/10 text-white hover:bg-white/15',
    danger: 'bg-rose-500/20 text-rose-100 hover:bg-rose-500/30',
    strava: 'bg-[#FC4C02] text-white hover:bg-[#e34402]',
  }[variant];
  return cx(
    'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:cursor-not-allowed disabled:opacity-50',
    look,
    className,
  );
}

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const { variant = 'primary', busy, className, children, disabled, ...rest } = props;
  return (
    <button {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={buttonClass(variant, className)}>
      {busy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />}
      {children}
    </button>
  );
}

export function LinkButton(props: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant }) {
  const { variant = 'primary', className, ...rest } = props;
  return <a {...rest} className={buttonClass(variant, className)} />;
}

export function Field(
  props: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string; suffix?: ReactNode },
) {
  const { label, hint, error, suffix, id, className, ...rest } = props;
  const inputId = id ?? `f-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-white/85">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={hint || error ? `${inputId}-desc` : undefined}
          className={cx(
            'w-full rounded-xl border bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-white/30',
            'focus:outline-none focus:ring-2 focus:ring-indigo-400/60',
            error ? 'border-rose-400/60' : 'border-white/15',
          )}
          {...rest}
        />
        {suffix}
      </div>
      {(hint || error) && (
        <p id={`${inputId}-desc`} className={cx('mt-1.5 text-xs', error ? 'text-rose-200' : 'text-white/50')}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function Notice(props: { tone: 'info' | 'good' | 'warn' | 'bad'; title?: string; children: ReactNode }) {
  const look = {
    info: 'border-sky-300/25 bg-sky-400/10 text-sky-50',
    good: 'border-emerald-300/25 bg-emerald-400/10 text-emerald-50',
    warn: 'border-amber-300/25 bg-amber-400/10 text-amber-50',
    bad: 'border-rose-300/30 bg-rose-500/10 text-rose-50',
  }[props.tone];
  return (
    <div role={props.tone === 'bad' ? 'alert' : 'status'} className={cx('rounded-xl border px-4 py-3 text-sm', look)}>
      {props.title && <p className="mb-0.5 font-semibold">{props.title}</p>}
      <div className="text-current/90">{props.children}</div>
    </div>
  );
}

/** Copy-to-clipboard chip for values the user must type into Strava. */
export function CopyValue(props: { value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 py-0.5 pl-2 pr-1 font-mono text-[13px] text-white">
      {props.value}
      <button
        type="button"
        className="rounded-md px-1.5 py-0.5 text-[11px] text-white/70 hover:bg-white/15 hover:text-white"
        onClick={() => void navigator.clipboard?.writeText(props.value)}
        aria-label={`Copy ${props.value}`}
      >
        Copy
      </button>
    </span>
  );
}

/** Page header in the reel's style: eyebrow, two-weight headline, meta line. */
export function PageHeader(props: { eyebrow: string; strong: string; light: string; meta?: string[] }) {
  return (
    <header className="mb-8">
      <p className="mb-2 text-sm text-white/60">{props.eyebrow}</p>
      <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
        {props.strong} <span className="font-normal text-white/55">{props.light}</span>
      </h1>
      {props.meta && props.meta.length > 0 && <p className="mt-2 text-sm text-white/55">{props.meta.join(' · ')}</p>}
    </header>
  );
}
