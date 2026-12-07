/** Height of one block, in footprint units (a fresh block is 1 × 1). */
export const BLOCK_H = 0.22;
/** An offset this small still lands as a perfect drop. */
export const SNAP = 0.035;
/** Perfect drops in a row before the block grows back. */
export const GROW_STREAK = 3;
export const GROW_BY = 0.1;

export type Axis = 'x' | 'z';
export type Footprint = { x: number; z: number; w: number; d: number };
export type Tier = 'PERFECT' | 'GREAT' | 'GOOD' | 'CLOSE';

export const BASE: Footprint = { x: 0, z: 0, w: 1, d: 1 };

export type Drop =
  | { kind: 'land'; placed: Footprint; cut: Footprint | null; tier: Tier }
  | { kind: 'miss' };

const sizeKey = (axis: Axis) => (axis === 'x' ? 'w' : 'd');

export const sizeAlong = (fp: Footprint, axis: Axis) => fp[sizeKey(axis)];

/** The footprint after sliding `offset` along `axis` in direction `dir`. */
export function shifted(fp: Footprint, axis: Axis, dir: 1 | -1, offset: number): Footprint {
  return { ...fp, [axis]: fp[axis] + dir * offset };
}

/**
 * Drops a block that has slid `offset` from directly above `top`. The part
 * hanging past the tower is cut off; sliding a full width off is a miss.
 */
export function resolveDrop(top: Footprint, axis: Axis, dir: 1 | -1, offset: number): Drop {
  const size = sizeAlong(top, axis);
  if (offset < SNAP) return { kind: 'land', placed: { ...top }, cut: null, tier: 'PERFECT' };
  const overlap = size - offset;
  if (overlap <= 1e-4) return { kind: 'miss' };
  const centre = top[axis];
  const placed = { ...top, [axis]: centre + (dir * offset) / 2, [sizeKey(axis)]: overlap };
  const cut = { ...top, [axis]: centre + dir * (size / 2 + offset / 2), [sizeKey(axis)]: offset };
  const fraction = offset / size;
  const tier: Tier = fraction < 0.12 ? 'GREAT' : fraction < 0.3 ? 'GOOD' : 'CLOSE';
  return { kind: 'land', placed, cut, tier };
}

/** After a perfect streak the block grows back towards full size, around its centre. */
export function grow(fp: Footprint, by = GROW_BY): Footprint {
  return { ...fp, w: Math.min(1, fp.w + by), d: Math.min(1, fp.d + by) };
}
