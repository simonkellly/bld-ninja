import cornersCsv from '../data/ufr-corners.csv?raw';
import edgesCsv from '../data/uf-edges.csv?raw';
import { parseSheetCsv, type SheetAlgs } from './sheet-csv';
import type { AlgSet } from './sets';

/** The pre-made sheets every solver starts from, kept as their original Google Sheets exports. */
const DEFAULT_CSV: Record<AlgSet, string> = {
  'UFR Corners': cornersCsv,
  'UF Edges': edgesCsv,
};

const parsed = new Map<AlgSet, SheetAlgs>();

export function defaultSheet(set: AlgSet): SheetAlgs {
  let sheet = parsed.get(set);
  if (!sheet) {
    sheet = parseSheetCsv(set, DEFAULT_CSV[set]);
    parsed.set(set, sheet);
  }
  return sheet;
}
