import type { CompletionLevel, Day, HabitCard } from '@contract';
import {
  CaretDownIcon,
  ClockCounterClockwiseIcon,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { useComplete, useUndo } from '../api/queries.ts';
import { addDays, formatDay, WEEKDAYS, weekdayOf } from '../ui/dates.ts';
import styles from './week-editor.module.css';

/** Столько же разрешает исправить сервер. */
const EDITABLE_DAYS = 7;

const OPTIONS: { level: CompletionLevel | null; label: string }[] = [
  { level: 'FULL', label: 'Полностью' },
  { level: 'MINIMUM', label: 'Минимум' },
  { level: null, label: 'Не было' },
];

interface Props {
  habit: HabitCard;
  today: Day;
}

/** Если забыл отметить, любой день последней недели можно исправить. */
export function WeekEditor({ habit, today }: Props) {
  const complete = useComplete();
  const undo = useUndo();
  const days = habit.history.filter(
    ({ date, status }) =>
      date < today &&
      date >= addDays(today, -EDITABLE_DAYS) &&
      status !== 'MOVED',
  );
  const [chosen, setChosen] = useState<Day | null>(null);
  const selected = days.find((day) => day.date === chosen) ?? days.at(-1);
  if (!selected) return null;

  const level =
    selected.status === 'FULL' || selected.status === 'MINIMUM'
      ? selected.status
      : null;

  function choose(next: CompletionLevel | null) {
    if (next === level) return;
    const target = { habitId: habit.id, date: selected!.date };
    if (next) complete({ ...target, level: next });
    else undo(target);
  }

  return (
    <details className={styles.editor}>
      <summary>
        <ClockCounterClockwiseIcon size={20} weight="bold" />
        <span>Исправить прошлые дни</span>
        <CaretDownIcon size={18} weight="bold" aria-hidden />
      </summary>
      <div className={styles.days} role="group" aria-label="День">
        {days.map(({ date, status }) => (
          <button
            key={date}
            type="button"
            aria-pressed={date === selected.date}
            aria-label={formatDay(date, { weekday: 'long', day: 'numeric' })}
            onClick={() => setChosen(date)}
          >
            <span>{WEEKDAYS[weekdayOf(date) - 1]}</span>
            <i data-status={status} />
          </button>
        ))}
      </div>
      <div className={styles.options} role="group" aria-label="Как было">
        {OPTIONS.map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={option.level === level}
            onClick={() => choose(option.level)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </details>
  );
}
