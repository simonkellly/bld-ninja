import { cube3x3x3 } from 'cubing/puzzles';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { algDb } from '@/algs/logic/alg-db';
import { timerDb } from '@/timer/logic/timer-db';
import { caseId, type Case } from './model/cases';
import { caseIdentifier, type CaseIdentifier } from './model/identify';
import type { AlgSet } from './model/sets';
import { buildSheet, type SheetModel } from './model/sheet';
import { sheetDb } from './sheet-db';

let identifierPromise: Promise<CaseIdentifier> | undefined;
const loadIdentifier = () => (identifierPromise ??= cube3x3x3.kpuzzle().then(caseIdentifier));

const readSheetData = (set: AlgSet) =>
  Promise.all([
    timerDb.solves.toArray(),
    algDb.algAttempts.where('set').equals(set).toArray(),
    sheetDb.picks.where('set').equals(set).toArray(),
  ]).then(([solves, attempts, picks]) => ({ solves, attempts, picks }));

export async function loadSheet(set: AlgSet): Promise<SheetModel> {
  const [data, identify] = await Promise.all([readSheetData(set), loadIdentifier()]);
  return buildSheet(set, data, identify);
}

export function useIdentifier() {
  const [identify, setIdentify] = useState<CaseIdentifier>();
  // Wrapped because setState would call a bare function as an updater.
  useEffect(() => void loadIdentifier().then(identify => setIdentify(() => identify)), []);
  return identify;
}

export function useSheet(set: AlgSet): SheetModel | undefined {
  const identify = useIdentifier();
  const data = useLiveQuery(() => readSheetData(set), [set]);
  return useMemo(() => (data && identify ? buildSheet(set, data, identify) : undefined), [set, data, identify]);
}

export const pickAlg = (set: AlgSet, c: Case, alg: string) => sheetDb.picks.put({ set, caseId: caseId(c), alg, updatedAt: Date.now() });

export const clearPick = (set: AlgSet, c: Case) => sheetDb.picks.delete([set, caseId(c)]);
