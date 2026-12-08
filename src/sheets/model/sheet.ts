import { Alg } from 'cubing/alg';
import type { AlgAttempt } from '@/algs/logic/alg-db';
import type { Solve } from '@/timer/logic/timer-db';
import { caseId, casesOf, inverseOf, type Case, type CaseId } from './cases';
import { defaultSheet } from './default-sheets';
import type { CaseIdentifier } from './identify';
import type { SheetAlgs } from './sheet-csv';
import type { AlgSet } from './sets';
import { caseUsage, movesOf, mostUsedAlgs, solveExecutions, trainerExecutions, type CaseUsage } from './usage';

/** An alg the solver chose for a case, overriding the one picked from their solves. */
export type SheetPick = { set: AlgSet; caseId: CaseId; alg: string; updatedAt: number };

/** Where a case's alg comes from: chosen by the solver, their most used, or the default sheet. */
export type CellSource = 'pinned' | 'used' | 'default';

export type Cell = {
  alg: string;
  source: CellSource;
  /** Set when the alg is the inverse of the alg for this case, the opposite letter pair. */
  inverted: boolean;
};

/** The solver's sheet in layers, one per source, before any case is resolved. */
export type SheetModel = Record<CellSource, SheetAlgs> & {
  set: AlgSet;
  usage: CaseUsage;
  /** How many clean executions the solver's algs were read from. */
  executions: { solves: number; trainer: number };
};

const invert = (alg: string) => new Alg(alg).invert().toString();

type Lookup<S extends CellSource> = readonly (readonly [S, boolean])[];

/**
 * Lookup order for a case: the solver's own algs before the default sheet, and
 * for each, the case itself before inverting the alg for its opposite pair.
 */
const LOOKUPS = [
  ['pinned', false],
  ['used', false],
  ['pinned', true],
  ['used', true],
  ['default', false],
  ['default', true],
] as const satisfies Lookup<CellSource>;

const DEFAULT_LOOKUPS = [
  ['default', false],
  ['default', true],
] as const satisfies Lookup<'default'>;

function firstCell<S extends CellSource>(layers: Record<S, SheetAlgs>, c: Case, lookups: Lookup<S>): Cell | null {
  for (const [source, inverted] of lookups) {
    const alg = layers[source].get(caseId(inverted ? inverseOf(c) : c));
    if (alg) return { alg: inverted ? invert(alg) : alg, source, inverted };
  }
  return null;
}

type SheetData = { solves: readonly Solve[]; attempts: readonly AlgAttempt[]; picks: readonly SheetPick[] };

export function buildSheet(set: AlgSet, { solves, attempts, picks }: SheetData, identify: CaseIdentifier): SheetModel {
  const defaults = defaultSheet(set);
  const executions = [...solveExecutions(solves, identify), ...trainerExecutions(attempts, identify)].filter(e => e.set === set);
  const usage = caseUsage(executions, c => firstCell({ default: defaults }, c, DEFAULT_LOOKUPS)?.alg);
  return {
    set,
    pinned: new Map(picks.filter(pick => pick.set === set).map(pick => [pick.caseId, pick.alg])),
    used: mostUsedAlgs(usage),
    default: defaults,
    usage,
    executions: {
      solves: executions.filter(e => e.from === 'solve').length,
      trainer: executions.filter(e => e.from === 'trainer').length,
    },
  };
}

/**
 * How a case stands against the default sheet: the solver does the default's
 * alg, does something else, or has not done it yet (whether or not the default
 * sheet has an alg for it).
 */
export type CaseStatus = 'same' | 'changed' | 'unseen';

export const CASE_STATUSES = ['same', 'changed', 'unseen'] as const satisfies readonly CaseStatus[];

export type SheetEntry = {
  case: Case;
  /** The alg the sheet gives the case, the default sheet's when the solver has none. */
  cell: Cell | null;
  /** The default sheet's alg for the case, to compare against. */
  defaultAlg: string | null;
  status: CaseStatus;
};

function statusOf(cell: Cell | null, defaultAlg: string | null): CaseStatus {
  if (!cell || cell.source === 'default') return 'unseen';
  return defaultAlg !== null && movesOf(defaultAlg) === movesOf(cell.alg) ? 'same' : 'changed';
}

export function resolveEntry(sheet: SheetModel, c: Case): SheetEntry {
  const cell = firstCell(sheet, c, LOOKUPS);
  const defaultAlg = firstCell(sheet, c, DEFAULT_LOOKUPS)?.alg ?? null;
  return { case: c, cell, defaultAlg, status: statusOf(cell, defaultAlg) };
}

/** Every case of the sheet, resolved once for display, training or export. */
export type ResolvedSheet = ReadonlyMap<CaseId, SheetEntry>;

export const resolveSheet = (sheet: SheetModel): ResolvedSheet => new Map(casesOf(sheet.set).map(c => [caseId(c), resolveEntry(sheet, c)]));

/** The alg to show for a case: none for one the solver has not done when default algs are hidden. */
export const shownCell = (entry: SheetEntry, showDefaults: boolean) => (showDefaults || entry.status !== 'unseen' ? entry.cell : null);

export function statusCounts(resolved: ResolvedSheet): Record<CaseStatus, number> {
  const counts: Record<CaseStatus, number> = { same: 0, changed: 0, unseen: 0 };
  for (const entry of resolved.values()) counts[entry.status]++;
  return counts;
}
