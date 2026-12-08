import { Store } from '@tanstack/react-store';
import { persistStore, readStorage } from '@/lib/storage';

type StackRecords = {
  best: Record<string, number>;
  runs: number;
  muted: boolean;
  pairBests: Record<string, number>;
};

const KEY = 'bldninja.stack';
const saved = readStorage<Partial<StackRecords>>(KEY, {});

export const StackRecordsStore = new Store<StackRecords>({
  best: saved.best ?? {},
  runs: saved.runs ?? 0,
  muted: saved.muted ?? false,
  pairBests: saved.pairBests ?? {},
});

persistStore(StackRecordsStore, KEY, state => state);

export function pairBestsFor(set: string) {
  const prefix = `${set}:`;
  return new Map(
    Object.entries(StackRecordsStore.state.pairBests)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, ms]) => [key.slice(prefix.length), ms]),
  );
}

export function saveRun(recordKey: string, set: string, height: number, bests: Map<string, number>) {
  StackRecordsStore.setState(state => {
    const pairBests = { ...state.pairBests };
    for (const [caseKey, ms] of bests) {
      const key = `${set}:${caseKey}`;
      if (pairBests[key] === undefined || ms < pairBests[key]) pairBests[key] = ms;
    }
    return { ...state, runs: state.runs + 1, best: { ...state.best, [recordKey]: Math.max(state.best[recordKey] ?? 0, height) }, pairBests };
  });
}
