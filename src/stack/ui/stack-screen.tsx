import { useNavigate } from '@tanstack/react-router';
import { useStore } from '@tanstack/react-store';
import { useEffect, useRef, useState } from 'react';
import { AlgStore } from '@/algs/logic/alg-store';
import { connectWithBrowser } from '@/lib/cube/cube-connection';
import { CubeStore } from '@/lib/cube/smart-cube';
import { holdScreenAwake, useIsMobile } from '@/lib/platform';
import { shouldIgnoreEvent } from '@/lib/ui/keyboard';
import { openCubeSheet, updateShell } from '@/mobile/shell-store';
import { StackHudStore } from '../hud';
import { StackRecordsStore } from '../stack-store';
import { useStackGame } from '../use-stack-game';
import { PauseOverlay, PlayHud, ResultsSheet, StartOverlay } from './overlays';
import { PairTag } from './pair-tag';

/** Reads the device's safe-area insets in pixels, for laying out the 3D view around the overlays. */
function useSafeArea() {
  const [area, setArea] = useState({ top: 0, bottom: 0 });
  useEffect(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    document.body.appendChild(probe);
    const style = getComputedStyle(probe);
    setArea({ top: parseFloat(style.paddingTop) || 0, bottom: parseFloat(style.paddingBottom) || 0 });
    probe.remove();
  }, []);
  return area;
}

export default function StackScreen() {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const game = useStackGame(canvasRef);
  const phase = useStore(StackHudStore, s => s.phase);
  const result = useStore(StackHudStore, s => s.result);
  const hasChoices = useStore(StackHudStore, s => (s.choices?.length ?? 0) > 0);
  const set = useStore(AlgStore, s => s.currentSet);
  const best = useStore(StackRecordsStore, s => s.best[set] ?? 0);
  const muted = useStore(StackRecordsStore, s => s.muted);
  const cube = useStore(CubeStore, s => s.cube);
  const safe = useSafeArea();
  const [sheetHeight, setSheetHeight] = useState(0);
  const sheetObserver = useRef<ResizeObserver | null>(null);

  const playing = phase === 'countdown' || phase === 'play' || phase === 'falling' || phase === 'revive' || (phase === 'over' && !result);
  const onStart = phase === 'demo' || phase === 'idle';

  useEffect(() => {
    updateShell({ immersive: true });
    const release = holdScreenAwake();
    return () => {
      updateShell({ immersive: false });
      release();
    };
  }, []);

  // Keep the tower centred in whatever space the overlays leave.
  useEffect(() => {
    const top = Math.max(safe.top, 16);
    const bottom = Math.max(safe.bottom, 16);
    if (result) game.setInsets({ top: top + 30, bottom: sheetHeight });
    else if (onStart) game.setInsets({ top: top + 150, bottom: bottom + 170 });
    else game.setInsets({ top: top + 110, bottom: hasChoices ? bottom + 200 : bottom + 30 });
  }, [game, safe, result, onStart, hasChoices, sheetHeight]);

  const toggleMute = () => StackRecordsStore.setState(s => ({ ...s, muted: !s.muted }));
  const close = () => void navigate({ to: '/algs' });

  // Keyboard: space starts, escape pauses, 1-3 pick an alg in tap mode.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (shouldIgnoreEvent(event)) return;
      if (event.key === ' ' && (onStart || result)) game.start();
      else if (event.key === 'Escape' && playing) game.setPaused(!game.paused);
      else if (/^[1-3]$/.test(event.key)) {
        const choice = StackHudStore.state.choices?.[Number(event.key) - 1];
        if (choice) game.choose(choice.caseKey);
      } else return;
      event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [game, onStart, playing, result]);

  const sheetRef = (el: HTMLDivElement | null) => {
    sheetObserver.current?.disconnect();
    if (!el) return;
    sheetObserver.current = new ResizeObserver(() => setSheetHeight(el.getBoundingClientRect().height));
    sheetObserver.current.observe(el);
  };

  return (
    <div className="absolute inset-0 select-none overflow-hidden bg-black">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />
      <PairTag ref={game.tagRef} />
      {onStart && (
        <StartOverlay
          best={best}
          setLabel={set}
          poolSize={game.poolSize}
          cubeName={cube ? (cube.device.name ?? 'Smart cube') : null}
          canPlay={game.canPlay}
          muted={muted}
          onPlay={game.start}
          onClose={close}
          onCube={() => (isMobile ? openCubeSheet() : void connectWithBrowser())}
          onToggleMute={toggleMute}
        />
      )}
      {playing && <PlayHud onPause={() => game.setPaused(true)} onChoose={game.choose} onDecline={game.declineRevive} />}
      {playing && game.paused && <PauseOverlay muted={muted} onResume={() => game.setPaused(false)} onQuit={game.showStart} onToggleMute={toggleMute} />}
      {result && <ResultsSheet result={result} best={best} onAgain={game.start} onDone={game.showStart} sheetRef={sheetRef} />}
    </div>
  );
}
