import { STORAGE_LETTERS, stickerForLetter, type Letters } from '@/lib/cube/letter-scheme';
import { samePiece, type Sticker } from '@/lib/cube/stickers';
import { SET_INFO, targetsOf, type AlgSet } from './sets';

/** A letter pair: the buffer's piece goes to `first`, whose piece goes to `second`. */
export type Case = { readonly first: Sticker; readonly second: Sticker };
export type CaseId = `${Sticker}-${Sticker}`;

export const caseId = ({ first, second }: Case): CaseId => `${first}-${second}`;
export const inverseOf = ({ first, second }: Case): Case => ({ first: second, second: first });
export const sameCase = (a: Case, b: Case) => a.first === b.first && a.second === b.second;

export function isCaseOf(set: AlgSet, { first, second }: Case) {
  const targets = targetsOf(set);
  return targets.includes(first) && targets.includes(second) && !samePiece(first, second);
}

/** Every case of a set, grouped by first target. */
export const casesOf = (set: AlgSet): Case[] =>
  targetsOf(set).flatMap(first => targetsOf(set).map(second => ({ first, second }))).filter(c => isCaseOf(set, c));

export const caseLabel = (letters: Letters, { first, second }: Case) => letters[first] + letters[second];

/** The case a letter pair names in a scheme, e.g. "AB", if it is one of the set's cases. */
export function caseFromLabel(set: AlgSet, letters: Letters, label: string): Case | undefined {
  const chars = [...label];
  if (chars.length !== 2) return undefined;
  const [first, second] = chars.map(char => stickerForLetter(letters, SET_INFO[set].piece, char));
  const c = first && second ? { first, second } : undefined;
  return c && isCaseOf(set, c) ? c : undefined;
}

/** The key trainer attempts store a case under, its letters in the storage scheme. */
export const storedKey = (c: Case) => caseLabel(STORAGE_LETTERS, c);

export const caseFromKey = (set: AlgSet, key: string) => caseFromLabel(set, STORAGE_LETTERS, key);

/** A stored key in the solver's own letters, e.g. "AB" in UFRBLD as Speffz. */
export function keyLabel(set: AlgSet, letters: Letters, key: string) {
  const c = caseFromKey(set, key);
  return c ? caseLabel(letters, c) : key;
}
