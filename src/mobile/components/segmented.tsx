import { cn } from '@heroui/react';

type SegmentedProps<T extends string> = {
  value: T;
  options: readonly (T | { value: T; label: string })[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
};

export default function Segmented<T extends string>({ value, options, onChange, label, className, size = 'md' }: SegmentedProps<T>) {
  const items = options.map(option => (typeof option === 'string' ? { value: option, label: option } : option));
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('grid gap-1 rounded-[14px] bg-black/[0.06] p-1 dark:bg-white/10', className)}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map(item => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(item.value)}
            className={cn(
              'rounded-[10px] px-2 text-sm font-semibold transition-colors',
              size === 'sm' ? 'h-8' : 'h-9',
              selected ? 'bg-white text-foreground shadow-small dark:bg-white/20' : 'text-default-500'
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
