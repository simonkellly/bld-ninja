import type { KPuzzle, KTransformation } from 'cubing/kpuzzle';
import { sameCornersAndEdges } from '@/lib/cube/transformation';

export type MoveLike = { move: string };

export type AlgMatch<T, E extends MoveLike> = {
  id: T;
  moves: E[];
};

const MAX_BUFFER = 48;

export class AlgMatcher<T, E extends MoveLike = MoveLike> {
  private buffer: { event: E; transform: KTransformation }[] = [];
  private candidates: { id: T; transform: KTransformation }[] = [];
  private readonly cache = new Map<string, KTransformation>();
  private readonly puzzle: KPuzzle;

  constructor(puzzle: KPuzzle) {
    this.puzzle = puzzle;
  }

  setCandidates(candidates: { id: T; alg: string; invert?: boolean }[]) {
    this.candidates = candidates.map(({ id, alg, invert }) => {
      const transform = this.transform(alg);
      return { id, transform: invert ? transform.invert() : transform };
    });
  }

  reset() {
    this.buffer = [];
  }

  push(event: E): AlgMatch<T, E> | null {
    this.buffer.push({ event, transform: this.puzzle.moveToTransformation(event.move) });
    if (this.buffer.length > MAX_BUFFER) this.buffer.shift();
    if (this.candidates.length === 0) return null;

    // Shortest suffix first: the alg just finished, not one buried in earlier moves.
    let suffix = this.puzzle.identityTransformation();
    for (let start = this.buffer.length - 1; start >= 0; start--) {
      suffix = this.buffer[start].transform.applyTransformation(suffix);
      const hit = this.candidates.find(candidate => sameCornersAndEdges(candidate.transform, suffix));
      if (!hit) continue;
      const moves = this.buffer.slice(start).map(entry => entry.event);
      this.buffer = [];
      return { id: hit.id, moves };
    }
    return null;
  }

  private transform(alg: string) {
    let transform = this.cache.get(alg);
    if (!transform) {
      transform = this.puzzle.algToTransformation(alg);
      this.cache.set(alg, transform);
    }
    return transform;
  }
}
