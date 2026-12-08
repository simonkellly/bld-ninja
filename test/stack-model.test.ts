import { expect, test } from "bun:test";
import { cube3x3x3 } from "cubing/puzzles";
import { sameCornersAndEdges } from "../src/lib/cube/transformation";
import { AlgMatcher } from "../src/algs/logic/alg-matcher";
import { grow, resolveDrop, SNAP } from "../src/stack/model/geometry";
import { CommJudge, WRONG_GRACE_MS } from "../src/stack/model/judge";
import { baseFuse, fuseAt, offsetAt } from "../src/stack/model/pacing";
import { CasePicker } from "../src/stack/model/picker";
import { StackRun, type StackEvent } from "../src/stack/model/run";

const full = { x: 0, z: 0, w: 1, d: 1 };
type Move = { move: string; cubeTimestamp: number };
const moves = (alg: string, start = 0): Move[] => alg.split(" ").map((move, i) => ({ move, cubeTimestamp: start + i * 100 }));

// A deterministic generator for runs and pickers.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("drops: inside the snap window is perfect; past it the overhang is cut; a full width is a miss", () => {
  expect(resolveDrop(full, "x", 1, SNAP / 2)).toEqual({ kind: "land", placed: full, cut: null, tier: "PERFECT" });
  const drop = resolveDrop(full, "x", 1, 0.3);
  if (drop.kind !== "land") throw new Error("expected a landing");
  expect(drop.placed.w).toBeCloseTo(0.7);
  expect(drop.placed.x).toBeCloseTo(0.15);
  expect(drop.cut!.x).toBeCloseTo(0.65);
  expect(drop.tier).toBe("CLOSE");
  expect(resolveDrop({ ...full, w: 0.4 }, "x", 1, 0.4).kind).toBe("miss");
  expect(grow({ x: 0, z: 0, w: 0.95, d: 0.5 })).toEqual({ x: 0, z: 0, w: 1, d: 0.6 });
});

test("pacing follows the player's times and tightens with height", () => {
  expect(baseFuse([], false)).toBe(3.2);
  expect(baseFuse([1000, 1000, 1000, 1000, 1000], false)).toBeCloseTo(1.95);
  expect(baseFuse([], true)).toBe(4);
  expect(fuseAt(3, 20)).toBeCloseTo(2.4);
  expect(fuseAt(3, 100)).toBeCloseTo(1.8);
  expect(offsetAt(3, 2, 2.5, 0)).toBeCloseTo(0.4);
});

test("the picker favours slow and unseen pairs and recycles wrong ones", () => {
  const pool = ["AB", "AC", "AD", "AE"].map(caseKey => ({ caseKey, alg: caseKey }));
  const picker = new CasePicker(pool, new Map([["AB", 800], ["AC", 800], ["AD", 3200]]), seeded(1));
  expect(picker.weight("AD")).toBeGreaterThan(picker.weight("AB"));
  expect(picker.weight("AE")).toBe(1.6);
  picker.report("AB", "wrong");
  const seen = Array.from({ length: 4 }, () => picker.next().caseKey);
  expect(seen).toContain("AB");
});

test("the matcher returns the moves of the matched suffix, ignoring a fumbled start", async () => {
  const puzzle = await cube3x3x3.kpuzzle();
  const matcher = new AlgMatcher<string, Move>(puzzle);
  matcher.setCandidates([{ id: "sexy", alg: "R U R' U'" }]);
  const stream = [{ move: "F", cubeTimestamp: 0 }, ...moves("R U R' U'", 500)];
  let hit = null;
  for (const m of stream) hit = matcher.push(m) ?? hit;
  expect(hit!.moves.map(m => m.move)).toEqual(["R", "U", "R'", "U'"]);
  expect(sameCornersAndEdges(puzzle.algToTransformation("R U R' U'"), puzzle.algToTransformation("R U R' U'"))).toBe(true);
});

test("the judge flags the inverse of the pair as an inverse, after the grace period", async () => {
  const puzzle = await cube3x3x3.kpuzzle();
  const judge = new CommJudge<Move>(puzzle);
  const target = { caseKey: "AB", alg: "R U R' U'" };
  const pool = [target, { caseKey: "BA", alg: "U R U' R'" }, { caseKey: "AC", alg: "F R F' R'" }];
  judge.setTarget(target, pool);
  for (const m of moves("U R U' R'")) expect(judge.push(m, 0)).toBeNull();
  expect(judge.tick(WRONG_GRACE_MS)).toEqual({ kind: "wrong", caseKey: "BA", inverse: true });
  judge.setTarget(target, pool);
  for (const m of moves("F R F' R'")) judge.push(m, 0);
  expect(judge.tick(WRONG_GRACE_MS)).toEqual({ kind: "wrong", caseKey: "AC", inverse: false });
  judge.setTarget(target, pool);
  let result = null;
  for (const m of moves("R U R' U'")) result = judge.push(m, 0) ?? result;
  expect(result?.kind).toBe("correct");
});

async function cubeRun() {
  const puzzle = await cube3x3x3.kpuzzle();
  const pool = [
    { caseKey: "AB", alg: "R U R' U'" },
    { caseKey: "BA", alg: "U R U' R'" },
    { caseKey: "AC", alg: "F R F' R'" },
    { caseKey: "CA", alg: "R F R' F'" },
  ];
  const attempts: { caseKey: string; retries: number; execMs: number; firstCase: boolean }[] = [];
  const inverses: string[] = [];
  const events: StackEvent[] = [];
  const run = new StackRun<Move>({
    onAttempt: a => attempts.push({ caseKey: a.caseKey, retries: a.retries, execMs: a.execMs, firstCase: a.firstCase }),
    onInverse: k => inverses.push(k),
    onEvent: e => events.push(e),
  });
  run.setPuzzle(puzzle);
  run.start({ pool, tapMode: false, rand: seeded(3) });
  const step = (s: number) => {
    for (let t = 0; t < s; t += 0.02) run.update(0.02);
  };
  const algOf = (k: string) => pool.find(p => p.caseKey === k)!.alg;
  const inverseOf = (k: string) => algOf(k[1] + k[0]);
  return { run, step, attempts, inverses, events, algOf, inverseOf };
}

test("cube comms in a run are recorded as trainer attempts, with wrong comms as retries and inverses logged", async () => {
  const { run, step, attempts, inverses, algOf, inverseOf } = await cubeRun();
  step(2.5);
  expect(run.phase).toBe("play");
  const first = run.active!.pair.caseKey;
  for (const m of moves(algOf(first), 1000)) run.push(m);
  expect(attempts).toEqual([{ caseKey: first, retries: 0, execMs: 300, firstCase: true }]);
  expect(run.height).toBe(1);

  const second = run.active!.pair.caseKey;
  for (const m of moves(inverseOf(second), 2000)) run.push(m);
  step(1);
  expect(inverses).toEqual([second]);
  expect(run.active!.wrongs).toBe(1);
  for (const m of moves(algOf(second), 5000)) run.push(m);
  expect(attempts[1]).toMatchObject({ caseKey: second, retries: 1, firstCase: false });
});

test("a block left alone slides off; with no tower to save the run ends with a result", async () => {
  const { run, step, events } = await cubeRun();
  step(2.5);
  step(12);
  expect(run.phase).toBe("over");
  const over = events.find(e => e.type === "over");
  expect(over && over.type === "over" && over.result.height).toBe(0);
  expect(events.some(e => e.type === "miss")).toBe(true);
});

test("a tall enough tower gets one second chance, recorded with the miss as a retry", async () => {
  const { run, step, attempts, events, algOf } = await cubeRun();
  step(2.5);
  for (let i = 0; i < 5; i++) for (const m of moves(algOf(run.active!.pair.caseKey), i * 1000)) run.push(m);
  expect(run.height).toBe(5);
  const missed = run.active!.pair.caseKey;
  for (let t = 0; t < 15 && run.phase !== "revive"; t += 0.02) run.update(0.02);
  expect(run.phase).toBe("revive");
  expect(events.some(e => e.type === "reviveOffer")).toBe(true);
  for (const m of moves(algOf(missed), 90000)) run.push(m);
  expect(run.phase).toBe("play");
  expect(run.height).toBe(6);
  expect(attempts.at(-1)).toMatchObject({ caseKey: missed, retries: 1 });
});

test("tap mode drops on a tap and records no trainer attempts", async () => {
  const pool = ["AB", "AC", "AD"].map(caseKey => ({ caseKey, alg: caseKey }));
  const attempts: unknown[] = [];
  const run = new StackRun({ onAttempt: a => attempts.push(a) });
  run.start({ pool, tapMode: true, rand: seeded(2) });
  for (let t = 0; t < 2.5; t += 0.02) run.update(0.02);
  run.confirm();
  expect(run.height).toBe(1);
  expect(attempts).toHaveLength(0);
});

test("the block palette never repeats either of the two floors below, and pearls every milestone", async () => {
  const { BlockPalette } = await import("../src/stack/render/palette");
  const palette = new BlockPalette(0.42);
  const colors = Array.from({ length: 200 }, (_, i) => palette.color(i - 1, 10).getHexString());
  for (let i = 2; i < colors.length; i++) {
    if (BlockPalette.isMilestone(i - 1, 10) || BlockPalette.isMilestone(i - 2, 10) || BlockPalette.isMilestone(i - 3, 10)) continue;
    expect(colors[i]).not.toBe(colors[i - 1]);
    expect(colors[i]).not.toBe(colors[i - 2]);
  }
  expect(palette.color(9, 10).getHexString()).toBe(palette.color(19, 10).getHexString());
  expect(palette.color(5, 10).getHexString()).toBe(colors[6]);
  const counts = new Map<string, number>();
  for (const c of colors) counts.set(c, (counts.get(c) ?? 0) + 1);
  const candy = [...counts.entries()].filter(([c]) => c !== palette.color(9, 10).getHexString()).map(([, n]) => n);
  expect(Math.max(...candy) - Math.min(...candy)).toBeLessThanOrEqual(6);
});
