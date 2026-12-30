import type { HabitCard, TodayView } from '@contract';
import { describe, expect, it } from 'vitest';
import { withEntry, withoutMissedDay } from './optimistic.ts';

const habit: HabitCard = {
  id: 'math',
  title: 'Математика',
  icon: 'math',
  color: 'orange',
  fullGoal: '45 минут',
  minimumGoal: '1 задача',
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  isScheduledToday: true,
  status: null,
  completedMinute: null,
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

  it('убирает вопрос о пропуске после ответа', () => {
    expect(withoutMissedDay(today, 'math', '2026-03-01').missedDays).toEqual(
      [],
    );
  });
});
