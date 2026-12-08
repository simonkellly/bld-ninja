import { cube3x3x3 } from 'cubing/puzzles';
import { useEffect, useState } from 'react';
import { algDb } from '@/algs/logic/alg-db';
import { cachedQuery } from '@/lib/db-cache';
import { timerDb } from '@/timer/logic/timer-db';
import { caseId, type Case } from './model/cases';
import { caseIdentifier, type CaseIdentifier } from './model/identify';
import type { AlgSet } from './model/sets';
import { buildSheet } from './model/sheet';
import { solveExecutions, trainerExecutions } from './model/usage';
import { sheetDb } from './sheet-db';

let identifierPromise: Promise<CaseIdentifier> | undefined;
const loadIdentifier = () => (identifierPromise ??= cube3x3x3.kpuzzle().then(caseIdentifier));

const solveExecutionsQuery = cachedQuery([[timerDb, 'solves']], async () => {
  const [solves, identify] = await Promise.all([timerDb.solves.toArray(), loadIdentifier()]);
  return solveExecutions(solves, identify);
});

const sheetQuery = cachedQuery(
  [[timerDb, 'solves'], [algDb, 'algAttempts'], [sheetDb, 'picks']],
  async (set: AlgSet) => {
    const [fromSolves, attempts, picks, identify] = await Promise.all([
      solveExecutionsQuery.get(undefined),
      algDb.algAttempts.where('set').equals(set).toArray(),
      sheetDb.picks.where('set').equals(set).toArray(),
      loadIdentifier(),
    ]);
    return buildSheet(set, [...fromSolves, ...trainerExecutions(attempts, identify)], picks);
  },
);

export const loadSheet = sheetQuery.get;

export const useSheet = sheetQuery.use;

export function useIdentifier() {
  const [identify, setIdentify] = useState<CaseIdentifier>();
  // Wrapped because setState would call a bare function as an updater.
  useEffect(() => void loadIdentifier().then(identify => setIdentify(() => identify)), []);
  return identify;
}

export const pickAlg = (set: AlgSet, c: Case, alg: string) => sheetDb.picks.put({ set, caseId: caseId(c), alg, updatedAt: Date.now() });

export const clearPick = (set: AlgSet, c: Case) => sheetDb.picks.delete([set, caseId(c)]);
