import { median } from '@/algs/logic/alg-stats';
import { groupBy } from '@/lib/group-by';
import type { AlgType } from '@/timer/cube/solution-parser';
import type { Solve, TimerMode } from '@/timer/logic/timer-db';

export type SpeedScope = 'solved' | 'known';

export type SpeedSample = { memo: number; exec: number; total: number; algs: number; timestamp: number };

export type SpeedSummary = {
  count: number;
  memo: number;
  exec: number;
  total: number;
  memoPerAlg: number;
  execPerAlg: number;
  memoShare: number;
};

export type AlgCountRow = SpeedSummary & { algs: number };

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

const hasSplit = (solve: Solve, scope: SpeedScope) =>
  solve.execTime !== undefined && solve.execTime > 0 && (solve.analysis?.algs.length ?? 0) > 0 && isCounted(solve, scope);

function speedSolves(solves: Solve[], mode: TimerMode, scope: SpeedScope) {
  return solves.filter(solve => solve.mode === mode && hasSplit(solve, scope));
}

function toSample(solve: Solve): SpeedSample {
  const exec = Math.min(solve.execTime ?? 0, solve.solveTime);
  return { memo: solve.solveTime - exec, exec, total: solve.solveTime, algs: solve.analysis?.algs.length ?? 0, timestamp: solve.timestamp };
}

function summarise(samples: SpeedSample[]): SpeedSummary | null {
  if (samples.length === 0) return null;
  const totalTime = samples.reduce((sum, s) => sum + s.total, 0);
  return {
    count: samples.length,
    memo: median(samples.map(s => s.memo)),
    exec: median(samples.map(s => s.exec)),
    total: median(samples.map(s => s.total)),
    memoPerAlg: median(samples.map(s => s.memo / s.algs)),
    execPerAlg: median(samples.map(s => s.exec / s.algs)),
    memoShare: totalTime > 0 ? samples.reduce((sum, s) => sum + s.memo, 0) / totalTime : 0,
  };
}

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
  const comms = solves.flatMap(solve => solve.analysis?.algs ?? []).filter(comm => COMM_TYPES.includes(comm.type) && comm.duration > 0);
  const byType = groupBy(comms, comm => comm.type);
  return COMM_TYPES.flatMap(type => {
    const durations = byType.get(type)?.map(comm => comm.duration) ?? [];
    return durations.length >= MIN_COMMS_TO_RANK ? [{ type, count: durations.length, median: median(durations) }] : [];
  });
}

export function analyseSpeed(solves: Solve[] = [], mode: TimerMode, scope: SpeedScope): SpeedAnalysis {
  const counted = speedSolves(solves, mode, scope);
  const samples = counted.map(toSample).sort((a, b) => a.timestamp - b.timestamp);

  const byAlgCount = [...groupBy(samples, sample => sample.algs)]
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

export function speedModeCounts(solves: Solve[] = [], scope: SpeedScope) {
  const counts = new Map<TimerMode, number>();
  for (const solve of solves) {
    if (hasSplit(solve, scope)) counts.set(solve.mode, (counts.get(solve.mode) ?? 0) + 1);
  }
  return counts;
}
