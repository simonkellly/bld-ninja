import { storedKey, type Case } from '@/sheets/model/cases';
import type { AlgSet } from '@/sheets/model/sets';
import { resolveSheet } from '@/sheets/model/sheet';
import { loadSheet } from '@/sheets/use-sheet';

export type TrainerCase = { key: string; case: Case; alg: string | null };

export async function getTrainerCases(set: AlgSet): Promise<TrainerCase[]> {
  return [...resolveSheet(await loadSheet(set)).values()].map(entry => ({
    key: storedKey(entry.case),
    case: entry.case,
    alg: entry.cell?.alg ?? null,
  }));
}
