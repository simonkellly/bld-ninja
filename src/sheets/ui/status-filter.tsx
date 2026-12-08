import { cn } from '@heroui/react';
import { CASE_STATUSES, statusCounts, type CaseStatus, type ResolvedSheet } from '../model/sheet';
import { STATUS_STYLE } from './status-style';

type StatusFilterProps = {
  resolved: ResolvedSheet;
  filter: CaseStatus | null;
  onChange: (status: CaseStatus | null) => void;
  className?: string;
};

/** Which cases the list shows: one letter's (All), or every case with a status. Also the overview's key. */
export default function StatusFilter({ resolved, filter, onChange, className }: StatusFilterProps) {
  const counts = statusCounts(resolved);
  const options = [
    { value: null, label: 'All', count: resolved.size, fill: null },
    ...CASE_STATUSES.map(status => ({ value: status, label: STATUS_STYLE[status].label, count: counts[status], fill: STATUS_STYLE[status].fill })),
  ];

  return (
    <div role="radiogroup" aria-label="Show cases" className={cn('grid grid-cols-4 gap-1 rounded-[14px] bg-black/[0.06] p-1 dark:bg-white/10', className)}>
      {options.map(option => {
        const selected = option.value === filter;
        return (
          <button
            key={option.label}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex min-w-0 flex-col items-center gap-0.5 rounded-[10px] px-1 py-1.5 transition-colors',
              selected ? 'bg-white text-foreground shadow-small dark:bg-white/20' : 'text-default-500'
            )}
          >
            <span className="flex items-center gap-1 whitespace-nowrap text-[12px] font-semibold">
              {option.fill && <span className={cn('h-2 w-2 shrink-0 rounded-[2px]', option.fill)} aria-hidden />}
              {option.label}
            </span>
            <span className="font-mono text-[12px] font-bold">{option.count}</span>
          </button>
        );
      })}
    </div>
  );
}
