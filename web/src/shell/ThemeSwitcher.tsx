import { THEMES, useTheme } from '@/theme/ThemeProvider';

/** The pill at top right: Glass · Calm · Editorial · Night · Kinetic. */
export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="glass inline-flex items-center gap-0.5 rounded-full p-1">
      {THEMES.map((t) => {
        const active = t.id === theme;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(t.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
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
