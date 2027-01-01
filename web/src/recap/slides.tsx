import type { Day, ForecastDay, HabitCard, WeekRecap } from '@contract';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { HabitIcon } from '../habits/habit-icon.tsx';
import {
  describeDay,
  formatDay,
  formatRange,
  plural,
  WEEKDAYS,
  weekdayOf,
} from '../ui/dates.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { lively, smooth } from '../ui/motion.ts';
import { MISS_REASONS } from '../ui/reasons.ts';
import { RollingNumber } from '../ui/rolling-number.tsx';
import type { Mood } from '../ui/shapes.ts';
import styles from './slides.module.css';

const COUNT_DELAY_MS = 500;

export function chooseMood(consistency: number | null): Mood {
  if (consistency === null || consistency < 30) return 'asleep';
  if (consistency < 60) return 'started';
  return consistency < 85 ? 'happy' : 'proud';
}

export function ScoreSlide({ recap }: { recap: WeekRecap }) {
  const { consistency, previousConsistency } = recap;
  // Счёт стартует с прошлой недели и на глазах доходит до этой.
  const [shown, setShown] = useState(previousConsistency ?? 0);
  useEffect(() => {
    const timer = setTimeout(() => setShown(consistency ?? 0), COUNT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [consistency]);

  return (
    <>
      <p className={styles.lead}>
        Неделя {formatRange(recap.firstDay, recap.lastDay)}
      </p>
      <div className={styles.mascot}>
        <DayMascot mood={chooseMood(shown)} isLively />
      </div>
      <p className={styles.number}>
        <RollingNumber value={shown} />%
      </p>
      <h2>{compareWeeks(consistency ?? 0, previousConsistency)}</h2>
    </>
  );
}

function compareWeeks(current: number, previous: number | null): string {
  if (previous === null) return 'Первая неделя, теперь есть от чего расти';
  const difference = current - previous;
  if (Math.abs(difference) < 3) return 'Ровно, как неделей раньше';
  return difference > 0
    ? `На ${difference}% больше, чем неделей раньше`
    : 'Неделя вышла труднее прошлой. Хорошие дни тоже в счёт';
}

export function FreshStartSlide() {
  return (
    <>
      <div className={styles.mascot}>
        <DayMascot mood="started" isLively />
      </div>
      <p className={styles.lead}>Прошлая неделя вышла пустой, так бывает</p>
      <h2>Сегодня хватит одного минимума</h2>
      <p className={styles.note}>
        Вся история на месте. Один маленький шаг, и стабильность снова растёт.
      </p>
    </>
  );
}

export function DaysSlide({ recap }: { recap: WeekRecap }) {
  const shareOf = (day: WeekRecap['days'][number]) =>
    day.planned > 0 ? day.closed / day.planned : 0;
  const topShare = Math.max(...recap.days.map(shareOf));
  const best = recap.days.filter(
    (day) => topShare > 0 && shareOf(day) === topShare,
  );
  const isPerfect = topShare === 1;

  return (
    <>
      <p className={styles.lead}>
        {isPerfect ? 'Закрыто полностью' : 'Лучший результат'}
      </p>
      <h2 className={styles.big}>
        {best.length === 1
          ? formatDay(best[0]!.date, { weekday: 'long' })
          : plural(best.length, 'день', 'дня', 'дней')}
      </h2>
      <ul className={styles.bars}>
        {recap.days.map(({ date, closed, planned }, index) => (
          <li
            key={date}
            data-best={best.some((day) => day.date === date) || undefined}
          >
            <span>
              <span className="visually-hidden">закрыто </span>
              {planned > 0 ? `${closed}/${planned}` : '–'}
            </span>
            <span className={styles.bar}>
              <motion.i
                initial={{ scaleY: 0 }}
                animate={{ scaleY: planned ? closed / planned : 0 }}
                transition={{ ...lively, delay: 0.25 + index * 0.07 }}
              />
            </span>
            <span>{WEEKDAYS[weekdayOf(date) - 1]}</span>
          </li>
        ))}
      </ul>
      <p className={styles.note}>
        Всего {plural(recap.points, 'очко', 'очка', 'очков')} за неделю
      </p>
    </>
  );
}

interface HabitsSlideProps {
  recap: WeekRecap;
  habits: HabitCard[];
}

export function HabitsSlide({ recap, habits }: HabitsSlideProps) {
  const results = recap.habits.flatMap(({ habitId, closed, planned }) => {
    const habit = habits.find((item) => item.id === habitId);
    return habit ? [{ habit, closed, planned }] : [];
  });
  const best = results[0];
  const reason = MISS_REASONS.find((item) => item.reason === recap.mainReason);
  if (!best) return null;

  return (
    <>
      <p className={styles.lead}>
        {best.closed / best.planned >= 0.5 ? 'Опора недели' : 'Лучше всего шло'}
      </p>
      <motion.span
        className={styles.hero}
        data-color={best.habit.color}
        initial={{ scale: 0.4, rotate: -14 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ ...lively, delay: 0.1 }}
      >
        <HabitIcon name={best.habit.icon} size={64} />
      </motion.span>
      <h2>
        {best.habit.title}: {best.closed} из {best.planned}
      </h2>
      <ul className={styles.results}>
        {results.slice(1, 6).map(({ habit, closed, planned }, index) => (
          <motion.li
            key={habit.id}
            data-color={habit.color}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ ...smooth, delay: 0.3 + index * 0.07 }}
          >
            <HabitIcon name={habit.icon} />
            <span>{habit.title}</span>
            <strong>
              {closed} из {planned}
            </strong>
          </motion.li>
        ))}
      </ul>
      {reason && (
        <p className={styles.note}>
          Чаще всего мешало: {reason.label.toLowerCase()}
        </p>
      )}
    </>
  );
}

export function MinimumSlide({ recap }: { recap: WeekRecap }) {
  const { savedByMinimum, closedMinimum } = recap;
  return (
    <>
      <p className={styles.lead}>Минимум выручил</p>
      <p className={styles.number}>
        <RollingNumber value={savedByMinimum || closedMinimum} />
      </p>
      <h2>
        {savedByMinimum > 0
          ? `${plural(savedByMinimum, 'день закрылся', 'дня закрылись', 'дней закрылись')} полностью только благодаря ему`
          : `${plural(closedMinimum, 'раз', 'раза', 'раз')} привычка не прервалась в трудный день`}
      </h2>
      <span className={styles.halves} aria-hidden>
        <motion.i
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ ...lively, delay: 0.3 }}
        />
      </span>
      <p className={styles.note}>Мало сделать лучше, чем пропустить</p>
    </>
  );
}

interface AheadSlideProps {
  forecast: ForecastDay[];
  habits: HabitCard[];
  today: Day;
}

export function AheadSlide({ forecast, habits, today }: AheadSlideProps) {
  const hardest = forecast
    .filter((day) => !day.isPaused)
    .flatMap(({ date, habits: day }) =>
      day.map(({ habitId, risk }) => ({ date, habitId, risk })),
    )
    .sort((a, b) => b.risk - a.risk)[0];
  const habit = habits.find((item) => item.id === hardest?.habitId);
  if (!hardest || !habit) return <h2>Впереди чистая неделя</h2>;

  return (
    <>
      <p className={styles.lead}>Что впереди</p>
      <span className={styles.hero} data-color={habit.color}>
        <HabitIcon name={habit.icon} size={64} />
      </span>
      <h2>
        Самое трудное место: «{habit.title}» {describeDay(hardest.date, today)}
      </h2>
      <p className={styles.note}>
        Риск срыва {hardest.risk}%. Сразу запланируй минимум:{' '}
        {habit.minimumGoal}
      </p>
    </>
  );
}
