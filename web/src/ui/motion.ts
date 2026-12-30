import type { Transition } from 'motion/react';

/** Две пружины на всё приложение: движение получается единым. */

/** Обычные перемещения, без отскока. */
export const smooth: Transition = { type: 'spring', bounce: 0, duration: 0.4 };

/** Живой отклик на нажатие и бросок. */
export const lively: Transition = {
  type: 'spring',
  bounce: 0.25,
  duration: 0.5,
};
