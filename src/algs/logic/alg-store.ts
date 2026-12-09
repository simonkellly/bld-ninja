import { Store } from "@tanstack/react-store";
import { getTrainerCases, type TrainerCase } from "@/algs/logic/algs";
import { ALG_SETS, type AlgSet } from "@/sheets/model/sets";
import { isCaseSelected, pickSlowCases } from "@/algs/logic/alg-stats";
import { persistStore, readStorage } from "@/lib/storage";
import { STORAGE_LETTERS } from "@/lib/cube/letter-scheme";

export type Drill = { label: string; keys: readonly string[]; once: boolean };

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
  showAlg: boolean;
  algs: TrainerCase[];
  drill: Drill | null;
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

export const MAX_CHUNK = 6;

const updateAlgs = (patch: Partial<AlgStore>) => AlgStore.setState((prev) => ({ ...prev, ...patch }));

export const setShowAlg = (showAlg: boolean) => updateAlgs({ showAlg });
export const setSelectedCases = (selectedCases: string[]) => updateAlgs({ selectedCases });
export const selectAllCases = () => updateAlgs({ selectedCases: [...new Set(Object.values(STORAGE_LETTERS))] });
export const setTrainInverses = (trainInverses: boolean) => updateAlgs({ trainInverses });
export const setChunkSize = (chunkSize: number) => updateAlgs({ chunkSize: Math.max(1, Math.min(MAX_CHUNK, chunkSize)) });

export async function loadAlgs() {
  const startSet = AlgStore.state.currentSet;
  const algs = await getTrainerCases(startSet);
  if (startSet !== AlgStore.state.currentSet || algs === AlgStore.state.algs) return;
  const byKey = new Map(algs.map(alg => [alg.key, alg]));
  AlgStore.setState((prev) => ({ ...prev, algs, currentAlgs: prev.currentAlgs?.map(alg => byKey.get(alg.key) ?? alg) ?? null }));
}

setTimeout(loadAlgs, 1500);

export function setCurrentSet(set: AlgSet) {
  AlgStore.setState((prev) => ({ ...prev, currentSet: set, algs: [], drill: null }));
  loadAlgs();
}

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

export const endDrill = () => updateAlgs({ drill: null, drillLeft: [] });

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
