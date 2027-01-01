import type { TimeProfile } from '@contract';
import { type PointerEvent, useState } from 'react';
import { plural, WEEKDAYS } from '../ui/dates.ts';
import { ChartCard } from './chart-card.tsx';
import styles from './time-heatmap.module.css';

const HOURS_PER_BLOCK = 2;
const HOUR_LABELS = [0, 6, 12, 18];

/** Есть ли о чём рассказывать: на паре отметок закономерности не видно. */
export function hasTime({ usualHour }: TimeProfile): boolean {
  return usualHour !== null;
}

/** Когда привычки получаются: чем ярче клетка, тем чаще их закрывали в это время. */
export function TimeHeatmap({ time }: { time: TimeProfile }) {
  const max = Math.max(...time.heatmap.flat());
  const [reading, setReading] = useState<string | null>(null);

  /** Под наведением или пальцем подписи часов сменяет точное число. */
  function readCell(event: PointerEvent) {
    const cell = document.elementFromPoint(event.clientX, event.clientY);
    const text = cell instanceof HTMLElement ? cell.dataset.reading : undefined;
    if (text) setReading(text);
  }

  return (
    <ChartCard title="Время дня" summary={summarize(time)}>
      <div
        className={styles.heatmap}
        onPointerDown={readCell}
        onPointerMove={readCell}
        onPointerLeave={() => setReading(null)}
      >
        {time.heatmap.map((row, weekday) => (
          <div key={WEEKDAYS[weekday]} className={styles.row}>
            <span>{WEEKDAYS[weekday]}</span>
            {row.map((count, block) => {
              const hour = block * HOURS_PER_BLOCK;
              return (
                <i
                  key={hour}
                  data-reading={`${WEEKDAYS[weekday]}, ${hour}:00–${hour + HOURS_PER_BLOCK}:00: ${plural(count, 'отметка', 'отметки', 'отметок')}`}
                  style={{
                    opacity: count === 0 ? 0.09 : 0.3 + (count / max) * 0.7,
                  }}
                />
              );
            })}
          </div>
        ))}
        <div className={styles.hours} aria-hidden>
          {reading ? (
            <strong>{reading}</strong>
          ) : (
            HOUR_LABELS.map((hour) => <span key={hour}>{hour}:00</span>)
          )}
        </div>
      </div>
    </ChartCard>
  );
}

function summarize({ usualHour, cutoff }: TimeProfile): string {
  return cutoff
    ? `Если к ${cutoff.hour}:00 ещё не сделано, день закрывается только в ${cutoff.closeRate}% случаев.`
    : `Чаще всего всё сделано до ${usualHour}:00.`;
}
