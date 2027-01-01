import { createStore } from './store.ts';

/** Настройка, которая живёт в этом браузере. */
export function createSavedValue(key: string) {
  const store = createStore(localStorage.getItem(key));
  // Трекер могли открыть в двух вкладках сразу.
  window.addEventListener('storage', (event) => {
    if (event.key === key) store.set(event.newValue);
  });
  return {
    get: store.get,
    use: store.use,
    set(value: string) {
      localStorage.setItem(key, value);
      store.set(value);
    },
  };
}
