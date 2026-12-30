import type { TimeProfile } from '@contract';
import { WEEKDAYS } from '../ui/dates.ts';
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

  return (
    <ChartCard title="Время дня" summary={summarize(time)}>
      <div className={styles.heatmap}>
        {time.heatmap.map((row, weekday) => (
          <div key={WEEKDAYS[weekday]} className={styles.row}>
            <span>{WEEKDAYS[weekday]}</span>
            {row.map((count, block) => {
              const hour = block * HOURS_PER_BLOCK;
              return (
                <i
                  key={hour}
                  title={`${WEEKDAYS[weekday]}, ${hour}:00–${hour + HOURS_PER_BLOCK}:00: ${count}`}
                  style={{
                    opacity: count === 0 ? 0.09 : 0.3 + (count / max) * 0.7,
                  }}
                />
              );
            })}
          </div>
        ))}
        <div className={styles.hours} aria-hidden>
          {HOUR_LABELS.map((hour) => (
            <span key={hour}>{hour}:00</span>
          ))}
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
