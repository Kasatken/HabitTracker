import { describe, expect, it } from 'vitest';
import { addDays, weekdayOf } from '../calendar.js';
import { predict } from './logistic-regression.js';
import {
  describeDay,
  explainRisk,
  type PastDay,
  trainRiskModel,
} from './risk-model.js';

const FIRST_DAY = '2026-01-05';

function createHistory(
  length: number,
  isMissed: (date: string, index: number) => boolean,
): PastDay[] {
  return Array.from({ length }, (_, index) => {
    const date = addDays(FIRST_DAY, index);
    const missed = isMissed(date, index);
    return {
      date,
      status: missed ? 'MISSED' : 'FULL',
      completedMinute: missed ? null : 540,
    };
  });
}

describe('прогноз срыва', () => {
  it('замечает слабый день недели', () => {
    const history = createHistory(84, (date) => weekdayOf(date) === 2);
    const weights = trainRiskModel([history])!;
    // 84 дня — ровно 12 недель, поэтому следующий день снова понедельник.
    const monday = addDays(FIRST_DAY, 84);
    const tuesday = addDays(FIRST_DAY, 85);

    const mondayRisk = predict(weights, describeDay(monday, history, 1));
    const tuesdayRisk = predict(weights, describeDay(tuesday, history, 1));

    expect(tuesdayRisk).toBeGreaterThan(0.6);
    expect(mondayRisk).toBeLessThan(0.3);
  });

  it('различает крепкую и слабую привычку', () => {
    const steady = createHistory(84, (_, index) => index % 12 === 0);
    const shaky = createHistory(84, (_, index) => index % 2 === 0);
    const weights = trainRiskModel([steady, shaky])!;
    const nextDay = addDays(FIRST_DAY, 84);
    const riskOf = (history: PastDay[]) =>
      predict(weights, describeDay(nextDay, history, 2));

    expect(riskOf(steady)).toBeLessThan(0.25);
    expect(riskOf(shaky)).toBeGreaterThan(0.4);
  });

  it('объясняет, что пропуски идут парами', () => {
    const history = createHistory(120, (_, index) => index % 7 < 2);
    // Вес есть только у признака «вчера был пропуск».
    const weights = [-1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    const factors = explainRisk(weights, [history]);

    expect(factors.map(({ name }) => name)).toEqual(['AFTER_MISS']);
    expect(factors[0]!.effect).toBeGreaterThan(40);
  });

  it('не выдаёт шум за закономерность', () => {
    const history = createHistory(120, (_, index) => index % 7 < 2);
    // Невозможное сочетание: пропуск будто бы помогает, а серия мешает.
    const weights = [-1, 0, 3, -2, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    expect(explainRisk(weights, [history])).toEqual([]);
  });

  it('молчит, пока данных мало', () => {
    expect(
      trainRiskModel([createHistory(20, (_, index) => index % 2 === 0)]),
    ).toBeNull();
  });

  it('молчит, если срывов почти не было', () => {
    expect(
      trainRiskModel([createHistory(100, (_, index) => index === 50)]),
    ).toBeNull();
  });
});
