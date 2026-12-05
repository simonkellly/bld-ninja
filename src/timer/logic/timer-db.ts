import Dexie, { type EntityTable } from "dexie";
import type { AlgType } from "../cube/solution-parser";

const SOLVE_STATES = ['SOLVED', 'DNF', 'PLUS_TWO'] as const;
type SolveState = (typeof SOLVE_STATES)[number];

export const TIMER_MODES = ['3BLD', 'Edges', 'Corners'] as const;
export type TimerMode = (typeof TIMER_MODES)[number];

export interface Session {
  id?: number;
  name: string;
  lastUsed: number
  type: TimerMode;
}

const FACE_TURNS = ["U", "U'", "R", "R'", "F", "F'", "L", "L'", "B", "B'", "D", "D'"] as const;
type FaceTurn = (typeof FACE_TURNS)[number];

export const isFaceTurn = (move: string): move is FaceTurn => FACE_TURNS.some(turn => turn === move);

export interface Move {
  move: FaceTurn;
  timestamp: number;
}

export type AlgIssue =
  | 'NONE'
  | 'One Move'
  | 'Inverse'
  | 'Alg Order'
  | 'Wrong Target'
  | 'Wrong Sticker'
  | 'Wrong Alg'
  | 'Extra Alg'
  | 'Bad Execution';

export type DnfReason =
  | 'Unknown'
  | 'Flips/Twists'
  | 'One Move'
  | 'Inverse'
  | 'Alg Order'
  | 'Wrong Target'
  | 'Wrong Sticker'
  | 'Wrong Alg'
  | 'Missed Alg'
  | 'Extra Alg'
  | 'Bad Execution'
  | 'Parity'
  | 'Multiple Mistakes';

export type Comm = {
  alg: string;
  issue: AlgIssue;
  type: AlgType;
  startIdx: number;
  duration: number;
}

export type AnalysisResult = {
  algs: Comm[];
  dnfReason?: DnfReason;
  /** Human readable explanation of the DNF, e.g. "Alg 4 did (UF DR UL) but (UF DL UL) was needed". */
  dnfDetails?: string[];
}

export interface Solve {
  id?: number;
  sessionId: number;
  timestamp: number;
  mode: TimerMode;
  scramble: string;
  solveTime: number;
  execTime?: number;
  finishTimestamp: number;
  moves: Move[];
  solveState: SolveState;
  analysis?: AnalysisResult;
}

class TimerDb extends Dexie {
  declare sessions: EntityTable<Session, 'id'>;
  declare solves: EntityTable<Solve, 'id'>;

  constructor() {
    super('timer');
    this.version(1).stores({
      sessions: '++id, name, lastUsed, type',
      solves: '++id, sessionId, timestamp, mode, scramble, solveTime, execTime, finishTimestamp, moves, solveState, analysis'
    });
  }
}

export const timerDb = new TimerDb();
