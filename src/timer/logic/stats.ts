import type { Solve } from "./timer-db";

export const PLUS_TWO_MS = 2000;

export type StatValue = number | 'DNF' | null;

export type SessionStats = {
  bestTime: number | null;
  currentTime: StatValue;
  currentMo3: StatValue;
  currentAo5: StatValue;
  pbMo3: number | null;
  pbAo5: number | null;
  allTimeAverage: number | null;
};

/** m:ss.hh, or s.hh under a minute. */
export function formatTime(ms: number) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const hundredths = Math.floor((ms % 1000) / 10);
  const whole = minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}` : `${seconds}`;
  return `${whole}.${String(hundredths).padStart(2, '0')}`;
}

export function formatSolveTime(ms: number, plusTwo = false) {
  if (ms === -1) return 'DNF';
  return plusTwo ? `${formatTime(ms + PLUS_TWO_MS)}+` : formatTime(ms);
}

export function formatStat(value: StatValue, empty = ' ') {
  if (value === null) return empty;
  return value === 'DNF' ? value : formatSolveTime(value);
}

/** Time for lists: DNF hides the raw time. */
export function getListTime(solve: Solve) {
  return solve.solveState === 'DNF' ? 'DNF' : formatSolveTime(solve.solveTime, solve.solveState === 'PLUS_TWO');
}

/** Time for a solve's detail view: DNF keeps the raw time in brackets. */
export function getDisplayTime(solve: Solve) {
  return solve.solveState === 'DNF' ? `DNF(${formatSolveTime(solve.solveTime)})` : getListTime(solve);
}

const mean = (times: number[]) => times.reduce((sum, time) => sum + time, 0) / times.length;

const solvedTimes = (solves: Solve[]) =>
  solves.filter(solve => solve.solveState === 'SOLVED').map(solve => solve.solveTime);

function meanOf3(window: Solve[]) {
  const times = solvedTimes(window);
  return times.length === 3 ? mean(times) : null;
}

// TODO: +2s count as DNFs here, and one DNF averages the other four instead of counting as the worst time.
function averageOf5(window: Solve[]) {
  if (window.length < 5) return null;
  const times = solvedTimes(window).sort((a, b) => a - b);
  if (times.length === 5) return mean(times.slice(1, -1));
  return times.length === 4 ? mean(times) : null;
}

function bestWindow(results: Solve[], size: number, stat: (window: Solve[]) => number | null) {
  let best: number | null = null;
  for (let end = size; end <= results.length; end++) {
    const value = stat(results.slice(end - size, end));
    if (value !== null && (best === null || value < best)) best = value;
  }
  return best;
}

export function computeSessionStats(results: Solve[]): SessionStats {
  const last = results.at(-1);
  if (!last) {
    return { bestTime: null, currentTime: null, currentMo3: null, currentAo5: null, pbMo3: null, pbAo5: null, allTimeAverage: null };
  }

  const times = solvedTimes(results);
  return {
    bestTime: times.length > 0 ? times.reduce((a, b) => Math.min(a, b)) : null,
    currentTime: last.solveState === 'SOLVED' ? last.solveTime : 'DNF',
    currentMo3: meanOf3(results.slice(-3)) ?? 'DNF',
    currentAo5: averageOf5(results.slice(-5)) ?? 'DNF',
    pbMo3: bestWindow(results, 3, meanOf3),
    pbAo5: bestWindow(results, 5, averageOf5),
    allTimeAverage: times.length > 0 ? mean(times) : null,
  };
}

/** Mean of the three solves ending at `index`, counting +2 penalties. */
export function calculateMo3(solves: Solve[], index: number) {
  if (index < 2) return '-';
  const window = solves.slice(index - 2, index + 1);
  if (window.some(solve => solve.solveState === 'DNF')) return 'DNF';
  return formatSolveTime(mean(window.map(solve => solve.solveTime + (solve.solveState === 'PLUS_TWO' ? PLUS_TWO_MS : 0))));
}
