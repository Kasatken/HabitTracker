import { addDays, weekdayOf } from '../calendar.js';
import type { Day } from '../contract.js';

const MOVE_SEARCH_DAYS = 6;

export interface Schedule {
  weekdays: number[];
  startsOn: Day;
  /** Дни, на которые привычку перенесли вручную. */
  movedToDays: Day[];
}

export function isScheduledOn(schedule: Schedule, date: Day): boolean {
  if (date < schedule.startsOn) return false;
  return (
    schedule.weekdays.includes(weekdayOf(date)) ||
    schedule.movedToDays.includes(date)
  );
}

/** Ближайший день на неделе вперёд, где привычки ещё нет и не стоит пауза. */
export function findFreeDay(
  schedule: Schedule,
  today: Day,
  frozenDays: Day[],
): Day | null {
  for (let offset = 1; offset <= MOVE_SEARCH_DAYS; offset += 1) {
    const day = addDays(today, offset);
    if (!isScheduledOn(schedule, day) && !frozenDays.includes(day)) return day;
  }
  return null;
}
