import { Store, useStore } from '@tanstack/react-store';
import type Dexie from 'dexie';
import { useEffect, useState } from 'react';

const TableVersions = new Store<Record<string, number>>({});

export function trackChanges(db: Dexie) {
  db.use({
    stack: 'dbcore',
    name: 'track-changes',
    create: down => ({
      ...down,
      table: name => {
        const table = down.table(name);
        const key = `${db.name}.${name}`;
        return {
          ...table,
          mutate: request =>
            table.mutate(request).then(result => {
              TableVersions.setState(versions => ({ ...versions, [key]: (versions[key] ?? 0) + 1 }));
              return result;
            }),
        };
      },
    }),
  });
}

type TableRef = readonly [db: Dexie, table: string];

export function cachedQuery<K, T>(tables: readonly TableRef[], load: (key: K) => Promise<T>) {
  const cache = new Map<K, { version: string; promise: Promise<T> }>();
  const versionOf = (versions: Record<string, number>) => tables.map(([db, table]) => versions[`${db.name}.${table}`] ?? 0).join(':');

  function get(key: K): Promise<T> {
    const version = versionOf(TableVersions.state);
    const cached = cache.get(key);
    if (cached?.version === version) return cached.promise;
    const promise = load(key);
    cache.set(key, { version, promise });
    promise.catch(() => {
      if (cache.get(key)?.promise === promise) cache.delete(key);
    });
    return promise;
  }

  function use(key: K): T | undefined {
    const version = useStore(TableVersions, versionOf);
    const [loaded, setLoaded] = useState<{ key: K; value: T } | null>(null);
    useEffect(() => {
      let cancelled = false;
      get(key).then(
        value => {
          if (!cancelled) setLoaded({ key, value });
        },
        error => console.error(error),
      );
      return () => {
        cancelled = true;
      };
    }, [key, version]);
    return loaded?.key === key ? loaded.value : undefined;
  }

  return { get, use };
}
