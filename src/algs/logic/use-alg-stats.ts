import { useStore } from "@tanstack/react-store";
import { useMemo } from "react";
import { cachedQuery } from "@/lib/db-cache";
import type { AlgSet } from "@/sheets/model/sets";
import { algDb } from "./alg-db";
import { AlgStore } from "./alg-store";
import { filterAttemptsForSelection, rankCases, speedDistribution, speedRangeStart, type SpeedRange } from "./alg-stats";

const setAttempts = cachedQuery([[algDb, "algAttempts"]], (set: AlgSet) => algDb.algAttempts.where("set").equals(set).sortBy("timestamp"));

export function useSetAttempts() {
  return setAttempts.use(useStore(AlgStore, state => state.currentSet));
}

function useSelectedAttempts() {
  const attempts = useSetAttempts();
  const selected = useStore(AlgStore, state => state.selectedCases);
  const inverse = useStore(AlgStore, state => state.trainInverses);
  return useMemo(() => attempts && filterAttemptsForSelection(attempts, selected, inverse), [attempts, selected, inverse]);
}

export function useRankedCases(useMedian = true) {
  const attempts = useSelectedAttempts();
  return useMemo(() => rankCases(attempts ?? [], useMedian), [attempts, useMedian]);
}

export function useSpeedStats(range: SpeedRange) {
  const attempts = useSelectedAttempts();
  const algs = useStore(AlgStore, state => state.algs);
  const selected = useStore(AlgStore, state => state.selectedCases);
  const inverse = useStore(AlgStore, state => state.trainInverses);
  return useMemo(() => {
    const since = speedRangeStart(range);
    const inRange = (attempts ?? []).filter(attempt => attempt.timestamp > since);
    return { hasData: inRange.length > 0, ...speedDistribution(inRange, algs, selected, inverse) };
  }, [attempts, range, algs, selected, inverse]);
}
