import { median } from '@/algs/logic/alg-stats';
import type { AlgAttempt } from '@/algs/logic/alg-db';
import { faceTurns } from '@/lib/cube/face-turns';
import type { Solve } from '@/timer/logic/timer-db';
import { caseId, type Case, type CaseId } from './cases';
import type { CaseIdentifier } from './identify';
import type { SheetAlgs } from './sheet-csv';
import type { AlgSet } from './sets';

/** One clean execution of a case, from a solve reconstruction or the trainer. */
export type Execution = {
  set: AlgSet;
  case: Case;
  alg: string;
  timestamp: number;
  /** Milliseconds the alg took, when known. */
  duration: number | null;
  from: 'solve' | 'trainer';
};

/** One way of doing a case: every execution with the same moves, however it was notated. */
export type Variant = {
  alg: string;
  moves: string;
  count: number;
  solves: number;
  trainer: number;
  lastUsed: number;
  medianDuration: number | null;
  /** The default sheet's alg for the case has the same moves. */
  isDefault: boolean;
};

/** Each case's variants, most used first. */
export type CaseUsage = ReadonlyMap<CaseId, readonly Variant[]>;

const movesCache = new Map<string, string>();

/** The face turns an alg comes to, so differently notated executions of it compare equal. */
export function movesOf(alg: string) {
  let moves = movesCache.get(alg);
  if (moves === undefined) {
    try {
      moves = faceTurns(alg);
    } catch {
      moves = alg;
    }
    movesCache.set(alg, moves);
  }
  return moves;
}

export function solveExecutions(solves: readonly Solve[], identify: CaseIdentifier): Execution[] {
  return solves.flatMap(solve =>
    (solve.analysis?.algs ?? []).flatMap(comm => {
      if (comm.issue !== 'NONE' || (comm.type !== 'Edge' && comm.type !== 'Corner')) return [];
      const identified = identify(comm.alg);
      if (!identified) return [];
      return [{ ...identified, alg: comm.alg, timestamp: solve.timestamp, duration: comm.duration > 0 ? comm.duration : null, from: 'solve' as const }];
    })
  );
}

export function trainerExecutions(attempts: readonly AlgAttempt[], identify: CaseIdentifier): Execution[] {
  return attempts.flatMap(attempt => {
    const identified = attempt.alg ? identify(attempt.alg) : null;
    if (!identified || identified.set !== attempt.set) return [];
    return [{ ...identified, alg: attempt.alg!, timestamp: attempt.timestamp, duration: attempt.time, from: 'trainer' as const }];
  });
}

function mostCommon(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

function toVariant(moves: string, executions: Execution[], defaultAlg: string | undefined): Variant {
  const isDefault = defaultAlg !== undefined && movesOf(defaultAlg) === moves;
  const durations = executions.flatMap(e => (e.duration === null ? [] : [e.duration])).sort((a, b) => a - b);
  return {
    // Read like the sheet when it is the sheet's alg, otherwise as the solver most often notated it.
    alg: isDefault ? defaultAlg : mostCommon(executions.map(e => e.alg)),
    moves,
    count: executions.length,
    solves: executions.filter(e => e.from === 'solve').length,
    trainer: executions.filter(e => e.from === 'trainer').length,
    lastUsed: Math.max(...executions.map(e => e.timestamp)),
    medianDuration: durations.length > 0 ? median(durations) : null,
    isDefault,
  };
}

const byPreference = (a: Variant, b: Variant) =>
  b.count - a.count || Number(b.isDefault) - Number(a.isDefault) || b.lastUsed - a.lastUsed;

/** Groups one set's executions into variants per case, noting which matches the default sheet's alg. */
export function caseUsage(executions: readonly Execution[], defaultAlgOf: (c: Case) => string | undefined): CaseUsage {
  const byCase = new Map<CaseId, { case: Case; variants: Map<string, Execution[]> }>();
  for (const execution of executions) {
    const id = caseId(execution.case);
    const entry = byCase.get(id) ?? { case: execution.case, variants: new Map<string, Execution[]>() };
    const moves = movesOf(execution.alg);
    const group = entry.variants.get(moves);
    if (group) group.push(execution);
    else entry.variants.set(moves, [execution]);
    byCase.set(id, entry);
  }
  return new Map(
    [...byCase].map(([id, entry]) => {
      const defaultAlg = defaultAlgOf(entry.case);
      return [id, [...entry.variants].map(([moves, group]) => toVariant(moves, group, defaultAlg)).sort(byPreference)];
    })
  );
}

/** The alg the solver uses most for each case. */
export const mostUsedAlgs = (usage: CaseUsage): SheetAlgs => new Map([...usage].map(([id, variants]) => [id, variants[0].alg]));
