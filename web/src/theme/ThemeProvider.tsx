import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AthleteSettings, ThemeName } from '@hometrainer/shared';
import { useSettings, useUpdateSettings } from '@/lib/hooks';
import { useQueryClient } from '@tanstack/react-query';

export const THEMES: { id: ThemeName; label: string }[] = [
  { id: 'glass', label: 'Glass' },
  { id: 'calm', label: 'Calm' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'night', label: 'Night' },
  { id: 'kinetic', label: 'Kinetic' },
];
const STORAGE_KEY = 'hometrainer.theme';
const isTheme = (t: unknown): t is ThemeName => THEMES.some((x) => x.id === t);

interface ThemeCtx {
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
}
const Ctx = createContext<ThemeCtx>({ theme: 'glass', setTheme: () => {} });

function apply(theme: ThemeName) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* private mode */
  }
}

/**
 * Holds the active theme. Saved in localStorage (instant on reload) and in the
 * server's settings (follows the user). Other code can also change it by
 * dispatching `new CustomEvent('hometrainer:settings', { detail: settings })`.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const initial = (() => {
    try {
      const t = localStorage.getItem(STORAGE_KEY);
      if (isTheme(t)) return t;
    } catch {
      /* ignore */
    }
    return 'glass' as ThemeName;
  })();
  const [theme, setThemeState] = useState<ThemeName>(initial);
  const settings = useSettings();
  const update = useUpdateSettings();
  const qc = useQueryClient();

  // Server settings win on first load.
  const serverTheme = settings.data?.theme;
  useEffect(() => {
    if (isTheme(serverTheme)) setThemeState(serverTheme);
  }, [serverTheme]);

  useEffect(() => apply(theme), [theme]);

  useEffect(() => {
    const onEvent = (e: Event) => {
      const detail = (e as CustomEvent<Partial<AthleteSettings>>).detail;
      if (detail && typeof detail === 'object') {
        qc.setQueryData<AthleteSettings>(['settings'], (old) => (old ? { ...old, ...detail } : (detail as AthleteSettings)));
        if (isTheme(detail.theme)) setThemeState(detail.theme);
      }
    };
    window.addEventListener('hometrainer:settings', onEvent);
    return () => window.removeEventListener('hometrainer:settings', onEvent);
  }, [qc]);

  const setTheme = useCallback(
    (t: ThemeName) => {
      setThemeState(t);
      update.mutate({ theme: t });
    },
    [update],
  );

  return <Ctx.Provider value={{ theme, setTheme }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
