import { Store } from '@tanstack/react-store';
import { COUNTDOWN_STEP, type StackPhase, type StackResult, type StackRun } from './model/run';

export type StackHud = {
  phase: StackPhase;
  height: number;
  streak: number;
  countdown: number | null;
  next: string | null;
  tapMode: boolean;
  wrong: { did: string; inverse: boolean; key: number } | null;
  result: StackResult | null;
};

const INITIAL: StackHud = { phase: 'idle', height: 0, streak: 0, countdown: null, next: null, tapMode: false, wrong: null, result: null };

export const StackHudStore = new Store<StackHud>(INITIAL);

const KEYS = Object.keys(INITIAL) as (keyof StackHud)[];

const SHOWS_NEXT = new Set<StackPhase>(['countdown', 'play', 'falling', 'revive']);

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

export function publishHud(run: StackRun) {
  const hud: StackHud = {
    phase: run.phase,
    height: run.height,
    streak: run.streak,
    countdown: run.phase === 'countdown' ? Math.max(1, Math.ceil(run.countdownLeft() / COUNTDOWN_STEP)) : null,
    next: SHOWS_NEXT.has(run.phase) ? (run.next?.caseKey ?? null) : null,
    tapMode: run.tapMode,
    wrong: wrong && run.t < wrongUntil ? wrong : null,
    result,
  };
  const current = StackHudStore.state;
  if (KEYS.every(key => hud[key] === current[key])) return;
  StackHudStore.setState(() => hud);
}

export function resetHud() {
  wrong = null;
  result = null;
}
