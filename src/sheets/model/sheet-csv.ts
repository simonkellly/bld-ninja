import type { Letters } from '@/lib/cube/letter-scheme';
import { isSticker, type Sticker } from '@/lib/cube/stickers';
import { parseCsv } from '@/lib/csv';
import { caseId, isCaseOf, type Case, type CaseId } from './cases';
import { targetsByLetter, type AlgSet } from './sets';

/**
 * Sheets are grids with first targets across the top and second targets down
 * the side, each labelled like "A - (UBL)". The sticker in brackets is what
 * identifies a row or column, so any letter scheme reads back the same.
 */

const CORNER_LABEL = 'Last / First';

/** The algs a sheet writes out explicitly, by case. */
export type SheetAlgs = ReadonlyMap<CaseId, string>;

function stickerInLabel(label: string): Sticker {
  const sticker = /\(([A-Z]{2,3})\)/.exec(label)?.[1];
  if (!sticker || !isSticker(sticker)) throw new Error(`No sticker in sheet label "${label}"`);
  return sticker;
}

export function parseSheetCsv(set: AlgSet, text: string): SheetAlgs {
  const [header, ...rows] = parseCsv(text);
  const firsts = header.slice(1).map(stickerInLabel);
  const algs = new Map<CaseId, string>();
  for (const [label, ...cells] of rows) {
    const second = stickerInLabel(label);
    cells.forEach((cell, i) => {
      const alg = cell.trim();
      if (!alg) return;
      const c: Case = { first: firsts[i], second };
      if (!isCaseOf(set, c)) throw new Error(`${firsts[i]} then ${second} is not a ${set} case`);
      algs.set(caseId(c), alg);
    });
  }
  return algs;
}

/** The sheet as a grid of strings, header row and column included. */
export function sheetGrid(set: AlgSet, letters: Letters, algFor: (c: Case) => string | undefined): string[][] {
  const order = targetsByLetter(set, letters);
  const label = (sticker: Sticker) => `${letters[sticker]} - (${sticker})`;
  return [
    [CORNER_LABEL, ...order.map(label)],
    ...order.map(second => [label(second), ...order.map(first => (isCaseOf(set, { first, second }) && algFor({ first, second })) || '')]),
  ];
}
