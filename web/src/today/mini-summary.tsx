import type { HabitCard } from '@contract';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { createPortal } from 'react-dom';
import { isClosed } from '../api/optimistic.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { smooth } from '../ui/motion.ts';
import { RollingNumber } from '../ui/rolling-number.tsx';
import styles from './mini-summary.module.css';
import type { Progress } from './progress.ts';

interface Props {
  isVisible: boolean;
  progress: Progress;
  scheduled: HabitCard[];
}

/** Когда лицо дня уходит за край экрана, оно собирается в строку сверху. */
export function MiniSummary({ isVisible, progress, scheduled }: Props) {
  // Страница при смене раздела едет вбок, а строка прячется сама, поэтому стоит отдельно.
  const isPageOpen = useIsPresent();
  return createPortal(
    <AnimatePresence>
      {isPageOpen && isVisible && progress.total > 0 && (
        <motion.button
          type="button"
          className={styles.bar}
          aria-label="Наверх"
          initial={{ y: -72, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -72, opacity: 0 }}
          transition={smooth}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <span className={styles.mascot} data-flight-target>
            <DayMascot mood={progress.mood} beat={progress.closed} />
          </span>
          <span className={styles.count}>
            <RollingNumber value={progress.closed} />
            <span>из {progress.total}</span>
          </span>
          <span className={styles.segments}>
            {scheduled
              .filter((habit) => habit.status !== 'MOVED')
              .map((habit) => (
                <i
                  key={habit.id}
                  data-color={habit.color}
                  data-closed={isClosed(habit.status) || undefined}
                />
              ))}
          </span>
        </motion.button>
      )}
    </AnimatePresence>,
    document.body,
  );
}
