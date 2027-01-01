import type { CompletionLevel, Day, HabitCard } from '@contract';
import {
  ArrowCounterClockwiseIcon,
  CalendarBlankIcon,
  CheckIcon,
} from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import type { MouseEventHandler, Ref } from 'react';
import { useComplete, useMove, useUndo } from '../api/queries.ts';
import { describeSoon } from '../ui/dates.ts';
import { launchDot } from '../ui/flight.tsx';
import { smooth } from '../ui/motion.ts';
import styles from './check-in.module.css';
import { Counter } from './counter.tsx';

interface Props {
  habit: HabitCard;
  date: Day;
  isRisky: boolean;
  isCompact: boolean;
  /** Карточка-строка: кнопки стоят рядом. */
  isRow?: boolean;
}

/**
 * Две кнопки: полный вариант и минимум. После нажатия выбранная кнопка
 * растягивается на всё место и становится отметкой, которую можно снять.
 */
export function CheckIn({
  habit,
  date,
  isRisky,
  isCompact,
  isRow = false,
}: Props) {
  const complete = useComplete();
  const undo = useUndo();
  const move = useMove();
  const target = { habitId: habit.id, date };

  if (habit.status === 'MOVED' && habit.movedTo) {
    return (
      <div className={styles.actions} data-row={isRow || undefined}>
        <button
          type="button"
          className={styles.moved}
          onClick={() => undo(target)}
        >
          <CalendarBlankIcon size={20} weight="fill" />
          <span>Перенесено на {describeSoon(habit.movedTo, date)}</span>
          <ArrowCounterClockwiseIcon
            size={16}
            weight="bold"
            aria-label="Вернуть на сегодня"
          />
        </button>
      </div>
    );
  }

  const levels = chooseLevels(habit, isRisky);
  return (
    <div
      className={styles.actions}
      data-compact={isCompact || undefined}
      data-row={isRow || undefined}
    >
      {habit.step !== null && (
        <Counter habit={habit} step={habit.step} date={date} />
      )}
      <AnimatePresence initial={false} mode="popLayout">
        {habit.step === null &&
          levels.map((level, index) => (
            <LevelButton
              key={level}
              level={level}
              habit={habit}
              isMain={index === 0}
              isAlone={levels.length === 1 && !isCompact && !isRow}
              onClick={(event) => {
                if (habit.status === level) {
                  undo(target);
                  return;
                }
                launchDot(event.currentTarget);
                navigator.vibrate?.(12);
                complete({ ...target, level });
              }}
            />
          ))}
      </AnimatePresence>
      {isRisky && !isRow && habit.canMoveTo && (
        <button
          type="button"
          className={styles.move}
          onClick={() => move.mutate(target)}
        >
          Перенести на {describeSoon(habit.canMoveTo, date)}
        </button>
      )}
    </div>
  );
}

/** Минимум можно дорастить до полного, поэтому после него вторая кнопка остаётся. */
function chooseLevels(habit: HabitCard, isRisky: boolean): CompletionLevel[] {
  if (habit.status === 'FULL') return ['FULL'];
  if (habit.status === 'MINIMUM') return ['MINIMUM', 'FULL'];
  // При высоком риске минимум становится главным предложением.
  return isRisky ? ['MINIMUM', 'FULL'] : ['FULL', 'MINIMUM'];
}

interface LevelButtonProps {
  ref?: Ref<HTMLButtonElement>;
  level: CompletionLevel;
  habit: HabitCard;
  isMain: boolean;
  /** Единственная кнопка занимает всю высоту карточки. */
  isAlone: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
}

function LevelButton({
  ref,
  level,
  habit,
  isMain,
  isAlone,
  onClick,
}: LevelButtonProps) {
  const isDone = habit.status === level;
  const goal = level === 'FULL' ? habit.fullGoal : habit.minimumGoal;
  const points = level === 'MINIMUM' || habit.status === 'MINIMUM' ? 5 : 10;
  const levelName = level === 'FULL' ? 'полностью' : 'минимум';

  return (
    <motion.button
      ref={ref}
      type="button"
      layout
      className={styles.level}
      style={{ borderRadius: 16 }}
      data-main={isMain || undefined}
      data-done={isDone || undefined}
      data-alone={isAlone || undefined}
      aria-pressed={isDone}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      whileTap={{ scale: 0.96 }}
      transition={smooth}
      onClick={onClick}
    >
      <motion.span layout="position" className={styles.label}>
        {isDone && <DrawnCheck />}
        <span className="visually-hidden">
          {habit.title}, {levelName}:{' '}
        </span>
        <span className={styles.goal}>{goal}</span>
      </motion.span>
      <motion.span
        key={isDone ? 'undo' : 'points'}
        layout="position"
        className={styles.side}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { delay: isDone ? 0.16 : 0 } }}
      >
        {isDone ? (
          <ArrowCounterClockwiseIcon
            size={16}
            weight="bold"
            aria-label="Отменить"
          />
        ) : (
          <span>
            +{points}
            <span className="visually-hidden"> очков</span>
          </span>
        )}
      </motion.span>
    </motion.button>
  );
}

function DrawnCheck() {
  return (
    <motion.span
      className={styles.check}
      initial={{ scale: 0.25, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ ...smooth, delay: 0.08 }}
    >
      <CheckIcon size={20} weight="bold" />
    </motion.span>
  );
}
