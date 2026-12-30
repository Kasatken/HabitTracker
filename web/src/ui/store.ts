import { useSyncExternalStore } from 'react';

/** Крошечное общее состояние: менять можно откуда угодно, экран обновится сам. */
export function createStore<T>(initial: T) {
  let current = initial;
  const listeners = new Set<() => void>();

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    set: (next: T) => {
      current = next;
      listeners.forEach((notify) => notify());
    },
    get: () => current,
    use: () => useSyncExternalStore(subscribe, () => current),
  };
}
