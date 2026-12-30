import { createSavedValue } from '../ui/saved-value.ts';
import { createStore } from '../ui/store.ts';

const lastPlayed = createSavedValue('last-intro');

/** Заставка идёт раз в день, при первом открытии главного экрана. */
export const intro = createStore(shouldPlay());

export function playIntro() {
  if (!prefersReducedMotion()) intro.set(true);
}

export function finishIntro() {
  lastPlayed.set(currentDay());
  intro.set(false);
}

function shouldPlay(): boolean {
  return (
    window.location.pathname === '/' &&
    !prefersReducedMotion() &&
    lastPlayed.get() !== currentDay()
  );
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function currentDay(): string {
  return new Date().toLocaleDateString('sv-SE');
}
