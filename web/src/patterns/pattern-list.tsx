import type { HabitCard, Pattern } from '@contract';
import { motion } from 'motion/react';
import { smooth } from '../ui/motion.ts';
import { PatternArt } from './pattern-art.tsx';
import styles from './pattern-list.module.css';

interface Props {
  patterns: Pattern[];
  habits: HabitCard[];
}

interface Story {
  title: string;
  advice: string;
  /** Подписи к двум сравниваемым долям. */
  labels: [situation: string, others: string];
}

const WEEKDAYS = [
  'понедельник',
  'вторник',
  'среда',
  'четверг',
  'пятница',
  'суббота',
  'воскресенье',
];

const COLORS: Record<Pattern['kind'], HabitCard['color'] | null> = {
  // Цепочка берёт цвет привычки, с которой начинается.
  CHAIN: null,
  MINIMUM_HELPS: 'yellow',
  EARLY_START: 'blue',
  WEAK_WEEKDAY: 'pink',
  DOMINO: 'violet',
  LOW_MOOD: 'silver',
};

/** Находки: что бывает в одной ситуации и что в остальных. На телефоне листаются вбок. */
export function PatternList({ patterns, habits }: Props) {
  return (
    <ul
      className={styles.patterns}
      data-single={patterns.length === 1}
      aria-label="Находки"
      // Ленту можно листать стрелками с клавиатуры.
      tabIndex={0}
    >
      {patterns.map((pattern) => {
        const { title, advice, labels } = describe(pattern, habits);
        const first = habits.find((habit) => habit.id === pattern.habitId);
        return (
          <li
            key={pattern.kind}
            className={styles.pattern}
            data-color={COLORS[pattern.kind] ?? first?.color}
          >
            <div className={styles.art}>
              <PatternArt pattern={pattern} habits={habits} />
            </div>
            <h2>{title}</h2>
            <ul>
              {[pattern.rate, pattern.otherRate].map((rate, side) => (
                <li key={labels[side]}>
                  <strong>{rate}%</strong>
                  <span>{labels[side]}</span>
                  <span className={styles.track}>
                    <motion.i
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: rate / 100 }}
                      viewport={{ once: true }}
                      transition={{ ...smooth, delay: 0.2 + side * 0.1 }}
                    />
                  </span>
                </li>
              ))}
            </ul>
            <p>{advice}</p>
          </li>
        );
      })}
    </ul>
  );
}

function describe(pattern: Pattern, habits: HabitCard[]): Story {
  const isBetter = pattern.rate > pattern.otherRate;

  const titleOf = (id: string | null) =>
    habits.find((habit) => habit.id === id)?.title ?? '';

  switch (pattern.kind) {
    case 'CHAIN':
      return {
        title: `Где «${titleOf(pattern.habitId)}», там и «${titleOf(pattern.relatedId)}»`,
        advice: 'Не откладывай первую: вместе с ней чаще закрывается вторая.',
        labels: ['когда первая сделана', 'когда пропущена'],
      };
    case 'MINIMUM_HELPS':
      return {
        title: 'Минимум держит ритм',
        advice: 'Лучше сделать мало, чем пропустить: дальше идёт легче.',
        labels: ['после минимума', 'после пропуска'],
      };
    case 'EARLY_START':
      return {
        title: isBetter
          ? 'Ранний старт задаёт день'
          : 'День набирает ход позже',
        advice: isBetter
          ? 'Закрой одну привычку до полудня, и остаток дня пойдёт легче.'
          : 'Тихое утро ничего не портит: твоё время начинается после полудня.',
        labels: ['первая до полудня', 'первая после полудня'],
      };
    case 'WEAK_WEEKDAY': {
      const weekday = WEEKDAYS[pattern.weekday! - 1]!;
      return {
        title: `Слабый день: ${weekday}`,
        advice: 'Заранее запланируй на него минимум.',
        labels: [weekday, 'другие дни'],
      };
    }
    case 'DOMINO':
      return {
        title: 'Труднее всего вернуться на следующий день',
        advice:
          'После пропуска ставь себе только минимум: он разрывает цепочку.',
        labels: ['после пропуска', 'после отметки'],
      };
    case 'LOW_MOOD':
      return {
        title: 'Тяжёлые дни и срывы ходят рядом',
        advice: 'Отметил «Тяжело» или «Без сил»? Сразу переходи на минимум.',
        labels: ['в тяжёлые дни', 'в остальные'],
      };
  }
}
