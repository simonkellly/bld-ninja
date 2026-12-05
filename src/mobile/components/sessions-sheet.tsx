import { Button, Input } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, Check, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  archiveSession,
  createSession,
  deleteSession,
  isArchiveSession,
  isReservedSessionName,
  SessionStore,
  setActiveSession,
} from '@/timer/logic/session-store';
import { TIMER_MODES, timerDb, type Session, type TimerMode } from '@/timer/logic/timer-db';
import { haptics } from '@/lib/platform';
import { ShellStore, updateShell } from '../shell-store';
import Segmented from './segmented';
import Sheet from './sheet';

function useSolveCounts() {
  return useLiveQuery(async () => {
    const counts: Record<number, number> = {};
    await timerDb.solves.each(solve => {
      counts[solve.sessionId] = (counts[solve.sessionId] ?? 0) + 1;
    });
    return counts;
  }, []);
}

function SessionRow({ session, active, canDelete, count }: { session: Session; active: boolean; canDelete: boolean; count?: number }) {
  return (
    <div className="flex h-[60px] items-center gap-2 border-b border-divider pl-3.5 pr-1.5 last:border-b-0">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        aria-pressed={active}
        onClick={() => {
          if (!active) {
            void haptics.tap();
            setActiveSession(session);
          }
        }}
      >
        <span className="flex w-5 shrink-0 justify-center">
          {active && <Check className="h-5 w-5 text-primary" strokeWidth={2.5} />}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[15px] font-semibold">{session.name}</span>
          <span className="text-xs text-default-500">
            {session.type}{count !== undefined ? ` · ${count} solve${count === 1 ? '' : 's'}` : ''}
          </span>
        </span>
      </button>
      {!isArchiveSession(session) && (
        <Button
          isIconOnly
          variant="light"
          aria-label={`Archive ${session.name}`}
          className="h-11 w-11 min-w-11"
          onPress={() => {
            if (window.confirm(`Move all solves in “${session.name}” to “${session.type} Archive”?`)) {
              void archiveSession(session);
            }
          }}
        >
          <Archive className="h-[18px] w-[18px] text-secondary" />
        </Button>
      )}
      <Button
        isIconOnly
        variant="light"
        aria-label={`Delete ${session.name}`}
        className="h-11 w-11 min-w-11"
        isDisabled={!canDelete}
        onPress={() => {
          if (window.confirm(`Delete “${session.name}” and all of its solves? This can’t be undone.`)) {
            deleteSession(session);
          }
        }}
      >
        <Trash2 className="h-[18px] w-[18px] text-danger" />
      </Button>
    </div>
  );
}

function CreateSession() {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<TimerMode>('3BLD');
  const trimmed = name.trim();
  const hasArchive = isReservedSessionName(trimmed);
  const valid = trimmed.length > 0 && !hasArchive;

  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={event => {
        event.preventDefault();
        if (!valid) return;
        void createSession({ name: trimmed, type: mode, lastUsed: Date.now() }).then(() => haptics.success());
        setName('');
        setMode('3BLD');
      }}
    >
      <span className="text-xs font-semibold tracking-[0.06em] text-default-500">NEW SESSION</span>
      <Input
        label="Name"
        labelPlacement="outside"
        placeholder="e.g. Corners drill"
        value={name}
        onValueChange={setName}
        variant="bordered"
        isInvalid={hasArchive}
        errorMessage={hasArchive ? "Session names cannot contain 'Archive'" : undefined}
        classNames={{ input: 'text-base' }}
      />
      <Segmented<TimerMode> label="Timer mode" value={mode} options={TIMER_MODES} onChange={setMode} />
      <Button
        type="submit"
        color="primary"
        className="h-[50px] text-base font-bold"
        isDisabled={!valid}
        startContent={<Plus className="h-[18px] w-[18px]" strokeWidth={2.5} />}
      >
        Create and switch
      </Button>
    </form>
  );
}

export default function SessionsSheet() {
  const isOpen = useStore(ShellStore, state => state.sessionsSheetOpen);
  const sessions = useStore(SessionStore, state => state.sessions);
  const active = useStore(SessionStore, state => state.activeSession);
  const counts = useSolveCounts();

  return (
    <Sheet
      isOpen={isOpen}
      onOpenChange={sessionsSheetOpen => updateShell({ sessionsSheetOpen })}
      title="Sessions"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex flex-col overflow-hidden rounded-2xl bg-content2">
            {sessions?.map(session => (
              <SessionRow
                key={session.id ?? session.name}
                session={session}
                active={session.id === active?.id}
                canDelete={sessions.length > 1}
                count={session.id !== undefined ? counts?.[session.id] ?? 0 : undefined}
              />
            ))}
          </div>
          <p className="text-xs leading-snug text-default-500">
            Archive moves a session’s solves into “&lt;mode&gt; Archive”.
          </p>
        </div>
        <CreateSession />
      </div>
    </Sheet>
  );
}
