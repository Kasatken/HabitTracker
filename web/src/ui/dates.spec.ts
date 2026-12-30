import { expect, it } from 'vitest';
import {
  addDays,
  describeDay,
  formatRange,
  plural,
  weekdayOf,
} from './dates.ts';

it('считает дни через границу года', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(weekdayOf('2027-01-03')).toBe(7);
});

it('называет ближайшие дни словами', () => {
  expect(describeDay('2026-12-31', '2026-12-30')).toBe('завтра');
  expect(describeDay('2026-12-29', '2026-12-30')).toBe('вчера');
});

it('сокращает промежуток внутри одного месяца', () => {
  expect(formatRange('2026-12-21', '2026-12-27')).toBe('21–27 декабря');
  expect(formatRange('2026-12-28', '2027-01-03')).toBe('28 декабря – 3 января');
});

it('склоняет слова после числа', () => {
  const days = [1, 3, 5, 11, 21].map((n) => plural(n, 'день', 'дня', 'дней'));
  expect(days).toEqual(['1 день', '3 дня', '5 дней', '11 дней', '21 день']);
});
