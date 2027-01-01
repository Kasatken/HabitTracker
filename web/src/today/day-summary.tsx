import type { TodayView } from '@contract';
import {
  RowsIcon,
  SnowflakeIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import { type Ref, useRef } from 'react';
import { Link } from 'react-router';
import { useUnfreeze } from '../api/queries.ts';
import { formatDay, plural, pluralWord } from '../ui/dates.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { RollingNumber } from '../ui/rolling-number.tsx';
import { createSavedValue } from '../ui/saved-value.ts';
import styles from './day-summary.module.css';
import { playIntro } from '../splash/intro.ts';
import { PetSpeech } from './pet-speech.tsx';
import type { Progress } from './progress.ts';
import { shortcutsSetting } from './use-shortcuts.ts';

const POKE_WINDOW_MS = 1200;

/** «list» — привычки строками, иначе карточками с календарём. */
export const viewSetting = createSavedValue('today-view');

interface Props {
  /** Блок с лицом: по нему видно, ушло ли оно за край экрана. */
  mascotRef: Ref<HTMLDivElement>;
  today: TodayView;
  progress: Progress;
  isPaused: boolean;
  isReturning: boolean;
}

/** Как идёт день: лицо, счёт, запас пауз и подсказка. */
export function DaySummary({
  mascotRef,
  today,
  progress,
  isPaused,
  isReturning,
}: Props) {
  const unfreeze = useUnfreeze();
  const { tokens } = today.freezes;
  const pokes = useRef<number[]>([]);

  /** Секрет: три быстрых касания питомца повторяют заставку. */
  function countPokes() {
    const now = Date.now();
    pokes.current = [...pokes.current, now].filter(
      (time) => now - time < POKE_WINDOW_MS,
    );
    if (pokes.current.length === 3) {
      pokes.current = [];
      playIntro();
    }
  }

  const date = formatDay(today.date, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <section className={styles.summary}>
      <header className={styles.header}>
        <h1>{date}</h1>
        <ViewSwitch />
        <Link
          to="/freeze"
          className={styles.freezes}
          aria-label={`Паузы: ${plural(tokens, 'жетон', 'жетона', 'жетонов')}`}
        >
          <SnowflakeIcon size={18} weight="bold" />
          <RollingNumber value={tokens} />
        </Link>
      </header>
      <div ref={mascotRef} className={styles.mascot} data-flight-target>
        <DayMascot
          mood={progress.mood}
          beat={progress.closed}
          isLively
          onPoke={countPokes}
        />
      </div>
      <div className={styles.score}>
        {isPaused ? (
          <>
            <p className={styles.phrase}>День на паузе</p>
            <button
              type="button"
              className={styles.cancelPause}
              onClick={() => unfreeze.mutate({ date: today.date })}
            >
              Отменить паузу
            </button>
          </>
        ) : progress.total === 0 ? (
          <p className={styles.phrase}>Свободный день</p>
        ) : (
          <>
            <p className={styles.count}>
              <RollingNumber value={progress.closed} />
              <span className={styles.total}>из {progress.total}</span>
            </p>
            {progress.earned > 0 && (
              <p className={styles.points}>
                <RollingNumber value={progress.earned} />{' '}
                {pluralWord(progress.earned, 'очко', 'очка', 'очков')}
              </p>
            )}
          </>
        )}
        <PetSpeech
          habits={today.habits}
          progress={progress}
          isReturning={isReturning}
        />
      </div>
      <ShortcutHint />
    </section>
  );
}

function ViewSwitch() {
  const isList = viewSetting.use() === 'list';
  const Icon = isList ? SquaresFourIcon : RowsIcon;
  return (
    <button
      type="button"
      className={styles.view}
      aria-label={isList ? 'Показать карточками' : 'Показать списком'}
      onClick={() => viewSetting.set(isList ? 'cards' : 'list')}
    >
      <Icon size={22} weight="bold" />
    </button>
  );
}

function ShortcutHint() {
  const isOff = shortcutsSetting.use() === 'off';
  return (
    <div className={styles.shortcuts}>
      {!isOff && (
        <p>
          <kbd>1</kbd>–<kbd>9</kbd> сделано, <kbd>Shift</kbd> + <kbd>1</kbd>–
          <kbd>9</kbd> минимум, <kbd>N</kbd> новая привычка
        </p>
      )}
      <button
        type="button"
        onClick={() => shortcutsSetting.set(isOff ? 'on' : 'off')}
      >
        {isOff ? 'Включить быстрые клавиши' : 'Выключить клавиши'}
      </button>
    </div>
  );
}
