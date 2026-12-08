import { interpolateMoves, type CubeMoveEvent } from 'btcube-web';
import { CubeStore } from '@/lib/cube/smart-cube';
import { notateExecution } from '@/timer/cube/solution-parser';
import { algDb } from './alg-db';

// Cube timestamps arrive in bursts, so they are smoothed over the recent move history first.
export function executionTime(moves: CubeMoveEvent[], history: CubeMoveEvent[] | undefined = CubeStore.state.lastMoves): number {
  if (moves.length < 2) return 0;
  const first = moves[0];
  const last = moves[moves.length - 1];
  const start = history?.indexOf(first) ?? -1;
  const end = history?.indexOf(last) ?? -1;
  const timed = history && start >= 0 && end >= start ? interpolateMoves(history).slice(start, end + 1) : interpolateMoves(moves);
  const elapsed = (timed[timed.length - 1].cubeTimestamp ?? 0) - (timed[0].cubeTimestamp ?? 0);
  return Math.max(0, Math.round(elapsed));
}

export type AttemptRecord = {
  set: string;
  caseKey: string;
  firstCase: boolean;
  retries: number;
  time: number;
  run?: number;
  moves: readonly string[];
};

async function notate(moves: readonly string[]) {
  try {
    return await notateExecution(moves);
  } catch {
    return null;
  }
}

export async function recordAttempt({ set, caseKey, firstCase, retries, time, run, moves }: AttemptRecord) {
  const timestamp = Date.now();
  const alg = await notate(moves);
  return algDb.algAttempts.add({ set, case: caseKey, firstCase, retries, timestamp, time, ...(run ? { run } : {}), ...(alg ? { alg } : {}) });
}

export function recordInverse(set: string, caseKey: string) {
  return algDb.inversePerformed.add({ set, case: caseKey, timestamp: Date.now() });
}
