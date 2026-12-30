import type { HabitCard, TodayView } from '@contract';
import { useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { isClosed } from '../api/optimistic.ts';
import { addDays } from '../ui/dates.ts';
import { FLIGHT_MS } from '../ui/flight.tsx';
import type { Mood } from '../ui/shapes.ts';

export interface Progress {
  closed: number;
  total: number;
  earned: number;
  mood: Mood;
}

export function readProgress(today: TodayView, isPaused: boolean): Progress {
  const active = today.habits.filter(
    (habit) => habit.isScheduledToday && habit.status !== 'MOVED',
  );
  const closed = active.filter((habit) => isClosed(habit.status)).length;
  return {
    closed,
    total: active.length,
    earned: today.points.earned,
    mood: chooseMood(closed, active.length, isPaused),
  };
}

function chooseMood(closed: number, total: number, isPaused: boolean): Mood {
  if (isPaused) return 'frozen';
  if (total === 0) return 'started';
  if (closed === 0) return 'asleep';
  if (closed === total) return 'proud';
  return closed / total >= 0.5 ? 'happy' : 'started';
}

/** Счёт растёт не сразу, а когда до лица дня долетит точка от кнопки. */
export function useArrivingProgress(progress: Progress): Progress {
  const isReduced = useReducedMotion();
  const [shown, setShown] = useState(progress);
  const { closed, total, earned, mood } = progress;
  const isGrowing = closed > shown.closed;

  useEffect(() => {
    const timer = setTimeout(
      () => setShown({ closed, total, earned, mood }),
      isGrowing && !isReduced ? FLIGHT_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [closed, total, earned, mood, isGrowing, isReduced]);

  return shown;
}

/** Привычки, которые сегодня ещё ждут решения. */
export function isWaiting(habit: HabitCard): boolean {
  return habit.isScheduledToday && habit.status === null;
}

const BREAK_DAYS = 3;

/** Был ли перерыв: несколько последних дней подряд ничего не закрыто. */
export function isAfterBreak(today: TodayView): boolean {
  const recent = today.habits
    .flatMap((habit) => habit.history)
    .filter(
      ({ date }) =>
        date < today.date && date >= addDays(today.date, -BREAK_DAYS),
    );
  const missedDays = new Set(
    recent.filter(({ status }) => status === 'MISSED').map(({ date }) => date),
  );
  return (
    missedDays.size === BREAK_DAYS &&
    !recent.some(({ status }) => isClosed(status))
  );
}

const MANY_HABITS = 6;

/**
 * Когда привычек много, сделанные складываются в компактные карточки внизу.
 * Это происходит при следующем открытии экрана, чтобы список не прыгал под
 * пальцем. Минимум не складываем: его ещё можно довести до полного.
 */
export function useFoldedHabits(habits: HabitCard[]): HabitCard[] {
  const done = habits.filter((habit) => habit.status === 'FULL');
  const [doneBefore] = useState(() => done.map((habit) => habit.id));

  if (habits.length <= MANY_HABITS) return [];
  return done.filter((habit) => doneBefore.includes(habit.id));
}
