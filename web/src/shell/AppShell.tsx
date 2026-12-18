import { useSyncExternalStore } from 'react';
import { Outlet } from 'react-router-dom';
import { Rail } from './Rail';
import { ThemeSwitcher } from './ThemeSwitcher';
import { Chip } from '@/components';
import { isUsingFixtures, onFixtureModeChange } from '@/lib/api';

function DemoChip() {
  const demo = useSyncExternalStore(onFixtureModeChange, isUsingFixtures);
  if (!demo) return null;
  return (
    <span title="The server isn't answering, so this page shows built-in demo data.">
      <Chip tone="warn">Demo data</Chip>
    </span>
  );
}

/** Background, rail, theme switcher and the page area. Pages render into <Outlet />. */
export function AppShell() {
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-contrast">
        Skip to content
      </a>
      <Rail />
      <div className="mx-auto max-w-[1480px] px-4 pb-28 pt-4 md:pl-28 md:pr-8 md:pb-10 md:pt-6">
        <div className="mb-6 flex flex-wrap items-center justify-end gap-2">
          <DemoChip />
          <ThemeSwitcher />
        </div>
        <main id="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
