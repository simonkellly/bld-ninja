import { Store } from "@tanstack/react-store";
import { ALG_SETS, getAlgs, type Alg, type AlgSet } from "@/algs/logic/algs";
import { isCaseSelected, pickSlowCases, algCaseKey } from "@/algs/logic/alg-stats";
import { persistStore, readStorage } from "@/lib/storage";

type AlgStore = {
  currentAlgs: Alg[] | null;
  currentAlgIdx: number;
  retries: number;
  currentSet: AlgSet;
  selectedCases: string[];
  trainInverses: boolean;
  chunkSize: number;
  algs: Alg[];
}

const SETTINGS_KEY = 'bldninja.algs.settings';

type PersistedSettings = Pick<AlgStore, 'currentSet' | 'selectedCases' | 'trainInverses' | 'chunkSize'>;

const saved = readStorage<Partial<PersistedSettings>>(SETTINGS_KEY, {});

export const AlgStore = new Store<AlgStore>({
  currentAlgs: null,
  currentAlgIdx: 0,
  retries: 0,
  currentSet: ALG_SETS.find(set => set === saved.currentSet) ?? ALG_SETS[0],
  selectedCases: Array.isArray(saved.selectedCases) ? saved.selectedCases : [],
  trainInverses: saved.trainInverses ?? true,
  chunkSize: saved.chunkSize ?? 4,
  algs: [],
});

persistStore(AlgStore, SETTINGS_KEY, ({ currentSet, selectedCases, trainInverses, chunkSize }): PersistedSettings => ({
  currentSet,
  selectedCases,
  trainInverses,
  chunkSize,
}));

export async function getAlgsForState() {
  const startSet = AlgStore.state.currentSet;
  const algs = await getAlgs(startSet);
  if (startSet !== AlgStore.state.currentSet) return;
  AlgStore.setState((prev) => ({ ...prev, algs: algs }));
}

getAlgsForState();

export function setCurrentSet(set: AlgSet) {
  AlgStore.setState((prev) => ({ ...prev, currentSet: set, algs: [] }));
  getAlgsForState();
}

function startAlgs(currentAlgs: Alg[] | null) {
  AlgStore.setState((prev) => ({ ...prev, currentAlgs, currentAlgIdx: 0, retries: 0 }));
}

export function nextAlgs() {
  const { algs, selectedCases, trainInverses, chunkSize } = AlgStore.state;
  const validCases = algs.filter(alg => isCaseSelected(algCaseKey(alg), selectedCases, trainInverses));
  if (selectedCases.length === 0 || validCases.length === 0) {
    startAlgs(null);
    return;
  }
  startAlgs(Array.from({ length: chunkSize }, () => validCases[Math.floor(Math.random() * validCases.length)]));
}

export function trainSlowCases(rankedCases: [string, number][]) {
  const { algs, chunkSize } = AlgStore.state;
  startAlgs(pickSlowCases(rankedCases, algs, chunkSize));
}
