import type { KPuzzle, KTransformation } from 'cubing/kpuzzle';
import { image, kSticker, movedPieces, normalise, stickerName, type Orbit } from '@/lib/cube/transformation';
import { isCaseOf, type Case } from './cases';
import { ALG_SETS, SET_INFO, type AlgSet } from './sets';

export type IdentifiedCase = { set: AlgSet; case: Case };

const ORBIT_OF = { corner: 'CORNERS', edge: 'EDGES' } as const satisfies Record<string, Orbit>;

/**
 * The letter pair an alg solves: a 3-cycle through a set's buffer that leaves
 * everything else alone. Anything else (twists, parity, 2E2C) is no case.
 */
export function identifyTransformation(t: KTransformation): IdentifiedCase | null {
  const pure = normalise(t);
  for (const set of ALG_SETS) {
    const { piece, buffer } = SET_INFO[set];
    const orbit = ORBIT_OF[piece];
    const otherOrbit = orbit === 'CORNERS' ? 'EDGES' : 'CORNERS';
    if (movedPieces(pure, orbit).length !== 3 || movedPieces(pure, otherOrbit).length !== 0) continue;

    const start = kSticker(buffer);
    const first = image(pure, start);
    const second = image(pure, first);
    const back = image(pure, second);
    const c: Case = { first: stickerName(first), second: stickerName(second) };
    if (back.pos === start.pos && back.face === start.face && isCaseOf(set, c)) return { set, case: c };
  }
  return null;
}

/** Identifies algs by their notation, caching each one since solves reuse the same algs constantly. */
export function caseIdentifier(puzzle: KPuzzle) {
  const cache = new Map<string, IdentifiedCase | null>();
  return (alg: string): IdentifiedCase | null => {
    if (!cache.has(alg)) {
      let identified: IdentifiedCase | null = null;
      try {
        identified = identifyTransformation(puzzle.algToTransformation(alg));
      } catch {
        // Unparseable notation solves no case.
      }
      cache.set(alg, identified);
    }
    return cache.get(alg)!;
  };
}

export type CaseIdentifier = ReturnType<typeof caseIdentifier>;
