import { storedKey, type Case } from '@/sheets/model/cases';
import type { AlgSet } from '@/sheets/model/sets';
import { resolveSheet } from '@/sheets/model/sheet';
import { loadSheet } from '@/sheets/use-sheet';

/** A case to train: its stored key (storage letters), its stickers and the sheet's alg, if there is one. */
export type TrainerCase = { key: string; case: Case; alg: string | null };

/** Every case of a set with the solver's sheet alg (filled out by the default sheet). */
export async function getTrainerCases(set: AlgSet): Promise<TrainerCase[]> {
  return [...resolveSheet(await loadSheet(set)).values()].map(entry => ({
    key: storedKey(entry.case),
    case: entry.case,
    alg: entry.cell?.alg ?? null,
  }));
}
