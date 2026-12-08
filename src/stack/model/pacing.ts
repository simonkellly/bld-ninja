import { median } from '@/algs/logic/alg-stats';

export const MILESTONE = 10;
export const REVIVE_MIN_HEIGHT = 5;
export const JOLT = 0.25;

export function baseFuse(execTimesMs: number[], tapMode: boolean) {
  if (tapMode) return 4;
  if (execTimesMs.length < 5) return 3.2;
  return clamp((median(execTimesMs) / 1000) * 1.15 + 0.8, 1.6, 5);
}

export const fuseAt = (base: number, floor: number) => base * Math.max(0.6, 1 - floor * 0.01);

export const slideTimeAt = (floor: number) => Math.max(1.5, 2.8 - floor * 0.03);

export const offsetAt = (t: number, driftStart: number, slideTime: number, jolt: number) => jolt + Math.max(0, t - driftStart) / slideTime;

export function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
