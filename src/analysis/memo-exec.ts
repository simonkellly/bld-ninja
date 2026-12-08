import type { AlgType } from '@/timer/cube/solution-parser';
import type { Solve, TimerMode } from '@/timer/logic/timer-db';

/** Which solves count: only successes, or also DNFs whose cause analysis could pin down. */
export type SpeedScope = 'solved' | 'known';

export type SpeedSample = { memo: number; exec: number; total: number; algs: number; timestamp: number };

export type SpeedSummary = {
  count: number;
  memo: number;
  exec: number;
  total: number;
  memoPerAlg: number;
  execPerAlg: number;
  /** Fraction of all time spent memorising. */
  memoShare: number;
};

export type AlgCountRow = SpeedSummary & { algs: number };

/** How much each extra alg adds, from a least-squares line through every sample. */
export type PerAlgCost = { memo: number; exec: number };

export type CommSpeed = { type: AlgType; count: number; median: number };

export type SpeedAnalysis = {
  samples: SpeedSample[];
  overall: SpeedSummary | null;
  recent: SpeedSummary | null;
  byAlgCount: AlgCountRow[];
  perAlgCost: PerAlgCost | null;
  commSpeeds: CommSpeed[];
};

export const RECENT_SOLVES = 12;
const MIN_SAMPLES_FOR_FIT = 5;
const MIN_COMMS_TO_RANK = 3;
const COMM_TYPES: readonly AlgType[] = ['Edge', 'Corner', 'Flip', 'Twist', '2E2C'];

function isCounted(solve: Solve, scope: SpeedScope) {
  if (solve.solveState !== 'DNF') return true;
  const reason = solve.analysis?.dnfReason;
  return scope === 'known' && reason !== undefined && reason !== 'Unknown';
}

/** Memo and exec split for solves that were timed with a smart cube and analysed into algs. */
export function speedSolves(solves: Solve[], mode: TimerMode, scope: SpeedScope) {
  return solves.filter(solve =>
    solve.mode === mode
    && solve.execTime !== undefined
    && solve.execTime > 0
    && (solve.analysis?.algs.length ?? 0) > 0
    && isCounted(solve, scope)
  );
}

export function toSample(solve: Solve): SpeedSample {
  const exec = Math.min(solve.execTime ?? 0, solve.solveTime);
  return { memo: solve.solveTime - exec, exec, total: solve.solveTime, algs: solve.analysis?.algs.length ?? 0, timestamp: solve.timestamp };
}

function medianOf(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function summarise(samples: SpeedSample[]): SpeedSummary | null {
  if (samples.length === 0) return null;
  const totalTime = samples.reduce((sum, s) => sum + s.total, 0);
  return {
    count: samples.length,
    memo: medianOf(samples.map(s => s.memo)),
    exec: medianOf(samples.map(s => s.exec)),
    total: medianOf(samples.map(s => s.total)),
    memoPerAlg: medianOf(samples.map(s => s.memo / s.algs)),
    execPerAlg: medianOf(samples.map(s => s.exec / s.algs)),
    memoShare: totalTime > 0 ? samples.reduce((sum, s) => sum + s.memo, 0) / totalTime : 0,
  };
}

/** Slope of the least-squares line through (x, y). */
function slope(points: [number, number][]) {
  const n = points.length;
  const meanX = points.reduce((sum, [x]) => sum + x, 0) / n;
  const meanY = points.reduce((sum, [, y]) => sum + y, 0) / n;
  let covariance = 0;
  let variance = 0;
  for (const [x, y] of points) {
    covariance += (x - meanX) * (y - meanY);
    variance += (x - meanX) ** 2;
  }
  return variance === 0 ? null : covariance / variance;
}

export function perAlgCost(samples: SpeedSample[]): PerAlgCost | null {
  if (samples.length < MIN_SAMPLES_FOR_FIT) return null;
  const memo = slope(samples.map(s => [s.algs, s.memo]));
  const exec = slope(samples.map(s => [s.algs, s.exec]));
  return memo === null || exec === null ? null : { memo, exec };
}

export function commSpeeds(solves: Solve[]): CommSpeed[] {
  const durations = new Map<AlgType, number[]>();
  for (const solve of solves) {
    for (const { type, duration } of solve.analysis?.algs ?? []) {
      if (!COMM_TYPES.includes(type) || !(duration > 0)) continue;
      const list = durations.get(type);
      if (list) list.push(duration);
      else durations.set(type, [duration]);
    }
  }
  return COMM_TYPES.flatMap(type => {
    const list = durations.get(type);
    return list && list.length >= MIN_COMMS_TO_RANK ? [{ type, count: list.length, median: medianOf(list) }] : [];
  });
}

export function analyseSpeed(solves: Solve[] = [], mode: TimerMode, scope: SpeedScope): SpeedAnalysis {
  const counted = speedSolves(solves, mode, scope);
  const samples = counted.map(toSample).sort((a, b) => a.timestamp - b.timestamp);

  const groups = new Map<number, SpeedSample[]>();
  for (const sample of samples) {
    const group = groups.get(sample.algs);
    if (group) group.push(sample);
    else groups.set(sample.algs, [sample]);
  }
  const byAlgCount = [...groups]
    .sort((a, b) => a[0] - b[0])
    .map(([algs, group]) => ({ algs, ...summarise(group)! }));

  return {
    samples,
    overall: summarise(samples),
    recent: samples.length > RECENT_SOLVES ? summarise(samples.slice(-RECENT_SOLVES)) : null,
    byAlgCount,
    perAlgCost: perAlgCost(samples),
    commSpeeds: commSpeeds(counted),
  };
}

/** Number of solves with a memo/exec split per mode, so the picker only offers modes with data. */
export function speedModeCounts(solves: Solve[] = [], scope: SpeedScope) {
  const counts = new Map<TimerMode, number>();
  for (const solve of solves) {
    if (speedSolves([solve], solve.mode, scope).length > 0) counts.set(solve.mode, (counts.get(solve.mode) ?? 0) + 1);
  }
  return counts;
}
