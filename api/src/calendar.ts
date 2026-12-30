import type { Day } from './contract.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** День и минута дня в часовом поясе пользователя, по умолчанию прямо сейчас. */
export function localTime(
  timezone: string,
  moment = new Date(),
): { day: Day; minute: number } {
  // Шведский формат даёт готовую строку «2026-12-30 21:35:10».
  const [day = '', time = ''] = moment
    .toLocaleString('sv-SE', { timeZone: timezone })
    .split(' ');
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return { day, minute: hours * 60 + minutes };
}

export function toDate(day: Day): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function toDay(date: Date): Day {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: Day, count: number): Day {
  return toDay(new Date(toDate(day).getTime() + count * MS_PER_DAY));
}

/** 1 — понедельник, 7 — воскресенье. */
export function weekdayOf(day: Day): number {
  return toDate(day).getUTCDay() || 7;
}

export function daysBetween(first: Day, last: Day): Day[] {
  const days: Day[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
}
