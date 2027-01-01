import type { InsightsView } from '@contract';
import { useState } from 'react';
import { formatDay } from '../ui/dates.ts';
import { DayMascot } from '../ui/day-mascot.tsx';
import { DAY_MOODS } from '../ui/day-moods.ts';
import { ChartCard } from './chart-card.tsx';
import styles from './diary.module.css';

const SHOWN_NOTES = 4;

/** Записи о настроении за выбранный период. */
export function Diary({ notes }: { notes: InsightsView['notes'] }) {
  const [isOpen, setOpen] = useState(false);
  const shown = isOpen ? notes : notes.slice(0, SHOWN_NOTES);

  return (
    <ChartCard title="Дневник" summary={summarize(notes)}>
      <ul className={styles.notes}>
        {shown.map(({ date, mood, text, liked, disliked, tomorrow }) => {
          const day = DAY_MOODS.find((item) => item.mood === mood)!;
          return (
            <li key={date}>
              <span className={styles.face}>
                <DayMascot mood={day.face} />
              </span>
              <span>
                <small>
                  {formatDay(date, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'long',
                  })}
                </small>
                {text || (!liked && !disliked && !tomorrow && day.label)}
                <Answer label="Понравилось" text={liked} />
                <Answer label="Не понравилось" text={disliked} />
                <Answer label="Завтра иначе" text={tomorrow} />
              </span>
            </li>
          );
        })}
      </ul>
      {notes.length > shown.length && (
        <button
          type="button"
          className={styles.more}
          onClick={() => setOpen(true)}
        >
          Показать ещё {notes.length - shown.length}
        </button>
      )}
    </ChartCard>
  );
}

function Answer({ label, text }: { label: string; text: string }) {
  return (
    text && (
      <span className={styles.answer}>
        <b>{label}:</b> {text}
      </span>
    )
  );
}

function summarize(notes: InsightsView['notes']): string {
  const counts = DAY_MOODS.map(({ mood, label }) => ({
    label,
    count: notes.filter((note) => note.mood === mood).length,
  }));
  const top = counts.reduce((a, b) => (b.count > a.count ? b : a));
  return `Чаще всего: ${top.label.toLowerCase()}.`;
}
