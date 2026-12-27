import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import Dexie from 'dexie';
import { beforeEach, expect, test } from 'bun:test';
import type { SolveBackup } from '@/timer/logic/solve-backup';
import type { Solve } from '@/timer/logic/timer-db';

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const { timerDb } = await import('@/timer/logic/timer-db');
const { backupJson, mergeBackup, parseBackup, snapshot, solvesCsv } = await import('@/timer/logic/solve-backup');

const solve: Solve = {
  id: 1, sessionId: 1, mode: 'Edges', timestamp: 1700000000000, finishTimestamp: 12345,
  scramble: "F R U'", solveTime: 11234, execTime: 4321, solveState: 'DNF',
  moves: [{ move: "F'", timestamp: 123 }, { move: 'L', timestamp: 345 }],
  analysis: {
    algs: [{ alg: 'L', issue: 'Inverse', type: 'Edge', startIdx: 1, duration: 123 }],
    dnfReason: 'Inverse', dnfDetails: ['UF'],
  },
};
const backup: SolveBackup = {
  format: 'bld-ninja.timer', version: 1, createdAt: 1700000000001,
  sessions: [
    { id: 1, name: 'Practice', type: 'Edges', lastUsed: 123 },
    { id: 2, name: 'Edges Archive', type: 'Edges', lastUsed: 124 },
  ],
  solves: [solve],
};

beforeEach(async () => {
  await timerDb.solves.clear();
  await timerDb.sessions.clear();
});

test('export and restore across installations with colliding IDs, including empty archives', async () => {
  await timerDb.sessions.bulkAdd(backup.sessions);
  await timerDb.solves.add(solve);
  const file = backupJson(await snapshot());
  await timerDb.solves.clear();
  await timerDb.sessions.clear();
  await timerDb.sessions.add({ id: 1, name: 'Practice', type: 'Corners', lastUsed: 456 });
  await timerDb.solves.add({ ...solve, mode: 'Corners' });
  const parsed = parseBackup(file);
  expect(await mergeBackup(parsed)).toEqual({ created: 2, added: 1, skipped: 0 });
  const data = await snapshot();
  const imported = data.sessions.find(s => s.type === 'Edges' && s.name === 'Practice')!;
  expect(imported.id).not.toBe(1);
  expect(data.solves[1]).toEqual({ ...solve, id: data.solves[1].id, sessionId: imported.id! });
  expect(data.solves[0].mode).toBe('Corners');
  expect(await mergeBackup(parsed)).toEqual({ created: 0, added: 0, skipped: 1 });
});

test('existing reanalysed or archived solves stay intact and repeated session names stay distinct', async () => {
  await timerDb.sessions.bulkAdd(backup.sessions);
  const local = { ...solve, sessionId: 2, solveState: 'SOLVED' as const };
  await timerDb.solves.add(local);
  const repeated = { ...backup, sessions: [...backup.sessions, { ...backup.sessions[0], id: 3 }] };
  expect(await mergeBackup(repeated)).toEqual({ created: 1, added: 0, skipped: 1 });
  expect(await mergeBackup(repeated)).toEqual({ created: 0, added: 0, skipped: 1 });
  expect(await timerDb.solves.toArray()).toEqual([local]);
});

test('rejects unknown versions, broken references and invalid nested data', () => {
  for (const bad of [
    { ...backup, version: 2 }, { ...backup, sessions: [] },
    { ...backup, solves: [{ ...solve, moves: [{ move: 'X', timestamp: 1 }] }] },
    { ...backup, solves: [{ ...solve, analysis: { algs: [null] } }] },
  ]) expect(() => parseBackup(JSON.stringify(bad))).toThrow();
  expect(() => parseBackup('not json')).toThrow();
  expect(() => backupJson({ ...backup, sessions: [] })).toThrow();
});

test('failed merge rolls back session writes', async () => {
  await expect(Promise.resolve(mergeBackup({ ...backup, solves: [{ ...solve, sessionId: 99 }] }))).rejects.toThrow();
  expect(await timerDb.sessions.count()).toBe(0);
});

test('spreadsheet export quotes names, guards formulas and includes recorded moves', () => {
  const csv = solvesCsv({ ...backup, sessions: [{ ...backup.sessions[0], name: '=1,"A"' }] });
  expect(csv).toContain(`"'=1,""A"""`);
  expect(csv).toContain(`"DNF",11234,4321,"F R U'","F' L","Inverse"`);
});
