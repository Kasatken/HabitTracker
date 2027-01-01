import type { CompletionLevel } from './contract.js';

/** Числа внутри целей. Этими правилами пользуются и сервер, и сайт. */

interface Goals {
  fullGoal: string;
  minimumGoal: string;
}

/** «8 000 шагов» → 8000. Цели с дробью или без числа считать не умеем. */
export function readAmount(goal: string): number | null {
  const digits = /^(\d[\d\s]*)(?![\d.,])/.exec(goal)?.[1];
  return digits ? Number(digits.replace(/\s/g, '')) : null;
}

/** Можно ли идти к цели понемногу: от минимума к полному. */
export function isCountable({ fullGoal, minimumGoal }: Goals): boolean {
  const full = readAmount(fullGoal);
  const minimum = readAmount(minimumGoal);
  return full !== null && minimum !== null && minimum > 0 && full > minimum;
}

/** Что закрывает такое количество. */
export function levelOf(
  amount: number,
  { fullGoal, minimumGoal }: Goals,
): CompletionLevel | null {
  if (amount >= (readAmount(fullGoal) ?? Infinity)) return 'FULL';
  return amount >= (readAmount(minimumGoal) ?? Infinity) ? 'MINIMUM' : null;
}

/** «45 минут» → 45, «1 час» → 60. Остальные цели таймером не измерить. */
export function readMinutes(goal: string): number | null {
  const unit = /^[\d\s]+(мин|час|ч(?=\.|\s|$))/i.exec(goal)?.[1];
  const amount = readAmount(goal);
  if (!unit || !amount) return null;
  return unit.toLowerCase() === 'мин' ? amount : amount * 60;
}
