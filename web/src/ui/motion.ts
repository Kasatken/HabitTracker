import type { Transition } from 'motion/react';

/** Две пружины на всё приложение: движение получается единым. */

/** Обычные перемещения, без отскока. */
export const smooth: Transition = { type: 'spring', bounce: 0, duration: 0.4 };

/** Отрицательный отступ закрывает промежуток до соседа: у колонки он 16px. */
const folded = { opacity: 0, height: 0, marginBottom: -16, overflow: 'hidden' };

/** Блок раскрывается и складывается, а всё под ним плавно едет следом. */
export const unfold = {
  initial: folded,
  animate: {
    opacity: 1,
    height: 'auto',
    marginBottom: 0,
    transitionEnd: { overflow: 'visible' },
  },
  exit: folded,
  transition: smooth,
};

/** Живой отклик на нажатие и бросок. */
export const lively: Transition = {
  type: 'spring',
  bounce: 0.25,
  duration: 0.5,
};
