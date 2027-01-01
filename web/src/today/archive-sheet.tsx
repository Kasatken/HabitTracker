import type { ArchivedHabit } from '@contract';
import { TrashIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useRemove, useRestore } from '../api/queries.ts';
import { HabitIcon } from '../habits/habit-icon.tsx';
import { smooth } from '../ui/motion.ts';
import { Sheet } from '../ui/sheet.tsx';
import styles from './archive-sheet.module.css';

interface Props {
  habits: ArchivedHabit[];
  onClose: () => void;
}

export function ArchiveSheet({ habits, onClose }: Props) {
  const restore = useRestore();
  const remove = useRemove();
  const [doomedId, setDoomedId] = useState<string | null>(null);

  return (
    <Sheet title="Архив" label="Архив" onClose={onClose}>
      <p className={styles.note}>
        История этих привычек сохранена. Верни любую, и она продолжится с
        сегодняшнего дня.
      </p>
      <ul className={styles.list}>
        <AnimatePresence initial={false}>
          {habits.map((habit) => (
            <motion.li
              key={habit.id}
              data-color={habit.color}
              exit={{ opacity: 0, height: 0 }}
              transition={smooth}
            >
              <HabitIcon name={habit.icon} />
              {habit.id === doomedId ? (
                <>
                  <span>Удалить вместе с историей?</span>
                  <button
                    type="button"
                    data-danger
                    onClick={(event) => {
                      // Строка исчезнет, поэтому фокус переходит на само окно.
                      event.currentTarget.closest('dialog')?.focus();
                      remove.mutate({ id: habit.id });
                    }}
                  >
                    Удалить
                  </button>
                  <button type="button" onClick={() => setDoomedId(null)}>
                    Нет
                  </button>
                </>
              ) : (
                <>
                  <span>{habit.title}</span>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.currentTarget.closest('dialog')?.focus();
                      restore.mutate({ id: habit.id });
                    }}
                  >
                    Вернуть
                    <span className="visually-hidden"> «{habit.title}»</span>
                  </button>
                  <button
                    type="button"
                    className={styles.trash}
                    aria-label={`Удалить «${habit.title}» навсегда`}
                    onClick={() => setDoomedId(habit.id)}
                  >
                    <TrashIcon size={20} weight="bold" />
                  </button>
                </>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {habits.length === 0 && <p className={styles.note}>Архив пуст.</p>}
    </Sheet>
  );
}
