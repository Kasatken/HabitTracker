import { createStore } from './store.ts';

const store = createStore('');

/** Произносит итог действия для тех, кто не видит анимацию. */
export const announce = store.set;

export function Announcer() {
  return (
    <p className="visually-hidden" role="status">
      {store.use()}
    </p>
  );
}
