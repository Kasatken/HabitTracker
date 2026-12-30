import type { CompletionLevel, Day, HabitCard, TodayView } from '@contract';

/** Показывает результат нажатия, не дожидаясь ответа сервера. */

const POINTS: Record<CompletionLevel, number> = { FULL: 10, MINIMUM: 5 };

export function isClosed(
  status: HabitCard['status'],
): status is CompletionLevel {
  return status === 'FULL' || status === 'MINIMUM';
}

/** Ставит или снимает отметку. level = null означает «снять». */
export function withEntry(
  today: TodayView,
  habitId: string,
  date: Day,
  level: CompletionLevel | null,
): TodayView {
  const isToday = date === today.date;
  const now = new Date();

  const habits = today.habits.map((habit): HabitCard => {
    if (habit.id !== habitId) return habit;
    const history = habit.history.filter((day) => day.date !== date);
    if (level) history.push({ date, status: level });
    if (!isToday) return { ...habit, history };
    return {
      ...habit,
      history,
      status: level,
      movedTo: null,
      // Когда минимум дорастает до полного, время первой отметки остаётся.
      completedMinute: level
        ? (habit.completedMinute ?? now.getHours() * 60 + now.getMinutes())
        : null,
    };
  });

  const active = habits.filter(
    (habit) => habit.isScheduledToday && habit.status !== 'MOVED',
  );
  const earned = active
    .map((habit) => habit.status)
    .filter(isClosed)
    .reduce((sum, status) => sum + POINTS[status], 0);
  return {
    ...today,
    habits,
    points: { earned, possible: active.length * POINTS.FULL },
  };
}

export function withoutMissedDay(
  today: TodayView,
  habitId: string,
  date: Day,
): TodayView {
  return {
    ...today,
    missedDays: today.missedDays.filter(
      (day) => day.habitId !== habitId || day.date !== date,
    ),
  };
}
