import { cn } from '@heroui/react';
import { Link, useLocation } from '@tanstack/react-router';
import { ChartNoAxesColumn, Grid3x3, List, Target, Timer } from 'lucide-react';

const tabs = [
  { to: '/timer', label: 'Timer', Icon: Timer },
  { to: '/solves', label: 'Solves', Icon: List },
  { to: '/algs', label: 'Trainer', Icon: Target },
  { to: '/sheets', label: 'Sheets', Icon: Grid3x3 },
  { to: '/analysis', label: 'Insights', Icon: ChartNoAxesColumn },
] as const;

export default function TabBar() {
  const { pathname } = useLocation();
  return (
    <nav
      aria-label="Main"
      className="grid flex-none grid-cols-5 border-t border-divider bg-content1/90 px-2 dark:bg-background/90 pt-2 pb-[max(env(safe-area-inset-bottom),8px)] backdrop-blur-md"
    >
      {tabs.map(({ to, label, Icon }) => {
        const active = pathname === to;
        return (
          <Link
            key={to}
            to={to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center gap-1 py-0.5 text-[11px] font-semibold',
              active ? 'text-primary' : 'text-default-500'
            )}
          >
            <Icon className="h-6 w-6" strokeWidth={2} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
