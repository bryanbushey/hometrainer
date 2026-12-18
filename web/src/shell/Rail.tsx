import { NavLink } from 'react-router-dom';
import { Activity, CalendarRange, HeartPulse, House, Settings } from 'lucide-react';
import { useAthlete } from '@/lib/hooks';

export const NAV = [
  { to: '/today', label: 'Today', icon: House },
  { to: '/training', label: 'Training', icon: Activity },
  { to: '/fitness', label: 'Fitness', icon: HeartPulse },
  { to: '/plan', label: 'Plan', icon: CalendarRange },
  { to: '/settings', label: 'Settings', icon: Settings },
] as const;

function Avatar() {
  const athlete = useAthlete();
  const a = athlete.data;
  const initials = a ? `${a.firstName?.[0] ?? ''}${a.lastName?.[0] ?? ''}`.toUpperCase() : '';
  const name = a ? `${a.firstName} ${a.lastName}` : 'Athlete';
  return a?.profileImageUrl ? (
    <img src={a.profileImageUrl} alt={name} className="size-9 rounded-full object-cover ring-1 ring-[color:var(--card-border)]" />
  ) : (
    <span title={name} aria-label={name} role="img" className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-ink ring-1 ring-[color:var(--card-border)]">
      {initials || '·'}
    </span>
  );
}

/** Slim left icon rail on desktop; bottom tab bar on phones. */
export function Rail() {
  return (
    <nav
      aria-label="Main"
      className="glass fixed inset-x-3 bottom-3 z-20 flex items-center justify-around px-2 py-1.5 md:inset-x-auto md:top-4 md:bottom-4 md:left-4 md:w-16 md:flex-col md:justify-start md:gap-2 md:px-0 md:py-4"
      style={{ background: 'var(--rail-bg)' }}
    >
      <div className="mb-3 hidden md:block">
        <Avatar />
      </div>
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          title={label}
          className={({ isActive }) =>
            `group flex size-11 flex-col items-center justify-center rounded-xl transition ${
              isActive ? 'bg-accent text-accent-contrast' : 'text-ink-muted hover:bg-accent-soft hover:text-ink'
            }`
          }
        >
          <Icon aria-hidden size={20} strokeWidth={1.8} />
          <span className="sr-only">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
