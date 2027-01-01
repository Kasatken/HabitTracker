import type { HabitCard, InsightsView } from '@contract';
import { motion } from 'motion/react';
import { useState } from 'react';
import {
  useInsights,
  useToday,
  useWeekRecap,
  useWork,
} from '../api/queries.ts';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { RecapBanner } from '../recap/recap-banner.tsx';
import { smooth } from '../ui/motion.ts';
import { RollingNumber } from '../ui/rolling-number.tsx';
import { StatusScreen } from '../ui/status-screen.tsx';
import { WorkChart } from '../work/work-chart.tsx';
import { Diary } from './diary.tsx';
import styles from './insights-page.module.css';
import { MissReasons } from './miss-reasons.tsx';
import { hasTime, TimeHeatmap } from './time-heatmap.tsx';
import { TrendChart } from './trend-chart.tsx';
import { hasWeekdays, WeekdayBars } from './weekday-bars.tsx';

const PERIODS = [14, 30];

export function InsightsPage() {
  const [days, setDays] = useState(30);
  const [habitId, setHabitId] = useState<string | null>(null);
  const today = useToday();
  const insights = useInsights(days, habitId);
  const recap = useWeekRecap();
  const { data: work } = useWork(days);

  // Итоги ждём тоже: появившись позже, баннер сдвинул бы весь экран вниз.
  if (!insights.data || !today.data || recap.isPending) {
    return (
      <StatusScreen
        error={insights.error ?? today.error}
        onRetry={() => void Promise.all([insights.refetch(), today.refetch()])}
      />
    );
  }

  const { habits } = today.data;
  const selected = habits.find((habit) => habit.id === habitId);
  return (
    <div className={styles.page} data-color={selected?.color ?? 'lime'}>
      <header className={styles.header}>
        <h1>Аналитика</h1>
        <PeriodSwitch value={days} onChange={setDays} />
      </header>
      {recap.data && <RecapBanner recap={recap.data} to="/insights/recap" />}
      <HabitFilter habits={habits} value={habitId} onChange={setHabitId} />
      <Overview insights={insights.data} />
      {work && <WorkChart days={work.days} />}
      {insights.data.notes.length > 0 && <Diary notes={insights.data.notes} />}
      <Regularities insights={insights.data} />
    </div>
  );
}

/** Показываем только то, что уже есть что показать. */
function Regularities({ insights }: { insights: InsightsView }) {
  const { time, weekdays, missReasons } = insights;
  const isEmpty =
    !hasTime(time) && !hasWeekdays(weekdays) && missReasons.length === 0;
  if (isEmpty) {
    return (
      <p className={styles.later}>
        Через пару недель здесь появятся твоё лучшее время, слабые дни и причины
        пропусков.
      </p>
    );
  }

  return (
    <>
      <h2 className={styles.subtitle}>Закономерности за три месяца</h2>
      <div className={styles.cards}>
        {hasTime(time) && <TimeHeatmap time={time} />}
        {hasWeekdays(weekdays) && <WeekdayBars weekdays={weekdays} />}
        {missReasons.length > 0 && <MissReasons reasons={missReasons} />}
      </div>
    </>
  );
}

function Overview({ insights }: { insights: InsightsView }) {
  return (
    <section className={styles.overview}>
      <p className={styles.index}>
        <strong>
          {insights.consistency === null ? (
            '–'
          ) : (
            <>
              <RollingNumber value={insights.consistency} />%
            </>
          )}
        </strong>
        <span>
          стабильность
          <small>доля закрытых дней</small>
        </span>
      </p>
      <TrendChart trend={insights.trend} />
      <dl className={styles.totals}>
        <div>
          <dd>
            <RollingNumber value={insights.closedFull} />
          </dd>
          <dt>полностью</dt>
        </div>
        <div>
          <dd>
            <RollingNumber value={insights.closedMinimum} />
          </dd>
          <dt>минимум</dt>
        </div>
        <div>
          <dd>
            <RollingNumber value={insights.points} />
          </dd>
          <dt>очков</dt>
        </div>
      </dl>
    </section>
  );
}

function PeriodSwitch({
  value,
  onChange,
}: {
  value: number;
  onChange: (days: number) => void;
}) {
  return (
    <div className={styles.periods} role="group" aria-label="Период">
      {PERIODS.map((days) => (
        <button
          key={days}
          type="button"
          aria-pressed={days === value}
          onClick={() => onChange(days)}
        >
          {days === value && (
            <motion.span
              layoutId="active-period"
              className={styles.activePeriod}
              style={{ borderRadius: 18 }}
              transition={smooth}
            />
          )}
          <span>{days} дней</span>
        </button>
      ))}
    </div>
  );
}

function HabitFilter({
  habits,
  value,
  onChange,
}: {
  habits: HabitCard[];
  value: string | null;
  onChange: (habitId: string | null) => void;
}) {
  if (habits.length < 2) return null;
  return (
    <div className={styles.filter} role="group" aria-label="Привычка">
      <button
        type="button"
        aria-pressed={value === null}
        onClick={() => onChange(null)}
      >
        Все
      </button>
      {habits.map((habit) => (
        <button
          key={habit.id}
          type="button"
          data-color={habit.color}
          aria-pressed={habit.id === value}
          onClick={() => onChange(habit.id === value ? null : habit.id)}
        >
          <HabitIcon name={habit.icon} size={18} />
          {habit.title}
        </button>
      ))}
    </div>
  );
}
