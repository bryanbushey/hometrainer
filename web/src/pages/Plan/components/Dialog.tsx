import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components';

/** Small glass modal on the native <dialog> element (focus trap and Esc for free). */
export function Dialog(props: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel?: string;
  busy?: boolean;
  error?: string | null;
  extraActions?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    props.onSubmit();
  };

  return (
    <dialog
      ref={ref}
      onClose={props.onClose}
      onClick={(e) => e.target === ref.current && props.onClose()}
      className="plan-dialog m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[var(--card-radius,18px)] border border-[var(--card-border)] bg-[var(--card-bg)] p-0 text-ink backdrop-blur-xl"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-6">
        <h2 className="text-lg font-semibold">{props.title}</h2>
        {props.children}
        {props.error && (
          <p role="alert" className="text-sm text-[var(--bad,#f87171)]">
            {props.error}
          </p>
        )}
        <div className="mt-2 flex items-center gap-2">
          {props.extraActions}
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="ghost" onClick={props.onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={props.busy}>
              {props.busy ? 'Saving…' : props.submitLabel ?? 'Save'}
            </Button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

export function Field(props: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${props.className ?? ''}`}>
      <span className="text-xs uppercase tracking-wider text-ink-muted">{props.label}</span>
      {props.children}
      {props.hint && <span className="text-xs text-ink-faint">{props.hint}</span>}
    </label>
  );
}

export const inputClass =
  'rounded-lg border border-[var(--card-border)] bg-white/5 px-3 py-2 text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-[var(--accent)]';

export const errorText = (e: unknown) => (e instanceof Error ? e.message : e ? String(e) : null);
