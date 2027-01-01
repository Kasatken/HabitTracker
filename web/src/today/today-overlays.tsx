import type { HabitInput } from '@contract';
import { AnimatePresence } from 'motion/react';
import { useLocation, useNavigate } from 'react-router';
import { useToday } from '../api/queries.ts';
import { FreezeSheet } from '../freezes/freeze-sheet.tsx';
import { HabitDetailsSheet } from '../habits/habit-details-sheet.tsx';
import { HabitFormSheet } from '../habits/habit-form-sheet.tsx';
import { SupportSheet } from '../support/support-sheet.tsx';
import { TelegramSheet } from '../telegram/telegram-sheet.tsx';
import { useCloseOverlay } from '../ui/use-close-overlay.ts';
import { ConnectorsSheet } from '../work/connectors-sheet.tsx';
import { ArchiveSheet } from './archive-sheet.tsx';
import { showCard } from './show-card.ts';

/** За это время уезжает окно и приезжает страница. */
const MOTION_MS = 450;

/** Окно определяется адресом страницы, поэтому кнопка «Назад» его закрывает. */
export function TodayOverlays() {
  const { data: today } = useToday();
  const { pathname, state } = useLocation();
  const close = useCloseOverlay();
  const navigate = useNavigate();
  if (!today) return null;

  const [, section, id, action] = pathname.split('/');
  const habit = today.habits.find((item) => item.id === id);
  const template = (state as { template?: HabitInput } | null)?.template;

  /** Новая карточка сразу перед глазами, из какого бы раздела её ни создали. */
  function showCreated(habitId: string) {
    if (document.getElementById(`habit-${habitId}`)) close();
    else void navigate('/', { replace: true });
    setTimeout(() => showCard(habitId), MOTION_MS);
  }

  return (
    <AnimatePresence>
      {section === 'archive' && (
        <ArchiveSheet
          key="archive"
          habits={today.archivedHabits}
          onClose={close}
        />
      )}
      {section === 'connectors' && (
        <ConnectorsSheet key="connectors" onClose={close} />
      )}
      {section === 'support' && <SupportSheet key="support" onClose={close} />}
      {section === 'telegram' && (
        <TelegramSheet key="telegram" onClose={close} />
      )}
      {section === 'freeze' && (
        <FreezeSheet key="freeze" today={today} onClose={close} />
      )}
      {id === 'new' && (
        <HabitFormSheet
          key="new"
          initial={template}
          onClose={close}
          onCreated={showCreated}
        />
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
