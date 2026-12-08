import { STORAGE_LETTERS, stickerForLetter, type Letters } from '@/lib/cube/letter-scheme';
import { samePiece, type Sticker } from '@/lib/cube/stickers';
import { SET_INFO, targetsOf, type AlgSet } from './sets';

export type Case = { readonly first: Sticker; readonly second: Sticker };
export type CaseId = `${Sticker}-${Sticker}`;

export const caseId = ({ first, second }: Case): CaseId => `${first}-${second}`;
export const inverseOf = ({ first, second }: Case): Case => ({ first: second, second: first });
export const sameCase = (a: Case, b: Case) => a.first === b.first && a.second === b.second;

export function isCaseOf(set: AlgSet, { first, second }: Case) {
  const targets = targetsOf(set);
  return targets.includes(first) && targets.includes(second) && !samePiece(first, second);
}

export const casesOf = (set: AlgSet): Case[] =>
  targetsOf(set).flatMap(first => targetsOf(set).map(second => ({ first, second }))).filter(c => isCaseOf(set, c));

export const caseLabel = (letters: Letters, { first, second }: Case) => letters[first] + letters[second];

export function caseFromLabel(set: AlgSet, letters: Letters, label: string): Case | undefined {
  const chars = [...label];
  if (chars.length !== 2) return undefined;
  const [first, second] = chars.map(char => stickerForLetter(letters, SET_INFO[set].piece, char));
  const c = first && second ? { first, second } : undefined;
  return c && isCaseOf(set, c) ? c : undefined;
}

export const storedKey = (c: Case) => caseLabel(STORAGE_LETTERS, c);

const caseFromKey = (set: AlgSet, key: string) => caseFromLabel(set, STORAGE_LETTERS, key);

export function keyLabel(set: AlgSet, letters: Letters, key: string) {
  const c = caseFromKey(set, key);
  return c ? caseLabel(letters, c) : key;
}
