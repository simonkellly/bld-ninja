import { useEffect, useState } from 'react';
import type { AlgSet } from '@/sheets/model/sets';
import { getTrainerCases } from './algs';

export function useAlgLookup(set: AlgSet) {
  const [loaded, setLoaded] = useState<{ set: AlgSet; lookup: Map<string, string> } | null>(null);
  useEffect(() => {
    let cancelled = false;
    getTrainerCases(set).then(
      cases => {
        if (!cancelled) setLoaded({ set, lookup: new Map(cases.flatMap(c => (c.alg ? [[c.key, c.alg] as const] : []))) });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [set]);
  return loaded?.set === set ? loaded.lookup : null;
}
