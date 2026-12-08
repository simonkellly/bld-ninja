import { expect, test } from "bun:test";
import type { AlgAttempt } from "../src/algs/logic/alg-db";
import { groupSessions, SESSION_GAP } from "../src/algs/logic/attempt-sessions";

let id = 0;
const attempt = (timestamp: number, time = 1000, run?: number): AlgAttempt => ({ id: ++id, set: "UFR Corners", case: "AB", firstCase: false, retries: 0, timestamp, time, run });

test("trainer attempts split into sessions at long breaks, newest first", () => {
  const sessions = groupSessions([attempt(0, 1000), attempt(60_000, 3000), attempt(60_000 + SESSION_GAP + 1, 500)]);
  expect(sessions.map(s => s.attempts.length)).toEqual([1, 2]);
  expect(sessions[1].meanMs).toBe(2000);
  expect(sessions[1].end).toBe(60_000);
});

test("each Stack run is its own session, even back to back with the trainer", () => {
  const sessions = groupSessions([attempt(0), attempt(1000, 1000, 900), attempt(2000, 1000, 900), attempt(3000, 1000, 2500), attempt(4000)]);
  expect(sessions.map(s => [s.run, s.attempts.length])).toEqual([[undefined, 1], [2500, 1], [900, 2], [undefined, 1]]);
});

test("a Stack run stays one session however long it lasts", () => {
  const sessions = groupSessions([attempt(0, 1000, 1), attempt(SESSION_GAP * 2, 1000, 1)]);
  expect(sessions).toHaveLength(1);
});
