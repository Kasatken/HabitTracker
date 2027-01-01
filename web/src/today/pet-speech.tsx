import type { BehaviorView, HabitCard } from '@contract';
import { offline } from '../api/client.ts';
import { useOutboxSize } from '../api/outbox.ts';
import { useBehavior } from '../api/queries.ts';
import { weighHabit } from '../patterns/simulate.ts';
import { plural } from '../ui/dates.ts';
import { SpeechBubble } from '../ui/speech-bubble.tsx';
import { isWaiting, type Progress } from './progress.ts';
import { showCard } from './show-card.ts';

interface Props {
  habits: HabitCard[];
  progress: Progress;
  /** Человек вернулся после перерыва: никаких рисков и планов. */
  isReturning: boolean;
}

interface Speech {
  text: string;
  /** Привычка, о которой речь: по нажатию покажем её карточку. */
  habit?: HabitCard;
}

const HIGH_RISK = 50;
/** Решение заметно, если прибавляет к дню хотя бы пятую часть дела. */
const NOTICEABLE_WEIGHT = 0.2;

/** Реплика питомца: одна мысль о том, как идёт день и с чего начать. */
export function PetSpeech({ habits, progress, isReturning }: Props) {
  const { data: behavior } = useBehavior();
  const isOffline = offline.use();
  const unsent = useOutboxSize();
  const { text, habit }: Speech = isOffline
    ? { text: describeOffline(unsent) }
    : chooseSpeech(habits, progress, isReturning, behavior);

  return (
    <SpeechBubble text={text} onClick={habit && (() => showCard(habit.id))} />
  );
}

function describeOffline(unsent: number): string {
  return unsent > 0
    ? `Нет связи. ${plural(unsent, 'отметку', 'отметки', 'отметок')} отправлю позже`
    : 'Нет связи, но отмечать можно';
}

function chooseSpeech(
  habits: HabitCard[],
  { closed, total, mood }: Progress,
  isReturning: boolean,
  behavior?: BehaviorView,
): Speech {
  if (mood === 'frozen') return { text: 'Лежим и греемся' };
  if (total === 0) return { text: 'Сегодня никому ничего не должны' };
  if (mood === 'proud') {
    const canDoMore = habits.some((habit) => habit.status === 'MINIMUM');
    return {
      text: canDoMore
        ? 'День закрыт! Есть силы на полный?'
        : 'День закрыт!! Отдыхаем',
    };
  }
  if (isReturning) {
    return {
      text:
        closed === 0
          ? 'Рад тебя видеть! Хватит и минимума'
          : 'Вот это возвращение!',
    };
  }

  const waiting = habits.filter(isWaiting);
  const next = behavior && findNextHabit(waiting, closed, behavior);
  if (next) return next;
  if (closed === 0) return { text: 'Ну что, начнём с малого?' };
  return {
    text:
      mood === 'happy'
        ? `Осталось ${plural(total - closed, 'дело', 'дела', 'дел')}. Дожмём?`
        : 'Пошло дело. Кто следующий?',
  };
}

function findNextHabit(
  waiting: HabitCard[],
  closed: number,
  { map }: BehaviorView,
): Speech | null {
  const leader = waiting
    .map((habit) => ({ habit, weight: weighHabit(map, habit.id) }))
    .filter(({ weight }) => weight >= NOTICEABLE_WEIGHT)
    .sort((a, b) => b.weight - a.weight)[0]?.habit;
  if (leader && waiting.length > 1) {
    return {
      habit: leader,
      text:
        closed === 0
          ? `Сначала «${leader.title}»?`
          : `Теперь «${leader.title}»?`,
    };
  }

  const risky = waiting
    .filter((habit) => (habit.risk ?? 0) >= HIGH_RISK)
    .sort((a, b) => b.risk! - a.risk!)[0];
  return risky
    ? { habit: risky, text: `«${risky.title}» хочет сбежать. Держи!` }
    : null;
}
