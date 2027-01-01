import { describe, expect, it } from 'vitest';
import { readHours } from './chat.service.js';
import { looksDangerous } from './crisis.js';
import { findHardHours, shouldCheckIn } from './hard-hours.js';
import { countCalmDays } from './support.service.js';
import { describeWeek } from './week.js';

const at = (hour: number, minute = 0) => hour * 60 + minute;

describe('опасные слова', () => {
  it.each([
    'Я больше не хочу жить',
    'жить не хочу совсем',
    'думаю покончить с собой',
    'Хочу себя убить',
    'лучше бы умереть',
    'опять порезал... хочу порезать себя',
    'мысли о самоубийстве',
    'всем будет легче, если меня не станет',
    'им лучше без меня',
    'не вижу смысла в жизни',
  ])('замечает: %s', (text) => expect(looksDangerous(text)).toBe(true));

  it.each([
    'Сегодня тянет сильнее обычного',
    'Хочу жить нормально, без этого',
    'Опять сорвался и злюсь на себя',
    'Устал, сил нет',
    'Убил вечер на сериал',
    'Нет смысла начинать сегодня',
  ])('не пугается: %s', (text) => expect(looksDangerous(text)).toBe(false));
});

describe('трудные часы', () => {
  it('сначала верит словам, потом отметкам', () => {
    expect(findHardHours([22, 1], [at(15), at(15)])).toEqual([22, 1]);
    const urges = [at(23, 10), at(23, 40), at(0, 5), at(14), at(14, 20), at(9)];
    expect(findHardHours([22], urges)).toEqual([14, 23]);
  });

  it('спрашивает за полчаса, в том числе через полночь', () => {
    const check = (minute: number, changes = {}) =>
      shouldCheckIn({
        minute,
        hardHours: [23, 0],
        sent: [],
        lastMoment: null,
        ...changes,
      });
    expect(check(at(22, 29))).toBe(false);
    expect(check(at(22, 30))).toBe(true);
    expect(check(at(23, 30))).toBe(true);
    expect(check(at(23, 30), { sent: [at(22, 45)] })).toBe(false);
    expect(check(at(22, 40), { lastMoment: at(22) })).toBe(false);
    expect(check(at(22, 40), { sent: [at(9), at(14)] })).toBe(false);
  });

  it('читает часы из обычной фразы', () => {
    expect(readHours('после 22 и в 1:30')).toEqual([22, 1]);
    expect(readHours('24')).toEqual([0]);
    expect(readHours('не знаю')).toEqual([]);
  });
});

it('срыв не обнуляет счёт спокойных дней', () => {
  const lapse = { date: '2026-03-05', kind: 'LAPSE' as const };
  const urge = { date: '2026-03-06', kind: 'URGE' as const };
  expect(
    countCalmDays([lapse, lapse, urge], '2026-03-01', '2026-03-10'),
  ).toEqual({ calmDays: 9, countedDays: 10 });
  expect(countCalmDays([], '2026-03-10', '2026-03-10')).toEqual({
    calmDays: 1,
    countedDays: 1,
  });
});

it('итог недели молчит, пока отметок мало', () => {
  const moment = (hour: number, kind: 'URGE' | 'LAPSE' = 'URGE') => ({
    date: '2026-03-02',
    minute: at(hour),
    kind,
  });
  expect(describeWeek([moment(22), moment(23)])).toBeNull();
  const text = describeWeek([moment(22), moment(23), moment(9, 'LAPSE')]);
  expect(text).toContain('тяга 2 раза, срыв 1 раз');
  expect(text).toContain('вечером: 2 из 3');
});
