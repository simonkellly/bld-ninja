import type { Alg } from "./algs";
import type { AlgAttempt } from "./alg-db";

/** Whether a case is being trained: its first letter is selected, or its second when training inverses. */
export function isCaseSelected(caseKey: string, selected: string[], inverse: boolean) {
  return selected.includes(caseKey[0]) || (inverse && selected.includes(caseKey[1]));
}

export const algCaseKey = (alg: Alg) => alg.case.first + alg.case.second;

/** All attempts when nothing is selected, otherwise only the selected cases. */
export function filterAttemptsForSelection(attempts: AlgAttempt[], selected: string[], inverse: boolean) {
  if (selected.length === 0) return attempts;
  return attempts.filter(attempt => isCaseSelected(attempt.case, selected, inverse));
}

export function median(sortedTimes: number[]) {
  const mid = Math.floor(sortedTimes.length / 2);
  return sortedTimes.length % 2 === 1 ? sortedTimes[mid] : (sortedTimes[mid - 1] + sortedTimes[mid]) / 2;
}

/** Each case's attempt times, sorted fastest first. */
export function timesByCase(attempts: AlgAttempt[]) {
  const grouped = new Map<string, number[]>();
  for (const { case: caseKey, time } of attempts) {
    const times = grouped.get(caseKey);
    if (times) times.push(time);
    else grouped.set(caseKey, [time]);
  }
  for (const times of grouped.values()) times.sort((a, b) => a - b);
  return grouped;
}

/** Each case's median (or fastest) time in seconds, fastest case first. */
export function rankCases(attempts: AlgAttempt[], useMedian = true): [string, number][] {
  return [...timesByCase(attempts)]
    .map(([caseKey, times]): [string, number] => [caseKey, (useMedian ? median(times) : times[0]) / 1000])
    .sort((a, b) => a[1] - b[1]);
}

/** `chunkSize` random algs from the 8 slowest ranked cases. */
export function pickSlowCases(rankedCases: [string, number][], algs: Alg[], chunkSize: number) {
  const slowAlgs = rankedCases
    .slice(-8)
    .map(([caseKey]) => algs.find(alg => algCaseKey(alg) === caseKey))
    .filter(alg => alg !== undefined);
  return Array.from({ length: chunkSize }, () => slowAlgs[Math.floor(Math.random() * slowAlgs.length)]);
}

export const SPEED_CATEGORIES = ["<0.7s", "<1s", "<1.3s", "1.3s+", "No results"] as const;
const SPEED_BOUNDARIES = [700, 1000, 1300, Infinity];

export const SPEED_RANGES = ["all-time", "last-day", "last-month"] as const;
export type SpeedRange = (typeof SPEED_RANGES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

export function speedRangeStart(range: SpeedRange, now = Date.now()) {
  if (range === "last-day") return now - DAY_MS;
  if (range === "last-month") return now - 30 * DAY_MS;
  return 0;
}

/** How many cases have a best time in each speed band, plus how many have no attempts yet. */
export function speedDistribution(attempts: AlgAttempt[], algs: Alg[], selected: string[], inverse: boolean) {
  const selectedAlgs = algs.filter(alg => isCaseSelected(algCaseKey(alg), selected, inverse));
  const caseCount = (selectedAlgs.length > 0 ? selectedAlgs : algs).length;

  const bestTimes = new Map<string, number>();
  for (const { case: caseKey, time } of attempts) {
    bestTimes.set(caseKey, Math.min(time, bestTimes.get(caseKey) ?? Infinity));
  }
  const times = [...bestTimes.values()];

  const counts = SPEED_BOUNDARIES.map((upper, index) => {
    const lower = SPEED_BOUNDARIES[index - 1] ?? 0;
    return times.filter(time => time >= lower && time < upper).length;
  });
  counts.push(caseCount - bestTimes.size);

  return {
    chartData: SPEED_CATEGORIES.map((name, index) => ({ name, value: counts[index] })),
    average: times.reduce((sum, time) => sum + time, 0) / (1000 * times.length),
  };
}

/** Each case's median over its most recent `count` attempts, in milliseconds. */
export function recentMedians(attempts: AlgAttempt[], count = 10) {
  const recent = new Map<string, number[]>();
  for (const attempt of [...attempts].sort((a, b) => b.timestamp - a.timestamp)) {
    const times = recent.get(attempt.case) ?? [];
    if (times.length < count) times.push(attempt.time);
    recent.set(attempt.case, times);
  }
  return new Map([...recent].map(([caseKey, times]) => [caseKey, median([...times].sort((a, b) => a - b))]));
}
