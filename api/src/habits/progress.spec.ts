import { describe, expect, it } from 'vitest';
import type { EntryStatus } from '../contract.js';
import { calculateConsistency, countFreezeTokens } from './progress.js';

const closedDay = { closed: 2, missed: 0, frozen: 0 };
const missedDay = { closed: 1, missed: 1, frozen: 0 };
const frozenDay = { closed: 0, missed: 0, frozen: 2 };

function repeat<T>(value: T, times: number): T[] {
  return new Array<T>(times).fill(value);
}

describe('индекс консистентности', () => {
  it('после одного пропуска падает на несколько процентов, а не до нуля', () => {
    const month: EntryStatus[] = repeat('FULL', 29);
    expect(calculateConsistency(month)).toBe(100);
    expect(calculateConsistency([...month, 'MISSED'])).toBe(97);
  });

  it('не замечает паузы и переносы', () => {
    expect(calculateConsistency(['FULL', 'FROZEN', 'MOVED'])).toBe(100);
  });

  it('не выдумывает число, когда данных нет', () => {
    expect(calculateConsistency([])).toBeNull();
  });
});

describe('жетоны паузы', () => {
  it('копятся за каждые пять дней подряд', () => {
    expect(countFreezeTokens(repeat(closedDay, 12))).toEqual({
      earned: 2,
      daysToNextToken: 3,
    });
  });

  it('пропуск начинает серию заново, но жетоны остаются', () => {
    const days = [...repeat(closedDay, 5), missedDay, closedDay];
    expect(countFreezeTokens(days)).toEqual({ earned: 1, daysToNextToken: 4 });
  });

  it('пауза серию не рвёт', () => {
    const days = [...repeat(closedDay, 4), frozenDay, closedDay];
    expect(countFreezeTokens(days).earned).toBe(1);
  });
});
