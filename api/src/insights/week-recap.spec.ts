import { expect, it } from 'vitest';
import { addDays } from '../calendar.js';
import type { EntryStatus } from '../contract.js';
import { buildWeekRecap, lastWeekStart } from './week-recap.js';

function createHabit(id: string, statuses: EntryStatus[]) {
  const days = statuses.map((status, index) => ({
    date: addDays('2026-03-02', index),
    status,
    completedMinute: null,
    movedTo: null,
  }));
  return { id, days };
}

it('берёт последнюю завершённую неделю', () => {
  expect(lastWeekStart('2026-03-09')).toBe('2026-03-02');
  expect(lastWeekStart('2026-03-15')).toBe('2026-03-02');
});

it('считает дни, которые спас минимум, и сортирует привычки', () => {
  const hard = createHabit('трудная', ['MISSED', 'MINIMUM', 'FULL']);
  const steady = createHabit('ровная', ['FULL', 'FULL', 'FULL']);

  const recap = buildWeekRecap([hard, steady], '2026-03-02');

  expect(recap).toMatchObject({ consistency: 83, savedByMinimum: 1 });
  expect(recap?.habits.map((habit) => habit.habitId)).toEqual([
    'ровная',
    'трудная',
  ]);
  expect(recap?.days[0]).toEqual({ date: '2026-03-02', closed: 1, planned: 2 });
});

it('без данных итогов нет', () => {
  expect(buildWeekRecap([], '2026-03-02')).toBeNull();
});
