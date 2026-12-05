import type { AlgAttempt, InversePerformed } from '@/algs/logic/alg-db';
import { median, timesByCase } from '@/algs/logic/alg-stats';
import type { AlgIssue, DnfReason, Solve } from '@/timer/logic/timer-db';

export type AlgIssueGroup = { alg: string; issueCount: number; issues: AlgIssue[] };
export type SlowCase = { case: string; medianTime: number; attemptCount: number; avgTime: number };
export type RetryCase = { case: string; retries: number };
export type InverseCase = { case: string; count: number };
export type SetAnalysis = { slowestCases: SlowCase[]; mostRetries: RetryCase[]; mostInverses: InverseCase[] };

/** Issues caused by execution rather than memo, so worth drilling the alg itself. */
const EXECUTION_ISSUES: ReadonlySet<AlgIssue> = new Set(['One Move', 'Inverse', 'Bad Execution']);

const TOP_N = 10;
const MIN_ATTEMPTS_TO_RANK = 3;

function topTotals<T>(items: T[], key: (item: T) => string, weight: (item: T) => number = () => 1) {
  const totals = new Map<string, number>();
  for (const item of items) totals.set(key(item), (totals.get(key(item)) ?? 0) + weight(item));
  return [...totals].sort((a, b) => b[1] - a[1]).slice(0, TOP_N);
}

export function dnfAlgIssues(solves: Solve[] = []): AlgIssueGroup[] {
  const groups = new Map<string, AlgIssueGroup>();
  for (const solve of solves) {
    if (solve.solveState !== 'DNF') continue;
    for (const { alg, issue } of solve.analysis?.algs ?? []) {
      if (!EXECUTION_ISSUES.has(issue)) continue;
      const group = groups.get(alg) ?? { alg, issueCount: 0, issues: [] };
      group.issueCount++;
      group.issues.push(issue);
      groups.set(alg, group);
    }
  }
  return [...groups.values()].sort((a, b) => b.issueCount - a.issueCount);
}

export function dnfReasonCounts(solves: Solve[] = []): { reason: DnfReason; count: number }[] {
  const counts = new Map<DnfReason, number>();
  for (const solve of solves) {
    const reason = solve.solveState === 'DNF' ? solve.analysis?.dnfReason : undefined;
    if (reason) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}

export function analyseAlgSet(set: string, algAttempts: AlgAttempt[], inversePerformed: InversePerformed[] = []): SetAnalysis {
  const attempts = algAttempts.filter(attempt => attempt.set === set);

  const slowestCases = [...timesByCase(attempts)]
    .filter(([, times]) => times.length >= MIN_ATTEMPTS_TO_RANK)
    .map(([caseKey, times]) => ({
      case: caseKey,
      medianTime: median(times),
      attemptCount: times.length,
      avgTime: times.reduce((sum, time) => sum + time, 0) / times.length,
    }))
    .sort((a, b) => b.medianTime - a.medianTime)
    .slice(0, TOP_N);

  const mostRetries = topTotals(attempts, attempt => attempt.case, attempt => attempt.retries)
    .map(([caseKey, retries]) => ({ case: caseKey, retries }));

  const mostInverses = topTotals(inversePerformed.filter(inverse => inverse.set === set), inverse => inverse.case)
    .map(([caseKey, count]) => ({ case: caseKey, count }));

  return { slowestCases, mostRetries, mostInverses };
}

export function overviewStats(solves: Solve[] = [], algAttempts: AlgAttempt[] = [], inversePerformed: InversePerformed[] = []) {
  const dnfSolves = solves.filter(solve => solve.solveState === 'DNF').length;
  return {
    totalSolves: solves.length,
    dnfRate: solves.length > 0 ? (dnfSolves / solves.length * 100).toFixed(1) : '0',
    totalAlgAttempts: algAttempts.length,
    totalInverses: inversePerformed.length,
  };
}
