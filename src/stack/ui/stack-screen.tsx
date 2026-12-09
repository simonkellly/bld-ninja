import { useNavigate } from '@tanstack/react-router';
import { useStore } from '@tanstack/react-store';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { AlgStore, trainCases } from '@/algs/logic/alg-store';
import { connectWithBrowser } from '@/lib/cube/cube-connection';
import { CubeStore } from '@/lib/cube/smart-cube';
import { holdScreenAwake, useIsMobile } from '@/lib/platform';
import { shouldIgnoreEvent } from '@/lib/ui/keyboard';
import TrainerSetupSheet from '@/mobile/components/trainer-setup-sheet';
import { openCubeSheet, updateShell } from '@/mobile/shell-store';
import { StackHudStore } from '../hud';
import { StackRecordsStore } from '../stack-store';
import { useStackGame } from '../use-stack-game';
import { PauseOverlay, PlayHud, RunResults, StartOverlay } from './overlays';
import { PairTag } from './pair-tag';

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
  const best = useStore(StackRecordsStore, s => s.best[game.recordKey] ?? 0);
  const phase = useStore(StackHudStore, s => s.phase);
  const result = useStore(StackHudStore, s => s.result);
  const set = useStore(AlgStore, s => s.currentSet);
  const muted = useStore(StackRecordsStore, s => s.muted);
  const cube = useStore(CubeStore, s => s.cube);
  const safe = useSafeArea();
  const [bottomHeight, setBottomHeight] = useState(0);
  const bottomObserver = useRef<ResizeObserver | null>(null);
  const drag = useRef<{ x: number; moved: number } | null>(null);
  const [clean, setClean] = useState(false);
  const [casesOpen, setCasesOpen] = useState(false);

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

  useEffect(() => {
    const top = Math.max(safe.top, 16);
    const bottom = Math.max(safe.bottom, 16);
    if (result) game.setInsets({ top: top + 150, bottom: clean ? bottom + 24 : bottomHeight });
    else if (onStart) game.setInsets({ top: top + 150, bottom: bottom + 170 });
    else game.setInsets({ top: top + 110, bottom: game.tapMode ? bottom + 90 : bottom + 30 });
  }, [game, safe, result, onStart, bottomHeight, clean]);

  const toggleMute = () => StackRecordsStore.setState(s => ({ ...s, muted: !s.muted }));
  const close = () => void navigate({ to: '/algs' });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (casesOpen || shouldIgnoreEvent(event)) return;
      if (event.key === ' ' && (onStart || result)) game.start();
      else if (event.key === ' ' && playing) game.confirm();
      else if (event.key === 'Escape' && playing) game.setPaused(!game.paused);
      else return;
      event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [game, onStart, playing, result, casesOpen]);

  const bottomRef = useCallback((el: HTMLDivElement | null) => {
    bottomObserver.current?.disconnect();
    if (!el) return;
    bottomObserver.current = new ResizeObserver(() => setBottomHeight(el.getBoundingClientRect().height));
    bottomObserver.current.observe(el);
  }, []);

  useEffect(() => setClean(false), [result]);

  const onCanvasDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (result) {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, moved: 0 };
    } else if (playing && !game.paused) game.confirm();
  };

  const onCanvasMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const dx = drag.current.x - event.clientX;
    game.rotateView(dx * 0.01);
    drag.current = { x: event.clientX, moved: drag.current.moved + Math.abs(dx) };
  };

  const onCanvasUp = () => {
    if (drag.current && drag.current.moved < 6) setClean(value => !value);
    drag.current = null;
  };

  const train = (keys: string[]) => {
    trainCases(set, { label: 'Stack', keys, once: false });
    void navigate({ to: '/algs' });
  };

  return (
    <div className="absolute inset-0 select-none overflow-hidden bg-black">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={onCanvasDown}
        onPointerMove={onCanvasMove}
        onPointerUp={onCanvasUp}
        onPointerCancel={() => (drag.current = null)}
      />
      <PairTag ref={game.tagRef} />
      {onStart && (
        <StartOverlay
          best={best}
          poolName={game.poolName}
          cubeName={cube ? (cube.device.name ?? 'Smart cube') : null}
          canPlay={game.canPlay}
          muted={muted}
          onPlay={game.start}
          onClose={close}
          onCube={() => (isMobile ? openCubeSheet() : void connectWithBrowser())}
          onCases={() => setCasesOpen(true)}
          onToggleMute={toggleMute}
        />
      )}
      {playing && <PlayHud onPause={() => game.setPaused(true)} onDecline={game.declineRevive} />}
      {playing && game.paused && <PauseOverlay muted={muted} onResume={() => game.setPaused(false)} onQuit={game.showStart} onToggleMute={toggleMute} />}
      <TrainerSetupSheet isOpen={casesOpen} onOpenChange={setCasesOpen} />
      {result && <RunResults result={result} best={best} poolName={game.poolName} onAgain={game.start} onDone={game.showStart} onTrain={train} clean={clean} bottomRef={bottomRef} />}
    </div>
  );
}
