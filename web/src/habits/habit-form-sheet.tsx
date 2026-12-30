import type { HabitInput } from '@contract';
import { CaretDownIcon } from '@phosphor-icons/react';
import { type FormEvent, useState } from 'react';
import { useSaveHabit } from '../api/queries.ts';
import { WEEKDAYS } from '../ui/dates.ts';
import { Sheet } from '../ui/sheet.tsx';
import styles from './habit-form-sheet.module.css';
import { HABIT_COLORS, HABIT_ICONS } from './habit-style.ts';
import { HabitIcon } from './habit-icon.tsx';

interface Props {
  /** Есть только у существующей привычки. */
  habitId?: string;
  initial?: HabitInput;
  onClose: () => void;
}

const EMPTY_HABIT: HabitInput = {
  title: '',
  icon: 'heart',
  color: 'green',
  fullGoal: '',
  minimumGoal: '',
  weekdays: [1, 2, 3, 4, 5, 6, 7],
};

export function HabitFormSheet({
  habitId,
  initial = EMPTY_HABIT,
  onClose,
}: Props) {
  const [habit, setHabit] = useState(initial);
  const save = useSaveHabit();
  const heading = habitId ? 'Изменить привычку' : 'Новая привычка';

  function change(part: Partial<HabitInput>) {
    setHabit((current) => ({ ...current, ...part }));
  }

  function toggleWeekday(weekday: number) {
    const isOn = habit.weekdays.includes(weekday);
    // Хотя бы один день должен остаться.
    if (isOn && habit.weekdays.length === 1) return;
    change({
      weekdays: isOn
        ? habit.weekdays.filter((day) => day !== weekday)
        : [...habit.weekdays, weekday],
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const { title, icon, color, fullGoal, minimumGoal, weekdays } = habit;
    save.mutate(
      {
        id: habitId,
        input: { title, icon, color, fullGoal, minimumGoal, weekdays },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Sheet
      title={heading}
      label={heading}
      color={habit.color}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={submit}>
        <label className={styles.field}>
          <span>Название</span>
          <input
            // У готовой привычки имя уже есть, клавиатура только помешает.
            data-autofocus={!initial.title || undefined}
            maxLength={40}
            value={habit.title}
            placeholder="например, математика"
            {...requireText('Впиши название привычки')}
            onChange={(event) => change({ title: event.target.value })}
          />
        </label>
        <div className={styles.goals}>
          <label className={styles.field}>
            <span>Полностью, 10 очков</span>
            <input
              maxLength={24}
              value={habit.fullGoal}
              placeholder="напр., 45 минут"
              {...requireText('Впиши, что значит сделать полностью')}
              onChange={(event) => change({ fullGoal: event.target.value })}
            />
          </label>
          <label className={styles.field}>
            <span>Минимум, 5 очков</span>
            <input
              maxLength={24}
              value={habit.minimumGoal}
              placeholder="напр., 10 минут"
              {...requireText('Впиши, какой минимум засчитывать')}
              onChange={(event) => change({ minimumGoal: event.target.value })}
            />
          </label>
        </div>
        <p className={styles.hint}>
          Минимум нужен для трудных дней: он тоже закрывает день.
        </p>

        {/* У новой привычки всё уже настроено, менять это необязательно. */}
        <details className={styles.extra} open={Boolean(habitId)}>
          <summary>
            <HabitIcon name={habit.icon} size={22} />
            <span>{describeWeekdays(habit.weekdays)}, цвет и значок</span>
            <CaretDownIcon size={18} weight="bold" aria-hidden />
          </summary>
          <fieldset>
            <legend>Дни недели</legend>
            <div className={styles.weekdays}>
              {WEEKDAYS.map((name, index) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={habit.weekdays.includes(index + 1)}
                  onClick={() => toggleWeekday(index + 1)}
                >
                  {name}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Цвет</legend>
            <div className={styles.colors}>
              {Object.entries(HABIT_COLORS).map(([color, name]) => (
                <label key={color} data-color={color}>
                  <input
                    type="radio"
                    name="color"
                    aria-label={name}
                    checked={habit.color === color}
                    onChange={() =>
                      change({ color: color as HabitInput['color'] })
                    }
                  />
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Значок</legend>
            <div className={styles.icons}>
              {Object.entries(HABIT_ICONS).map(([icon, { name }]) => (
                <label key={icon}>
                  <input
                    type="radio"
                    name="icon"
                    aria-label={name}
                    checked={habit.icon === icon}
                    onChange={() =>
                      change({ icon: icon as HabitInput['icon'] })
                    }
                  />
                  <HabitIcon name={icon as HabitInput['icon']} size={24} />
                </label>
              ))}
            </div>
          </fieldset>
        </details>

        <div className={styles.footer}>
          <button
            type="submit"
            className={styles.submit}
            disabled={save.isPending}
          >
            {habitId ? 'Сохранить' : 'Создать'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function describeWeekdays(weekdays: number[]): string {
  if (weekdays.length === 7) return 'Каждый день';
  return weekdays
    .toSorted((a, b) => a - b)
    .map((weekday) => WEEKDAYS[weekday - 1])
    .join(', ');
}

/** Обязательное поле с понятной подсказкой вместо стандартной браузерной. */
function requireText(message: string) {
  return {
    required: true,
    onInvalid: (event: FormEvent<HTMLInputElement>) =>
      event.currentTarget.setCustomValidity(message),
    onInput: (event: FormEvent<HTMLInputElement>) =>
      event.currentTarget.setCustomValidity(''),
  };
}
