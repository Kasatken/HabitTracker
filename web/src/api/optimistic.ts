import type { CompletionLevel, Day, HabitCard, TodayView } from '@contract';
import { levelOf } from '@goals';
import { currentMinute, weekdayOf } from '../ui/dates.ts';
import type { Mark } from './outbox.ts';

/** Показывает результат нажатия, не дожидаясь ответа сервера. */

const EMPTY_NOTE = { text: '', liked: '', disliked: '', tomorrow: '' };
const POINTS: Record<CompletionLevel, number> = { FULL: 10, MINIMUM: 5 };

export function isClosed(
  status: HabitCard['status'],
): status is CompletionLevel {
  return status === 'FULL' || status === 'MINIMUM';
}

/** Показывает отметку так, будто сервер её уже принял. */
export function applyMark(today: TodayView, mark: Mark): TodayView {
  if (mark.kind === 'note') {
    if (mark.date !== today.date) return today;
    const note = mark.note && { ...EMPTY_NOTE, ...today.note, ...mark.note };
    return { ...today, note };
  }

  const { habitId, date } = mark;
  const habit = today.habits.find((item) => item.id === habitId);
  if (!habit) return today;
  const isAmount = mark.kind === 'amount';
  const level = isAmount ? levelOf(mark.amount, habit) : mark.level;
  const updated = withEntry(today, habitId, date, level);
  if (date !== today.date) return withoutMissedDay(updated, habitId, date);

  const amount = isAmount ? mark.amount : 0;
  return {
    ...updated,
    habits: updated.habits.map((item) =>
      item.id === habitId ? { ...item, amount } : item,
    ),
  };
}

/** Без сети сохранённый вчерашний экран сам переходит на новый день. */
export function startDay(today: TodayView, date: Day): TodayView {
  if (today.date === date) return today;
  const habits = today.habits.map((habit): HabitCard => ({
    ...habit,
    isScheduledToday: habit.weekdays.includes(weekdayOf(date)),
    status: null,
    completedMinute: null,
    amount: 0,
    movedTo: null,
    canMoveTo: null,
    risk: null,
  }));
  const planned = habits.filter((habit) => habit.isScheduledToday).length;
  return {
    ...today,
    date,
    habits,
    points: { earned: 0, possible: planned * POINTS.FULL },
    missedDays: [],
    note: null,
  };
}

/** Ставит или снимает отметку. level = null означает «снять». */
export function withEntry(
  today: TodayView,
  habitId: string,
  date: Day,
  level: CompletionLevel | null,
): TodayView {
  const isToday = date === today.date;

  const habits = today.habits.map((habit): HabitCard => {
    if (habit.id !== habitId) return habit;
    const history = habit.history.filter((day) => day.date !== date);
    // Прошедший день без отметки становится пропуском.
    const status = level ?? (isToday ? null : 'MISSED');
    if (status) history.push({ date, status });
    if (!isToday) return { ...habit, history };
    return {
      ...habit,
      history,
      status: level,
      movedTo: null,
      // Сделанное уже не сорвётся, и переносить его некуда.
      risk: level ? null : habit.risk,
      canMoveTo: level ? null : habit.canMoveTo,
      // Когда минимум дорастает до полного, время первой отметки остаётся.
      completedMinute: level
        ? (habit.completedMinute ?? currentMinute())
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
