import type { Day, EntryStatus, HabitCard, HistoryDay } from '@contract';
import {
  ArchiveIcon,
  CalendarBlankIcon,
  PencilSimpleIcon,
  TimerIcon,
} from '@phosphor-icons/react';
import { type PointerEvent, useState } from 'react';
import { Link } from 'react-router';
import {
  useArchive,
  useHabitDetails,
  useMove,
  useRestore,
} from '../api/queries.ts';
import { hasTime, TimeHeatmap } from '../insights/time-heatmap.tsx';
import { hasWeekdays, WeekdayBars } from '../insights/weekday-bars.tsx';
import { canUseTimer, startTimer, useTimer } from '../timer/timer.ts';
import { describeSoon, formatDay } from '../ui/dates.ts';
import { DotGrid } from '../ui/dot-grid.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { showToast } from '../ui/toast.tsx';
import styles from './habit-details-sheet.module.css';
import { HabitIcon } from './habit-icon.tsx';
import { WeekEditor } from './week-editor.tsx';

interface Props {
  habit: HabitCard;
  today: Day;
  onClose: () => void;
}

const WEEKS = 18;
const STATUS_NAMES: Record<EntryStatus, string> = {
  FULL: 'полностью',
  MINIMUM: 'минимум',
  MISSED: 'пропуск',
  FROZEN: 'пауза',
  MOVED: 'перенесено',
};

export function HabitDetailsSheet({ habit, today, onClose }: Props) {
  const { data: details } = useHabitDetails(habit.id);
  const archive = useArchive();
  const restore = useRestore();
  const move = useMove();
  const hasTimer = useTimer() === null && canUseTimer(habit);

  function archiveHabit() {
    onClose();
    archive.mutate({ id: habit.id });
    showToast({
      text: `«${habit.title}» в архиве`,
      action: {
        label: 'Вернуть',
        onClick: () => restore.mutate({ id: habit.id }),
      },
    });
  }

  const usualHour = details?.time.usualHour;
  const facts = [
    { name: 'за 14 дней', value: toPercent(details?.consistency14) },
    { name: 'за 30 дней', value: toPercent(details?.consistency30) },
    { name: 'раз сделано', value: details?.closedTotal ?? '–' },
    ...(usualHour ? [{ name: 'обычно до', value: `${usualHour}:00` }] : []),
  ];

  return (
    <Sheet
      title={
        <span className={styles.title}>
          <HabitIcon name={habit.icon} size={24} />
          {habit.title}
        </span>
      }
      label={habit.title}
      color={habit.color}
      growsFrom={`habit-${habit.id}`}
      onClose={onClose}
    >
      <div className={styles.details}>
        <Calendar history={details?.history ?? habit.history} today={today} />

        <dl className={styles.facts}>
          {facts.map(({ name, value }) => (
            <div key={name}>
              <dd>{value}</dd>
              <dt>{name}</dt>
            </div>
          ))}
        </dl>

        {details && hasTime(details.time) && (
          <TimeHeatmap time={details.time} />
        )}
        {details && hasWeekdays(details.weekdays) && (
          <WeekdayBars weekdays={details.weekdays} />
        )}

        <div className={styles.actions}>
          {hasTimer && (
            <button
              type="button"
              onClick={() => {
                onClose();
                startTimer(habit, today);
              }}
            >
              <TimerIcon size={20} weight="bold" />
              Таймер: {habit.fullGoal}
            </button>
          )}
          {habit.canMoveTo && (
            <button
              type="button"
              onClick={() => {
                onClose();
                move.mutate({ habitId: habit.id, date: today });
              }}
            >
              <CalendarBlankIcon size={20} weight="fill" />
              Перенести на {describeSoon(habit.canMoveTo, today)}
            </button>
          )}
          <WeekEditor habit={habit} today={today} />
          <Link to={`/habits/${habit.id}/edit`} replace>
            <PencilSimpleIcon size={20} weight="fill" />
            Изменить
          </Link>
          <button type="button" onClick={archiveHabit}>
            <ArchiveIcon size={20} weight="fill" />
            <span>
              В архив
              <small>История сохранится</small>
            </span>
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** Календарь, в котором можно провести пальцем и увидеть любой день. */
function Calendar({ history, today }: { history: HistoryDay[]; today: Day }) {
  const [active, setActive] = useState<Day | null>(null);
  const status = history.find((day) => day.date === active)?.status;

  function showDay(event: PointerEvent) {
    const cell = document.elementFromPoint(event.clientX, event.clientY);
    const day = cell instanceof SVGElement ? cell.dataset.day : undefined;
    if (day && day <= today) setActive(day);
  }

  return (
    <div
      className={styles.calendar}
      onPointerDown={showDay}
      onPointerMove={showDay}
      onPointerLeave={() => setActive(null)}
    >
      <DotGrid history={history} today={today} weeks={WEEKS} />
      <p className="visually-hidden">{summarizeHistory(history)}</p>
      {active ? (
        <p className={styles.legend}>
          {formatDay(active, {
            weekday: 'short',
            day: 'numeric',
            month: 'long',
          })}
          : {status ? STATUS_NAMES[status] : 'не было в плане'}
        </p>
      ) : (
        <ul className={styles.legend}>
          <li data-status="FULL">Полностью</li>
          <li data-status="MINIMUM">Минимум</li>
          <li data-status="MISSED">Пропуск</li>
          <li data-status="FROZEN">Пауза</li>
        </ul>
      )}
    </div>
  );
}

/** Календарь словами: точки программа чтения с экрана не прочтёт. */
function summarizeHistory(history: HistoryDay[]): string {
  const count = (status: EntryStatus) =>
    history.filter((day) => day.status === status).length;
  return `За ${WEEKS} недель: полностью ${count('FULL')}, минимум ${count('MINIMUM')}, пропусков ${count('MISSED')}, пауз ${count('FROZEN')}.`;
}

function toPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? '–' : `${value}%`;
}
