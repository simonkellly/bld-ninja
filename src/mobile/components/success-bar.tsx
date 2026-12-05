import { cn } from '@heroui/react';
import type { Solve } from '@/timer/logic/timer-db';

/** The last 12 attempts as green (success) / red (DNF) pills, oldest first. */
export default function SuccessBar({ results, className }: { results: Solve[]; className?: string }) {
  const successes = results.slice(-12).map(r => r.solveState !== 'DNF');
  const padded: (boolean | null)[] = [...Array(12 - successes.length).fill(null), ...successes];
  const ok = successes.filter(Boolean).length;
  return (
    <div
      className={cn('flex h-2 gap-1', className)}
      role="img"
      aria-label={successes.length ? `Last ${successes.length} solves: ${ok} successful, ${successes.length - ok} DNF` : 'No solves yet'}
    >
      {padded.map((success, index) => (
        <span
          key={index}
          className={cn('flex-1 rounded-full', success === null ? 'bg-default-200' : success ? 'bg-success' : 'bg-danger')}
        />
      ))}
    </div>
  );
}
