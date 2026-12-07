import { median } from '@/algs/logic/alg-stats';
import type { PoolAlg } from './types';
import { clamp } from './pacing';

export type Outcome = 'perfect' | 'ok' | 'slow' | 'wrong';

/**
 * Chooses the next pair. Pairs the player is slow at (from their trainer
 * history) or has never done come up more often. During a run perfect pairs
 * fade, slow or wrong ones are boosted, and a wrong pair is recycled a few
 * blocks later so it gets drilled straight away.
 */
export class CasePicker {
  private readonly weights = new Map<string, number>();
  private readonly recent: string[] = [];
  private readonly recycle: { caseKey: string; due: number }[] = [];
  private readonly pool: PoolAlg[];
  private readonly rand: () => number;

  constructor(pool: PoolAlg[], history: Map<string, number> = new Map(), rand: () => number = Math.random) {
    this.pool = pool;
    this.rand = rand;
    const known = pool.map(p => history.get(p.caseKey)).filter((ms): ms is number => ms !== undefined);
    const typical = known.length > 0 ? median([...known].sort((a, b) => a - b)) : 0;
    for (const { caseKey } of pool) {
      const ms = history.get(caseKey);
      this.weights.set(caseKey, ms === undefined || typical === 0 ? 1.6 : clamp((ms / typical) ** 1.5, 0.6, 3));
    }
  }

  weight(caseKey: string) {
    return this.weights.get(caseKey) ?? 1;
  }

  next(): PoolAlg {
    const blocked = new Set(this.recent.slice(-Math.min(3, this.pool.length - 1)));
    for (const item of this.recycle) item.due--;
    const dueIndex = this.recycle.findIndex(item => item.due <= 0 && !blocked.has(item.caseKey));
    let pick: PoolAlg | undefined;
    if (dueIndex >= 0) {
      const [item] = this.recycle.splice(dueIndex, 1);
      pick = this.pool.find(p => p.caseKey === item.caseKey);
    }
    if (!pick) {
      const options = this.pool.filter(p => !blocked.has(p.caseKey));
      const total = options.reduce((sum, p) => sum + this.weight(p.caseKey), 0);
      let roll = this.rand() * total;
      pick = options.find(p => (roll -= this.weight(p.caseKey)) <= 0) ?? options[options.length - 1];
    }
    this.recent.push(pick.caseKey);
    if (this.recent.length > 8) this.recent.shift();
    return pick;
  }

  report(caseKey: string, outcome: Outcome) {
    const w = this.weight(caseKey);
    if (outcome === 'perfect') this.weights.set(caseKey, Math.max(0.35, w * 0.7));
    else if (outcome === 'slow') this.weights.set(caseKey, Math.min(4, w * 1.3));
    else if (outcome === 'wrong') {
      this.weights.set(caseKey, Math.min(4, w * 1.6));
      if (!this.recycle.some(item => item.caseKey === caseKey)) this.recycle.push({ caseKey, due: 3 });
    }
  }
}

/** Tap mode: the pair's alg plus look-alike algs from pairs sharing a letter, shuffled. */
export function algChoices(pool: PoolAlg[], correct: PoolAlg, count = 3, rand: () => number = Math.random): PoolAlg[] {
  const others = pool.filter(p => p.caseKey !== correct.caseKey && p.alg !== correct.alg);
  const similar = others.filter(p => p.caseKey[0] === correct.caseKey[0] || p.caseKey[1] === correct.caseKey[1]);
  const picked: PoolAlg[] = [];
  const take = (list: PoolAlg[]) => {
    const candidates = list.filter(p => !picked.includes(p));
    while (picked.length < count - 1 && candidates.length > 0) picked.push(candidates.splice(Math.floor(rand() * candidates.length), 1)[0]);
  };
  take(similar);
  take(others);
  const options = [correct, ...picked];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}
