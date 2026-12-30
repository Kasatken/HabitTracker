import type { HabitCard, TodayView } from '@contract';
import { expect, it } from 'vitest';
import { nameEpisode } from './episode.ts';

/** 3 марта 2026 — вторник. */
const DATE = '2026-03-03';

const habit = (changes: Partial<HabitCard> = {}) =>
  ({
    isScheduledToday: true,
    status: null,
    history: [],
    ...changes,
  }) as unknown as HabitCard;

const day = (changes: Partial<TodayView> = {}) =>
  ({
    date: DATE,
    dayNumber: 12,
    habits: [habit()],
    freezes: { tokens: 0, daysToNextToken: 5, days: [] },
    ...changes,
  }) as TodayView;

it('в обычный день называет серию по дню недели', () => {
  expect(nameEpisode(day())).toBe('Вторник наносит ответный удар');
});

it('замечает паузу, рубеж и закрытый день', () => {
  const paused = day({
    freezes: {
      tokens: 0,
      daysToNextToken: 5,
      days: [{ date: DATE, reason: 'SICK' }],
    },
  });
  expect(nameEpisode(paused)).toBe('Та, где все под пледом');
  expect(nameEpisode(day({ dayNumber: 100 }))).toContain('Сотая серия');
  expect(nameEpisode(day({ habits: [habit({ status: 'FULL' })] }))).toBe(
    'Та, где всё уже сделано',
  );
});

it('после перерыва встречает героя', () => {
  const missed = ['2026-02-28', '2026-03-01', '2026-03-02'].map((date) => ({
    date,
    status: 'MISSED' as const,
  }));
  expect(nameEpisode(day({ habits: [habit({ history: missed })] }))).toBe(
    'Возвращение героя',
  );
});
