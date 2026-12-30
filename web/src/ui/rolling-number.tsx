import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { smooth } from './motion.ts';
import styles from './rolling-number.module.css';

const formatter = new Intl.NumberFormat('ru');
export const formatNumber = (value: number) => formatter.format(value);

/** Число, в котором меняются только те цифры, что действительно изменились. */
export function RollingNumber({ value }: { value: number }) {
  const [shown, setShown] = useState({ value, direction: 1 });
  if (shown.value !== value) {
    setShown({ value, direction: value > shown.value ? 1 : -1 });
  }
  const { direction } = shown;

  const digits = formatNumber(value).split('');
  return (
    <span className={styles.number}>
      <span className="visually-hidden">{digits.join('')}</span>
      {digits.map((digit, index) => (
        <span key={digits.length - index} className={styles.slot} aria-hidden>
          <AnimatePresence initial={false} mode="popLayout" custom={direction}>
            <motion.span
              key={digit}
              custom={direction}
              variants={{
                enter: (way: number) => ({ y: `${way * 70}%`, opacity: 0 }),
                shown: { y: 0, opacity: 1 },
                leave: (way: number) => ({ y: `${way * -70}%`, opacity: 0 }),
              }}
              initial="enter"
              animate="shown"
              exit="leave"
              transition={smooth}
            >
              {digit}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}
