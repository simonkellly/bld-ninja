import Dexie, { type EntityTable } from 'dexie';

interface AlgAttempt {
  id?: number;
  set: string;
  case: string;
  firstCase: boolean;
  retries: number;
  timestamp: number;
  time: number;
  /** Set when the attempt came from a Stack run: when that run started. */
  run?: number;
  /** The alg as executed, notated like solve reconstructions. Missing on attempts from before it was recorded. */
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
  }
}

const algDb = new AlgDb();

export type { AlgAttempt, InversePerformed };
export { algDb };