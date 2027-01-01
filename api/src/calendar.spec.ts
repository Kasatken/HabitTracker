import { expect, it } from 'vitest';
import { boundsOf } from './calendar.js';

it('находит границы дня в разных поясах', () => {
  expect(boundsOf('2026-03-02', 'Europe/Moscow').start.toISOString()).toBe(
    '2026-03-01T21:00:00.000Z',
  );
  expect(boundsOf('2026-03-02', 'America/New_York').start.toISOString()).toBe(
    '2026-03-02T05:00:00.000Z',
  );
});

it('в день перевода часов сутки короче или длиннее', () => {
  const hours = (day: string) => {
    const { start, end } = boundsOf(day, 'Europe/Paris');
    return (end.getTime() - start.getTime()) / 3_600_000;
  };
  expect([
    hours('2026-03-29'),
    hours('2026-10-25'),
    hours('2026-06-01'),
  ]).toEqual([23, 25, 24]);
});
