import Dexie, { type EntityTable } from 'dexie';
import { trackChanges } from '@/lib/db-cache';

interface AlgAttempt {
  id?: number;
  set: string;
  case: string;
  firstCase: boolean;
  retries: number;
  timestamp: number;
  time: number;
  run?: number;
  alg?: string;
}

interface InversePerformed {
  id?: number;
  set: string;
  case: string;
  timestamp: number;
}

class AlgDb extends Dexie {
  declare algAttempts: EntityTable<AlgAttempt, 'id'>;
  declare inversePerformed: EntityTable<InversePerformed, 'id'>;

  constructor() {
    super('algs');
    this.version(1).stores({
      algAttempts: '++id, set, case, firstCase, retries, timestamp, time',
      inversePerformed: '++id, set, case, timestamp'
    });
    trackChanges(this);
  }
}

const algDb = new AlgDb();

export type { AlgAttempt, InversePerformed };
export { algDb };