import { useEffect, useState } from 'react';
import type { AlgSet } from '@/sheets/model/sets';
import { getTrainerCases } from './algs';

const lookups = new Map<AlgSet, Promise<Map<string, string>>>();

function loadLookup(set: AlgSet) {
  let lookup = lookups.get(set);
  if (!lookup) {
    lookup = getTrainerCases(set).then(cases => new Map(cases.flatMap(c => (c.alg ? [[c.key, c.alg] as const] : []))));
    lookup.catch(() => lookups.delete(set));
    lookups.set(set, lookup);
  }
  return lookup;
}

/** Letter pair → algorithm for a set, once its algs have loaded. */
export function useAlgLookup(set: AlgSet | null) {
  const [loaded, setLoaded] = useState<{ set: AlgSet; lookup: Map<string, string> } | null>(null);
  useEffect(() => {
    if (!set) return;
    let cancelled = false;
    loadLookup(set).then(
      lookup => !cancelled && setLoaded({ set, lookup }),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [set]);
  return loaded?.set === set ? loaded.lookup : null;
}
