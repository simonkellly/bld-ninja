export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed: T = JSON.parse(raw);
    return parsed;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

type Subscribable<S> = { readonly state: S; subscribe(listener: () => void): () => void };

export function persistStore<S, T>(store: Subscribable<S>, key: string, select: (state: S) => T) {
  let saved = JSON.stringify(select(store.state));
  store.subscribe(() => {
    const next = JSON.stringify(select(store.state));
    if (next === saved) return;
    saved = next;
    writeStorage(key, select(store.state));
  });
}
