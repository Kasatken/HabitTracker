import type { MissedDay, MissReason } from '@contract';
import { XIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useComplete, useExplainMisses } from '../api/queries.ts';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { plural } from '../ui/dates.ts';
import { MISS_REASONS } from '../ui/reasons.ts';
import styles from './missed-card.module.css';

/** Необязательный вопрос о вчерашнем дне: одно нажатие на все пропуски сразу. */
export function MissedCard({ misses }: { misses: MissedDay[] }) {
  const explain = useExplainMisses();
  const complete = useComplete();
  const [isMarking, setIsMarking] = useState(false);
  const [first] = misses;
  const isSingle = misses.length === 1;

  const answer = (reason: MissReason) => explain.mutate({ misses, reason });
  const markDone = ({ habitId, date }: MissedDay) =>
    complete.mutate({ habitId, date, level: 'FULL' });

  return (
    <section className={styles.card} aria-label="Причина пропуска">
      <header className={styles.header}>
        <h2>{isMarking ? 'Что было сделано?' : 'Что помешало вчера?'}</h2>
        <p>
          {isSingle
            ? first!.title
            : plural(misses.length, 'дело', 'дела', 'дел')}
        </p>
        <button
          type="button"
          className={styles.skip}
          aria-label="Не отвечать"
          onClick={() => answer('SKIPPED')}
        >
          <XIcon size={16} weight="bold" />
        </button>
      </header>
      <div key={String(isMarking)} className={styles.answers}>
        {isMarking
          ? misses.map((miss) => (
              <button
                key={miss.habitId}
                type="button"
                data-color={miss.color}
                onClick={() => markDone(miss)}
              >
                <HabitIcon name={miss.icon} size={20} />
                <span>{miss.title}</span>
              </button>
            ))
          : MISS_REASONS.map(({ reason, label }) => (
              <button key={reason} type="button" onClick={() => answer(reason)}>
                {label}
              </button>
            ))}
        <button
          type="button"
          data-light
          onClick={() =>
            isSingle ? markDone(first!) : setIsMarking(!isMarking)
          }
        >
          {chooseLastAnswer(isSingle, isMarking)}
        </button>
      </div>
    </section>
  );
}

function chooseLastAnswer(isSingle: boolean, isMarking: boolean): string {
  if (isSingle) return 'Было сделано';
  return isMarking ? 'Назад' : 'Часть сделана';
}
