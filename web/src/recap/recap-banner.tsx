import type { WeekRecap } from '@contract';
import { CaretRightIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { Link } from 'react-router';
import { useWeekRecap } from '../api/queries.ts';
import { formatRange } from '../ui/dates.ts';
import { smooth } from '../ui/motion.ts';
import { createSavedValue } from '../ui/saved-value.ts';
import styles from './recap-banner.module.css';

/** Понедельник последней просмотренной недели. */
export const seenWeek = createSavedValue('seen-recap');

/** На экране «Сегодня» итоги появляются, пока их не посмотрели. */
export function NewRecap() {
  const { data: recap } = useWeekRecap();
  const seen = seenWeek.use();
  const isNew = recap && recap.firstDay !== seen;

  return (
    <AnimatePresence initial={false}>
      {isNew && (
        <motion.div
          exit={{ opacity: 0, height: 0 }}
          transition={smooth}
          key={recap.firstDay}
        >
          <Banner recap={recap} to="/recap" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** В аналитике итоги доступны всегда. */
export function RecapBanner() {
  const { data: recap } = useWeekRecap();
  return recap ? <Banner recap={recap} to="/insights/recap" /> : null;
}

function Banner({ recap, to }: { recap: WeekRecap; to: string }) {
  return (
    <Link to={to} className={styles.banner}>
      <span className={styles.bars} aria-hidden>
        {recap.days.map(({ date, closed, planned }) => (
          <i
            key={date}
            style={{
              height: `${planned ? 20 + (closed / planned) * 80 : 20}%`,
            }}
          />
        ))}
      </span>
      <span className={styles.text}>
        <strong>Итоги недели</strong>
        <span>{formatRange(recap.firstDay, recap.lastDay)}</span>
      </span>
      <CaretRightIcon size={18} weight="bold" />
    </Link>
  );
}
