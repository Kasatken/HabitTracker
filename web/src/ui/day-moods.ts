import type { Mood } from './shapes.ts';

/** Настроение дня от тяжёлого к отличному. Номер хранится в базе. */
export const DAY_MOODS: { mood: number; face: Mood; label: string }[] = [
  { mood: 1, face: 'sad', label: 'Тяжело' },
  { mood: 2, face: 'asleep', label: 'Без сил' },
  { mood: 3, face: 'started', label: 'Ровно' },
  { mood: 4, face: 'happy', label: 'Хорошо' },
  { mood: 5, face: 'proud', label: 'Отлично' },
];
