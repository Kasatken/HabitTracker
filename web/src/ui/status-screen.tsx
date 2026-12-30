import { DayMascot } from './day-mascot.tsx';
import styles from './status-screen.module.css';

interface Props {
  error: Error | null;
  onRetry: () => void;
}

/** Экран загрузки. Если загрузить не вышло, объясняет почему и предлагает повторить. */
export function StatusScreen({ error, onRetry }: Props) {
  return (
    <div className={styles.screen} aria-busy={!error}>
      <div className={styles.mascot} data-loading={!error || undefined}>
        <DayMascot mood={error ? 'frozen' : 'asleep'} />
      </div>
      {error && (
        <>
          <p>{error.message}</p>
          <button type="button" className={styles.retry} onClick={onRetry}>
            Повторить
          </button>
        </>
      )}
    </div>
  );
}
