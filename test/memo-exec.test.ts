import { expect, test } from "bun:test";
import { analyseSpeed, speedModeCounts } from "../src/analysis/memo-exec";
import type { DnfReason, Solve } from "../src/timer/logic/timer-db";

let timestamp = 0;
const solve = (algs: number, memo: number, exec: number, extra: Partial<Solve> & { dnfReason?: DnfReason } = {}): Solve => ({
  sessionId: 1,
  timestamp: ++timestamp,
  mode: "3BLD",
  scramble: "",
  solveTime: memo + exec,
  execTime: exec,
  finishTimestamp: 0,
  moves: [],
  solveState: extra.dnfReason ? "DNF" : "SOLVED",
  analysis: {
    algs: Array.from({ length: algs }, () => ({ alg: "", issue: "NONE" as const, type: "Edge" as const, startIdx: 0, duration: exec / algs })),
    dnfReason: extra.dnfReason,
  },
  ...extra,
});

test("splits time into memo and exec and groups by alg count", () => {
  const result = analyseSpeed([solve(10, 30_000, 20_000), solve(10, 40_000, 30_000), solve(12, 50_000, 24_000)], "3BLD", "solved");
  expect(result.overall?.count).toBe(3);
  expect(result.overall?.memo).toBe(40_000);
  expect(result.byAlgCount.map(row => [row.algs, row.count, row.memo, row.exec])).toEqual([[10, 2, 35_000, 25_000], [12, 1, 50_000, 24_000]]);
  expect(result.commSpeeds).toEqual([{ type: "Edge", count: 32, median: 2000 }]);
});

test("only DNFs with a known cause join the known scope, and solves without a split never count", () => {
  const solves = [
    solve(10, 30_000, 20_000),
    solve(10, 30_000, 20_000, { dnfReason: "One Move" }),
    solve(10, 30_000, 20_000, { dnfReason: "Unknown" }),
    solve(10, 30_000, 20_000, { execTime: undefined }),
    solve(10, 30_000, 20_000, { mode: "Edges" }),
  ];
  expect(analyseSpeed(solves, "3BLD", "solved").overall?.count).toBe(1);
  expect(analyseSpeed(solves, "3BLD", "known").overall?.count).toBe(2);
  expect([...speedModeCounts(solves, "known")]).toEqual([["3BLD", 2], ["Edges", 1]]);
});

test("per-alg cost is the slope of time against alg count", () => {
  const solves = [8, 9, 10, 11, 12].map(algs => solve(algs, algs * 3000, algs * 2000));
  const cost = analyseSpeed(solves, "3BLD", "solved").perAlgCost!;
  expect(cost.memo).toBeCloseTo(3000);
  expect(cost.exec).toBeCloseTo(2000);
});
