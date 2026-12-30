import { addDays, daysBetween, weekdayOf } from '../calendar.js';
import type {
  Day,
  EntryStatus,
  InsightsView,
  TimeProfile,
  WeekdayRate,
} from '../contract.js';
import { calculateConsistency, isClosed } from '../habits/progress.js';
import type { PastDay } from '../risk/risk-model.js';

const HOURS_PER_BLOCK = 2;
const MIN_COMPLETIONS = 5;
const MIN_WEEKDAY_SAMPLES = 3;
const MIN_CUTOFF_SAMPLES = 8;
const MIN_CUTOFF_DROP = 0.2;
export function buildTimeProfile(days: PastDay[]): TimeProfile {
  return {
    heatmap: buildHeatmap(days),
    usualHour: findUsualHour(days),
    cutoff: findCutoff(days),
  };
}

function buildHeatmap(days: PastDay[]): number[][] {
  const heatmap = Array.from({ length: 7 }, () =>
    new Array<number>(24 / HOURS_PER_BLOCK).fill(0),
  );
  for (const { date, completedMinute } of days) {
    if (completedMinute === null) continue;
    const block = Math.floor(completedMinute / 60 / HOURS_PER_BLOCK);
    heatmap[weekdayOf(date) - 1]![block]! += 1;
  }
  return heatmap;
}

/** Час, к которому сделаны три четверти всех отметок. */
function findUsualHour(days: PastDay[]): number | null {
  const minutes = days
    .map((day) => day.completedMinute)
    .filter((minute) => minute !== null)
    .sort((a, b) => a - b);
  if (minutes.length < MIN_COMPLETIONS) return null;
  return Math.ceil(minutes[Math.floor(minutes.length * 0.75)]! / 60);
}

/**
 * Ищет час, после которого невыполненное чаще всего так и остаётся
 * невыполненным: смотрит на дни, где к этому часу отметки ещё не было.
 */
function findCutoff(days: PastDay[]): TimeProfile['cutoff'] {
  const known = days.filter(
    (day) => day.status === 'MISSED' || day.completedMinute !== null,
  );
  const overallRate = shareOfClosed(known);

  for (let hour = 1; hour < 24; hour += 1) {
    const stillOpen = known.filter(
      ({ completedMinute }) =>
        completedMinute === null || completedMinute >= hour * 60,
    );
    if (stillOpen.length < MIN_CUTOFF_SAMPLES) return null;

    const closeRate = shareOfClosed(stillOpen);
    if (closeRate < 0.5 && overallRate - closeRate >= MIN_CUTOFF_DROP) {
      return { hour, closeRate: Math.round(closeRate * 100) };
    }
  }
  return null;
}

export function rateWeekdays(
  days: { date: Day; status: EntryStatus }[],
): WeekdayRate[] {
  return [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
    const statuses = days
      .filter(
        ({ date, status }) =>
          weekdayOf(date) === weekday &&
          (isClosed(status) || status === 'MISSED'),
      )
      .map(({ status }) => status);
    return {
      weekday,
      closeRate:
        statuses.length < MIN_WEEKDAY_SAMPLES
          ? null
          : calculateConsistency(statuses),
    };
  });
}

/** Индекс на каждый день окна: каждая точка сама считается по скользящему окну. */
export function buildTrend(
  days: { date: Day; status: EntryStatus }[],
  today: Day,
  windowSize: number,
): InsightsView['trend'] {
  return daysBetween(addDays(today, 1 - windowSize), today).map((date) => {
    const windowStart = addDays(date, 1 - windowSize);
    return {
      date,
      consistency: calculateConsistency(
        days
          .filter((day) => day.date >= windowStart && day.date <= date)
          .map((day) => day.status),
      ),
    };
  });
}

function shareOfClosed(days: PastDay[]): number {
  return days.filter((day) => isClosed(day.status)).length / days.length;
}
