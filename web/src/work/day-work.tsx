import { METRICS, formatMetric } from '@metrics';
import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useSyncWork, useWork } from '../api/queries.ts';
import styles from './day-work.module.css';

const DAYS = 14;

/** Работа за день из подключённых сервисов. Пока ничего не подключено, блока нет. */
export function DayWork() {
  const { data: work } = useWork(DAYS);
  const sync = useSyncWork();
  const connected = work?.connectors.filter((item) => item.isConnected) ?? [];
  if (!work || connected.length === 0) return null;
  const problem = connected.find((item) => item.error);

  return (
    <section className={styles.work} aria-labelledby="work-title">
      <header>
        <h2 id="work-title">Работа за день</h2>
        <button
          type="button"
          aria-label="Обновить работу за день"
          data-busy={sync.isPending || undefined}
          disabled={sync.isPending}
          onClick={() => sync.mutate()}
        >
          <ArrowsClockwiseIcon size={20} weight="bold" />
        </button>
      </header>
      {work.today.length > 0 ? (
        <ul>
          {work.today.map(({ metric, value, details }) => (
            <li key={metric} data-source={METRICS[metric].source}>
              <span>{METRICS[metric].name}</span>
              <strong>{formatMetric(metric, value)}</strong>
              {details && <small>{details}</small>}
            </li>
          ))}
        </ul>
      ) : (
        <p>Сегодня сервисы пока ничего не прислали.</p>
      )}
      {problem && (
        <p>Не всё обновилось: {problem.error}. Подробности в «Коннекторах».</p>
      )}
    </section>
  );
}
