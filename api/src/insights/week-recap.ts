import { addDays, daysBetween, weekdayOf } from '../calendar.js';
import type { Day, WeekRecap } from '../contract.js';
import type { HabitWithDays } from '../habits/habits.service.js';
import {
  calculateConsistency,
  countPoints,
  isClosed,
} from '../habits/progress.js';

type RecapHabit = Pick<HabitWithDays, 'id' | 'days'>;

/** Понедельник последней полностью прошедшей недели. */
export function lastWeekStart(today: Day): Day {
  return addDays(today, 1 - weekdayOf(today) - 7);
}

/** Итоги недели или null, если на ней ещё ничего не планировалось. */
export function buildWeekRecap(
  habits: RecapHabit[],
  firstDay: Day,
): Omit<WeekRecap, 'mainReason'> | null {
  const lastDay = addDays(firstDay, 6);
  const statusesBetween = (days: HabitWithDays['days'], from: Day, to: Day) =>
    days
      .filter((day) => day.date >= from && day.date <= to)
      .map((day) => day.status);

  const allDays = habits.flatMap((habit) => habit.days);
  const statuses = statusesBetween(allDays, firstDay, lastDay);
  const consistency = calculateConsistency(statuses);
  if (consistency === null) return null;

  const days = daysBetween(firstDay, lastDay).map((date) => ({
    date,
    ...countOutcomes(statusesBetween(allDays, date, date)),
  }));
  const habitResults = habits
    .map((habit) => ({
      habitId: habit.id,
      ...countOutcomes(statusesBetween(habit.days, firstDay, lastDay)),
    }))
    .filter((habit) => habit.planned > 0)
    .sort(
      (a, b) =>
        b.closed / b.planned - a.closed / a.planned || b.closed - a.closed,
    );

  return {
    firstDay,
    lastDay,
    consistency,
    previousConsistency: calculateConsistency(
      statusesBetween(allDays, addDays(firstDay, -7), addDays(firstDay, -1)),
    ),
    closedFull: statuses.filter((status) => status === 'FULL').length,
    closedMinimum: statuses.filter((status) => status === 'MINIMUM').length,
    points: countPoints(statuses),
    savedByMinimum: days.filter(
      (day) =>
        day.planned > 0 &&
        day.closed === day.planned &&
        statusesBetween(allDays, day.date, day.date).includes('MINIMUM'),
    ).length,
    days,
    habits: habitResults,
  };
}

function countOutcomes(statuses: HabitWithDays['days'][number]['status'][]) {
  const closed = statuses.filter(isClosed).length;
  const missed = statuses.filter((status) => status === 'MISSED').length;
  return { closed, planned: closed + missed };
}
