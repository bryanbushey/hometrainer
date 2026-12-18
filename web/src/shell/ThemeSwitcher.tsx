import { THEMES, useTheme } from '@/theme/ThemeProvider';

/** The pill at top right: Glass · Calm · Editorial · Night · Kinetic. */
export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="glass inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full p-1">
      {THEMES.map((t) => {
        const active = t.id === theme;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(t.id)}
            className={`shrink-0 rounded-full px-2.5 py-1 sm:px-3 text-xs font-medium transition ${
              active ? 'bg-accent text-accent-contrast' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
