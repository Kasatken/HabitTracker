import type { HabitCard, MapEdge } from '@contract';
import { motion } from 'motion/react';
import { smooth } from '../ui/motion.ts';
import { formatNumber } from '../ui/rolling-number.tsx';
import styles from './decision-panel.module.css';
import type { Decision } from './simulate.ts';

interface Props {
  habit: HabitCard;
  habits: HabitCard[];
  /** Сколько дел решение прибавляет к остатку дня. */
  weight: number;
  /** Связи, которые начинаются с этой привычки. */
  edges: MapEdge[];
  decision?: Decision;
  isFact: boolean;
  onDecide: (decision: Decision | null) => void;
}

const OPTIONS: { value: Decision | null; label: string }[] = [
  { value: 'done', label: 'Сделаю' },
  { value: 'skipped', label: 'Пропущу' },
  { value: null, label: 'Не решено' },
];

export function DecisionPanel({
  habit,
  habits,
  weight,
  edges,
  decision,
  isFact,
  onDecide,
}: Props) {
  return (
    <motion.div
      key={habit.id}
      className={styles.panel}
      data-color={habit.color}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={smooth}
    >
      <p>
        <strong>{habit.title}.</strong> {describeWeight(weight, edges, habits)}
      </p>
      {isFact ? (
        <p>Сегодня уже сделано, карта это учитывает.</p>
      ) : (
        <div className={styles.options} role="group" aria-label="Решение">
          {OPTIONS.map(({ value, label }) => {
            const isActive = value === (decision ?? null);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={isActive}
                onClick={() => onDecide(value)}
              >
                {isActive && (
                  <motion.span
                    layoutId="active-decision"
                    className={styles.active}
                    style={{ borderRadius: 18 }}
                    transition={smooth}
                  />
                )}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

function describeWeight(
  weight: number,
  edges: MapEdge[],
  habits: HabitCard[],
): string {
  const strongest = edges.toSorted(
    (a, b) =>
      Math.abs(b.rateIfDone - b.rateIfSkipped) -
      Math.abs(a.rateIfDone - a.rateIfSkipped),
  )[0];
  const next = habits.find((habit) => habit.id === strongest?.to);
  if (!strongest || !next) {
    return 'Подтверждённых связей с остальными делами пока нет.';
  }
  const amount = formatNumber(Math.abs(Math.round(weight * 10) / 10));
  const effect = weight >= 0 ? 'прибавляет' : 'отнимает';
  return `Вес решения: ${effect} к остатку дня около ${amount} дела. «${next.title}» закрывается в ${strongest.rateIfDone}% дней, когда это сделано, и в ${strongest.rateIfSkipped}%, когда нет.`;
}
