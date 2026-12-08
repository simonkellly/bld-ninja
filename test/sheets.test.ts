import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { cube3x3x3 } from 'cubing/puzzles';
import { formatCsv } from '@/lib/csv';
import { PRESET_LETTERS, schemeProblems, STORAGE_LETTERS, stickerForLetter } from '@/lib/cube/letter-scheme';
import { caseFromLabel, caseId, caseLabel, casesOf, type Case } from '@/sheets/model/cases';
import { defaultSheet } from '@/sheets/model/default-sheets';
import { caseIdentifier } from '@/sheets/model/identify';
import { ALG_SETS, type AlgSet } from '@/sheets/model/sets';
import { parseSheetCsv, sheetGrid } from '@/sheets/model/sheet-csv';
import { buildSheet, resolveEntry, resolveSheet, shownCell, statusCounts, type SheetModel } from '@/sheets/model/sheet';
import { faceTurns } from '@/lib/cube/face-turns';
import { notateExecution } from '@/timer/cube/solution-parser';
import type { Solve } from '@/timer/logic/timer-db';
import { Alg } from 'cubing/alg';

const identify = caseIdentifier(await cube3x3x3.kpuzzle());
const CSV: Record<AlgSet, string> = {
  'UFR Corners': readFileSync('src/sheets/data/ufr-corners.csv', 'utf8'),
  'UF Edges': readFileSync('src/sheets/data/uf-edges.csv', 'utf8'),
};
const parseId = (id: string): Case => {
  const [first, second] = id.split('-');
  return { first, second } as Case;
};

describe('default sheets', () => {
  test('hold every corner case and every edge case but LB-RD', () => {
    expect(defaultSheet('UFR Corners').size).toBe(189);
    expect(defaultSheet('UF Edges').size).toBe(219);
  });

  for (const set of ALG_SETS) {
    test(`${set}: every alg solves the case it is filed under`, () => {
      for (const [id, alg] of defaultSheet(set)) expect({ id, found: identify(alg) }).toEqual({ id, found: { set, case: parseId(id) } });
    });

    test(`${set}: exports back to the original sheet byte for byte`, () => {
      const sheet = defaultSheet(set);
      expect(formatCsv(sheetGrid(set, PRESET_LETTERS.UFRBLD, c => sheet.get(caseId(c))))).toBe(CSV[set]);
    });
  }

  test('a sheet in another scheme reads back to the same algs', () => {
    const sheet = defaultSheet('UF Edges');
    const speffz = formatCsv(sheetGrid('UF Edges', PRESET_LETTERS.Speffz, c => sheet.get(caseId(c))));
    expect(speffz.split('\n')[0]).toStartWith('"Last / First","A - (UB)","B - (UR)","D - (UL)","E - (LU)"');
    expect(parseSheetCsv('UF Edges', speffz)).toEqual(sheet);
  });
});

describe('letter schemes', () => {
  test('presets are complete and unambiguous', () => {
    expect(schemeProblems(PRESET_LETTERS.UFRBLD)).toEqual([]);
    expect(schemeProblems(PRESET_LETTERS.Speffz)).toEqual([]);
    expect(stickerForLetter(PRESET_LETTERS.Speffz, 'corner', 'E')).toBe('LUB');
    expect(stickerForLetter(PRESET_LETTERS.UFRBLD, 'corner', 'E')).toBe('FUL');
  });

  test('duplicate and blank letters are reported per piece type', () => {
    const letters = { ...PRESET_LETTERS.UFRBLD, UBR: 'A', UR: '' };
    expect(schemeProblems(letters)).toEqual([
      { type: 'corner', letter: 'A', stickers: ['UBL', 'UBR'] },
      { type: 'edge', letter: '', stickers: ['UR'] },
    ]);
  });

  test('letter pairs name cases in any scheme', () => {
    const c = caseFromLabel('UFR Corners', STORAGE_LETTERS, 'AE')!;
    expect(c).toEqual({ first: 'UBL', second: 'FUL' });
    expect(caseLabel(PRESET_LETTERS.Speffz, c)).toBe('AI');
    expect(caseFromLabel('UFR Corners', STORAGE_LETTERS, 'AQ')).toBeUndefined(); // UBL and LUB are one piece
    expect(caseFromLabel('UFR Corners', STORAGE_LETTERS, 'CA')).toBeUndefined(); // C is on the buffer
  });
});

describe('building a sheet from solves', () => {
  const AB = "[R' D' R U: [U, R' D R]]";
  // The same case with a different (if silly) execution: six sexy moves first.
  const AB_OTHER = "(R U R' U')6 [R' D' R U: [U, R' D R]]";
  const solve = (algs: string[], timestamp = 1): Solve => ({
    sessionId: 1, timestamp, mode: 'Corners', scramble: '', solveTime: 0, finishTimestamp: 0, moves: [], solveState: 'SOLVED',
    analysis: { algs: algs.map(alg => ({ alg, issue: 'NONE', type: 'Corner', startIdx: 0, duration: 1000 })) },
  });
  const build = (solves: Solve[], picks: { caseId: `${string}-${string}`; alg: string }[] = []): SheetModel =>
    buildSheet('UFR Corners', { solves, attempts: [], picks: picks.map(p => ({ ...p, set: 'UFR Corners', updatedAt: 0 })) as never }, identify);
  const AB_CASE: Case = { first: 'UBL', second: 'UBR' };

  test('the solver\'s most used variant beats the default sheet', () => {
    expect(identify(AB_OTHER)?.case).toEqual(AB_CASE);
    const sheet = build([solve([AB_OTHER]), solve([AB_OTHER], 2), solve([AB], 3)]);
    expect(sheet.usage.get('UBL-UBR')?.map(v => [v.alg, v.count, v.isDefault])).toEqual([[AB_OTHER, 2, false], [AB, 1, true]]);
    expect(resolveEntry(sheet, AB_CASE)).toEqual({ case: AB_CASE, cell: { alg: AB_OTHER, source: 'used', inverted: false }, defaultAlg: AB, status: 'changed' });
  });

  test('a pinned alg wins, and the opposite pair inverts the solver\'s alg before falling back to the default', () => {
    const sheet = build([solve([AB_OTHER])], [{ caseId: 'UBL-UBR', alg: AB }]);
    expect(resolveEntry(sheet, AB_CASE).cell?.source).toBe('pinned');
    expect(resolveEntry(sheet, { first: 'UBR', second: 'UBL' }).cell).toEqual({ alg: "[R' D' R U: [R' D R, U]]", source: 'pinned', inverted: true });
  });

  test('cases are the same as the default, changed, or not done, and hidden defaults leave blanks', () => {
    const resolved = resolveSheet(build([solve([AB]), solve([AB_OTHER, AB_OTHER], 2)]));
    // AB is done the default way once and another way twice; its opposite, BA, follows by inversion.
    expect(resolved.get('UBL-UBR')?.status).toBe('changed');
    expect(resolved.get('UBR-UBL')?.status).toBe('changed');
    expect(statusCounts(resolved)).toEqual({ same: 0, changed: 2, unseen: casesOf('UFR Corners').length - 2 });
    const untouched = resolved.get('UBL-UFL')!;
    expect(shownCell(untouched, true)?.source).toBe('default');
    expect(shownCell(untouched, false)).toBeNull();
  });

  test('the default alg done in a different notation is still the same', () => {
    // The edge sheet is written in slices; a smart cube records the same execution as face turns.
    const edge = defaultSheet('UF Edges').get('UB-UR')!;
    const sheet = buildSheet('UF Edges', { solves: [{ ...solve([faceTurns(edge)]), analysis: { algs: [{ alg: faceTurns(edge), issue: 'NONE', type: 'Edge', startIdx: 0, duration: 900 }] } }], attempts: [], picks: [] }, identify);
    expect(resolveEntry(sheet, { first: 'UB', second: 'UR' }).status).toBe('same');
    expect(sheet.usage.get('UB-UR')?.[0].isDefault).toBe(true);
  });

  test('twists, parity and misexecuted algs are not cases', () => {
    expect(identify("R U R' U' R U R' U' D R U R' U' R U R' U' D'")).toBeNull();
    const misexecuted = solve([AB]);
    misexecuted.analysis!.algs[0].issue = 'Bad Execution';
    expect(build([misexecuted]).usage.size).toBe(0);
  });
});

test('a trainer execution is notated like solves, so it lands on its case in the sheet', async () => {
  const sheetAlg = defaultSheet('UFR Corners').get('UBL-UBR')!;
  const moves = new Alg(sheetAlg).expand().toString().split(' ');
  const notated = await notateExecution(moves);
  expect(identify(notated!)).toEqual({ set: 'UFR Corners', case: { first: 'UBL', second: 'UBR' } });
});

describe('face turns', () => {
  test('slices, wide moves and rotations become the face turns a smart cube records', () => {
    expect(faceTurns('M')).toBe("R L'");
    expect(faceTurns("r U r'")).toBe("L F L'");
    expect(faceTurns("x U x'")).toBe('F');
    expect(faceTurns("R L' R")).toBe("R2 L'");
    expect(faceTurns("U R R' U")).toBe('U2');
  });

  test('a default alg done on a smart cube and notated by solve analysis reads back as the same alg', async () => {
    const algs = ALG_SETS.flatMap(set => [...defaultSheet(set).values()]);
    let same = 0;
    for (const alg of algs) {
      const notated = await notateExecution(faceTurns(alg).split(' '));
      if (notated && faceTurns(notated) === faceTurns(alg)) same++;
    }
    // One corner alg is notated as an equivalent commutator with different moves.
    expect(same).toBeGreaterThanOrEqual(algs.length - 1);
  });
});
