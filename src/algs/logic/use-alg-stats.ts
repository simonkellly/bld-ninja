import { useStore } from "@tanstack/react-store";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { algDb } from "./alg-db";
import { AlgStore } from "./alg-store";
import { filterAttemptsForSelection, rankCases, speedDistribution, speedRangeStart, type SpeedRange } from "./alg-stats";

/** Attempts for the current alg set, oldest first. */
export function useSetAttempts() {
  const currentSet = useStore(AlgStore, state => state.currentSet);
  return useLiveQuery(() => algDb.algAttempts.where("set").equals(currentSet).sortBy("timestamp"), [currentSet]);
}

/** Selected cases of the current set, fastest first. */
export function useRankedCases(useMedian = true) {
  const attempts = useSetAttempts();
  const selected = useStore(AlgStore, state => state.selectedCases);
  const inverse = useStore(AlgStore, state => state.trainInverses);
  return useMemo(
    () => rankCases(filterAttemptsForSelection(attempts ?? [], selected, inverse), useMedian),
    [attempts, selected, inverse, useMedian]
  );
}

export function useSpeedStats(range: SpeedRange) {
  const algs = useStore(AlgStore, state => state.algs);
  const inverse = useStore(AlgStore, state => state.trainInverses);
  const selected = useStore(AlgStore, state => state.selectedCases);
  const currentSet = useStore(AlgStore, state => state.currentSet);

  const attempts = useLiveQuery(() => {
    const since = speedRangeStart(range);
    return algDb.algAttempts
      .where("set").equals(currentSet)
      .and(attempt => attempt.timestamp > since)
      .toArray()
      .then(all => filterAttemptsForSelection(all, selected, inverse));
  }, [currentSet, range, selected, inverse]);

  return { hasData: !!attempts && attempts.length > 0, ...speedDistribution(attempts ?? [], algs, selected, inverse) };
}
