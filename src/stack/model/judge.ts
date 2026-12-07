import type { KPuzzle } from 'cubing/kpuzzle';
import { AlgMatcher, type MoveLike } from '@/algs/logic/alg-matcher';
import type { PoolAlg } from './types';

/** How long moves must pause after another pair's comm before it counts as wrong. */
export const WRONG_GRACE_MS = 900;

const INVERSE = '\u0000inverse';

export type Judgement<E> =
  | { kind: 'correct'; moves: E[] }
  | { kind: 'wrong'; caseKey: string; inverse: boolean };

/**
 * Judges the cube's moves against the pair being asked for.
 *
 * Its comm is correct the moment it completes. Another pair's comm, or the
 * inverse of this one, is only wrong once the moves pause: many comms are
 * conjugates whose inner commutator is another pair's comm, so the outer
 * moves may still be coming.
 */
export class CommJudge<E extends MoveLike> {
  private readonly expected: AlgMatcher<string, E>;
  private readonly others: AlgMatcher<string, E>;
  private target: PoolAlg | null = null;
  private pendingWrong: { caseKey: string; inverse: boolean; deadline: number } | null = null;

  constructor(puzzle: KPuzzle) {
    this.expected = new AlgMatcher(puzzle);
    this.others = new AlgMatcher(puzzle);
  }

  setTarget(target: PoolAlg, pool: PoolAlg[]) {
    this.target = target;
    this.expected.setCandidates([{ id: target.caseKey, alg: target.alg }]);
    this.others.setCandidates([
      // The inverse goes first so it is reported as such, not as the inverse pair's own comm.
      { id: INVERSE, alg: target.alg, invert: true },
      ...pool.filter(p => p.caseKey !== target.caseKey && p.alg !== target.alg).map(p => ({ id: p.caseKey, alg: p.alg })),
    ]);
    this.pendingWrong = null;
  }

  /** Stops judging but keeps buffered moves, so a comm started early still counts once a target is set. */
  pause() {
    this.target = null;
    this.expected.setCandidates([]);
    this.others.setCandidates([]);
    this.pendingWrong = null;
  }

  clear() {
    this.pause();
    this.reset();
  }

  private reset() {
    this.expected.reset();
    this.others.reset();
    this.pendingWrong = null;
  }

  push(event: E, now: number): Judgement<E> | null {
    const hit = this.expected.push(event);
    const miss = this.others.push(event);
    if (hit) {
      this.reset();
      return { kind: 'correct', moves: hit.moves };
    }
    if (miss) {
      const inverse = miss.id === INVERSE;
      const caseKey = inverse ? [...(this.target?.caseKey ?? '')].reverse().join('') : miss.id;
      this.pendingWrong = { caseKey, inverse, deadline: now + WRONG_GRACE_MS };
    } else if (this.pendingWrong) this.pendingWrong.deadline = now + WRONG_GRACE_MS;
    return null;
  }

  tick(now: number): Judgement<E> | null {
    if (!this.pendingWrong || now < this.pendingWrong.deadline) return null;
    const { caseKey, inverse } = this.pendingWrong;
    this.reset();
    return { kind: 'wrong', caseKey, inverse };
  }
}
