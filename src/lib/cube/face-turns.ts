import { Alg, Move } from 'cubing/alg';

/**
 * An alg as the outer-face turns a smart cube records: slices, wide moves and
 * rotations are rewritten as the face turns they amount to with the centres
 * held still. Two algs with the same face turns are the same execution,
 * however they were written ("M2 U M U2 M' U M2" and "R2 L2 D ..." alike).
 */

type Face = 'U' | 'D' | 'F' | 'B' | 'R' | 'L';
type Turn = { face: Face; amount: number };

const OPPOSITE: Record<Face, Face> = { U: 'D', D: 'U', F: 'B', B: 'F', R: 'L', L: 'R' };

const FACES: readonly Face[] = ['U', 'D', 'F', 'B', 'R', 'L'];

/** Faces carried round, each to the next, by turning the whole cube the way a turn of a face goes (x is R, y is U, z is F). */
const CARRIED: Record<Face, readonly Face[]> = {
  U: ['F', 'L', 'B', 'R'],
  D: ['F', 'R', 'B', 'L'],
  F: ['U', 'R', 'D', 'L'],
  B: ['U', 'L', 'D', 'R'],
  R: ['F', 'U', 'B', 'D'],
  L: ['F', 'D', 'B', 'U'],
};

const ROTATION_AXIS: Record<string, Face> = { x: 'R', y: 'U', z: 'F' };

/** A slice turns its two outer faces opposite ways and the cube with it: M = R L' x'. */
const SLICE: Record<string, { face: Face; sign: 1 | -1 }> = {
  M: { face: 'R', sign: -1 },
  E: { face: 'U', sign: -1 },
  S: { face: 'F', sign: 1 },
};

const isFace = (value: string): value is Face => value in OPPOSITE;
const quarterTurns = (amount: number) => ((amount % 4) + 4) % 4;

/** Which physical face each face of the alg's own frame is, as rotations accumulate. */
class Frame {
  private readonly physical = new Map<Face, Face>(FACES.map(f => [f, f]));

  of(face: Face) {
    return this.physical.get(face)!;
  }

  /** Turns the cube about `face` the way a turn of that face goes. */
  rotate(face: Face, amount: number) {
    const cycle = CARRIED[face];
    for (let i = 0; i < quarterTurns(amount); i++) {
      const before = cycle.map(f => this.of(f));
      before.forEach((physical, idx) => this.physical.set(cycle[(idx + 1) % 4], physical));
    }
  }
}

function turnsOf(move: Move, frame: Frame): Turn[] {
  const { family, amount } = move;
  const turn = (face: Face, by: number): Turn => ({ face: frame.of(face), amount: by });

  if (isFace(family)) return [turn(family, amount)];

  const wide = family.endsWith('w') ? family.slice(0, -1) : family.toUpperCase() !== family ? family.toUpperCase() : null;
  if (wide && isFace(wide)) {
    const turns = [turn(OPPOSITE[wide], amount)];
    frame.rotate(wide, amount);
    return turns;
  }

  const slice = SLICE[family];
  if (slice) {
    const by = amount * slice.sign;
    const turns = [turn(slice.face, -by), turn(OPPOSITE[slice.face], by)];
    frame.rotate(slice.face, by);
    return turns;
  }

  const axis = ROTATION_AXIS[family];
  if (axis) {
    frame.rotate(axis, amount);
    return [];
  }
  throw new Error(`Cannot read move ${move.toString()}`);
}

/** Faces in axis pairs, the order a run of commuting turns is written in. */
const axisOf = (face: Face) => FACES.indexOf(face) >> 1;

/** Merges neighbouring turns that share an axis, since those commute: "R L' R" is "R2 L'". */
function mergeAxes(turns: readonly Turn[]): Turn[] {
  const merged: Turn[] = [];
  let run = new Map<Face, number>();
  let runAxis = -1;
  const flush = () => {
    for (const face of FACES) {
      const amount = quarterTurns(run.get(face) ?? 0);
      if (amount !== 0) merged.push({ face, amount });
    }
    run = new Map();
  };
  for (const { face, amount } of turns) {
    if (axisOf(face) !== runAxis) {
      flush();
      runAxis = axisOf(face);
    }
    run.set(face, (run.get(face) ?? 0) + amount);
  }
  flush();
  return merged;
}

const SUFFIX = ['', '', '2', "'"];

/** The alg's face turns, centres fixed, written canonically. Throws on notation it cannot read. */
export function faceTurns(alg: string): string {
  const frame = new Frame();
  const turns: Turn[] = [];
  for (const node of Alg.fromString(alg).expand().childAlgNodes()) {
    const move = node.as(Move);
    if (move) turns.push(...turnsOf(move, frame));
  }
  // A run that cancels out can bring two runs on one axis together, so merge until nothing changes.
  let merged = mergeAxes(turns);
  for (let shorter = mergeAxes(merged); shorter.length < merged.length; shorter = mergeAxes(merged)) merged = shorter;
  return merged
    .map(({ face, amount }) => face + SUFFIX[amount])
    .join(' ');
}
