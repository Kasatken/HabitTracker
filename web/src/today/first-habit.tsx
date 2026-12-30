import { motion } from 'motion/react';
import { Link } from 'react-router';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { HABIT_TEMPLATES } from '../habits/habit-style.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { smooth } from '../ui/motion.ts';
import styles from './first-habit.module.css';

/** Первый запуск: выбрать готовую привычку быстрее, чем придумывать свою. */
export function FirstHabit() {
  return (
    <div className={styles.screen}>
      <div className={styles.mascot} data-flight-target>
        <DayMascot mood="started" />
      </div>
      <div className={styles.heading}>
        <h1 className={styles.title}>Выбери первую привычку</h1>
        <p>
          У неё будет полный вариант и минимум. В трудный день минимума хватит,
          чтобы не сорваться.
        </p>
      </div>
      <ul className={styles.templates}>
        {HABIT_TEMPLATES.map((template, index) => (
          <motion.li
            key={template.title}
            data-color={template.color}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...smooth, delay: 0.1 + index * 0.05 }}
          >
            <Link
              to="/habits/new"
              state={{ template }}
              className={styles.template}
            >
              <HabitIcon name={template.icon} size={28} />
              <span>{template.title}</span>
            </Link>
          </motion.li>
        ))}
      </ul>
      <Link to="/habits/new" className={styles.own}>
        Придумать свою
      </Link>
    </div>
  );
}
