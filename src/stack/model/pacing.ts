import { median } from '@/algs/logic/alg-stats';

/** Floors between milestones, where the palette turns and the pace steps up. */
export const MILESTONE = 10;
/** A second chance is only offered once the tower is worth saving. */
export const REVIVE_MIN_HEIGHT = 5;
/** A wrong comm shoves the block this far and burns the rest of its fuse. */
export const JOLT = 0.25;

/**
 * The opening fuse: how long a block hovers in line with the tower before it
 * starts to slide. It covers recalling the pair and executing the comm, so it
 * starts from the player's median execution plus a recall allowance.
 */
export function baseFuse(execTimesMs: number[], tapMode: boolean) {
  if (tapMode) return 4;
  if (execTimesMs.length < 5) return 3.2;
  const sorted = [...execTimesMs].sort((a, b) => a - b);
  return clamp((median(sorted) / 1000) * 1.15 + 0.8, 1.6, 5);
}

/** The fuse shortens 1% a floor, bottoming out at 60% of the opening fuse. */
export const fuseAt = (base: number, floor: number) => base * Math.max(0.6, 1 - floor * 0.01);

/** Once the fuse is out, seconds for the block to slide one full width. */
export const slideTimeAt = (floor: number) => Math.max(1.5, 2.8 - floor * 0.03);

/** How far a block has slid off the tower at time `t`. */
export const offsetAt = (t: number, driftStart: number, slideTime: number, jolt: number) => jolt + Math.max(0, t - driftStart) / slideTime;

export function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
