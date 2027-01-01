import type { WorkView } from '@contract';
import { METRICS, METRIC_IDS, type MetricId, formatMetric } from '@metrics';
import { type PointerEvent, useState } from 'react';
import { ChartCard } from '../insights/chart-card.tsx';
import { formatDay } from '../ui/dates.ts';
import styles from './work-chart.module.css';

/** Как шла работа по дням. Показатель выбирается, под пальцем видно точное число. */
export function WorkChart({ days }: { days: WorkView['days'] }) {
  const known = METRIC_IDS.filter((id) => days.some((day) => day.values[id]));
  const [chosen, setChosen] = useState<MetricId | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const metric = known.find((id) => id === chosen) ?? known[0];
  if (!metric) return null;

  const values = days.map((day) => day.values[metric] ?? 0);
  const max = Math.max(...values);
  const total = values.reduce((sum, value) => sum + value, 0);
  const active = values.filter((value) => value > 0).length;

  function readBar(event: PointerEvent) {
    const bar = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-reading]');
    if (bar) setReading(bar.dataset.reading!);
  }

  return (
    <ChartCard
      title="Работа"
      summary={`Всего ${formatMetric(metric, total)} за ${active} из ${days.length} дней.`}
    >
      <div className={styles.metrics} role="group" aria-label="Показатель">
        {known.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === metric}
            onClick={() => setChosen(id)}
          >
            {METRICS[id].name}
          </button>
        ))}
      </div>
      <div
        className={styles.bars}
        role="img"
        aria-label={`${METRICS[metric].name} по дням, больше всего ${formatMetric(metric, max)}`}
        onPointerDown={readBar}
        onPointerMove={readBar}
        onPointerLeave={() => setReading(null)}
      >
        {days.map(({ date }, index) => (
          <span
            key={date}
            data-reading={`${formatDay(date, { day: 'numeric', month: 'long' })}: ${formatMetric(metric, values[index]!)}`}
          >
            <i style={{ height: `${(values[index]! / max) * 100}%` }} />
          </span>
        ))}
      </div>
      <p className={styles.caption}>
        {reading ? (
          <strong>{reading}</strong>
        ) : (
          <>
            <span>
              {formatDay(days[0]!.date, { day: 'numeric', month: 'short' })}
            </span>
            <span>сегодня</span>
          </>
        )}
      </p>
    </ChartCard>
  );
}
