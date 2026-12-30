import type { WeekdayRate } from '@contract';
import { motion } from 'motion/react';
import { WEEKDAYS } from '../ui/dates.ts';
import { smooth } from '../ui/motion.ts';
import { ChartCard } from './chart-card.tsx';
import styles from './weekday-bars.module.css';

const NOTICEABLE_GAP = 15;
const DAY_NAMES = [
  'понедельник',
  'вторник',
  'среда',
  'четверг',
  'пятница',
  'суббота',
  'воскресенье',
];

/** До третьей недели сравнивать дни рано. */
export function hasWeekdays(weekdays: WeekdayRate[]): boolean {
  return weekdays.some(({ closeRate }) => closeRate !== null);
}

export function WeekdayBars({ weekdays }: { weekdays: WeekdayRate[] }) {
  const known = weekdays.flatMap(({ weekday, closeRate }) =>
    closeRate === null ? [] : [{ weekday, closeRate }],
  );
  const lowest = known.toSorted((a, b) => a.closeRate - b.closeRate)[0];
  const highest = known.toSorted((a, b) => b.closeRate - a.closeRate)[0];
  const hasGap =
    lowest && highest && highest.closeRate - lowest.closeRate >= NOTICEABLE_GAP;
  const weakest = hasGap ? lowest.weekday : null;

  return (
    <ChartCard
      title="Дни недели"
      summary={summarize(lowest, highest, Boolean(hasGap))}
    >
      {known.length > 0 && (
        <ul className={styles.bars}>
          {weekdays.map(({ weekday, closeRate }) => (
            <li key={weekday} data-weakest={weekday === weakest || undefined}>
              <span className={styles.value}>
                {closeRate === null ? '–' : `${closeRate}%`}
              </span>
              <span className={styles.track}>
                <motion.i
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: (closeRate ?? 0) / 100 }}
                  transition={{ ...smooth, delay: weekday * 0.03 }}
                />
              </span>
              <span>{WEEKDAYS[weekday - 1]}</span>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  );
}

interface KnownRate {
  weekday: number;
  closeRate: number;
}

function summarize(
  lowest: KnownRate | undefined,
  highest: KnownRate | undefined,
  hasGap: boolean,
): string {
  if (!lowest || !highest) {
    return 'Через три недели станет видно, какой день слабее.';
  }
  if (!hasGap) return 'Дни недели почти не отличаются.';
  return `Труднее всего ${DAY_NAMES[lowest.weekday - 1]}, легче всего ${DAY_NAMES[highest.weekday - 1]}.`;
}
