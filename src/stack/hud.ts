import { Store } from '@tanstack/react-store';
import type { StackPhase, StackResult, StackRun } from './model/run';

export type StackHud = {
  phase: StackPhase;
  height: number;
  streak: number;
  /** Seconds left on the countdown, rounded up, or null. */
  countdown: number | null;
  next: string | null;
  tapMode: boolean;
  /** The pair whose comm was done instead, shown briefly. */
  wrong: { did: string; inverse: boolean; key: number } | null;
  reviving: boolean;
  result: StackResult | null;
};

const INITIAL: StackHud = { phase: 'idle', height: 0, streak: 0, countdown: null, next: null, tapMode: false, wrong: null, reviving: false, result: null };

export const StackHudStore = new Store<StackHud>(INITIAL);

/** Phases where the upcoming pair is shown; a miss and its revive keep it, since the climb resumes with it. */
const SHOWS_NEXT = new Set<StackPhase>(['countdown', 'play', 'falling', 'revive']);

let signature = '';
let wrong: StackHud['wrong'] = null;
let wrongUntil = 0;
let result: StackResult | null = null;

export function flashWrong(did: string, inverse: boolean, now: number) {
  wrong = { did, inverse, key: now };
  wrongUntil = now + 1.6;
}

export function setResult(next: StackResult | null) {
  result = next;
}

/** Copies what the overlays need from the run, only notifying React when it changes. */
export function publishHud(run: StackRun) {
  const hud: StackHud = {
    phase: run.phase,
    height: run.height,
    streak: run.streak,
    countdown: run.phase === 'countdown' ? Math.max(1, Math.ceil(run.countdownLeft() / 0.8)) : null,
    next: SHOWS_NEXT.has(run.phase) ? (run.next?.caseKey ?? null) : null,
    tapMode: run.tapMode,
    wrong: wrong && run.t < wrongUntil ? wrong : null,
    reviving: run.phase === 'revive',
    result,
  };
  const next = JSON.stringify(hud);
  if (next === signature) return;
  signature = next;
  StackHudStore.setState(() => hud);
}

export function resetHud() {
  wrong = null;
  result = null;
  signature = '';
}
