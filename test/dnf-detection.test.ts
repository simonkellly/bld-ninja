import { describe, expect, test } from 'bun:test';
import { KTransformation } from 'cubing/kpuzzle';
import { cube3x3x3 } from 'cubing/puzzles';
import type { AlgType } from '@/timer/cube/solution-parser';
import { describeTransformation, explainDnf, shapeOf } from '@/timer/cube/dnf-detection';

const puzzle = await cube3x3x3.kpuzzle();
const NAMES = {
  EDGES: ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'],
  CORNERS: ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'],
};

/** A sticker by name, e.g. "RU" (R sticker of UR) or "FUL" (F sticker of ULF). */
function sticker(name: string) {
  const orbit = name.length === 2 ? 'EDGES' : 'CORNERS';
  for (const [pos, home] of NAMES[orbit].entries()) {
    for (let face = 0; face < home.length; face++) {
      if (home.slice(face) + home.slice(0, face) === name) return { orbit, pos, face } as const;
    }
  }
  throw new Error(`Unknown sticker ${name}`);
}

/**
 * A transformation from sticker cycles, e.g. cycle(['UB', 'DL', 'FR']) moves
 * the UB sticker to DL, DL to FR and FR to UB. No buffer is implied.
 */
function cycle(...cycles: string[][]) {
  const data = structuredClone(puzzle.identityTransformation().transformationData);
  for (const names of cycles) {
    const stickers = names.map(sticker);
    stickers.forEach((from, i) => {
      const to = stickers[(i + 1) % stickers.length];
      const m = from.orbit === 'EDGES' ? 2 : 3;
      data[from.orbit].permutation[to.pos] = from.pos;
      data[from.orbit].orientationDelta[to.pos] = (((from.face - to.face) % m) + m) % m;
    });
  }
  return new KTransformation(puzzle, data);
}

const alg = (transformation: KTransformation, type: AlgType = 'Edge') => ({ transformation, type });

/** A scramble that the given algs solve exactly. */
const scrambleFor = (algs: KTransformation[]) =>
  algs.reduce((t, a) => t.applyTransformation(a), puzzle.identityTransformation()).invert();

// Deliberately unconventional: no shared buffer, corners mixed with edges, a 2-flip and a twist.
const A = cycle(['UB', 'DL', 'FR']);
const B = cycle(['BR', 'LF', 'DF']);
const C = cycle(['UFR', 'DBR', 'LUB']);
const D = cycle(['UR', 'DB', 'LB']);
const FLIP = cycle(['UL', 'LU'], ['DR', 'RD']);
const E = cycle(['DRF', 'LDF', 'BUR']);
const SOLUTION = [A, B, C, D, FLIP, E];
const TYPES: AlgType[] = ['Edge', 'Edge', 'Corner', 'Edge', 'Flip', 'Corner'];
const scramble = scrambleFor(SOLUTION);
const run = (algs: KTransformation[], types = TYPES) => explainDnf(scramble, algs.map((t, i) => alg(t, types[i])));

describe('method-agnostic DNF detection', () => {
  test('describes transformations in cycle notation', () => {
    expect(describeTransformation(A)).toBe('(UB DL FR)');
    expect(describeTransformation(FLIP)).toBe('UL flipped DR flipped');
    expect(shapeOf(A)).toBe(shapeOf(D));
    expect(shapeOf(A)).not.toBe(shapeOf(C));
  });

  test('a correct solve needs no explanation', () => {
    expect(run(SOLUTION)).toBeNull();
  });

  test('an alg that was not needed', () => {
    const result = run([A, B, C, C.invert(), D, FLIP, E], ['Edge', 'Edge', 'Corner', 'Corner', 'Edge', 'Flip', 'Corner']);
    expect(result?.reason).toBe('Extra Alg');
  });

  test('an inverted alg', () => {
    expect(run([A, B, C.invert(), D, FLIP, E])?.reason).toBe('Inverse');
  });

  test('one piece wrong', () => {
    const result = run([A, cycle(['BR', 'LF', 'DB']), C, D, FLIP, E]);
    expect(result?.reason).toBe('Wrong Target');
    expect(result?.details[0]).toBe('Alg 2 did (DB BR LF) but (DF BR LF) was needed');
    expect(result?.algIssues).toEqual([[1, 'Wrong Target']]);
  });

  test('right pieces, wrong orientation', () => {
    const result = run([A, B, cycle(['UFR', 'BRD', 'LUB']), D, FLIP, E]);
    expect(result?.reason).toBe('Wrong Sticker');
    expect(result?.details[0]).toContain('same pieces, wrong orientation');
  });

  test('a completely different alg of the same shape', () => {
    expect(run([A, B, C, cycle(['FL', 'BU', 'RD']), FLIP, E])?.reason).toBe('Wrong Alg');
  });

  test('a missing alg', () => {
    const result = run([A, B, C, FLIP, E], ['Edge', 'Edge', 'Corner', 'Flip', 'Corner']);
    expect(result?.reason).toBe('Missed Alg');
    expect(result?.details[0]).toStartWith('An alg was missing');
  });

  test('a botched alg is judged against the shapes used elsewhere in the solve', () => {
    const botched = puzzle.algToTransformation("R U R' U'");
    const result = run([A, B, C, botched, FLIP, E], ['Edge', 'Edge', 'Corner', 'Unknown', 'Flip', 'Corner']);
    expect(result?.reason).toBe('Bad Execution');
    expect(result?.details[0]).toContain(describeTransformation(D));
  });

  test('a missing alg must look like something the solve did elsewhere', () => {
    // No 2-flip was done anywhere, so a missing one is not assumed; the leftover is reported instead.
    const withoutFlip = run([A, B, C, D, E], ['Edge', 'Edge', 'Corner', 'Edge', 'Corner']);
    expect(withoutFlip?.reason).toBe('Unknown');
    expect(withoutFlip?.details[0]).toBe('Left unsolved: UL flipped DR flipped');
    // With another 2-flip in the solve, the same gap reads as a missed alg.
    const otherFlip = cycle(['UB', 'BU'], ['FL', 'LF']);
    const scrambleWithFlips = scrambleFor([...SOLUTION, otherFlip]);
    const types: AlgType[] = ['Edge', 'Edge', 'Corner', 'Edge', 'Corner', 'Flip'];
    const result = explainDnf(scrambleWithFlips, [A, B, C, D, E, otherFlip].map((t, i) => alg(t, types[i])));
    expect(result?.reason).toBe('Missed Alg');
  });

  test('two mistakes', () => {
    const result = run([A, B, C.invert(), cycle(['UR', 'DB', 'BR']), FLIP, E]);
    expect(result?.reason).toBe('Multiple Mistakes');
    expect(result?.details).toHaveLength(2);
  });

  test('parity left over', () => {
    const parity = cycle(['UF', 'UR'], ['UFR', 'URB']);
    const result = explainDnf(scramble.applyTransformation(parity), SOLUTION.map((t, i) => alg(t, TYPES[i])));
    expect(result?.reason).toBe('Parity');
  });

  test('otherwise describes what was left unsolved', () => {
    const result = run([A, cycle(['FL', 'BU', 'RD']), C, cycle(['DF', 'UL', 'BR']), FLIP, E]);
    expect(result?.reason).toBe('Unknown');
    expect(result?.details[0]).toStartWith('Left unsolved: ');
  });
});
