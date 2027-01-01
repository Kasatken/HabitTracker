import type { HabitCard, TodayView } from '@contract';
import { describe, expect, it } from 'vitest';
import {
  applyMark,
  startDay,
  withEntry,
  withoutMissedDay,
} from './optimistic.ts';

const habit: HabitCard = {
  id: 'math',
  title: 'Математика',
  icon: 'math',
  color: 'orange',
  fullGoal: '45 минут',
  minimumGoal: '1 задача',
  step: null,
  metric: null,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  isScheduledToday: true,
  status: null,
  completedMinute: null,
  amount: 0,
  movedTo: null,
  canMoveTo: null,
  consistency: 80,
  risk: null,
  history: [{ date: '2026-03-01', status: 'MISSED' }],
};

const today: TodayView = {
  date: '2026-03-02',
  dayNumber: 2,
  points: { earned: 0, possible: 20 },
  habits: [habit, { ...habit, id: 'book' }],
  archivedHabits: [],
  freezes: { tokens: 0, daysToNextToken: 5, days: [] },
  note: null,
  missedDays: [
    {
      habitId: 'math',
      title: '',
      icon: 'math',
      color: 'orange',
      date: '2026-03-01',
    },
  ],
};

describe('мгновенный отклик', () => {
  it('ставит отметку и пересчитывает очки', () => {
    const result = withEntry(today, 'math', '2026-03-02', 'MINIMUM');

    expect(result.points).toEqual({ earned: 5, possible: 20 });
    expect(result.habits[0]?.status).toBe('MINIMUM');
    expect(result.habits[0]?.history).toHaveLength(2);
    expect(result.habits[1]).toBe(today.habits[1]);
  });

  it('сделанное больше не рискует сорваться и никуда не переносится', () => {
    const risky = { ...habit, risk: 60, canMoveTo: '2026-03-04' };
    const result = withEntry(
      { ...today, habits: [risky] },
      'math',
      '2026-03-02',
      'FULL',
    );

    expect(result.habits[0]?.risk).toBeNull();
    expect(result.habits[0]?.canMoveTo).toBeNull();
  });

  it('снимает отметку без следа', () => {
    const marked = withEntry(today, 'math', '2026-03-02', 'FULL');
    const result = withEntry(marked, 'math', '2026-03-02', null);

    expect(result.points.earned).toBe(0);
    expect(result.habits[0]?.history).toEqual(habit.history);
  });

  it('вчерашняя отметка не меняет сегодняшний счёт', () => {
    const result = withEntry(today, 'math', '2026-03-01', 'FULL');

    expect(result.points.earned).toBe(0);
    expect(result.habits[0]?.status).toBeNull();
    expect(result.habits[0]?.history[0]?.status).toBe('FULL');
  });

  it('снятая отметка прошлого дня становится пропуском', () => {
    const marked = withEntry(today, 'math', '2026-03-01', 'FULL');
    const result = withEntry(marked, 'math', '2026-03-01', null);

    expect(result.habits[0]?.history).toEqual([
      { date: '2026-03-01', status: 'MISSED' },
    ]);
  });

  it('счётчик засчитывает минимум, когда до него дошли', () => {
    const water = { ...habit, minimumGoal: '2 раза', fullGoal: '8 раз' };
    const count = (amount: number) =>
      applyMark(
        { ...today, habits: [water] },
        { kind: 'amount', habitId: 'math', date: '2026-03-02', amount },
      ).habits[0];

    expect(count(1)).toMatchObject({ amount: 1, status: null });
    expect(count(2)).toMatchObject({ amount: 2, status: 'MINIMUM' });
    expect(count(9)).toMatchObject({ amount: 9, status: 'FULL' });
  });

  it('без сети начинает новый день с чистого листа', () => {
    const marked = withEntry(today, 'math', '2026-03-02', 'FULL');
    const onMonday = { ...habit, id: 'gym', weekdays: [1] };
    const result = startDay(
      { ...marked, habits: [...marked.habits, onMonday] },
      '2026-03-03',
    );

    expect(result.date).toBe('2026-03-03');
    expect(result.points).toEqual({ earned: 0, possible: 20 });
    expect(result.habits.map((item) => item.status)).toEqual([
      null,
      null,
      null,
    ]);
    expect(result.habits[2]?.isScheduledToday).toBe(false);
    expect(result.habits[0]?.history).toHaveLength(2);
  });

  it('убирает вопрос о пропуске после ответа', () => {
    expect(withoutMissedDay(today, 'math', '2026-03-01').missedDays).toEqual(
      [],
    );
  });
});
