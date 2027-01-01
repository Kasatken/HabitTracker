import type { WeekRecap } from '@contract';
import { CaretRightIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { useWeekRecap } from '../api/queries.ts';
import { formatRange } from '../ui/dates.ts';
import { createSavedValue } from '../ui/saved-value.ts';
import styles from './recap-banner.module.css';

/** Понедельник последней просмотренной недели. */
export const seenWeek = createSavedValue('seen-recap');

/** Итоги, которые ещё не посмотрели. */
export function useNewRecap(): WeekRecap | null {
  const { data: recap } = useWeekRecap();
  const seen = seenWeek.use();
  return recap && recap.firstDay !== seen ? recap : null;
}

export function RecapBanner({ recap, to }: { recap: WeekRecap; to: string }) {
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
