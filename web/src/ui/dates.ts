import type { Day } from '@contract';

export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function addDays(day: Day, count: number): Day {
  const time = Date.parse(`${day}T00:00:00Z`) + count * MS_PER_DAY;
  return new Date(time).toISOString().slice(0, 10);
}

/** Какой сейчас день на этом устройстве. */
export function currentDay(): Day {
  return new Date().toLocaleDateString('sv-SE');
}

export function currentMinute(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/** Сколько миллисекунд до полуночи, с запасом в секунду. */
export function msUntilTomorrow(): number {
  const now = new Date();
  return new Date(now).setHours(24, 0, 1, 0) - now.getTime();
}

/** 1 — понедельник, 7 — воскресенье. */
export function weekdayOf(day: Day): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
}

export function formatDay(
  day: Day,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' },
): string {
  return new Intl.DateTimeFormat('ru', { ...options, timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

/** «21–27 декабря» или «29 декабря – 4 января». */
export function formatRange(first: Day, last: Day): string {
  const isSameMonth = first.slice(0, 7) === last.slice(0, 7);
  return isSameMonth
    ? `${formatDay(first, { day: 'numeric' })}–${formatDay(last)}`
    : `${formatDay(first)} – ${formatDay(last)}`;
}

/** «вчера», «завтра» или «чт, 1 января». */
export function describeDay(day: Day, today: Day): string {
  if (day === today) return 'сегодня';
  if (day === addDays(today, -1)) return 'вчера';
  if (day === addDays(today, 1)) return 'завтра';
  return formatDay(day, { weekday: 'short', day: 'numeric', month: 'long' });
}

/** Коротко о ближайшей неделе: «завтра» или «сб». */
export function describeSoon(day: Day, today: Day): string {
  if (day === addDays(today, 1)) return 'завтра';
  return formatDay(day, { weekday: 'short' });
}

export function formatMinute(minute: number): string {
  const minutes = String(minute % 60).padStart(2, '0');
  return `${Math.floor(minute / 60)}:${minutes}`;
}

const pluralRules = new Intl.PluralRules('ru');

/** pluralWord(3, 'день', 'дня', 'дней') → «дня» */
export function pluralWord(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const rule = pluralRules.select(count);
  if (rule === 'one') return one;
  return rule === 'few' ? few : many;
}

/** plural(3, 'день', 'дня', 'дней') → «3 дня» */
export function plural(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  return `${count} ${pluralWord(count, one, few, many)}`;
}
