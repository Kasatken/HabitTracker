import type { Day, HabitCard } from '@contract';
import { levelOf, readAmount } from '@goals';
import { MinusIcon, PlusIcon } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import type { MouseEvent } from 'react';
import { useSetAmount } from '../api/queries.ts';
import { launchDot } from '../ui/flight.tsx';
import { smooth } from '../ui/motion.ts';
import { formatNumber, RollingNumber } from '../ui/rolling-number.tsx';
import styles from './counter.module.css';

interface Props {
  habit: HabitCard;
  /** Сколько прибавляет одно нажатие. */
  step: number;
  date: Day;
}

/** Цель, к которой идут понемногу. Минимум и полный день засчитываются сами. */
export function Counter({ habit, step, date }: Props) {
  const setAmount = useSetAmount();
  const { amount, fullGoal, minimumGoal } = habit;
  const full = readAmount(fullGoal) ?? 1;
  const minimum = readAmount(minimumGoal) ?? 0;

  function add(change: number, event: MouseEvent<HTMLButtonElement>) {
    const next = Math.max(0, amount + change);
    const level = levelOf(next, habit);
    // Точка летит к питомцу, только когда день действительно продвинулся.
    if (change > 0 && level !== habit.status) launchDot(event.currentTarget);
    navigator.vibrate?.(12);
    setAmount({ habitId: habit.id, date, amount: next });
  }

  return (
    <div className={styles.counter} role="group" aria-label={habit.title}>
      <div className={styles.scale}>
        <p>
          <strong>
            <RollingNumber value={amount} />
          </strong>{' '}
          из {formatNumber(full)}
          <span className={styles.unit}>
            {fullGoal.replace(/^[\d\s]+/, ' ')}
          </span>
        </p>
        <span className={styles.track}>
          <motion.i
            initial={false}
            animate={{ scaleX: Math.min(amount / full, 1) }}
            transition={smooth}
          />
          {/* Риска показывает, где минимум. */}
          <b style={{ left: `${(minimum / full) * 100}%` }} />
        </span>
      </div>
      <button
        type="button"
        className={styles.minus}
        aria-label={`Убавить ${formatNumber(step)}`}
        disabled={amount === 0}
        onClick={(event) => add(-step, event)}
      >
        <MinusIcon size={18} weight="bold" />
      </button>
      <button
        type="button"
        className={styles.plus}
        aria-label={`Добавить ${formatNumber(step)}`}
        onClick={(event) => add(step, event)}
      >
        <PlusIcon size={18} weight="bold" />
        {step > 1 && formatNumber(step)}
      </button>
    </div>
  );
}
