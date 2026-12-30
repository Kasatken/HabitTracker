import type { Day, EntryStatus, HistoryDay } from '@contract';
import { type CSSProperties, memo } from 'react';
import { addDays, weekdayOf } from './dates.ts';
import styles from './dot-grid.module.css';

interface Props {
  history: HistoryDay[];
  today: Day;
  weeks: number;
}

const CELL = 10;
const GAP = 3;
const STEP = CELL + GAP;

/** Точечный календарь: столбец — неделя, строка — день недели. */
export const DotGrid = memo(function DotGrid({ history, today, weeks }: Props) {
  const statuses = new Map<Day, EntryStatus>(
    history.map((day) => [day.date, day.status]),
  );
  const firstDay = addDays(today, 1 - weekdayOf(today) - (weeks - 1) * 7);
  const days = Array.from({ length: weeks * 7 }, (_, index) =>
    addDays(firstDay, index),
  );

  return (
    <svg
      className={styles.grid}
      viewBox={`-1 -1 ${weeks * STEP - GAP + 2} ${7 * STEP - GAP + 2}`}
      aria-hidden
    >
      {days.map((day, index) => {
        const x = Math.floor(index / 7) * STEP;
        const y = (index % 7) * STEP;
        const status = statuses.get(day) ?? 'NONE';
        return (
          <g
            key={day}
            style={
              { '--wave': Math.floor(index / 7) + (index % 7) } as CSSProperties
            }
            data-status={status}
            data-today={day === today || undefined}
          >
            <rect
              x={x}
              y={y}
              width={CELL}
              height={CELL}
              rx={3}
              data-day={day}
            />
            {/* Минимум — половина клетки, поэтому он отличается и без цвета. */}
            {status === 'MINIMUM' && (
              <rect
                className={styles.half}
                x={x}
                y={y + CELL / 2}
                width={CELL}
                height={CELL / 2}
                rx={2.5}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
});
