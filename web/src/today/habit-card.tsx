import type { Day, HabitCard as Habit } from '@contract';
import { TimerIcon } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import type { PointerEvent, Ref } from 'react';
import { Link, useMatch } from 'react-router';
import { isClosed } from '../api/optimistic.ts';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { canUseTimer, startTimer, useTimer } from '../timer/timer.ts';
import { plural } from '../ui/dates.ts';
import { DotGrid } from '../ui/dot-grid.tsx';
import { smooth } from '../ui/motion.ts';
import { CheckIn } from './check-in.tsx';
import styles from './habit-card.module.css';

/** С этого порога предлагаем начать с минимума или перенести. */
const HIGH_RISK = 50;
const WEEKS = 10;

interface Props {
  ref?: Ref<HTMLElement>;
  habit: Habit;
  date: Day;
  /** Номер на клавиатуре. */
  shortcut?: number;
  isPaused: boolean;
  isReturning?: boolean;
  /** Сделанная карточка без календаря. */
  isFolded?: boolean;
  /** Вид списком: вся карточка в одну строку. */
  isRow?: boolean;
}

export function HabitCard({
  ref,
  habit,
  date,
  shortcut,
  isPaused,
  isReturning = false,
  isFolded = false,
  isRow = false,
}: Props) {
  const openHabit = useMatch('/habits/:id')?.params.id;
  const isRisky = !isPaused && habit.risk !== null && habit.risk >= HIGH_RISK;
  const hasTimer = useTimer() === null && canUseTimer(habit) && !isRow;

  return (
    <motion.article
      ref={ref}
      id={`habit-${habit.id}`}
      layout
      className={styles.card}
      data-color={habit.color}
      data-closed={isClosed(habit.status) || undefined}
      data-open={openHabit === habit.id || undefined}
      data-folded={isFolded || undefined}
      data-row={isRow || undefined}
      data-with-timer={hasTimer || undefined}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={smooth}
      onPointerMove={followPointer}
    >
      {/* Когда карточку открывают, её фон вырастает в окно с подробностями. */}
      <motion.div
        layoutId={`habit-${habit.id}`}
        layoutCrossfade={false}
        className={styles.background}
        style={{ borderRadius: 28 }}
        transition={smooth}
      />
      <Link to={`/habits/${habit.id}`} className={styles.open}>
        <span className={styles.header}>
          <HabitIcon name={habit.icon} />
          <h2 className={styles.title}>{habit.title}</h2>
          {shortcut !== undefined && shortcut <= 9 && (
            <kbd className={styles.shortcut} aria-hidden>
              {shortcut}
            </kbd>
          )}
        </span>
        {(isRow || !isFolded) && (
          <>
            {!isRow && (
              <DotGrid history={habit.history} today={date} weeks={WEEKS} />
            )}
            <span className={styles.stats}>
              {habit.consistency !== null && (
                <span className={styles.consistency}>{habit.consistency}%</span>
              )}
              {isRisky && !isReturning ? (
                <span className={styles.risk}>риск срыва {habit.risk}%</span>
              ) : (
                <span>{describePeriod(habit)}</span>
              )}
            </span>
          </>
        )}
      </Link>
      {hasTimer && (
        <button
          type="button"
          className={styles.timer}
          aria-label={`Таймер: ${habit.title}, ${habit.fullGoal}`}
          onClick={() => startTimer(habit, date)}
        >
          <TimerIcon size={22} weight="bold" />
        </button>
      )}
      {habit.isScheduledToday && (
        <CheckIn
          habit={habit}
          date={date}
          isRisky={isRisky}
          isCompact={isFolded}
          isRow={isRow}
        />
      )}
    </motion.article>
  );
}

/** Пока истории мало, честно говорим, за сколько дней посчитан процент. */
function describePeriod({ history }: Habit): string {
  const days = history.filter(
    ({ status }) => isClosed(status) || status === 'MISSED',
  ).length;
  if (days === 0) return 'первый день';
  return days < 7 ? `за ${plural(days, 'день', 'дня', 'дней')}` : 'за 30 дней';
}

/** Блик на карточке следует за курсором. */
function followPointer(event: PointerEvent<HTMLElement>) {
  const { left, top } = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--x', `${event.clientX - left}px`);
  event.currentTarget.style.setProperty('--y', `${event.clientY - top}px`);
}
