import { ToastProvider } from '@heroui/react';
import { useStore } from '@tanstack/react-store';
import { useEffect, useState, type ReactNode } from 'react';
import { initAppearance } from '@/lib/appearance';
import { reconnectLastCube } from '@/lib/cube/cube-connection';
import { isNative } from '@/lib/platform';
import { setup as setupSessions } from '@/timer/logic/session-store';
import { useSessionResults } from '@/timer/logic/use-session-results';
import CubeSheet from './components/cube-sheet';
import SessionsSheet from './components/sessions-sheet';
import TabBar from './components/tab-bar';
import { ShellStore } from './shell-store';

export default function MobileShell({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const immersive = useStore(ShellStore, state => state.immersive);
  useSessionResults();

  useEffect(() => {
    initAppearance();
    setupSessions().then(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!isNative) return;
    void reconnectLastCube();
    const listener = import('@capacitor/app').then(({ App }) => App.addListener('resume', () => void reconnectLastCube()));
    return () => void listener.then(handle => handle.remove());
  }, []);

  return (
    <div className="mobile-app flex h-full flex-col bg-default-100 text-foreground dark:bg-background">
      <ToastProvider placement="top-center" toastOffset={isNative ? 48 : 12} />
      {ready ? (
        <>
          <main className="relative min-h-0 flex-1">{children}</main>
          {!immersive && <TabBar />}
          <CubeSheet />
          <SessionsSheet />
        </>
      ) : (
        <div className="flex-1" />
      )}
    </div>
  );
}
