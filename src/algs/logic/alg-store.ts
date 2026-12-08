import { Store } from "@tanstack/react-store";
import { getTrainerCases, type TrainerCase } from "@/algs/logic/algs";
import { ALG_SETS, type AlgSet } from "@/sheets/model/sets";
import { isCaseSelected, pickSlowCases } from "@/algs/logic/alg-stats";
import { persistStore, readStorage } from "@/lib/storage";

/**
 * Cases sent from the sheet to train in place of the chosen letters, until
 * stopped. A drill `once` works through its cases in order, each leaving once
 * it is done (how a solver fills in the cases they have not done yet); other
 * drills draw their cases at random, as letters do.
 */
export type Drill = { label: string; keys: readonly string[]; once: boolean };

/** "Not done · 12 left" for a drill worked through once, "Changed · 4" for one drawn at random. */
export function drillName(drill: Drill, left: number) {
  if (drill.once) return `${drill.label} · ${left} left`;
  return drill.keys.length > 1 ? `${drill.label} · ${drill.keys.length}` : drill.label;
}

type AlgStore = {
  currentAlgs: TrainerCase[] | null;
  currentAlgIdx: number;
  retries: number;
  currentSet: AlgSet;
  selectedCases: string[];
  trainInverses: boolean;
  chunkSize: number;
  /** Show the sheet's alg under the case being trained. */
  showAlg: boolean;
  algs: TrainerCase[];
  drill: Drill | null;
  /** The cases a `once` drill has still to do, in the order they come up. */
  drillLeft: string[];
}

const SETTINGS_KEY = 'bldninja.algs.settings';

type PersistedSettings = Pick<AlgStore, 'currentSet' | 'selectedCases' | 'trainInverses' | 'chunkSize' | 'showAlg' | 'drill' | 'drillLeft'>;

const saved = readStorage<Partial<PersistedSettings>>(SETTINGS_KEY, {});

export const AlgStore = new Store<AlgStore>({
  currentAlgs: null,
  currentAlgIdx: 0,
  retries: 0,
  currentSet: ALG_SETS.find(set => set === saved.currentSet) ?? ALG_SETS[0],
  selectedCases: Array.isArray(saved.selectedCases) ? saved.selectedCases : [],
  trainInverses: saved.trainInverses ?? true,
  chunkSize: saved.chunkSize ?? 4,
  showAlg: saved.showAlg ?? false,
  algs: [],
  // A drill carries on where it was left, so a long list can be worked through over several sessions.
  drill: Array.isArray(saved.drill?.keys) ? saved.drill : null,
  drillLeft: Array.isArray(saved.drillLeft) ? saved.drillLeft : [],
});

persistStore(AlgStore, SETTINGS_KEY, ({ currentSet, selectedCases, trainInverses, chunkSize, showAlg, drill, drillLeft }): PersistedSettings => ({
  currentSet,
  selectedCases,
  trainInverses,
  chunkSize,
  showAlg,
  drill,
  drillLeft,
}));

export const setShowAlg = (showAlg: boolean) => AlgStore.setState((prev) => ({ ...prev, showAlg }));

/** Reads the current set's cases from the solver's sheet, which changes as they solve and train. */
export async function loadAlgs() {
  const startSet = AlgStore.state.currentSet;
  const algs = await getTrainerCases(startSet);
  if (startSet !== AlgStore.state.currentSet) return;
  AlgStore.setState((prev) => ({ ...prev, algs }));
}

loadAlgs();

export function setCurrentSet(set: AlgSet) {
  AlgStore.setState((prev) => ({ ...prev, currentSet: set, algs: [], drill: null }));
  loadAlgs();
}

/** Trains exactly these cases, e.g. the ones a solver has not done yet, until the drill is stopped. */
export function trainCases(set: AlgSet, drill: Drill) {
  AlgStore.setState((prev) => ({
    ...prev,
    drill,
    drillLeft: drill.once ? [...drill.keys] : [],
    currentSet: set,
    currentAlgs: null,
    algs: set === prev.currentSet ? prev.algs : [],
  }));
  loadAlgs();
}

export const endDrill = () => AlgStore.setState((prev) => ({ ...prev, drill: null, drillLeft: [] }));

/** Marks a case of a `once` drill done, so it does not come up again. */
export const completeDrillCase = (key: string) =>
  AlgStore.setState((prev) => (prev.drill?.once ? { ...prev, drillLeft: prev.drillLeft.filter(k => k !== key) } : prev));

function startAlgs(currentAlgs: TrainerCase[] | null) {
  AlgStore.setState((prev) => ({ ...prev, currentAlgs, currentAlgIdx: 0, retries: 0 }));
}

export function nextAlgs() {
  const { algs, selectedCases, trainInverses, chunkSize, drill, drillLeft } = AlgStore.state;
  if (drill?.once) {
    const byKey = new Map(algs.map(alg => [alg.key, alg]));
    const chunk = drillLeft.flatMap(key => byKey.get(key) ?? []).slice(0, chunkSize);
    startAlgs(chunk.length > 0 ? chunk : null);
    return;
  }
  const validCases = drill
    ? algs.filter(alg => drill.keys.includes(alg.key))
    : algs.filter(alg => isCaseSelected(alg.key, selectedCases, trainInverses));
  if (validCases.length === 0) {
    startAlgs(null);
    return;
  }
  startAlgs(Array.from({ length: chunkSize }, () => validCases[Math.floor(Math.random() * validCases.length)]));
}

/** Moves on without finishing the cases shown; in a `once` drill they go to the back of the list. */
export function skipAlgs() {
  const shown = new Set(AlgStore.state.currentAlgs?.map(alg => alg.key));
  AlgStore.setState((prev) => ({
    ...prev,
    drillLeft: [...prev.drillLeft.filter(key => !shown.has(key)), ...prev.drillLeft.filter(key => shown.has(key))],
  }));
  nextAlgs();
}

export function trainSlowCases(rankedCases: [string, number][]) {
  const { algs, chunkSize } = AlgStore.state;
  startAlgs(pickSlowCases(rankedCases, algs, chunkSize));
}
