import { interpolateMoves, type CubeMoveEvent } from 'btcube-web';
import { CubeStore } from '@/lib/cube/smart-cube';
import { notateExecution } from '@/timer/cube/solution-parser';
import { algDb } from './alg-db';

/**
 * Milliseconds from the first to the last move of an execution.
 *
 * Cube timestamps arrive in bursts, so they are smoothed over the recent move
 * history before measuring, the same way for every mode that records attempts.
 */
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
  /** The first case of a chunk (or of a game run), started cold. */
  firstCase: boolean;
  /** Failed tries at this case before it was done: retries, wrong comms, misses. */
  retries: number;
  time: number;
  /** When the Stack run this attempt belongs to started, so the run can be reviewed (or deleted) as one session. */
  run?: number;
  /** The moves of the execution, so the alg used can feed the solver's sheet. */
  moves: readonly string[];
};

async function notate(moves: readonly string[]) {
  try {
    return await notateExecution(moves);
  } catch {
    return null;
  }
}

/** Saves a successful execution to the trainer's history. */
export async function recordAttempt({ set, caseKey, firstCase, retries, time, run, moves }: AttemptRecord) {
  const timestamp = Date.now();
  const alg = await notate(moves);
  return algDb.algAttempts.add({ set, case: caseKey, firstCase, retries, timestamp, time, ...(run ? { run } : {}), ...(alg ? { alg } : {}) });
}

/** Logs that the inverse of a case was done instead of the case. */
export function recordInverse(set: string, caseKey: string) {
  return algDb.inversePerformed.add({ set, case: caseKey, timestamp: Date.now() });
}
