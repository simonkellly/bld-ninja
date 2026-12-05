import { useState } from 'react';
import { processNewSolve } from '@/timer/cube/solve-analysis';
import { timerDb, type Solve } from '@/timer/logic/timer-db';

export function solutionString(solve: Solve) {
  return solve.moves.map(move => move.move).join(' ');
}

/** Reconstruction of a solve on alg.cubing.net, annotated with its algs when analysed. */
export function reconUrl(solve: Solve) {
  const algs = solve.analysis?.algs?.map(alg => `${alg.alg} // ${alg.type}`).join('\n');
  return `https://alg.cubing.net/?${new URLSearchParams({
    setup: solve.scramble,
    alg: algs || solutionString(solve),
  })}`;
}

export async function reanalyseSolve(solve: Solve) {
  const { solveState, analysis } = await processNewSolve(solve);
  await timerDb.solves.update(solve.id!, { solveState, analysis });
}

/** Runs the current analysis over every stored solve so new DNF checks apply to old solves. */
async function reanalyseAllSolves(onProgress: (done: number, total: number) => void) {
  const solves = (await timerDb.solves.toArray()).filter(solve => solve.moves.length > 0);
  onProgress(0, solves.length);
  for (const [index, solve] of solves.entries()) {
    try {
      await reanalyseSolve(solve);
    } catch (error) {
      console.error(`Could not re-analyse solve ${solve.id}`, error);
    }
    onProgress(index + 1, solves.length);
  }
}

export function useReanalyseAll() {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const run = async () => {
    try {
      await reanalyseAllSolves((done, total) => setProgress({ done, total }));
    } finally {
      setProgress(null);
    }
  };
  return {
    run,
    running: progress !== null,
    label: progress ? `Re-analyzing ${progress.done} of ${progress.total}…` : 'Re-analyze all solves',
  };
}
