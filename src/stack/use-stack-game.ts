import { useStore } from '@tanstack/react-store';
import type { CubeMoveEvent } from 'btcube-web';
import { cube3x3x3 } from 'cubing/puzzles';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { isCaseSelected, recentMedians } from '@/algs/logic/alg-stats';
import { AlgStore } from '@/algs/logic/alg-store';
import { executionTime, recordAttempt, recordInverse } from '@/algs/logic/attempts';
import { useSetAttempts } from '@/algs/logic/use-alg-stats';
import { CubeStore } from '@/lib/cube/smart-cube';
import { haptics } from '@/lib/platform';
import { stackAudio } from './audio';
import { flashWrong, publishHud, resetHud, setResult } from './hud';
import { StackRun, type StackEvent } from './model/run';
import type { PoolAlg } from './model/types';
import { StackScene, type ViewInsets } from './render/scene';
import { pairBestsFor, saveRun, StackRecordsStore } from './stack-store';
import { updatePairTag } from './ui/pair-tag';

/** The cases the trainer is set to: the selected letters, or the whole set when none are chosen. */
export function useStackPool(): PoolAlg[] {
  const algs = useStore(AlgStore, s => s.algs);
  const selected = useStore(AlgStore, s => s.selectedCases);
  const inverses = useStore(AlgStore, s => s.trainInverses);
  return useMemo(() => {
    const all = algs.flatMap(c => (c.alg ? [{ caseKey: c.key, alg: c.alg }] : []));
    const chosen = selected.length > 0 ? all.filter(p => isCaseSelected(p.caseKey, selected, inverses)) : [];
    return chosen.length >= 2 ? chosen : all;
  }, [algs, selected, inverses]);
}

const OVER_PAUSE = 1.5;

/**
 * Wires a StackRun to its 3D scene, the smart cube and the trainer's history:
 * cube comms become trainer attempts, wrong comms become retries, and inverses
 * are logged exactly as the trainer logs them.
 */
export function useStackGame(canvasRef: RefObject<HTMLCanvasElement | null>) {
  const runRef = useRef<StackRun<CubeMoveEvent> | null>(null);
  const sceneRef = useRef<StackScene | null>(null);
  const tagRef = useRef<HTMLDivElement | null>(null);
  // When the current run started: its attempts are grouped as one session in the trainer's history.
  const runStartRef = useRef(0);
  const pausedRef = useRef(false);
  const [paused, setPausedState] = useState(false);
  const [ready, setReady] = useState(false);

  const set = useStore(AlgStore, s => s.currentSet);
  const cube = useStore(CubeStore, s => s.cube);
  const muted = useStore(StackRecordsStore, s => s.muted);
  const pool = useStackPool();
  const attempts = useSetAttempts();
  const tapMode = !cube;

  runRef.current ??= new StackRun<CubeMoveEvent>();
  const run = runRef.current;

  const history = useMemo(() => recentMedians(attempts ?? []), [attempts]);
  const execTimes = useMemo(() => (attempts ?? []).slice(-200).map(a => a.time), [attempts]);

  const setPaused = useCallback((value: boolean) => {
    pausedRef.current = value;
    setPausedState(value);
  }, []);

  useEffect(() => {
    stackAudio.muted = muted;
  }, [muted]);

  // Events drive the scene, sound, haptics and the trainer's history.
  useEffect(() => {
    const onEvent = (event: StackEvent) => {
      sceneRef.current?.handle(event);
      switch (event.type) {
        case 'land':
          if (run.phase === 'demo') break;
          if (event.tier === 'PERFECT') {
            stackAudio.perfect(event.streak);
            void haptics[event.grew ? 'success' : 'tap']();
          } else {
            stackAudio.place();
            void haptics.tap();
          }
          if (event.cut) stackAudio.slice();
          if (event.grew) stackAudio.grow();
          break;
        case 'wrong':
          flashWrong(event.did, event.inverse, run.t);
          stackAudio.wrong();
          void haptics.warning();
          break;
        case 'miss':
          stackAudio.miss();
          void haptics.firm();
          break;
        case 'revived':
          stackAudio.saved();
          void haptics.success();
          break;
        case 'milestone':
          stackAudio.milestone();
          void haptics.success();
          break;
        case 'record':
          stackAudio.record();
          break;
        case 'over': {
          const result = event.result;
          stackAudio.over();
          saveRun(set, result.height, result.tapMode ? new Map() : new Map(Object.entries(result.bests)));
          window.setTimeout(() => {
            if (runRef.current?.phase !== 'over') return;
            sceneRef.current?.setOverview(true);
            setResult(result);
          }, OVER_PAUSE * 1000);
          break;
        }
      }
    };
    run.setHooks({
      onEvent,
      measure: moves => executionTime(moves),
      onAttempt: ({ caseKey, moves, execMs, retries, firstCase }) =>
        void recordAttempt({ set, caseKey, firstCase, retries, time: execMs, run: runStartRef.current, moves: moves.map(m => m.move) }),
      onInverse: caseKey => void recordInverse(set, caseKey),
    });
  }, [run, set]);

  // The scene and the frame loop live as long as the canvas.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scene = new StackScene(canvas);
    sceneRef.current = scene;
    scene.attach(run);
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      scene.setSize(rect.width, rect.height, window.devicePixelRatio || 1);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    let frame = 0;
    let last = performance.now();
    let lastCount = -1;
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      if (!pausedRef.current) run.update(dt);
      if (run.phase === 'countdown') {
        const count = Math.ceil(run.countdownLeft() / 0.8);
        if (count !== lastCount && count > 0) stackAudio.tick();
        lastCount = count;
      } else if (lastCount > 0 && run.phase === 'play') {
        stackAudio.go();
        lastCount = -1;
      }
      scene.render(pausedRef.current ? 0 : dt);
      updatePairTag(tagRef.current, scene.tagAnchor());
      publishHud(run);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    setReady(true);

    // Leaving the app mid-run pauses it.
    const onVisibility = () => {
      if (document.hidden && (run.phase === 'play' || run.phase === 'revive' || run.phase === 'countdown')) setPaused(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [canvasRef, run, setPaused]);

  useEffect(() => {
    let cancelled = false;
    void cube3x3x3.kpuzzle().then(puzzle => !cancelled && run.setPuzzle(puzzle));
    return () => {
      cancelled = true;
    };
  }, [run]);

  useEffect(() => {
    const subscription = cube?.events.moves.subscribe(event => {
      if (!pausedRef.current) run.push(event);
    });
    return () => subscription?.unsubscribe();
  }, [cube, run]);

  // The start screen shows the tower building itself from the player's pairs.
  const showStart = useCallback(() => {
    resetHud();
    setPaused(false);
    sceneRef.current?.setOverview(false);
    run.startDemo(pool);
  }, [pool, run, setPaused]);

  useEffect(() => {
    if (ready && (run.phase === 'idle' || run.phase === 'demo')) run.startDemo(pool);
  }, [ready, pool, run]);

  const start = useCallback(() => {
    if (pool.length < 2) return;
    stackAudio.unlock();
    void haptics.firm();
    resetHud();
    setPaused(false);
    sceneRef.current?.setOverview(false);
    sceneRef.current?.shufflePalette();
    runStartRef.current = Date.now();
    run.start({
      pool,
      history,
      execTimes,
      tapMode,
      record: StackRecordsStore.state.best[set] ?? 0,
      bests: pairBestsFor(set),
    });
  }, [execTimes, history, pool, run, set, setPaused, tapMode]);

  const setInsets = useCallback((insets: ViewInsets) => sceneRef.current?.setInsets(insets), []);

  return {
    run,
    tagRef,
    ready,
    paused,
    setPaused,
    start,
    showStart,
    setInsets,
    canPlay: pool.length >= 2,
    poolSize: pool.length,
    tapMode,
    confirm: () => run.confirm(),
    declineRevive: () => run.declineRevive(),
  };
}

