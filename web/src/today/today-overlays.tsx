import type { HabitInput, TodayView } from '@contract';
import { AnimatePresence } from 'motion/react';
import { useLocation } from 'react-router';
import { FreezeSheet } from '../freezes/freeze-sheet.tsx';
import { HabitDetailsSheet } from '../habits/habit-details-sheet.tsx';
import { HabitFormSheet } from '../habits/habit-form-sheet.tsx';
import { ArchiveSheet } from './archive-sheet.tsx';
import { useCloseOverlay } from '../ui/use-close-overlay.ts';

/** Окно определяется адресом страницы, поэтому кнопка «Назад» его закрывает. */
export function TodayOverlays({ today }: { today: TodayView }) {
  const { pathname, state } = useLocation();
  const close = useCloseOverlay();

  const [, section, id, action] = pathname.split('/');
  const habit = today.habits.find((item) => item.id === id);
  const template = (state as { template?: HabitInput } | null)?.template;

  return (
    <AnimatePresence>
      {section === 'archive' && (
        <ArchiveSheet
          key="archive"
          habits={today.archivedHabits}
          onClose={close}
        />
      )}
      {section === 'freeze' && (
        <FreezeSheet key="freeze" today={today} onClose={close} />
      )}
      {id === 'new' && (
        <HabitFormSheet key="new" initial={template} onClose={close} />
      )}
      {habit && action === 'edit' && (
        <HabitFormSheet
          key={`edit-${habit.id}`}
          habitId={habit.id}
          initial={habit}
          onClose={close}
        />
      )}
      {habit && !action && (
        <HabitDetailsSheet
          key={habit.id}
          habit={habit}
          today={today.date}
          onClose={close}
        />
      )}
    </AnimatePresence>
  );
}
