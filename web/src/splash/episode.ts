import type { TodayView } from '@contract';
import { isClosed } from '../api/optimistic.ts';
import { isAfterBreak, isWaiting } from '../today/progress.ts';
import { addDays, weekdayOf } from '../ui/dates.ts';

const MILESTONES: Record<number, string> = {
  1: 'Знакомство с твоими привычками',
  7: 'Первая неделя позади',
  30: 'Месяц спустя',
  100: 'Сотая серия. Спецвыпуск',
  365: 'Год спустя',
};

const WEEKDAY_TITLES = [
  'Понедельник начинается с минимума',
  'Вторник наносит ответный удар',
  'Среда. Экватор недели',
  'Почти пятница',
  'Пятница, но сначала дело',
  'Суббота без будильника',
  'Воскресенье. Финал недели',
];

/** Название «серии» дня, как в титрах ситкома. */
export function nameEpisode(today: TodayView): string {
  const planned = today.habits.filter((habit) => habit.isScheduledToday);
  const isPaused = today.freezes.days.some((day) => day.date === today.date);
  const yesterday = addDays(today.date, -1);
  const yesterdayStatuses = today.habits.flatMap((habit) =>
    habit.history
      .filter((day) => day.date === yesterday)
      .map((day) => day.status),
  );

  if (isPaused) return 'Та, где все под пледом';
  if (isAfterBreak(today)) return 'Возвращение героя';
  const milestone = MILESTONES[today.dayNumber];
  if (milestone) return milestone;
  if (planned.length > 0 && !planned.some(isWaiting)) {
    return 'Та, где всё уже сделано';
  }
  if (yesterdayStatuses.length > 1 && yesterdayStatuses.every(isClosed)) {
    return 'Вчера не было случайностью';
  }
  return WEEKDAY_TITLES[weekdayOf(today.date) - 1]!;
}
