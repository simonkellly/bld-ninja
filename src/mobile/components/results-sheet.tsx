import { cn } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { ChevronDown, Layers, Target, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AlgStore } from '@/algs/logic/alg-store';
import { type AttemptSession, deleteAttempt, deleteSession, groupSessions } from '@/algs/logic/attempt-sessions';
import { useSetAttempts } from '@/algs/logic/use-alg-stats';
import { useKeyLabel } from '@/algs/logic/use-trainer-letters';
import { haptics } from '@/lib/platform';
import Sheet from './sheet';

function timeColor(seconds: number) {
  if (seconds < 0.7) return 'text-success';
  if (seconds < 1.0) return 'text-success-300 dark:text-success-200';
  if (seconds < 1.3) return 'text-warning-600';
  return 'text-danger';
}

export function AttemptTime({ ms, className }: { ms: number; className?: string }) {
  const seconds = ms / 1000;
  return <span className={cn(className, timeColor(seconds))}>{seconds.toFixed(2)}s</span>;
}

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

function formatWhen(timestamp: number) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const at = new Date(timestamp);
  if (timestamp >= today) return `Today, ${clock.format(at)}`;
  if (timestamp >= today - 86_400_000) return `Yesterday, ${clock.format(at)}`;
  return `${date.format(at)}, ${clock.format(at)}`;
}

/** A bin button that asks once more before deleting: the first tap arms it, the second deletes. */
function DeleteButton({ label, confirmLabel, onDelete }: { label: string; confirmLabel?: string; onDelete: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  if (armed && confirmLabel) {
    return (
      <button
        type="button"
        onClick={() => {
          void haptics.warning();
          onDelete();
        }}
        className="mr-1.5 h-8 shrink-0 rounded-full bg-danger px-3 text-[13px] font-semibold text-danger-foreground active:opacity-70"
      >
        {confirmLabel}
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        void haptics.tap();
        if (confirmLabel) setArmed(true);
        else onDelete();
      }}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-default-200"
    >
      <Trash2 className={cn('h-[18px] w-[18px]', confirmLabel ? 'text-danger' : 'text-default-400')} />
    </button>
  );
}

const ROWS = 30;

function SessionCard({ session, open, onToggle, onDelete }: { session: AttemptSession; open: boolean; onToggle: () => void; onDelete: () => void }) {
  const [all, setAll] = useState(false);
  const label = useKeyLabel();
  const count = session.attempts.length;
  const newestFirst = useMemo(() => [...session.attempts].reverse(), [session.attempts]);
  const rows = all ? newestFirst : newestFirst.slice(0, ROWS);
  const Icon = session.run ? Layers : Target;

  return (
    <div className="overflow-hidden rounded-2xl bg-content2">
      <div className="flex items-center gap-2 py-1.5 pl-3 pr-0.5">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left">
          <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', session.run ? 'bg-secondary/15 text-secondary' : 'bg-primary/15 text-primary')}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold">{formatWhen(session.start)}</span>
            <span className="text-[12px] text-default-500">
              {count} result{count === 1 ? '' : 's'} · <AttemptTime ms={session.meanMs} className="font-semibold" /> mean
            </span>
          </span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-default-400 transition-transform', open && 'rotate-180')} />
        </button>
        <DeleteButton label={`Delete session of ${count} results`} confirmLabel={`Delete ${count}`} onDelete={onDelete} />
      </div>
      {open && (
        <div className="border-t border-divider">
          {rows.map(result => (
            <div key={result.id} className="flex items-center gap-3 border-b border-divider py-0.5 pl-3.5 pr-0.5 last:border-b-0">
              <span className="flex-1 font-mono text-base font-semibold">{label(result.case)}</span>
              {result.retries > 0 && <span className="text-[12px] font-medium text-default-400">+{result.retries}</span>}
              <AttemptTime ms={result.time} className="font-mono text-base font-semibold" />
              <DeleteButton label={`Delete ${label(result.case)} result`} onDelete={() => void deleteAttempt(result.id!)} />
            </div>
          ))}
          {!all && count > ROWS && (
            <button type="button" onClick={() => setAll(true)} className="w-full py-2.5 text-center text-sm font-semibold text-primary">
              Show all {count}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The set's full history as sessions (a sitting at the trainer, or one Stack
 * run), each removable at once or result by result.
 */
export default function ResultsSheet({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const attempts = useSetAttempts();
  const currentSet = useStore(AlgStore, state => state.currentSet);
  const sessions = useMemo(() => groupSessions(attempts ?? []), [attempts]);
  // undefined: the newest session starts open; null: everything collapsed.
  const [expanded, setExpanded] = useState<string | null | undefined>(undefined);
  const openKey = expanded === undefined ? sessions[0]?.key : expanded;

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Results"
      subtitle={attempts?.length ? `${currentSet} · ${attempts.length} results in ${sessions.length} session${sessions.length === 1 ? '' : 's'}` : currentSet}
    >
      <div className="flex flex-col gap-2">
        {sessions.length === 0 && <p className="rounded-2xl bg-content2 p-4 text-sm text-default-500">No results yet</p>}
        {sessions.map((session, i) => (
          <SessionCard
            key={session.key}
            session={session}
            open={session.key === openKey}
            onToggle={() => setExpanded(session.key === openKey ? null : session.key)}
            onDelete={() => void deleteSession(currentSet, session, sessions[i + 1]?.end ?? 0)}
          />
        ))}
      </div>
    </Sheet>
  );
}
