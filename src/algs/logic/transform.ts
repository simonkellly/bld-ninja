import type { KTransformation } from 'cubing/kpuzzle';

/**
 * True when two transformations move every corner and edge identically.
 * Centres are ignored, so slice moves and rotations that leave the pieces in
 * the same place still count as the same algorithm.
 */
export function sameCornersAndEdges(a: KTransformation, b: KTransformation) {
  for (const orbit of ['CORNERS', 'EDGES'] as const) {
    const x = a.transformationData[orbit];
    const y = b.transformationData[orbit];
    for (let i = 0; i < x.permutation.length; i++) {
      if (x.permutation[i] !== y.permutation[i] || x.orientationDelta[i] !== y.orientationDelta[i]) return false;
    }
  }
  return true;
}
