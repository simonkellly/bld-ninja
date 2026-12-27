import { z } from 'zod';
import { ALG_TYPES } from '../cube/solution-parser';
import {
  ALG_ISSUES, DNF_REASONS, FACE_TURNS, SOLVE_STATES, TIMER_MODES,
  timerDb, type Session, type Solve,
} from './timer-db';

const id = z.number().int().positive().safe();
const number = z.number().finite();
const date = number.int().min(0).max(8.64e15);
const sessionSchema = z.object({
  id, name: z.string().min(1), type: z.enum(TIMER_MODES), lastUsed: date,
});
const solveSchema = z.object({
  id, sessionId: id, timestamp: date, mode: z.enum(TIMER_MODES),
  scramble: z.string(), solveTime: number.nonnegative(), execTime: number.optional(),
  finishTimestamp: number, solveState: z.enum(SOLVE_STATES),
  moves: z.array(z.object({ move: z.enum(FACE_TURNS), timestamp: number })),
  analysis: z.object({
    algs: z.array(z.object({
      alg: z.string(), issue: z.enum(ALG_ISSUES), type: z.enum(ALG_TYPES),
      startIdx: number.int(), duration: number,
    })),
    dnfReason: z.enum(DNF_REASONS).optional(),
    dnfDetails: z.array(z.string()).optional(),
  }).optional(),
});

const format = 'bld-ninja.timer';
const version = 1;
export interface SolveBackup {
  format: typeof format;
  version: typeof version;
  createdAt: number;
  sessions: Session[];
  solves: Solve[];
}

export function snapshot(): Promise<SolveBackup> {
  return timerDb.transaction('r', timerDb.sessions, timerDb.solves, async () => ({
    format, version, createdAt: Date.now(),
    sessions: await timerDb.sessions.toArray(),
    solves: await timerDb.solves.toArray(),
  }));
}

// Check one row at a time so export does not build a second copy of the move history.
export function backupJson(data: SolveBackup) {
  const sessions = new Map<number, Session>();
  for (const session of data.sessions) {
    const row = sessionSchema.parse(session);
    sessions.set(row.id, row);
  }
  for (const solve of data.solves) {
    const row = solveSchema.safeParse(solve);
    if (!row.success || sessions.get(solve.sessionId)?.type !== solve.mode) {
      throw new Error(`Solve #${solve.id} cannot be restored. Keep this install until the data is recovered.`);
    }
  }
  return JSON.stringify(data);
}

export function parseBackup(text: string): SolveBackup {
  const invalid = new Error('Choose a valid BLD Ninja JSON backup. CSV files are for spreadsheets only.');
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw invalid;
  }
  if (data?.format !== format) throw invalid;
  if (data.version !== version) throw new Error('Unsupported backup version. Check for an app update.');
  if (!date.safeParse(data.createdAt).success || !Array.isArray(data.sessions) || !Array.isArray(data.solves)) throw invalid;
  const sessions = new Map<number, Session>();
  for (const [i, row] of data.sessions.entries()) {
    const result = sessionSchema.safeParse(row);
    if (!result.success || sessions.has(result.data.id)) throw new Error(`Invalid session at row ${i + 1}.`);
    sessions.set(result.data.id, result.data);
  }
  const ids = new Set<number>();
  const solves: Solve[] = [];
  for (const [i, row] of data.solves.entries()) {
    const result = solveSchema.safeParse(row);
    if (!result.success || ids.has(result.data.id) || sessions.get(result.data.sessionId)?.type !== result.data.mode) {
      throw new Error(`Invalid solve or missing session at row ${i + 1}.`);
    }
    ids.add(result.data.id);
    solves.push(result.data);
  }
  return { format, version, createdAt: data.createdAt, sessions: [...sessions.values()], solves };
}

const sessionKey = (s: Session) => JSON.stringify([s.type, s.name]);
// Session IDs change across installs and when archiving. Analysis can be recomputed.
const solveKey = (s: Solve) => JSON.stringify([s.timestamp, s.mode, s.scramble, s.solveTime]);

export function mergeBackup(backup: SolveBackup) {
  return timerDb.transaction('rw', timerDb.sessions, timerDb.solves, async () => {
    const available = new Map<string, number[]>();
    for (const session of await timerDb.sessions.toArray()) {
      const key = sessionKey(session);
      const ids = available.get(key) ?? [];
      ids.push(session.id!);
      available.set(key, ids);
    }
    const remap = new Map<number, number>();
    let created = 0;
    for (const { id, ...session } of backup.sessions) {
      // Match one-to-one, even if the source has multiple sessions with the same name.
      let localId = available.get(sessionKey(session))?.shift();
      if (localId === undefined) {
        localId = (await timerDb.sessions.add(session))!;
        created++;
      }
      remap.set(id!, localId);
    }

    const known = new Set<string>();
    await timerDb.solves.each(solve => { known.add(solveKey(solve)); });
    const incoming: Solve[] = [];
    for (const solve of backup.solves) {
      const key = solveKey(solve);
      if (known.has(key)) continue;
      known.add(key);
      const sessionId = remap.get(solve.sessionId);
      if (sessionId === undefined) throw new Error('Missing session in backup.');
      const { id: _sourceId, ...row } = solve;
      incoming.push({ ...row, sessionId });
    }
    await timerDb.solves.bulkAdd(incoming);
    return { created, added: incoming.length, skipped: backup.solves.length - incoming.length };
  });
}

function csvCell(value: string | number | undefined) {
  if (typeof value === 'number') return String(value);
  let text = value ?? '';
  if (/^\s*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function solvesCsv(backup: SolveBackup) {
  const names = new Map(backup.sessions.map(s => [s.id, s.name]));
  const rows = ['Date (UTC),Session,Mode,Result,Time (ms),Execution (ms),Scramble,Moves,DNF reason'];
  for (const s of backup.solves) {
    rows.push([
      new Date(s.timestamp).toISOString(), names.get(s.sessionId), s.mode, s.solveState,
      s.solveTime, s.execTime, s.scramble, s.moves.map(m => m.move).join(' '), s.analysis?.dnfReason,
    ].map(csvCell).join(','));
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}
