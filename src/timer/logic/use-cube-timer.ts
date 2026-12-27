import { useOrientation } from '@/lib/cube/orientation';
import { useStore } from '@tanstack/react-store';
import { randomScrambleForEvent } from 'cubing/scramble';
import { type CubeMoveEvent, interpolateMoves, now } from 'btcube-web';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStopwatch } from 'react-use-precision-timer';
import {
  adjustScramble,
  getRandomRotation,
  solveRotation,
} from '@/timer/cube/scramble';
import { subscribeMoves, CubeStore, refreshCube } from '@/lib/cube/smart-cube';
import { shouldIgnoreEvent } from '@/lib/ui/keyboard';
import { TimerStore } from './timer-store';
import { SessionStore } from './session-store';
import { isFaceTurn, timerDb } from './timer-db';
import { processNewSolve } from '../cube/solve-analysis';
import { haptics } from '@/lib/platform';

const TIMER_STATES = ['INACTIVE', 'HOLDING_DOWN', 'ACTIVE', 'FINISHING'] as const;
export type TimerState = (typeof TIMER_STATES)[number];

export const HOLD_DOWN_TIME = 300;

let scrambleRequest = 0;
async function updateScrambleFromCubeState(scramble: string, rotation: string) {
  const request = ++scrambleRequest;
  const { rotationlessScramble, rotationMove } = await adjustScramble(
    scramble,
    rotation,
    CubeStore.state.kpattern
  );
  if (request !== scrambleRequest) return;

  TimerStore.setState(state => ({
    ...state,
    solvedRotation: solveRotation(rotation).join(' '),
    scramble: rotationlessScramble + ' ' + rotationMove,
    scrambleIdx: 0,
  }));
}

async function processScramblingMove(ev: CubeMoveEvent) {
  const ogScramble = TimerStore.state.originalScramble;
  const rotation = TimerStore.state.rotation;
  const scrambleMoves = TimerStore.state.scramble.split(' ');

  if (scrambleMoves.length === 0) {
    if (ogScramble.length > 0)
      await updateScrambleFromCubeState(ogScramble, rotation);
    return;
  }

  if (scrambleMoves.length === TimerStore.state.scrambleIdx) {
    await updateScrambleFromCubeState(ogScramble, rotation);
    return;
  }

  const currentIdx = TimerStore.state.scrambleIdx;
  const currentMove = scrambleMoves[currentIdx];
  let adjustedMove = currentMove;

  const isWideMove = currentMove.includes('w');
  const isLastMove = currentIdx === scrambleMoves.length - 1;

  if (isWideMove) {
    const solvedRotation = TimerStore.state.solvedRotation.split(' ');
    const actualMove =
      solvedRotation[solvedRotation.length === 1 ? 0 : isLastMove ? 0 : 1];
    const inv = actualMove.endsWith('2')
      ? actualMove
      : actualMove.endsWith("'")
        ? actualMove.replace("'", '')
        : actualMove + "'";
    adjustedMove = inv;
  }

  if (
    adjustedMove.length == 2 &&
    adjustedMove[1] === '2' &&
    ev.move[0] === adjustedMove[0]
  ) {
    const didPrime = ev.move.endsWith("'");
    const editedScramble = [...scrambleMoves];
    editedScramble[currentIdx] = currentMove.replace('2', didPrime ? "'" : '');

    let solvedRotation = TimerStore.state.solvedRotation;
    if (isWideMove) {
      const editedRotation = [...solvedRotation.split(' ')];
      const actualMove =
        editedRotation[editedRotation.length === 1 ? 0 : isLastMove ? 0 : 1];
      const inv = actualMove.replace('2', didPrime ? '' : "'");
      editedRotation[editedRotation.length === 1 ? 0 : isLastMove ? 0 : 1] =
        inv;
      solvedRotation = editedRotation.join(' ');
    }

    TimerStore.setState(state => ({
      ...state,
      scramble: editedScramble.join(' '),
      solvedRotation,
    }));

    return;
  }

  if (adjustedMove === ev.move) {
    TimerStore.setState(state => ({
      ...state,
      scrambleIdx: state.scrambleIdx + 1,
    }));
    return;
  }

  await updateScrambleFromCubeState(ogScramble, rotation);
}

async function newScramble() {
  const scramble = await randomScrambleForEvent('333');
  const str = scramble.toString();
  const rotation = getRandomRotation();
  TimerStore.setState(state => ({
    ...state,
    originalSolvedRotation: solveRotation(rotation).join(' '),
    originalScramble: str,
    rotation,
  }));
  await updateScrambleFromCubeState(str, rotation);
}

export default function useCubeTimer() {
  const stopwatch = useStopwatch();

  const state = useRef<TimerState>('INACTIVE');
  const moves = useRef<CubeMoveEvent[]>([]);
  const [phase, setPhase] = useState<TimerState>('INACTIVE');
  const [memoTime, setMemoTime] = useState<number | null>(null);
  const [moveCount, setMoveCount] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const readyTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const setState = useCallback((next: TimerState) => {
    state.current = next;
    setPhase(next);
  }, []);

  const solveInProgress = phase !== 'INACTIVE' || analyzing;
  useEffect(() => {
    if (!solveInProgress) return;
    TimerStore.setState(prev => ({ ...prev, solveInProgress: true }));
    return () => TimerStore.setState(prev => ({ ...prev, solveInProgress: false }));
  }, [solveInProgress]);

  const orientation = useOrientation();
  const cube = useStore(CubeStore, state => state.cube);

  const startSolve = useCallback(() => {
    moves.current = [];
    setMemoTime(null);
    setMoveCount(0);
  }, []);

  const activeSession = useStore(SessionStore, state => state.activeSession);

  const finishSolve = useCallback(async () => {
    if (!activeSession) return;
    const endTime = stopwatch.getElapsedRunningTime();
    setAnalyzing(true);

    const cube = CubeStore.state.cube;
    if (cube) {
      try {
        await refreshCube(cube, event => moves.current.push(event));
      } catch (error) {
        console.warn('Could not refresh cube after solve', error);
      }
    }

    const solveMoves = interpolateMoves(moves.current).flatMap(({ move, cubeTimestamp }) =>
      isFaceTurn(move) && cubeTimestamp !== undefined ? [{ move, timestamp: cubeTimestamp }] : []
    );

    const nowTime = now();
    const solve = {
      sessionId: activeSession.id ?? -1,
      timestamp: Date.now(),
      mode: activeSession.type,
      scramble: TimerStore.state.originalScramble,
      solveTime: endTime,
      execTime: moves.current[0]?.localTimestamp ? (nowTime - moves.current[0].localTimestamp) : undefined,
      finishTimestamp: nowTime,
      moves: solveMoves,
    };

    try {
      const processedSolve = await processNewSolve(solve);

      newScramble();

      await timerDb.solves.add(processedSolve);
    } finally {
      setAnalyzing(false);
    }
  }, [stopwatch, activeSession]);

  const updateStateFromSpaceBar = useCallback(
    (holdingDown: boolean) => {
      const currentState = state.current;
      if (currentState === 'INACTIVE') {
        if (holdingDown) {
          setState('HOLDING_DOWN');
          stopwatch.start();
          clearTimeout(readyTimeout.current);
          readyTimeout.current = setTimeout(() => {
            if (state.current === 'HOLDING_DOWN') void haptics.tap();
          }, HOLD_DOWN_TIME);
        }
      } else if (currentState === 'HOLDING_DOWN') {
        if (!holdingDown) {
          const currentTime = stopwatch.getElapsedRunningTime();
          clearTimeout(readyTimeout.current);
          if (currentTime < HOLD_DOWN_TIME) {
            setState('INACTIVE');
            stopwatch.stop();
          } else {
            setState('ACTIVE');
            stopwatch.start();
            startSolve();
            void haptics.firm();
          }
        }
      } else if (currentState === 'ACTIVE') {
        if (holdingDown) {
          setState('FINISHING');
          stopwatch.pause();
          void haptics.success();
          finishSolve();
        }
      } else if (currentState === 'FINISHING') {
        if (!holdingDown) {
          setState('INACTIVE');
        }
      }
    },
    [stopwatch, startSolve, finishSolve, setState]
  );

  const cancel = useCallback(() => {
    clearTimeout(readyTimeout.current);
    stopwatch.stop();
    setState('INACTIVE');
  }, [stopwatch, setState]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (shouldIgnoreEvent(ev)) {
        return;
      }

      if (ev.key === ' ') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        updateStateFromSpaceBar(true);
      } else if (
        ev.key.length === 1 &&
        ev.key.toUpperCase() !== ev.key.toLowerCase()
      ) {
        if (state.current === 'ACTIVE') {
          updateStateFromSpaceBar(true);
        }
      }

      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        cancel();
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      if (shouldIgnoreEvent(ev)) {
        return;
      }

      if (ev.key === ' ') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        updateStateFromSpaceBar(false);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
    };
  }, [stopwatch, updateStateFromSpaceBar, cancel]);

  useEffect(() => {
    let lastStep = -1;
    const subscription = cube && subscribeMoves(
      (event: CubeMoveEvent) => {
        const step = event.step ?? 0;
        const wrapped = lastStep === 255 && step === 0;
        if (lastStep !== -1 && !wrapped && step - 1 !== lastStep) {
          console.error('step mismatch', event.step, lastStep);
        }
        lastStep = step;

        if (stopwatch.isRunning()) {
          moves.current.push(event);
          if (state.current === 'ACTIVE') {
            if (moves.current.length === 1) setMemoTime(stopwatch.getElapsedRunningTime());
            setMoveCount(moves.current.length);
          }
          return;
        }
        processScramblingMove(event);
      }
    );

    if (TimerStore.state.originalScramble)
      updateScrambleFromCubeState(
        TimerStore.state.originalScramble,
        TimerStore.state.rotation
      );

    return () => {
      subscription?.unsubscribe();
    };
  }, [cube, stopwatch, orientation]);

  useEffect(() => {
    if (!TimerStore.state.originalScramble) void newScramble();
  }, []);

  useEffect(() => () => clearTimeout(readyTimeout.current), []);

  return {
    stopwatch,
    state,
    phase,
    memoTime,
    moveCount,
    analyzing,
    press: updateStateFromSpaceBar,
    cancel,
  };
}
