import { storedKey, type Case } from '@/sheets/model/cases';
import type { AlgSet } from '@/sheets/model/sets';
import { resolveSheet, type SheetModel } from '@/sheets/model/sheet';
import { loadSheet } from '@/sheets/use-sheet';

export type TrainerCase = { key: string; case: Case; alg: string | null };

const casesBySheet = new WeakMap<SheetModel, TrainerCase[]>();

export async function getTrainerCases(set: AlgSet): Promise<TrainerCase[]> {
  const sheet = await loadSheet(set);
  let cases = casesBySheet.get(sheet);
  if (!cases) {
    cases = [...resolveSheet(sheet).values()].map(entry => ({ key: storedKey(entry.case), case: entry.case, alg: entry.cell?.alg ?? null }));
    casesBySheet.set(sheet, cases);
  }
  return cases;
}
