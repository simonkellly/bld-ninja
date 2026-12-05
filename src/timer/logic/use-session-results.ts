import { useStore } from "@tanstack/react-store";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect } from "react";
import { ResultsStore } from "./result-store";
import { SessionStore } from "./session-store";
import { timerDb } from "./timer-db";

/** Keeps ResultsStore in sync with the solves of the active session. */
export function useSessionResults() {
  const currentSession = useStore(SessionStore, state => state.activeSession);
  const results = useLiveQuery(
    () => timerDb.solves.where('sessionId').equals(currentSession?.id ?? '').toArray(),
    [currentSession?.id]
  );

  useEffect(() => {
    ResultsStore.setState(state => ({
      ...state,
      results: results ?? [],
    }));
  }, [results]);

  return results;
}
