import type { KPuzzle } from 'cubing/kpuzzle';
import type { MoveLike } from '@/algs/logic/alg-matcher';
import { type Axis, BASE, BLOCK_H, type Footprint, grow, GROW_STREAK, resolveDrop, shifted, sizeAlong, type Tier } from './geometry';
import { CommJudge, type Judgement } from './judge';
import { baseFuse, fuseAt, JOLT, MILESTONE, offsetAt, REVIVE_MIN_HEIGHT, slideTimeAt } from './pacing';
import { algChoices, CasePicker } from './picker';
import type { PoolAlg } from './types';

export type StackPhase = 'idle' | 'demo' | 'countdown' | 'play' | 'falling' | 'revive' | 'over';

/** A block that has landed on the tower. */
export type PlacedBlock = {
  id: number;
  floor: number;
  fp: Footprint;
  /** Where it was hovering when it dropped, for the drop animation. */
  from: Footprint;
  caseKey: string;
  landAt: number;
  perfect: boolean;
};

/** The block waiting for its comm: hovering in line with the tower, then sliding off. */
export type ActiveBlock = {
  id: number;
  floor: number;
  pair: PoolAlg;
  axis: Axis;
  dir: 1 | -1;
  spawnedAt: number;
  fuse: number;
  slideTime: number;
  driftStart: number;
  jolt: number;
  joltAt: number;
  wrongs: number;
  choices: PoolAlg[] | null;
};

export type PairTime = { caseKey: string; alg: string; ms: number };

export type StackResult = {
  tapMode: boolean;
  height: number;
  newRecord: boolean;
  blocks: number;
  perfects: number;
  wrongs: number;
  inverses: number;
  bestStreak: number;
  pbs: number;
  /** Cube mode only: average time before the first move, and of the comm itself. */
  avgRecallMs: number | null;
  avgExecMs: number | null;
  /** From the block appearing to it dropping, cube or tap. */
  avgTotalMs: number | null;
  slowest: PairTime[];
  missed: { caseKey: string; alg: string }[];
  /** Fastest recall + execution per pair after this run (cube mode). */
  bests: Record<string, number>;
};

export type StackEvent =
  | { type: 'reset' }
  | { type: 'spawn'; block: ActiveBlock }
  | { type: 'drop'; block: PlacedBlock; cut: Footprint | null; axis: Axis; dir: 1 | -1 }
  | { type: 'land'; block: PlacedBlock; cut: Footprint | null; tier: Tier; streak: number; grew: boolean; pb: boolean }
  | { type: 'wrong'; block: ActiveBlock; did: string; inverse: boolean }
  | { type: 'miss'; fp: Footprint; floor: number; axis: Axis; dir: 1 | -1 }
  | { type: 'reviveOffer'; pair: PoolAlg; seconds: number }
  | { type: 'revived'; block: PlacedBlock }
  | { type: 'milestone'; height: number }
  | { type: 'record'; height: number }
  | { type: 'over'; result: StackResult };

export type StackHooks<E> = {
  /** A comm was completed on the cube: a trainer attempt. */
  onAttempt?: (attempt: { caseKey: string; moves: E[]; execMs: number; retries: number; firstCase: boolean }) => void;
  /** The inverse of the pair was done instead. */
  onInverse?: (caseKey: string) => void;
  onEvent?: (event: StackEvent) => void;
  /** Execution time of a matched comm, in milliseconds. */
  measure?: (moves: E[]) => number;
};

export type RunConfig = {
  pool: PoolAlg[];
  /** Each pair's recent median execution, from the trainer. */
  history?: Map<string, number>;
  /** Recent execution times overall, to pace the fuse. */
  execTimes?: number[];
  tapMode: boolean;
  /** Best height so far, to celebrate passing it. */
  record?: number;
  /** Fastest recall + execution per pair, for personal-best moments. */
  bests?: Map<string, number>;
  rand?: () => number;
};

const DROP_TIME = 0.12;
const COUNTDOWN = 2.4;
const FALL_DELAY = 1.3;
const DEMO_PAIRS = ['UF', 'PJ', 'LB', 'DK', 'MX', 'GT', 'RW', 'CQ'];

const defaultMeasure = (moves: MoveLike[]) => {
  const stamp = (m: MoveLike) => (m as { cubeTimestamp?: number; localTimestamp?: number }).cubeTimestamp ?? (m as { localTimestamp?: number }).localTimestamp ?? 0;
  return moves.length > 1 ? Math.max(0, stamp(moves[moves.length - 1]) - stamp(moves[0])) : 0;
};

/**
 * One game of Stack: the tower, the block waiting for its comm, and the rules
 * that turn comms into drops. It knows nothing about rendering; the renderer
 * reads its state each frame and reacts to its events.
 */
export class StackRun<E extends MoveLike = MoveLike> {
  phase: StackPhase = 'idle';
  t = 0;
  tower: PlacedBlock[] = [];
  active: ActiveBlock | null = null;
  next: PoolAlg | null = null;
  streak = 0;
  revive: { pair: PoolAlg; deadline: number; total: number; choices: PoolAlg[] | null; retries: number } | null = null;
  tapMode = false;

  private hooks: StackHooks<E>;
  private judge: CommJudge<E> | null = null;
  private config: RunConfig = { pool: [], tapMode: false };
  private picker = new CasePicker([]);
  private rand: () => number = Math.random;
  private fuseBase = 3.2;
  private phaseT = 0;
  private timers: { at: number; run: () => void }[] = [];
  private nextId = 1;

  private record = 0;
  private bests = new Map<string, number>();
  private bestStreak = 0;
  private perfects = 0;
  private wrongs = 0;
  private inverses = 0;
  private pbs = 0;
  private placed = 0;
  private stats = new Map<string, { alg: string; total: number; count: number }>();
  private split = { recall: 0, exec: 0, count: 0, total: 0, all: 0 };
  private missed: { caseKey: string; alg: string }[] = [];
  /** Only one second chance per run. */
  private revivedOnce = false;

  constructor(hooks: StackHooks<E> = {}) {
    this.hooks = hooks;
  }

  setHooks(hooks: StackHooks<E>) {
    this.hooks = hooks;
  }

  setPuzzle(puzzle: KPuzzle) {
    this.judge = new CommJudge<E>(puzzle);
    const target = this.currentTarget();
    if (target) this.judge.setTarget(target, this.config.pool);
  }

  // ---------------------------------------------------------------- reading state

  get height() {
    return this.tower.length;
  }

  top(): Footprint {
    return this.tower.length > 0 ? this.tower[this.tower.length - 1].fp : BASE;
  }

  topY() {
    return this.tower.length * BLOCK_H;
  }

  /** How far the active block has slid off the tower right now. */
  offset(block: ActiveBlock = this.active!) {
    return offsetAt(this.t, block.driftStart, block.slideTime, block.jolt);
  }

  /** Where the active block is hovering right now. */
  activeFootprint(): Footprint | null {
    const a = this.active;
    return a ? shifted(this.top(), a.axis, a.dir, this.offset(a)) : null;
  }

  /** 1 when a block appears, falling to 0 as its fuse burns out. */
  fuseLeft(block: ActiveBlock = this.active!) {
    if (!block) return 0;
    return Math.max(0, Math.min(1, (block.driftStart - this.t) / block.fuse));
  }

  countdownLeft() {
    return this.phase === 'countdown' ? Math.max(0, COUNTDOWN - this.phaseT) : 0;
  }

  currentTarget(): PoolAlg | null {
    if (this.phase === 'play') return this.active?.pair ?? null;
    if (this.phase === 'revive') return this.revive?.pair ?? null;
    return null;
  }

  currentChoices(): PoolAlg[] | null {
    if (this.phase === 'play') return this.active?.choices ?? null;
    if (this.phase === 'revive') return this.revive?.choices ?? null;
    return null;
  }

  // ---------------------------------------------------------------- starting

  start(config: RunConfig) {
    this.reset(config);
    this.record = config.record ?? 0;
    this.bests = new Map(config.bests ?? []);
    this.fuseBase = baseFuse(config.execTimes ?? [], config.tapMode);
    this.picker = new CasePicker(config.pool, config.history ?? new Map(), this.rand);
    this.next = this.picker.next();
    this.setPhase('countdown');
  }

  /** The self-playing tower behind the start screen. */
  startDemo(pool: PoolAlg[] = []) {
    this.reset({ pool, tapMode: true });
    for (let i = 0; i < 5; i++) this.placeDemo(0);
    this.setPhase('demo');
    this.spawnDemo();
  }

  private reset(config: RunConfig) {
    this.config = config;
    this.tapMode = config.tapMode;
    this.rand = config.rand ?? Math.random;
    this.t = 0;
    this.timers = [];
    this.tower = [];
    this.active = null;
    this.next = null;
    this.streak = 0;
    this.bestStreak = 0;
    this.perfects = 0;
    this.wrongs = 0;
    this.inverses = 0;
    this.pbs = 0;
    this.placed = 0;
    this.revive = null;
    this.stats = new Map();
    this.split = { recall: 0, exec: 0, count: 0, total: 0, all: 0 };
    this.missed = [];
    this.revivedOnce = false;
    this.judge?.clear();
    this.emit({ type: 'reset' });
  }

  // ---------------------------------------------------------------- input

  /** Tap mode: the player picked the alg belonging to `caseKey`. */
  choose(caseKey: string) {
    const target = this.currentTarget();
    if (!target) return;
    this.handle(caseKey === target.caseKey ? { kind: 'correct', moves: [] } : { kind: 'wrong', caseKey, inverse: caseKey === [...target.caseKey].reverse().join('') }, false);
  }

  /** A move from the smart cube. */
  push(event: E) {
    if (!this.judge || (this.phase !== 'play' && this.phase !== 'revive')) return;
    this.handle(this.judge.push(event, this.t * 1000), true);
  }

  declineRevive() {
    if (this.phase === 'revive') this.gameOver();
  }

  private handle(judgement: Judgement<E> | null, fromCube: boolean) {
    if (!judgement) return;
    if (judgement.kind === 'correct') {
      const execMs = fromCube ? (this.hooks.measure ?? defaultMeasure)(judgement.moves) : null;
      if (this.phase === 'revive') this.reviveSuccess(judgement.moves, execMs);
      else this.correct(judgement.moves, execMs);
    } else {
      if (judgement.inverse) {
        this.inverses++;
        const target = this.currentTarget();
        if (target && fromCube) this.hooks.onInverse?.(target.caseKey);
      }
      if (this.phase === 'revive') this.revive!.retries++;
      else this.wrong(judgement.caseKey, judgement.inverse);
    }
  }

  // ---------------------------------------------------------------- the climb

  private setPhase(phase: StackPhase) {
    this.phase = phase;
    this.phaseT = 0;
  }

  private emit(event: StackEvent) {
    this.hooks.onEvent?.(event);
  }

  private after(seconds: number, run: () => void) {
    this.timers.push({ at: this.t + seconds, run });
  }

  private spawn() {
    const pair = this.next ?? this.picker.next();
    const floor = this.tower.length;
    const fuse = fuseAt(this.fuseBase, floor);
    const block: ActiveBlock = {
      id: this.nextId++,
      floor,
      pair,
      axis: floor % 2 === 0 ? 'z' : 'x',
      dir: this.rand() < 0.5 ? 1 : -1,
      spawnedAt: this.t,
      fuse,
      slideTime: slideTimeAt(floor),
      driftStart: this.t + fuse,
      jolt: 0,
      joltAt: -9,
      wrongs: 0,
      choices: this.tapMode ? algChoices(this.config.pool, pair, 3, this.rand) : null,
    };
    this.active = block;
    this.judge?.setTarget(pair, this.config.pool);
    this.next = this.picker.next();
    this.emit({ type: 'spawn', block });
  }

  private correct(moves: E[], execMs: number | null) {
    const a = this.active;
    if (!a) return;
    const totalMs = Math.round((this.t - a.spawnedAt) * 1000);
    const offset = this.offset(a);
    const top = this.top();
    const drop = resolveDrop(top, a.axis, a.dir, offset);
    if (drop.kind === 'miss') {
      this.miss();
      return;
    }

    // Every cube comm is a trainer attempt; wrong comms on this block count as retries.
    if (execMs !== null) {
      this.hooks.onAttempt?.({ caseKey: a.pair.caseKey, moves, execMs, retries: a.wrongs, firstCase: this.placed === 0 });
      if (a.wrongs === 0) {
        this.split.exec += execMs;
        this.split.recall += Math.max(0, totalMs - execMs);
        this.split.count++;
      }
    }
    this.placed++;
    this.split.total += totalMs;
    this.split.all++;
    const stat = this.stats.get(a.pair.caseKey) ?? { alg: a.pair.alg, total: 0, count: 0 };
    stat.total += totalMs;
    stat.count++;
    this.stats.set(a.pair.caseKey, stat);

    let pb = false;
    if (a.wrongs === 0 && execMs !== null) {
      const best = this.bests.get(a.pair.caseKey);
      if (best !== undefined && totalMs < best) {
        pb = true;
        this.pbs++;
      }
      if (best === undefined || totalMs < best) this.bests.set(a.pair.caseKey, totalMs);
    }

    const perfect = drop.tier === 'PERFECT';
    if (a.wrongs === 0) this.picker.report(a.pair.caseKey, perfect ? 'perfect' : drop.tier === 'GREAT' ? 'ok' : 'slow');
    let placed = drop.placed;
    let grew = false;
    if (perfect) {
      this.perfects++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      if (this.streak % GROW_STREAK === 0 && (placed.w < 1 || placed.d < 1)) {
        placed = grow(placed);
        grew = true;
      }
    } else this.streak = 0;

    const block: PlacedBlock = {
      id: a.id,
      floor: this.tower.length,
      fp: placed,
      from: shifted(top, a.axis, a.dir, offset),
      caseKey: a.pair.caseKey,
      landAt: this.t + DROP_TIME,
      perfect,
    };
    this.tower.push(block);
    this.active = null;
    this.emit({ type: 'drop', block, cut: drop.cut, axis: a.axis, dir: a.dir });
    const streak = this.streak;
    const height = this.tower.length;
    this.after(DROP_TIME, () => {
      this.emit({ type: 'land', block, cut: drop.cut, tier: drop.tier, streak, grew, pb });
      if (height % MILESTONE === 0) this.emit({ type: 'milestone', height });
      if (this.record > 0 && height === this.record + 1) this.emit({ type: 'record', height });
    });
    this.spawn();
  }

  private wrong(did: string, inverse: boolean) {
    const a = this.active;
    if (!a) return;
    a.jolt += JOLT;
    a.driftStart = Math.min(a.driftStart, this.t);
    a.joltAt = this.t;
    a.wrongs++;
    this.wrongs++;
    this.streak = 0;
    this.picker.report(a.pair.caseKey, 'wrong');
    this.addMissed(a.pair);
    this.emit({ type: 'wrong', block: a, did, inverse });
  }

  private addMissed(pair: PoolAlg) {
    if (!this.missed.some(m => m.caseKey === pair.caseKey)) this.missed.push({ caseKey: pair.caseKey, alg: pair.alg });
  }

  /** The block slid clean off the tower before its comm was done. */
  private miss() {
    const a = this.active;
    if (!a) return;
    const fp = shifted(this.top(), a.axis, a.dir, this.offset(a));
    if (a.wrongs === 0) this.picker.report(a.pair.caseKey, 'wrong');
    this.addMissed(a.pair);
    this.active = null;
    this.streak = 0;
    this.judge?.clear();
    this.setPhase('falling');
    this.emit({ type: 'miss', fp, floor: this.tower.length, axis: a.axis, dir: a.dir });
    const pair = a.pair;
    // A miss is a failed try at the case, like a reset in the trainer.
    const retries = a.wrongs + 1;
    this.after(FALL_DELAY, () => {
      if (this.tower.length >= REVIVE_MIN_HEIGHT && !this.revivedOnce) this.offerRevive(pair, retries);
      else this.gameOver();
    });
  }

  private offerRevive(pair: PoolAlg, retries: number) {
    const total = Math.max(4, fuseAt(this.fuseBase, this.tower.length) * 1.6);
    this.revive = { pair, deadline: this.t + total, total, choices: this.tapMode ? algChoices(this.config.pool, pair, 3, this.rand) : null, retries };
    this.judge?.setTarget(pair, this.config.pool);
    this.setPhase('revive');
    this.emit({ type: 'reviveOffer', pair, seconds: total });
  }

  /** Second chance taken: the failed pair lands perfectly and the climb goes on. */
  private reviveSuccess(moves: E[], execMs: number | null) {
    const r = this.revive;
    if (!r) return;
    if (execMs !== null) this.hooks.onAttempt?.({ caseKey: r.pair.caseKey, moves, execMs, retries: r.retries, firstCase: false });
    this.revivedOnce = true;
    this.revive = null;
    const top = this.top();
    const block: PlacedBlock = { id: this.nextId++, floor: this.tower.length, fp: { ...top }, from: { ...top }, caseKey: r.pair.caseKey, landAt: this.t + DROP_TIME, perfect: true };
    this.tower.push(block);
    this.placed++;
    this.emit({ type: 'revived', block });
    this.setPhase('play');
    this.spawn();
  }

  private gameOver() {
    this.judge?.clear();
    this.revive = null;
    this.active = null;
    this.setPhase('over');
    const slowest = [...this.stats]
      .map(([caseKey, s]) => ({ caseKey, alg: s.alg, ms: s.total / s.count }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 5);
    this.emit({
      type: 'over',
      result: {
        tapMode: this.tapMode,
        height: this.tower.length,
        newRecord: this.tower.length > this.record,
        blocks: this.placed,
        perfects: this.perfects,
        wrongs: this.wrongs,
        inverses: this.inverses,
        bestStreak: this.bestStreak,
        pbs: this.pbs,
        avgRecallMs: this.split.count > 0 ? this.split.recall / this.split.count : null,
        avgExecMs: this.split.count > 0 ? this.split.exec / this.split.count : null,
        avgTotalMs: this.split.all > 0 ? this.split.total / this.split.all : null,
        slowest,
        missed: this.missed,
        bests: Object.fromEntries(this.bests),
      },
    });
  }

  // ---------------------------------------------------------------- the demo tower

  private placeDemo(offset: number) {
    const top = this.top();
    const axis: Axis = this.tower.length % 2 === 0 ? 'z' : 'x';
    const drop = resolveDrop(top, axis, 1, offset);
    const fp = drop.kind === 'land' ? (top.w < 0.65 || top.d < 0.65 ? grow(drop.placed, 0.3) : drop.placed) : top;
    const block: PlacedBlock = { id: this.nextId++, floor: this.tower.length, fp, from: shifted(top, axis, 1, offset), caseKey: '', landAt: this.t + DROP_TIME, perfect: offset < 0.05 };
    this.tower.push(block);
    return { block, cut: drop.kind === 'land' ? drop.cut : null, axis, tier: drop.kind === 'land' ? drop.tier : ('CLOSE' as Tier) };
  }

  private spawnDemo() {
    const keys = this.config.pool.length > 0 ? this.config.pool.map(p => p.caseKey) : DEMO_PAIRS;
    const pair = { caseKey: keys[Math.floor(this.rand() * keys.length)], alg: '' };
    const floor = this.tower.length;
    this.active = { id: this.nextId++, floor, pair, axis: floor % 2 === 0 ? 'z' : 'x', dir: 1, spawnedAt: this.t, fuse: 1.1, slideTime: 5, driftStart: this.t + 1.1, jolt: 0, joltAt: -9, wrongs: 0, choices: null };
    this.emit({ type: 'spawn', block: this.active });
  }

  private updateDemo() {
    const a = this.active;
    if (!a || this.t - a.spawnedAt < 1.3) return;
    if (this.tower.length >= 16) {
      this.startDemo(this.config.pool);
      return;
    }
    const offset = this.offset(a);
    const { block, cut, axis, tier } = this.placeDemo(offset);
    this.active = null;
    this.emit({ type: 'drop', block, cut, axis, dir: 1 });
    this.after(DROP_TIME, () => this.emit({ type: 'land', block, cut, tier, streak: tier === 'PERFECT' ? 1 : 0, grew: false, pb: false }));
    this.spawnDemo();
  }

  // ---------------------------------------------------------------- time

  update(dt: number) {
    dt = Math.min(Math.max(dt, 0), 0.05);
    this.t += dt;
    this.phaseT += dt;
    const due = this.timers.filter(timer => timer.at <= this.t);
    this.timers = this.timers.filter(timer => timer.at > this.t);
    for (const timer of due) timer.run();

    switch (this.phase) {
      case 'demo':
        this.updateDemo();
        break;
      case 'countdown':
        if (this.phaseT >= COUNTDOWN) {
          this.setPhase('play');
          this.spawn();
        }
        break;
      case 'play': {
        this.handle(this.judge?.tick(this.t * 1000) ?? null, true);
        const a = this.active;
        if (a && this.offset(a) >= sizeAlong(this.top(), a.axis)) this.miss();
        break;
      }
      case 'revive':
        this.handle(this.judge?.tick(this.t * 1000) ?? null, true);
        if (this.revive && this.t >= this.revive.deadline) this.gameOver();
        break;
    }
  }
}
