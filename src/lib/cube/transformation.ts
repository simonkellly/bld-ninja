import type { KPuzzle, KTransformation } from 'cubing/kpuzzle';
import { isSticker, stickerOnFace, type Sticker } from './stickers';

/** Sticker-level reading of cubing.js transformations, shared by solve analysis and alg sheets. */

export type Orbit = 'EDGES' | 'CORNERS';
export const ORBITS = ['EDGES', 'CORNERS'] as const;
const SIZE: Record<Orbit, number> = { EDGES: 12, CORNERS: 8 };
const MOD: Record<Orbit, number> = { EDGES: 2, CORNERS: 3 };

/** cubing.js piece names; face `f` of a piece is the `f`-th letter of its name. */
const PIECE_NAMES: Record<Orbit, readonly string[]> = {
  EDGES: ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'],
  CORNERS: ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'],
};

/** A sticker as cubing.js sees it: a piece position and which of its faces. */
export type KSticker = { orbit: Orbit; pos: number; face: number };

export function stickerName({ orbit, pos, face }: KSticker): Sticker {
  const piece = PIECE_NAMES[orbit][pos];
  return stickerOnFace(piece[face], piece)!;
}

const K_STICKERS = new Map<Sticker, KSticker>(
  ORBITS.flatMap(orbit =>
    PIECE_NAMES[orbit].flatMap((piece, pos) =>
      [...piece].map((_, face): [Sticker, KSticker] => {
        const sticker: KSticker = { orbit, pos, face };
        return [stickerName(sticker), sticker];
      })
    )
  )
);

export function kSticker(name: string): KSticker {
  if (!isSticker(name)) throw new Error(`Unknown sticker ${name}`);
  return K_STICKERS.get(name)!;
}

const mod = (value: number, m: number) => ((value % m) + m) % m;

/**
 * Where a transformation sends the sticker at a location. In cubing.js,
 * position `i` receives the piece from `permutation[i]`, twisted by
 * `orientationDelta[i]`, so the sticker on face `f` lands on face `f - delta`.
 */
export function image(t: KTransformation, { orbit, pos, face }: KSticker): KSticker {
  const data = t.transformationData[orbit];
  const target = data.permutation.indexOf(pos);
  return { orbit, pos: target, face: mod(face - data.orientationDelta[target], MOD[orbit]) };
}

export function movedPieces(t: KTransformation, orbit: Orbit) {
  const data = t.transformationData[orbit];
  const moved: number[] = [];
  for (let i = 0; i < SIZE[orbit]; i++) {
    if (data.permutation[i] !== i || data.orientationDelta[i] !== 0) moved.push(i);
  }
  return moved;
}

/**
 * True when two transformations move every corner and edge identically.
 * Centres are ignored, so slice moves and rotations that leave the pieces in
 * the same place still count as the same algorithm.
 */
export function sameCornersAndEdges(a: KTransformation, b: KTransformation) {
  for (const orbit of ORBITS) {
    const x = a.transformationData[orbit];
    const y = b.transformationData[orbit];
    for (let i = 0; i < x.permutation.length; i++) {
      if (x.permutation[i] !== y.permutation[i] || x.orientationDelta[i] !== y.orientationDelta[i]) return false;
    }
  }
  return true;
}

export const isIdentity = (t: KTransformation) => ORBITS.every(orbit => movedPieces(t, orbit).length === 0);

let rotationCache: { puzzle: KPuzzle; rotations: KTransformation[] } | undefined;

function wholeCubeRotations(puzzle: KPuzzle) {
  if (rotationCache?.puzzle === puzzle) return rotationCache.rotations;
  const rotations: KTransformation[] = [];
  const seen = new Set<string>();
  const queue = [puzzle.identityTransformation()];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const centers = current.transformationData['CENTERS'];
    const key = `${centers.permutation}|${centers.orientationDelta}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rotations.push(current);
    queue.push(current.applyMove('x'), current.applyMove('y'));
  }
  rotationCache = { puzzle, rotations };
  return rotations;
}

/** Removes any whole-cube rotation (slice and wide moves move the centres). */
export function normalise(t: KTransformation) {
  const home = (x: KTransformation) => x.transformationData['CENTERS'].permutation.every((c, i) => c === i);
  if (home(t)) return t;
  return wholeCubeRotations(t.kpuzzle).map(r => t.applyTransformation(r)).find(home) ?? t;
}

/** One cycle of a transformation, followed sticker by sticker from its lowest piece. */
export type Cycle = { orbit: Orbit; stickers: KSticker[]; twist: number };

export function cyclesOf(t: KTransformation): Cycle[] {
  const cycles: Cycle[] = [];
  for (const orbit of ORBITS) {
    const seen = new Set<number>();
    for (const pos of movedPieces(t, orbit)) {
      if (seen.has(pos)) continue;
      const stickers: KSticker[] = [];
      let sticker: KSticker = { orbit, pos, face: 0 };
      do {
        stickers.push(sticker);
        seen.add(sticker.pos);
        sticker = image(t, sticker);
      } while (sticker.pos !== pos);
      cycles.push({ orbit, stickers, twist: sticker.face });
    }
  }
  return cycles;
}
