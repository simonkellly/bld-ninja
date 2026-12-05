import type { KPuzzle, KTransformation } from 'cubing/kpuzzle';
import type { AlgType } from '@/timer/cube/solution-parser';
import type { AlgIssue, DnfReason } from '@/timer/logic/timer-db';

/**
 * Explains DNFs without assuming anything about the solving method: no
 * buffer, no memo order, no particular kind of alg.
 *
 * A solve is `scramble · alg1 · … · algN` and a DNF means that product is not
 * the identity. A mistake is a small change to the sequence that would have
 * made it the identity: an alg removed, an alg replaced, or an alg added.
 * Group theory gives the needed alg directly (`prefix⁻¹ · suffix⁻¹`), so the
 * only judgement left is whether it is believable, and that is decided by
 * the solve itself: the replacement must have the same shape as the alg it
 * replaces, or as an alg the solver used elsewhere in the same solve.
 */

type Orbit = 'EDGES' | 'CORNERS';

const EDGE_NAMES = ['UF', 'UR', 'UB', 'UL', 'DF', 'DR', 'DB', 'DL', 'FR', 'FL', 'BR', 'BL'];
const CORNER_NAMES = ['UFR', 'URB', 'UBL', 'ULF', 'DRF', 'DFL', 'DLB', 'DBR'];
const ORBITS = ['EDGES', 'CORNERS'] as const;
const SIZE: Record<Orbit, number> = { EDGES: 12, CORNERS: 8 };
const MOD: Record<Orbit, number> = { EDGES: 2, CORNERS: 3 };

type Sticker = { orbit: Orbit; pos: number; face: number };

function stickerName({ orbit, pos, face }: Sticker) {
  const name = orbit === 'EDGES' ? EDGE_NAMES[pos] : CORNER_NAMES[pos];
  return name.slice(face) + name.slice(0, face);
}

const mod = (value: number, m: number) => ((value % m) + m) % m;

/**
 * Where a transformation sends the sticker at a location. In cubing.js,
 * position `i` receives the piece from `permutation[i]`, twisted by
 * `orientationDelta[i]`, so the sticker on face `f` lands on face `f - delta`.
 */
function image(t: KTransformation, { orbit, pos, face }: Sticker): Sticker {
  const data = t.transformationData[orbit];
  const target = data.permutation.indexOf(pos);
  return { orbit, pos: target, face: mod(face - data.orientationDelta[target], MOD[orbit]) };
}

function movedPieces(t: KTransformation, orbit: Orbit) {
  const data = t.transformationData[orbit];
  const moved: number[] = [];
  for (let i = 0; i < SIZE[orbit]; i++) {
    if (data.permutation[i] !== i || data.orientationDelta[i] !== 0) moved.push(i);
  }
  return moved;
}

const isIdentity = (t: KTransformation) => ORBITS.every(orbit => movedPieces(t, orbit).length === 0);

let rotationCache: { puzzle: KPuzzle; rotations: KTransformation[] } | undefined;

function wholeCubeRotations(puzzle: KPuzzle) {
  if (rotationCache?.puzzle === puzzle) return rotationCache.rotations;
  const rotations: KTransformation[] = [];
  const seen = new Set<string>();
  const queue = [puzzle.identityTransformation()];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const centers = current.transformationData['CENTERS'];
    const key = `${centers.permutation}|${centers.orientationDelta}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rotations.push(current);
    queue.push(current.applyMove('x'), current.applyMove('y'));
  }
  rotationCache = { puzzle, rotations };
  return rotations;
}

/** Removes any whole-cube rotation (slice and wide moves move the centres). */
function normalise(t: KTransformation) {
  const home = (x: KTransformation) => x.transformationData['CENTERS'].permutation.every((c, i) => c === i);
  if (home(t)) return t;
  return wholeCubeRotations(t.kpuzzle).map(r => t.applyTransformation(r)).find(home) ?? t;
}

/** One cycle of a transformation, followed sticker by sticker from its lowest piece. */
type Cycle = { orbit: Orbit; stickers: Sticker[]; twist: number };

function cyclesOf(t: KTransformation): Cycle[] {
  const cycles: Cycle[] = [];
  for (const orbit of ORBITS) {
    const seen = new Set<number>();
    for (const pos of movedPieces(t, orbit)) {
      if (seen.has(pos)) continue;
      const stickers: Sticker[] = [];
      let sticker: Sticker = { orbit, pos, face: 0 };
      do {
        stickers.push(sticker);
        seen.add(sticker.pos);
        sticker = image(t, sticker);
      } while (sticker.pos !== pos);
      cycles.push({ orbit, stickers, twist: sticker.face });
    }
  }
  return cycles;
}

/**
 * The shape of a transformation: how many pieces of each orbit it cycles,
 * and which are flipped or twisted, ignoring which pieces they are.
 */
export function shapeOf(t: KTransformation) {
  return cyclesOf(t)
    .map(c => `${c.orbit}:${c.stickers.length}${c.twist ? 't' : ''}`)
    .sort()
    .join(',');
}

/** Cycle notation: (UF DL BR) moves the UF sticker to DL, DL to BR, BR to UF. */
export function describeTransformation(t: KTransformation) {
  return cyclesOf(t)
    .map(({ orbit, stickers, twist }) => {
      const flipped = orbit === 'EDGES' ? 'flipped' : 'twisted';
      if (stickers.length === 1) return `${stickerName(stickers[0])} ${flipped}`;
      const cycle = `(${stickers.map(stickerName).join(' ')})`;
      return twist ? `${cycle} ${flipped}` : cycle;
    })
    .join(' ');
}

const pieceKeys = (t: KTransformation) => new Set(ORBITS.flatMap(orbit => movedPieces(t, orbit).map(p => `${orbit}${p}`)));

/** A leftover of exactly one edge swap and one corner swap: parity was not fixed. */
function isParity(t: KTransformation) {
  const cycles = cyclesOf(t);
  return (
    cycles.length === 2 &&
    cycles.every(c => c.stickers.length === 2) &&
    cycles.some(c => c.orbit === 'EDGES') &&
    cycles.some(c => c.orbit === 'CORNERS')
  );
}

export type SolveAlg = { transformation: KTransformation; type: AlgType };

type Mistake =
  | { kind: 'Extra Alg' | 'Inverse'; alg: number }
  | { kind: 'Wrong Sticker' | 'Wrong Target' | 'Wrong Alg' | 'Bad Execution'; alg: number; needed: KTransformation }
  /** `before` is the alg the missing one should have come before (algs.length for the end), or null if unclear. */
  | { kind: 'Missed Alg'; before: number | null; needed: KTransformation };

const RANK: Record<Mistake['kind'], number> = {
  'Extra Alg': 0,
  Inverse: 1,
  'Wrong Sticker': 2,
  'Wrong Target': 3,
  'Missed Alg': 4,
  'Bad Execution': 5,
  'Wrong Alg': 6,
};

class SolveSequence {
  readonly algs: SolveAlg[];
  readonly prefix: KTransformation[];
  readonly suffix: KTransformation[];

  constructor(scramble: KTransformation, algs: SolveAlg[]) {
    this.algs = algs;
    const n = algs.length;
    this.prefix = [normalise(scramble)];
    for (let i = 0; i < n; i++) this.prefix.push(normalise(this.prefix[i].applyTransformation(algs[i].transformation)));
    this.suffix = new Array(n + 1);
    this.suffix[n] = scramble.kpuzzle.identityTransformation();
    for (let i = n - 1; i >= 0; i--) this.suffix[i] = normalise(algs[i].transformation.applyTransformation(this.suffix[i + 1]));
  }

  get solved() {
    return isIdentity(this.prefix[this.algs.length]);
  }

  get leftover() {
    return normalise(this.prefix[this.algs.length].invert());
  }

  /** The alg that, put in place of alg `i`, would have solved the cube. */
  replacementFor(i: number) {
    return normalise(this.prefix[i].invert().applyTransformation(this.suffix[i + 1].invert()));
  }

  /** The alg that, done before alg `k` (or at the end), would have solved the cube. */
  insertionAt(k: number) {
    return normalise(this.prefix[k].invert().applyTransformation(this.suffix[k].invert()));
  }
}

/**
 * Finds every single mistake that explains the solve, judged only against
 * the algs of the solve itself. Best explanation first.
 */
function singleMistakes(sequence: SolveSequence, shapesUsed: Set<string>): Mistake[] {
  const { algs } = sequence;
  const found: Mistake[] = [];

  for (let i = 0; i < algs.length; i++) {
    const needed = sequence.replacementFor(i);
    const done = algs[i].transformation;
    if (isIdentity(needed)) {
      found.push({ kind: 'Extra Alg', alg: i });
      continue;
    }
    if (isIdentity(normalise(needed.applyTransformation(done)))) {
      found.push({ kind: 'Inverse', alg: i });
      continue;
    }
    const neededShape = shapeOf(needed);
    if (algs[i].type !== 'Unknown' && neededShape === shapeOf(done)) {
      const donePieces = pieceKeys(done);
      const neededPieces = pieceKeys(needed);
      const shared = [...neededPieces].filter(p => donePieces.has(p)).length;
      if (shared === neededPieces.size) found.push({ kind: 'Wrong Sticker', alg: i, needed });
      else if (shared >= neededPieces.size - 1) found.push({ kind: 'Wrong Target', alg: i, needed });
      else found.push({ kind: 'Wrong Alg', alg: i, needed });
    } else if (algs[i].type === 'Unknown' && shapesUsed.has(neededShape)) {
      found.push({ kind: 'Bad Execution', alg: i, needed });
    }
  }

  // A missing alg has the same shape wherever it could go (each candidate is
  // a conjugate of the leftover), so only its shape needs checking. It most
  // likely belongs in the first gap where it shares pieces with both
  // neighbouring algs.
  const leftover = sequence.leftover;
  if (!isIdentity(leftover) && shapesUsed.has(shapeOf(leftover))) {
    let before: number | null = null;
    for (let k = 0; k <= algs.length && before === null; k++) {
      const needed = pieceKeys(sequence.insertionAt(k));
      const touches = (alg?: SolveAlg) => !alg || [...pieceKeys(alg.transformation)].some(p => needed.has(p));
      if (k > 0 && k < algs.length && touches(algs[k - 1]) && touches(algs[k])) before = k;
    }
    found.push({ kind: 'Missed Alg', before, needed: before === null ? leftover : sequence.insertionAt(before) });
  }

  return found.sort((a, b) => RANK[a.kind] - RANK[b.kind]);
}

/** Shapes of the cleanly executed algs: what this solver's algs look like. */
function shapesOf(algs: SolveAlg[]) {
  return new Set(algs.filter(a => a.type !== 'Unknown').map(a => shapeOf(a.transformation)));
}

/** Two mistakes: an alg left out or inverted somewhere, plus one single mistake elsewhere. */
function doubleMistakes(scramble: KTransformation, algs: SolveAlg[], shapesUsed: Set<string>): [Mistake, Mistake] | null {
  for (let j = 0; j < algs.length; j++) {
    const variants: [Mistake, SolveAlg[]][] = [
      [{ kind: 'Extra Alg', alg: j }, algs.filter((_, i) => i !== j)],
      [{ kind: 'Inverse', alg: j }, algs.map((a, i) => (i === j ? { ...a, transformation: a.transformation.invert() } : a))],
    ];
    for (const [first, changed] of variants) {
      const second = singleMistakes(new SolveSequence(scramble, changed), shapesUsed).find(
        m => m.kind !== 'Extra Alg' && m.kind !== 'Inverse'
      );
      if (!second) continue;
      // Indices in `second` refer to the changed list: map them back.
      const back = (i: number) => (first.kind === 'Extra Alg' && i >= j ? i + 1 : i);
      if (second.kind === 'Missed Alg') {
        return [first, { ...second, before: second.before === null ? null : back(second.before) }];
      }
      return [first, { ...second, alg: back(second.alg) }];
    }
  }
  return null;
}

export type DnfExplanation = {
  reason: DnfReason;
  details: string[];
  algIssues: [idx: number, issue: AlgIssue][];
};

function describeMistake(mistake: Mistake, algs: SolveAlg[]) {
  if (mistake.kind === 'Missed Alg') {
    const where = mistake.before === null ? '' : ` before alg ${mistake.before + 1}`;
    return `An alg was missing${where}: ${describeTransformation(mistake.needed)}`;
  }
  const label = `Alg ${mistake.alg + 1}`;
  const done = describeTransformation(algs[mistake.alg].transformation);
  switch (mistake.kind) {
    case 'Extra Alg':
      return `${label} (${done}) was not needed`;
    case 'Inverse':
      return `${label} was done inverted`;
    case 'Wrong Sticker':
      return `${label} did ${done} but ${describeTransformation(mistake.needed)} was needed (same pieces, wrong orientation)`;
    case 'Wrong Target':
    case 'Wrong Alg':
      return `${label} did ${done} but ${describeTransformation(mistake.needed)} was needed`;
    case 'Bad Execution':
      return `${label} was not executed cleanly; it should have done ${describeTransformation(mistake.needed)}`;
  }
}

const issueFor = (mistake: Mistake): [number, AlgIssue] | null =>
  mistake.kind === 'Missed Alg' ? null : [mistake.alg, mistake.kind];

/**
 * Explains a DNF from the scramble and the algs as executed. Returns null
 * if the solve is actually solved.
 */
export function explainDnf(scramble: KTransformation, algs: SolveAlg[]): DnfExplanation | null {
  const normalised = algs.map(a => ({ ...a, transformation: normalise(a.transformation) }));
  const sequence = new SolveSequence(scramble, normalised);
  if (sequence.solved) return null;
  const shapesUsed = shapesOf(normalised);

  const [single] = singleMistakes(sequence, shapesUsed);
  if (single) {
    const issue = issueFor(single);
    return { reason: single.kind, details: [describeMistake(single, normalised)], algIssues: issue ? [issue] : [] };
  }

  const leftover = sequence.leftover;
  if (isParity(leftover)) {
    return { reason: 'Parity', details: [`Parity was left unsolved: ${describeTransformation(leftover)}`], algIssues: [] };
  }

  const double = doubleMistakes(scramble, normalised, shapesUsed);
  if (double) {
    return {
      reason: 'Multiple Mistakes',
      details: double.map(m => describeMistake(m, normalised)),
      algIssues: double.map(issueFor).filter(issue => issue !== null),
    };
  }

  return { reason: 'Unknown', details: [`Left unsolved: ${describeTransformation(leftover)}`], algIssues: [] };
}
