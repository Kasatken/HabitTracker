import type { Day, MapEdge, MapNode } from '../contract.js';
import { isClosed } from '../habits/progress.js';
import type { PastDay } from '../risk/risk-model.js';
import { isReliableDifference, rateOf, toPercent } from './statistics.js';

export interface HabitHistory {
  id: string;
  days: PastDay[];
}

/** Дни, когда первую привычку сделали и пропустили, и что при этом было со второй. */
export interface PairRow {
  firstId: string;
  secondId: string;
  doneTotal: number;
  doneClosed: number;
  skippedTotal: number;
  skippedClosed: number;
}

/** Привычки в том порядке, в каком их обычно делают в течение дня. */
export function sortByTime(habits: HabitHistory[]): HabitHistory[] {
  const minute = (habit: HabitHistory) =>
    findMedianMinute(habit.days) ?? Infinity;
  return habits.toSorted((a, b) => minute(a) - minute(b));
}

/** todayRisks — прогноз на сегодня. Без него шансом служит обычная доля закрытых дней. */
export function buildNodes(
  habits: HabitHistory[],
  todayRisks: Map<string, number>,
): MapNode[] {
  return sortByTime(habits).map(({ id, days }) => {
    const known = days.filter(isFinished);
    const closed = known.filter((day) => isClosed(day.status)).length;
    const risk = todayRisks.get(id);
    const usualChance = known.length ? toPercent(closed / known.length) : null;
    return {
      habitId: id,
      usualMinute: findMedianMinute(days),
      chance: risk === undefined ? usualChance : 100 - risk,
    };
  });
}

/** Для каждой пары привычек считает общие дни и чем они закончились. */
export function countPairs(habits: HabitHistory[]): PairRow[] {
  const outcomes = habits.map(({ id, days }) => ({
    id,
    byDate: new Map(
      days
        .filter(isFinished)
        .map((day) => [day.date, isClosed(day.status)] as const),
    ),
  }));

  return outcomes.flatMap((first) =>
    outcomes
      .filter((second) => second !== first)
      .map((second): PairRow => {
        const commonDays = [...first.byDate].filter(([date]) =>
          second.byDate.has(date),
        );
        const done = commonDays.filter(([, wasDone]) => wasDone);
        const skipped = commonDays.filter(([, wasDone]) => !wasDone);
        const countClosed = (days: typeof commonDays) =>
          days.filter(([date]) => second.byDate.get(date)).length;
        return {
          firstId: first.id,
          secondId: second.id,
          doneTotal: done.length,
          doneClosed: countClosed(done),
          skippedTotal: skipped.length,
          skippedClosed: countClosed(skipped),
        };
      }),
  );
}

/** Связь идёт от ранней привычки к поздней, случайные совпадения отбрасываются. */
export function buildEdges(rows: PairRow[], nodes: MapNode[]): MapEdge[] {
  const order = new Map(nodes.map((node, index) => [node.habitId, index]));

  return rows.flatMap((row) => {
    const first = order.get(row.firstId);
    const second = order.get(row.secondId);
    if (first === undefined || second === undefined || first > second) {
      return [];
    }
    const done = { closed: row.doneClosed, total: row.doneTotal };
    const skipped = { closed: row.skippedClosed, total: row.skippedTotal };
    if (!isReliableDifference(done, skipped)) return [];

    return [
      {
        from: row.firstId,
        to: row.secondId,
        rateIfDone: toPercent(rateOf(done)),
        rateIfSkipped: toPercent(rateOf(skipped)),
      },
    ];
  });
}

/** Паузы и переносы ничего не говорят о поведении. */
export function isFinished(day: PastDay): boolean {
  return isClosed(day.status) || day.status === 'MISSED';
}

function findMedianMinute(days: PastDay[]): number | null {
  const minutes = days
    .map((day) => day.completedMinute)
    .filter((minute) => minute !== null)
    .sort((a, b) => a - b);
  return minutes[Math.floor(minutes.length / 2)] ?? null;
}

const BREAK_LENGTH = 3;

/**
 * Перерывы: три и больше дней подряд, когда не закрыто ничего. Человек просто
 * не открывал трекер, и эти дни не говорят о связях между привычками.
 */
export function findBreakDays(habits: HabitHistory[]): Set<Day> {
  const byDate = Map.groupBy(
    habits.flatMap((habit) => habit.days.filter(isFinished)),
    (day) => day.date,
  );
  const breakDays = new Set<Day>();
  let emptyDays: Day[] = [];

  for (const date of [...byDate.keys()].sort()) {
    const isEmpty = byDate.get(date)!.every((day) => !isClosed(day.status));
    emptyDays = isEmpty ? [...emptyDays, date] : [];
    if (emptyDays.length >= BREAK_LENGTH) {
      emptyDays.forEach((day) => breakDays.add(day));
    }
  }
  return breakDays;
}
