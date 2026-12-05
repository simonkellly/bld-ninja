import { cn, Spinner } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { Bluetooth, BluetoothOff, ChevronDown } from 'lucide-react';
import { CubeStore } from '@/lib/cube/smart-cube';
import { ConnectionStore } from '@/lib/cube/cube-connection';
import { SessionStore } from '@/timer/logic/session-store';
import { openCubeSheet, openSessionsSheet } from '../shell-store';

const pill = 'flex h-11 items-center gap-2 rounded-full border border-default-200 bg-content1 px-3.5 text-[15px] font-semibold active:opacity-70';

export function SessionPill({ compact = false }: { compact?: boolean }) {
  const session = useStore(SessionStore, state => state.activeSession);
  if (!session) return null;
  return (
    <button type="button" onClick={openSessionsSheet} className={cn(pill, 'min-w-0', compact && 'h-9 text-sm')} aria-label={`Session ${session.name}, ${session.type}. Switch session`}>
      <span className="truncate">{compact ? `${session.name} · ${session.type}` : session.name}</span>
      {!compact && (
        <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">{session.type}</span>
      )}
      <ChevronDown className="h-4 w-4 shrink-0 text-default-500" strokeWidth={2.5} />
    </button>
  );
}

export function CubePill() {
  const cube = useStore(CubeStore, state => state.cube);
  const battery = useStore(CubeStore, state => state.info?.battery);
  const status = useStore(ConnectionStore, state => state.status);

  if (cube) {
    return (
      <button type="button" onClick={openCubeSheet} className={cn(pill, 'shrink-0')} aria-label={`Cube connected${battery !== undefined ? `, ${battery}% battery` : ''}. Cube settings`}>
        <span className="h-2 w-2 rounded-full bg-success" />
        <Bluetooth className="h-4 w-4" />
        {battery !== undefined ? `${battery}%` : 'Connected'}
      </button>
    );
  }

  if (status === 'connecting') {
    return (
      <button type="button" onClick={openCubeSheet} className={cn(pill, 'shrink-0')}>
        <Spinner size="sm" />
        Connecting
      </button>
    );
  }

  return (
    <button type="button" onClick={openCubeSheet} className={cn(pill, 'shrink-0 text-primary')}>
      <BluetoothOff className="h-4 w-4" />
      Connect
    </button>
  );
}
