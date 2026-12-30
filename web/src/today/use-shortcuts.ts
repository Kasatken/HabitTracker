import type { Day, HabitCard } from '@contract';
import { useEffect, useEffectEvent } from 'react';
import { useNavigate } from 'react-router';
import { useComplete, useUndo } from '../api/queries.ts';
import { launchDot } from '../ui/flight.tsx';
import { createSavedValue } from '../ui/saved-value.ts';

/** Одиночные клавиши мешают голосовому вводу, поэтому их можно выключить. */
export const shortcutsSetting = createSavedValue('shortcuts');

/** 1–9 — отметить привычку, Shift + цифра — минимум, N — новая привычка. */
export function useShortcuts(habits: HabitCard[], date: Day) {
  const complete = useComplete();
  const undo = useUndo();
  const navigate = useNavigate();

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    const isBusy =
      shortcutsSetting.get() === 'off' ||
      event.repeat ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      document.querySelector('dialog[open]');
    if (isBusy) return;

    // event.code не зависит от раскладки: работает и в русской, и в английской.
    if (event.code === 'KeyN') void navigate('/habits/new');

    const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
    const habit = habits[Number(digit) - 1];
    if (!habit) return;
    const target = { habitId: habit.id, date };
    const level = event.shiftKey ? 'MINIMUM' : 'FULL';
    if (habit.status === 'FULL' || habit.status === level) undo.mutate(target);
    else {
      const card = document.getElementById(`habit-${habit.id}`);
      if (card) launchDot(card);
      complete.mutate({ ...target, level });
    }
  });

  useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);
}
