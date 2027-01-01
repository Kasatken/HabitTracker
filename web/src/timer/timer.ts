import type { Day, HabitCard } from '@contract';
import { readMinutes } from '@goals';
import { createSavedValue } from '../ui/saved-value.ts';

const MINUTE_MS = 60_000;

/** Таймер один на весь трекер и переживает перезагрузку страницы. */
export interface Timer {
  habitId: string;
  date: Day;
  fullMs: number;
  /** null, если минимум измеряется не временем. */
  minimumMs: number | null;
  /** Сколько прошло до последней паузы. */
  doneMs: number;
  /** Когда пошёл отсчёт. На паузе null. */
  startedAt: number | null;
}

const saved = createSavedValue('timer');

export function useTimer(): Timer | null {
  const value = saved.use();
  return value ? (JSON.parse(value) as Timer) : null;
}

/** Подходит ли привычка для таймера прямо сейчас. */
export function canUseTimer(habit: HabitCard): boolean {
  return (
    habit.isScheduledToday &&
    habit.step === null &&
    habit.status !== 'FULL' &&
    habit.status !== 'MOVED' &&
    readMinutes(habit.fullGoal) !== null
  );
}

export function startTimer(habit: HabitCard, date: Day) {
  const minimum = readMinutes(habit.minimumGoal);
  save({
    habitId: habit.id,
    date,
    fullMs: readMinutes(habit.fullGoal)! * MINUTE_MS,
    minimumMs: minimum && minimum * MINUTE_MS,
    doneMs: 0,
    startedAt: Date.now(),
  });
}

export function toggleTimer(timer: Timer) {
  const isRunning = timer.startedAt !== null;
  save({
    ...timer,
    doneMs: elapsedMs(timer),
    startedAt: isRunning ? null : Date.now(),
  });
}

export function stopTimer() {
  saved.set('');
}

export function elapsedMs({ doneMs, startedAt }: Timer): number {
  return doneMs + (startedAt === null ? 0 : Date.now() - startedAt);
}

function save(timer: Timer) {
  saved.set(JSON.stringify(timer));
}
