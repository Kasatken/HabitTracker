import { expect, it } from 'vitest';
import { isCountable, levelOf, readAmount, readMinutes } from './goals.js';

it('читает число в начале цели', () => {
  const goals = ['8 000 шагов', '20 страниц', '1,5 литра', 'до полуночи'];
  expect(goals.map(readAmount)).toEqual([8000, 20, null, null]);
});

it('считать понемногу можно, если минимум меньше полного', () => {
  const check = (fullGoal: string, minimumGoal: string) =>
    isCountable({ fullGoal, minimumGoal });
  expect(check('8 стаканов', '2 стакана')).toBe(true);
  expect(check('2 стакана', '8 стаканов')).toBe(false);
  expect(check('8 стаканов', 'глоток')).toBe(false);
});

it('уровень зависит от количества', () => {
  const water = { fullGoal: '8 стаканов', minimumGoal: '2 стакана' };
  const levels = [1, 2, 7, 8, 12].map((amount) => levelOf(amount, water));
  expect(levels).toEqual([null, 'MINIMUM', 'MINIMUM', 'FULL', 'FULL']);
});

it('переводит цель в минуты только для времени', () => {
  const goals = ['45 минут', '1 час', '2 ч', '3 человека', '20 страниц'];
  expect(goals.map(readMinutes)).toEqual([45, 60, 120, null, null]);
});
