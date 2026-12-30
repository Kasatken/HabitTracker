import type { CompletionLevel, Day, EntryStatus } from '../contract.js';

/** Правила трекера: очки, индекс консистентности и жетоны паузы. */

export const POINTS: Record<CompletionLevel, number> = { FULL: 10, MINIMUM: 5 };
export const CLOSED_DAYS_PER_TOKEN = 5;

export interface DayTotals {
  closed: number;
  missed: number;
  frozen: number;
}

export function isClosed(
  status: EntryStatus | null | undefined,
): status is CompletionLevel {
  return status === 'FULL' || status === 'MINIMUM';
}

export function countPoints(statuses: (EntryStatus | null)[]): number {
  return statuses
    .filter(isClosed)
    .reduce((sum, status) => sum + POINTS[status], 0);
}

/** Доля закрытых дней. Паузы и переносы индекс не меняют. */
export function calculateConsistency(statuses: EntryStatus[]): number | null {
  const closed = statuses.filter(isClosed).length;
  const missed = statuses.filter((status) => status === 'MISSED').length;
  const total = closed + missed;
  return total === 0 ? null : Math.round((closed / total) * 100);
}

export function consistencySince(
  entries: { date: Day; status: EntryStatus }[],
  firstDay: Day,
): number | null {
  return calculateConsistency(
    entries
      .filter((entry) => entry.date >= firstDay)
      .map((entry) => entry.status),
  );
}

/** Каждые пять закрытых дней подряд дают жетон. День паузы серию не рвёт и не растит. */
export function countFreezeTokens(days: DayTotals[]): {
  earned: number;
  daysToNextToken: number;
} {
  let earned = 0;
  let closedInRow = 0;

  for (const day of days) {
    if (day.missed > 0) {
      closedInRow = 0;
    } else if (day.closed > 0 && day.frozen === 0) {
      closedInRow += 1;
      if (closedInRow % CLOSED_DAYS_PER_TOKEN === 0) earned += 1;
    }
  }

  return {
    earned,
    daysToNextToken:
      CLOSED_DAYS_PER_TOKEN - (closedInRow % CLOSED_DAYS_PER_TOKEN),
  };
}
