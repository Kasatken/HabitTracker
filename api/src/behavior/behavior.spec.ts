import { describe, expect, it } from 'vitest';
import { addDays } from '../calendar.js';
import type { EntryStatus } from '../contract.js';
import type { PastDay } from '../risk/risk-model.js';
import {
  buildEdges,
  buildNodes,
  countPairs,
  findBreakDays,
  type HabitHistory,
  type PairRow,
} from './decision-map.js';
import { findPatterns } from './find-patterns.js';

const MORNING = 9 * 60;
const EVENING = 20 * 60;

function createHabit(
  id: string,
  minute: number,
  statuses: EntryStatus[],
): HabitHistory {
  const days = statuses.map((status, index): PastDay => ({
    date: addDays('2026-03-02', index),
    status,
    completedMinute: status === 'MISSED' ? null : minute,
  }));
  return { id, days };
}

/** Повторяет узор столько раз, сколько нужно на 60 дней. */
function repeat(pattern: EntryStatus[]): EntryStatus[] {
  return Array.from({ length: 60 }, (_, i) => pattern[i % pattern.length]!);
}

const leader = createHabit('утро', MORNING, repeat(['FULL', 'FULL', 'MISSED']));
const follower = createHabit(
  'вечер',
  EVENING,
  repeat(['FULL', 'FULL', 'MISSED', 'FULL', 'MISSED', 'MISSED']),
);

const pair: PairRow = {
  firstId: 'утро',
  secondId: 'вечер',
  doneTotal: 40,
  doneClosed: 30,
  skippedTotal: 20,
  skippedClosed: 0,
};

describe('карта решений', () => {
  const nodes = buildNodes([follower, leader], new Map([['вечер', 30]]));

  it('ставит привычки по времени суток', () => {
    expect(nodes).toEqual([
      { habitId: 'утро', usualMinute: MORNING, chance: 67 },
      { habitId: 'вечер', usualMinute: EVENING, chance: 70 },
    ]);
  });

  it('не выдумывает шанс, когда отметок не было', () => {
    const [empty] = buildNodes([createHabit('новая', 0, [])], new Map());
    expect(empty).toEqual({
      habitId: 'новая',
      usualMinute: null,
      chance: null,
    });
  });

  it('считает общие дни каждой пары', () => {
    expect(countPairs([leader, follower])).toContainEqual(pair);
  });

  it('ведёт связь только от раннего к позднему', () => {
    const mirrored = { ...pair, firstId: 'вечер', secondId: 'утро' };
    expect(buildEdges([pair, mirrored], nodes)).toEqual([
      { from: 'утро', to: 'вечер', rateIfDone: 75, rateIfSkipped: 0 },
    ]);
  });

  it('не показывает связь, похожую на случайность', () => {
    const weak = { ...pair, doneClosed: 24, skippedClosed: 9 };
    expect(buildEdges([weak], nodes)).toEqual([]);
  });
});

it('перерывом считает только несколько пустых дней подряд', () => {
  const habit = createHabit('а', MORNING, [
    'FULL',
    'MISSED',
    'FULL',
    'MISSED',
    'MISSED',
    'MISSED',
  ]);
  expect([...findBreakDays([habit])]).toEqual([
    '2026-03-05',
    '2026-03-06',
    '2026-03-07',
  ]);
});

describe('паттерны', () => {
  const kinds = (habits: HabitHistory[]) =>
    findPatterns(habits, [], new Map()).map((pattern) => pattern.kind);

  it('цепочка говорит теми же числами, что и карта', () => {
    expect(
      findPatterns([leader, follower], [pair], new Map())[0],
    ).toMatchObject({
      kind: 'CHAIN',
      habitId: 'утро',
      relatedId: 'вечер',
      rate: 75,
      otherRate: 0,
    });
  });

  it('замечает, что один пропуск тянет следующий', () => {
    const streaks = createHabit(
      'а',
      MORNING,
      repeat([...Array(5).fill('FULL'), ...Array(5).fill('MISSED')]),
    );
    expect(kinds([streaks])).toContain('DOMINO');
  });

  it('замечает, что минимум удерживает ритм', () => {
    const habit = createHabit(
      'а',
      MORNING,
      repeat(['MINIMUM', 'FULL', 'MISSED', 'MISSED']),
    );
    expect(kinds([habit])).toContain('MINIMUM_HELPS');
  });

  it('связывает срывы с тяжёлым настроением', () => {
    const moods = new Map(
      leader.days.map(({ date, status }) => [date, status === 'FULL' ? 4 : 1]),
    );
    expect(findPatterns([leader], [], moods)).toContainEqual(
      expect.objectContaining({ kind: 'LOW_MOOD', rate: 0, otherRate: 100 }),
    );
  });

  it('молчит, когда всё ровно', () => {
    expect(kinds([createHabit('а', MORNING, repeat(['FULL']))])).toEqual([]);
  });
});
