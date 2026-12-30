import type {
  BehaviorView,
  Day,
  ForecastDay,
  HabitCard,
  RiskFactor,
  RiskFactorName,
} from '@contract';
import { motion } from 'motion/react';
import { useState } from 'react';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { ChartCard } from '../insights/chart-card.tsx';
import { describeDay, formatDay, WEEKDAYS, weekdayOf } from '../ui/dates.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { smooth } from '../ui/motion.ts';
import type { Mood } from '../ui/shapes.ts';
import styles from './week-forecast.module.css';

interface Props {
  behavior: BehaviorView;
  habits: HabitCard[];
  today: Day;
}

/** Ниже такого шанса советуем сразу запланировать минимум. */
const LOW_CHANCE = 60;
/** Меньшая разница между днями ничего не значит. */
const NOTICEABLE_GAP = 5;
/** Показываем только то, что требует внимания. */
const SHOWN_HABITS = 3;

/** Прогноз как погода: у каждого дня своё лицо, по нажатию видны привычки. */
export function WeekForecast({ behavior, habits, today }: Props) {
  const { forecast, factors, samples } = behavior;
  const hardest = forecast && findHardestDay(forecast);
  const [chosen, setChosen] = useState<Day | null>(null);

  if (!forecast) {
    return (
      <ChartCard title="Прогноз на неделю" summary={explainAbsence(samples)}>
        {samples.collected < samples.needed && (
          <span className={styles.progress}>
            <motion.i
              initial={{ scaleX: 0 }}
              animate={{ scaleX: samples.collected / samples.needed }}
              transition={smooth}
            />
          </span>
        )}
      </ChartCard>
    );
  }

  const selected =
    forecast.find(({ date }) => date === (chosen ?? hardest)) ?? forecast[0]!;
  return (
    <ChartCard
      title="Прогноз на неделю"
      summary={
        hardest
          ? `Труднее всего будет ${describeDay(hardest, today)}.`
          : 'Неделя ожидается ровной.'
      }
    >
      <div className={styles.days} role="group" aria-label="День недели">
        {forecast.map((day) => {
          const chance = averageChance(day);
          return (
            <button
              key={day.date}
              type="button"
              aria-pressed={day === selected}
              onClick={() => setChosen(day.date)}
            >
              <span>{WEEKDAYS[weekdayOf(day.date) - 1]}</span>
              <span className={styles.face}>
                <DayMascot mood={chooseMood(day)} />
              </span>
              <strong>{chance === null ? '–' : `${chance}%`}</strong>
            </button>
          );
        })}
      </div>
      <DayPlan day={selected} habits={habits} today={today} />
      {factors.length > 0 && (
        <p className={styles.note}>{describeFactors(factors)}</p>
      )}
    </ChartCard>
  );
}

interface DayPlanProps {
  day: ForecastDay;
  habits: HabitCard[];
  today: Day;
}

/** Самые рискованные привычки выбранного дня. */
function DayPlan({ day, habits, today }: DayPlanProps) {
  const plan = day.habits
    .flatMap(({ habitId, risk }) => {
      const habit = habits.find((item) => item.id === habitId);
      return habit ? [{ habit, chance: 100 - risk }] : [];
    })
    .sort((a, b) => a.chance - b.chance)
    .slice(0, SHOWN_HABITS);

  return (
    <div className={styles.plan} aria-live="polite">
      <h3>
        {day.date === today
          ? 'Сегодня'
          : formatDay(day.date, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
      </h3>
      {day.isPaused && <p>День на паузе, ничего не сорвётся.</p>}
      {plan.length === 0 && !day.isPaused && <p>Всё уже сделано.</p>}
      <ul>
        {plan.map(({ habit, chance }) => (
          <li key={habit.id} data-color={habit.color}>
            <HabitIcon name={habit.icon} size={22} />
            <span>{habit.title}</span>
            <strong>{chance}%</strong>
            <span className={styles.track}>
              <motion.i
                initial={false}
                animate={{ scaleX: chance / 100 }}
                transition={smooth}
              />
            </span>
          </li>
        ))}
      </ul>
      {plan.some(({ chance }) => chance < LOW_CHANCE) && (
        <p>Запланируй на этот день минимум, его хватит.</p>
      )}
    </div>
  );
}

const FACTOR_CASES: Record<RiskFactorName, string> = {
  AFTER_MISS: 'сразу после пропуска',
  STREAK: 'после недели без пропусков',
  BUSY_DAY: 'когда дел много',
  LATE_HOURS: 'поздно вечером',
};

/** «Риск выше сразу после пропуска (+22%) и ниже после недели без пропусков (−8%).» */
function describeFactors(factors: RiskFactor[]): string {
  const harmful = factors.find(({ effect }) => effect > 0);
  const helpful = factors.find(({ effect }) => effect < 0);
  const parts = [
    harmful && `выше ${FACTOR_CASES[harmful.name]} (+${harmful.effect}%)`,
    helpful && `ниже ${FACTOR_CASES[helpful.name]} (−${-helpful.effect}%)`,
  ];
  return `Риск ${parts.filter(Boolean).join(' и ')}.`;
}

function averageChance({ habits }: ForecastDay): number | null {
  if (habits.length === 0) return null;
  const risk = habits.reduce((sum, habit) => sum + habit.risk, 0);
  return Math.round(100 - risk / habits.length);
}

function chooseMood(day: ForecastDay): Mood {
  const chance = averageChance(day);
  if (day.isPaused) return 'frozen';
  if (chance === null) return 'happy';
  if (chance >= 80) return 'proud';
  if (chance >= 65) return 'happy';
  return chance >= 40 ? 'started' : 'asleep';
}

/** Самый трудный день или null, если все дни почти одинаковые. */
function findHardestDay(forecast: ForecastDay[]): Day | null {
  const chances = forecast.flatMap((day) => {
    const chance = averageChance(day);
    return chance === null || day.isPaused ? [] : [{ date: day.date, chance }];
  });
  if (chances.length === 0) return null;
  const hardest = chances.reduce((a, b) => (b.chance < a.chance ? b : a));
  const usual =
    chances.reduce((sum, day) => sum + day.chance, 0) / chances.length;
  return usual - hardest.chance >= NOTICEABLE_GAP ? hardest.date : null;
}

function explainAbsence({
  collected,
  needed,
}: BehaviorView['samples']): string {
  return collected < needed
    ? `Собираю отметки: ${collected} из ${needed}. Потом покажу трудные дни заранее.`
    : 'Срывов почти не было, предсказывать пока нечего.';
}
