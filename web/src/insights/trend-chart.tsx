import type { InsightsView } from '@contract';
import { motion } from 'motion/react';
import { type PointerEvent, useState } from 'react';
import { formatDay } from '../ui/dates.ts';
import styles from './trend-chart.module.css';

interface Point {
  date: string;
  value: number;
  /** Положение в процентах от ширины и высоты графика. */
  x: number;
  y: number;
}

const SCALE_STEP = 20;

/** Линия стабильности. Наведение или касание показывает точное значение дня. */
export function TrendChart({ trend }: { trend: InsightsView['trend'] }) {
  const [active, setActive] = useState<Point | null>(null);
  // Шкала подстраивается под данные, иначе линия кажется плоской.
  const values = trend
    .map((point) => point.consistency)
    .filter((value) => value !== null);
  const bottom = Math.max(
    0,
    Math.floor((Math.min(...values) - 5) / SCALE_STEP) * SCALE_STEP,
  );
  const top = Math.min(
    100,
    Math.ceil((Math.max(...values) + 5) / SCALE_STEP) * SCALE_STEP,
  );
  const points = trend.flatMap(({ date, consistency }, index): Point[] =>
    consistency === null
      ? []
      : [
          {
            date,
            value: consistency,
            x: (index / (trend.length - 1)) * 100,
            y: ((top - consistency) / (top - bottom)) * 100,
          },
        ],
  );
  const last = points.at(-1);
  if (points.length < 2 || !last) {
    return (
      <p className={styles.empty}>
        График появится, когда накопится пара дней.
      </p>
    );
  }

  function selectNearest(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - left) / width) * 100;
    setActive(
      points.reduce((nearest, point) =>
        Math.abs(point.x - x) < Math.abs(nearest.x - x) ? point : nearest,
      ),
    );
  }

  const line = points.map(({ x, y }) => `${x} ${y}`).join('L');
  const shown = active ?? last;
  return (
    <figure className={styles.figure}>
      <div
        className={styles.plot}
        role="img"
        aria-label={`Стабильность с ${formatDay(points[0]!.date)} по ${formatDay(last.date)}: от ${points[0]!.value}% до ${last.value}%`}
        onPointerMove={selectNearest}
        onPointerDown={selectNearest}
        onPointerLeave={() => setActive(null)}
      >
        {[top, (top + bottom) / 2, bottom].map((value) => (
          <span
            key={value}
            className={styles.gridLine}
            style={{ top: `${((top - value) / (top - bottom)) * 100}%` }}
          >
            <span>{value}%</span>
          </span>
        ))}
        {/* Открываем линию маской: pathLength в растянутом svg рвёт её на штрихи. */}
        <motion.svg
          key={line}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          initial={{ clipPath: 'inset(-8px 100% -8px -8px)' }}
          animate={{ clipPath: 'inset(-8px -8px -8px -8px)' }}
          transition={{ duration: 0.7, ease: [0.2, 0, 0, 1] }}
        >
          <path d={`M${line}`} />
        </motion.svg>
        <span
          className={styles.dot}
          style={{ left: `${shown.x}%`, top: `${shown.y}%` }}
        />
        {active && (
          <span
            className={styles.tooltip}
            style={{ left: `clamp(48px, ${active.x}%, calc(100% - 48px))` }}
          >
            <strong>{active.value}%</strong>{' '}
            {formatDay(active.date, { day: 'numeric', month: 'short' })}
          </span>
        )}
      </div>
      <figcaption className={styles.dates}>
        <span>
          {formatDay(trend[0]!.date, { day: 'numeric', month: 'short' })}
        </span>
        <span>сегодня</span>
      </figcaption>
    </figure>
  );
}
