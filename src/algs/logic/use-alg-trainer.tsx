import { useOrientation } from '@/lib/cube/orientation';
import { subscribeMoves, CubeStore } from "@/lib/cube/smart-cube";
import { useStore } from "@tanstack/react-store";
import type { CubeMoveEvent } from "btcube-web";
import { useCallback, useEffect, useRef } from "react";
import { AlgStore, completeDrillCase, loadAlgs, nextAlgs, skipAlgs } from "@/algs/logic/alg-store";
import { cube3x3x3 } from "cubing/puzzles";
import type { KPuzzle } from "cubing/kpuzzle";
import { shouldIgnoreEvent } from "@/lib/ui/keyboard";
import { executionTime, recordAttempt, recordInverse } from "@/algs/logic/attempts";
import { LetterSchemeStore, lettersOf } from "@/lib/cube/letter-scheme-store";
import { caseLabel, inverseOf, sameCase } from "@/sheets/model/cases";
import { identifyTransformation } from "@/sheets/model/identify";
import { addToast } from "@heroui/react";
import { Store } from "@tanstack/react-store";
import { persistStore, readStorage } from "@/lib/storage";

const SHOW_MOVES_KEY = 'bldninja.algs.showMoves';

export const MoveStore = new Store<{ showMoves: boolean; moves: CubeMoveEvent[] }>({
  showMoves: readStorage(SHOW_MOVES_KEY, false),
  moves: [],
})

persistStore(MoveStore, SHOW_MOVES_KEY, state => state.showMoves);

export const setShowMoves = (showMoves: boolean) => MoveStore.setState((prev) => ({ ...prev, showMoves }));

let kpuzzlePromise: Promise<KPuzzle> | null = null;
function getKpuzzle(): Promise<KPuzzle> {
  if (!kpuzzlePromise) {
    kpuzzlePromise = cube3x3x3.kpuzzle();
  }
  return kpuzzlePromise;
}

let pendingMoves: CubeMoveEvent[][] = [];

async function processCubeMoves(kpuzzle: KPuzzle, moves: CubeMoveEvent[]) {
  // TODO: We can check multiple cases in the set, to see if a user cancelled a move.
  // In that case then we need to uncancel the move and calculate the timings
  // We can use the code from the main timing suite for that later on...

  const algs = AlgStore.state.currentAlgs;
  if (!algs) return;

  const currentAlgIdx = AlgStore.state.currentAlgIdx;
  const alg = algs[currentAlgIdx];
  const retries = AlgStore.state.retries;

  const set = AlgStore.state.currentSet;
  const done = identifyTransformation(kpuzzle.algToTransformation(moves.map(m => m.move).join(" ")));
  if (done?.set !== set) return;
  if (!sameCase(done.case, alg.case)) {
    if (sameCase(done.case, inverseOf(alg.case))) {
      addToast({
        title: "Inverse",
        description: `You did the inverse of ${caseLabel(lettersOf(LetterSchemeStore.state), alg.case)}`,
        color: "primary",
        variant: "solid",
      });
      await recordInverse(set, alg.key);
    }
    return;
  }
  completeDrillCase(alg.key);
  if (currentAlgIdx >= algs.length - 1) {
    nextAlgs();
  } else {
    AlgStore.setState((prev) => ({ ...prev, currentAlgIdx: prev.currentAlgIdx + 1, retries: 0 }));
  }

  await recordAttempt({
    set,
    caseKey: alg.key,
    firstCase: currentAlgIdx === 0,
    retries,
    time: executionTime(moves),
    moves: moves.map(m => m.move),
  });
}


async function processCubeMovesQueue(nextMoves: CubeMoveEvent[]) {
  if (pendingMoves.length !== 0) {
    pendingMoves.push(nextMoves);
    return;
  }
  pendingMoves.push(nextMoves);
  
  while (pendingMoves.length > 0) {
    const kpuzzle = await getKpuzzle();
    const moves = pendingMoves.shift();
    if (!moves) continue;

    await processCubeMoves(kpuzzle, moves);
  }
}

export function retryAlg() {
  MoveStore.setState((prev) => ({ ...prev, moves: [] }));
  AlgStore.setState((prev) => ({ ...prev, retries: prev.retries + 1 }));
}

export function useAlgTrainer() {
  const orientation = useOrientation();
  const cube = useStore(CubeStore, state => state.cube);

  const caseKeys = useStore(AlgStore, state => state.algs.map(alg => alg.key).join());
  const selectedCases = useStore(AlgStore, state => state.selectedCases);
  const trainInverses = useStore(AlgStore, state => state.trainInverses);
  const chunkSize = useStore(AlgStore, state => state.chunkSize);
  const drill = useStore(AlgStore, state => state.drill);

  useEffect(() => void loadAlgs(), []);

  const resumed = useRef(AlgStore.state.currentAlgs !== null);
  useEffect(() => {
    if (resumed.current) resumed.current = false;
    else nextAlgs();
  }, [caseKeys, selectedCases, trainInverses, chunkSize, drill]);

  const currentAlgs = useStore(AlgStore, state => state.currentAlgs);
  const currentAlgIdx = useStore(AlgStore, state => state.currentAlgIdx);
  useEffect(() => {
    MoveStore.setState((prev) => ({ ...prev, moves: [] }));
  }, [currentAlgs, currentAlgIdx, orientation]);

  useEffect(() => {
    const subscription = cube && subscribeMoves(
      (event: CubeMoveEvent) => {
        const newMoves = [...MoveStore.state.moves, event];
        MoveStore.setState((prev) => ({ ...prev, moves: newMoves }));
        processCubeMovesQueue(newMoves);
      }
    );

    return () => {
      subscription?.unsubscribe();
    };
  }, [cube]);

  const handleKeyboard = useCallback((ev: KeyboardEvent) => {
    if (shouldIgnoreEvent(ev)) return;

    switch (ev.key) {
      case " ":
        retryAlg();
        break;
      case "Enter":
        skipAlgs();
        break;
    }
  }, []);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyboard);
    return () => {
      document.removeEventListener('keydown', handleKeyboard);
    };
  }, [handleKeyboard]);
}