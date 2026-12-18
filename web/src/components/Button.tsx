import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost';
  icon?: ReactNode;
}

export function Button({ variant = 'ghost', icon, className = '', children, ...rest }: ButtonProps) {
  const look =
    variant === 'primary'
      ? 'bg-accent text-accent-contrast hover:brightness-110 border-transparent'
      : 'glass text-ink hover:border-[color:var(--text-faint)]';
  return (
    <button
      type="button"
      className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${look} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
