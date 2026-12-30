import { createStore } from './store.ts';

/** Настройка, которая живёт в этом браузере. */
export function createSavedValue(key: string) {
  const store = createStore(localStorage.getItem(key));
  return {
    get: store.get,
    use: store.use,
    set(value: string) {
      localStorage.setItem(key, value);
      store.set(value);
    },
  };
}
