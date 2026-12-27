import { useStore } from '@tanstack/react-store';
import type { CubeMoveEvent } from 'btcube-web';
import { cube3x3x3 } from 'cubing/puzzles';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { isCaseSelected, recentMedians } from '@/algs/logic/alg-stats';
import { AlgStore, loadAlgs } from '@/algs/logic/alg-store';
import { executionTime, recordAttempt, recordInverse } from '@/algs/logic/attempts';
import { useSetAttempts } from '@/algs/logic/use-alg-stats';
import { useKeyLabel, useTrainerLetters } from '@/algs/logic/use-trainer-letters';
import { subscribeMoves, CubeStore } from '@/lib/cube/smart-cube';
import { haptics } from '@/lib/platform';
import { stackAudio } from './audio';
import { flashWrong, publishHud, resetHud, setResult } from './hud';
import type { Footprint } from './model/geometry';
import { COUNTDOWN_STEP, StackRun, type StackEvent } from './model/run';
import type { PoolAlg } from './model/types';
import { StackScene, type ViewInsets } from './render/scene';
import { pairBestsFor, saveRun, StackRecordsStore } from './stack-store';
import { updatePairTag } from './ui/pair-tag';

function useStackPool() {
  const set = useStore(AlgStore, s => s.currentSet);
  const algs = useStore(AlgStore, s => s.algs);
  const selected = useStore(AlgStore, s => s.selectedCases);
  const inverses = useStore(AlgStore, s => s.trainInverses);
  const letters = useTrainerLetters();
  const letterKey = letters.map(letter => letter.stored + letter.shown).join();
  return useMemo(() => {
    const all: PoolAlg[] = algs.flatMap(c => (c.alg ? [{ caseKey: c.key, alg: c.alg }] : []));
    const chosenLetters = letters.filter(letter => selected.includes(letter.stored));
    const chosen = chosenLetters.length > 0 ? all.filter(p => isCaseSelected(p.caseKey, selected, inverses)) : [];
    const narrowed = chosen.length >= 2 && chosen.length < all.length;
    const pool = narrowed ? chosen : all;
    const shown = chosenLetters.map(letter => letter.shown);
    return {
      pool,
      recordKey: narrowed ? `${set}|${chosenLetters.map(letter => letter.stored).join('')}${inverses ? '+inv' : ''}` : set,
      scope: !narrowed ? 'All' : shown.length <= 6 ? shown.join(' ') : `${shown.length} letters`,
    };
  }, [set, algs, selected, inverses, letterKey]);
}

const OVER_PAUSE = 1.5;

const placement = (fp: Footprint) => ({ pan: Math.max(-0.5, Math.min(0.5, (fp.x - fp.z) * 0.8)), size: Math.sqrt(fp.w * fp.d) });

export function useStackGame(canvasRef: RefObject<HTMLCanvasElement | null>) {
  const runRef = useRef<StackRun<CubeMoveEvent> | null>(null);
  const sceneRef = useRef<StackScene | null>(null);
  const tagRef = useRef<HTMLDivElement | null>(null);
  const label = useKeyLabel();
  const labelRef = useRef(label);
  const runStartRef = useRef(0);
  const pausedRef = useRef(false);
  const [paused, setPausedState] = useState(false);
  const [ready, setReady] = useState(false);

  const set = useStore(AlgStore, s => s.currentSet);
  const cube = useStore(CubeStore, s => s.cube);
  const muted = useStore(StackRecordsStore, s => s.muted);
  const { pool, recordKey, scope } = useStackPool();
  const attempts = useSetAttempts();
  const tapMode = !cube;

  runRef.current ??= new StackRun<CubeMoveEvent>();
  const run = runRef.current;

  const history = useMemo(() => recentMedians(attempts ?? []), [attempts]);
  const execTimes = useMemo(() => (attempts ?? []).slice(-200).map(a => a.time), [attempts]);

  const setPaused = useCallback((value: boolean) => {
    if (value === pausedRef.current) return;
    pausedRef.current = value;
    setPausedState(value);
    const current = runRef.current;
    if (value) stackAudio.hush();
    else if (current?.phase === 'countdown') stackAudio.countdown(current.countdownLeft(), COUNTDOWN_STEP);
  }, []);

  useEffect(() => {
    labelRef.current = label;
  }, [label]);

  useEffect(() => void loadAlgs(), []);

  useEffect(() => {
    stackAudio.muted = muted;
  }, [muted]);

  useEffect(() => {
    const onEvent = (event: StackEvent) => {
      sceneRef.current?.handle(event);
      switch (event.type) {
        case 'land': {
          if (run.phase === 'demo') break;
          const { pan, size } = placement(event.block.fp);
          stackAudio.setHeight(event.block.floor);
          if (event.tier === 'PERFECT') {
            stackAudio.perfect(event.streak, size, pan);
            void haptics[event.grew ? 'success' : 'tap']();
          } else {
            stackAudio.place(size, pan);
            void haptics.tap();
          }
          if (event.cut) stackAudio.slice(placement(event.cut).pan);
          if (event.grew) stackAudio.grow();
          break;
        }
        case 'wrong':
          flashWrong(event.did, event.inverse, run.t);
          stackAudio.wrong();
          void haptics.warning();
          break;
        case 'miss':
          stackAudio.miss(placement(event.fp).pan);
          void haptics.firm();
          break;
        case 'reviveOffer':
          stackAudio.reviveOffer();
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
          saveRun(recordKey, set, result.height, result.tapMode ? new Map() : new Map(Object.entries(result.bests)));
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
  }, [run, set, recordKey]);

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
    let lastPhase = run.phase;
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      if (!pausedRef.current) run.update(dt);
      if (lastPhase === 'countdown' && run.phase === 'play') stackAudio.go();
      lastPhase = run.phase;
      scene.render(pausedRef.current ? 0 : dt);
      updatePairTag(tagRef.current, scene.tagAnchor(), labelRef.current);
      publishHud(run);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    setReady(true);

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
    const subscription = cube && subscribeMoves(event => {
      if (!pausedRef.current) run.push(event);
    });
    return () => { subscription?.unsubscribe(); };
  }, [cube, run]);

  const showStart = useCallback(() => {
    stackAudio.hush();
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
      record: StackRecordsStore.state.best[recordKey] ?? 0,
      bests: pairBestsFor(set),
    });
    stackAudio.setHeight(0);
    stackAudio.countdown(run.countdownLeft(), COUNTDOWN_STEP);
  }, [execTimes, history, pool, recordKey, run, set, setPaused, tapMode]);

  const setInsets = useCallback((insets: ViewInsets) => sceneRef.current?.setInsets(insets), []);
  const rotateView = useCallback((radians: number) => sceneRef.current?.rotateView(radians), []);

  return {
    run,
    tagRef,
    ready,
    paused,
    setPaused,
    start,
    showStart,
    setInsets,
    rotateView,
    canPlay: pool.length >= 2,
    recordKey,
    poolName: { set, scope, count: pool.length },
    tapMode,
    confirm: () => run.confirm(),
    declineRevive: () => run.declineRevive(),
  };
}

