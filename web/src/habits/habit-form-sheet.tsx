import type { HabitInput } from '@contract';
import { isCountable, readAmount } from '@goals';
import { describeMetric, METRIC_IDS, METRICS, type MetricId } from '@metrics';
import { CaretDownIcon } from '@phosphor-icons/react';
import { type FormEvent, useState } from 'react';
import { useSaveHabit, useWork } from '../api/queries.ts';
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
  /** Вызывается вместо onClose, когда создана новая привычка. */
  onCreated?: (habitId: string) => void;
}

const WORK_DAYS = 14;

const EMPTY_HABIT: HabitInput = {
  title: '',
  icon: 'heart',
  color: 'green',
  fullGoal: '',
  minimumGoal: '',
  step: null,
  metric: null,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
};

export function HabitFormSheet({
  habitId,
  initial = EMPTY_HABIT,
  onClose,
  onCreated,
}: Props) {
  const [habit, setHabit] = useState(initial);
  const save = useSaveHabit();
  const isCounted = habit.step !== null && isCountable(habit);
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
    const step = isCounted ? habit.step : null;
    const metric = isCounted ? habit.metric : null;
    save.mutate(
      {
        id: habitId,
        input: {
          title,
          icon,
          color,
          fullGoal,
          minimumGoal,
          step,
          metric,
          weekdays,
        },
      },
      {
        onSuccess: ({ id }) =>
          habitId || !onCreated ? onClose() : onCreated(id),
      },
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

        {isCountable(habit) && (
          <div className={styles.counting}>
            <label>
              <input
                type="checkbox"
                role="switch"
                aria-checked={isCounted}
                checked={isCounted}
                onChange={(event) =>
                  change({
                    step: event.target.checked ? suggestStep(habit) : null,
                  })
                }
              />
              <span>Считать понемногу</span>
            </label>
            {isCounted && (
              <label>
                <span>по</span>
                <input
                  type="number"
                  inputMode="numeric"
                  aria-label="Сколько прибавлять за раз"
                  required
                  min={1}
                  max={10_000}
                  value={habit.step || ''}
                  onChange={(event) =>
                    change({ step: Number(event.target.value) })
                  }
                />
              </label>
            )}
          </div>
        )}

        {isCounted && (
          <MetricField
            value={habit.metric}
            onChange={(metric) => change({ metric })}
          />
        )}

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

        {/* У новой привычки вид уже выбран, менять его необязательно. */}
        <details className={styles.extra} open={Boolean(habitId)}>
          <summary>
            <HabitIcon name={habit.icon} size={22} />
            <span>Цвет и значок</span>
            <CaretDownIcon size={18} weight="bold" aria-hidden />
          </summary>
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

/** Счётчик может заполняться сам, если подключён подходящий сервис. */
function MetricField({
  value,
  onChange,
}: {
  value: MetricId | null;
  onChange: (metric: MetricId | null) => void;
}) {
  const { data: work } = useWork(WORK_DAYS);
  const connected = (work?.connectors ?? [])
    .filter((connector) => connector.isConnected)
    .map(({ source }) => source);
  const options = METRIC_IDS.filter(
    (id) => id === value || connected.includes(METRICS[id].source),
  );
  if (options.length === 0) return null;
  return (
    <label className={styles.field}>
      <span>Заполнять само</span>
      <select
        value={value ?? ''}
        onChange={(event) =>
          onChange((event.target.value || null) as MetricId | null)
        }
      >
        <option value="">Нет, отмечаю вручную</option>
        {options.map((id) => (
          <option key={id} value={id}>
            {describeMetric(id)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Круглое число, с которым до полной цели около десяти нажатий. */
function suggestStep({ fullGoal }: HabitInput): number {
  const rough = (readAmount(fullGoal) ?? 1) / 10;
  const power = 10 ** Math.floor(Math.log10(rough));
  const round = [1, 2, 5, 10].find((digit) => digit * power >= rough) ?? 10;
  return Math.max(1, Math.round(round * power));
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
