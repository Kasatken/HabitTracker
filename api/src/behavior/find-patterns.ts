import { weekdayOf } from '../calendar.js';
import type { Day, Pattern } from '../contract.js';
import { isClosed } from '../habits/progress.js';
import type { PastDay } from '../risk/risk-model.js';
import {
  type HabitHistory,
  isFinished,
  type PairRow,
  sortByTime,
} from './decision-map.js';
import {
  isReliableDifference,
  rateOf,
  type Tally,
  toPercent,
} from './statistics.js';

const NOON = 12 * 60;
/** Настроение от 1 до 5: с такого дня считается тяжёлым. */
const LOW_MOOD = 2;

type Kind = Pattern['kind'];
type Subject = Partial<Pick<Pattern, 'habitId' | 'relatedId' | 'weekday'>>;

/** Ищет привычные сценарии поведения. Каждый сравнивает одну ситуацию с остальными. */
export function findPatterns(
  habits: HabitHistory[],
  pairs: PairRow[],
  moods: Map<Day, number>,
): Pattern[] {
  const days = habits.flatMap((habit) => habit.days.filter(isFinished));

  return [
    findChain(habits, pairs),
    compareNextDay(habits, 'MINIMUM_HELPS', 'MINIMUM', isMissedDay),
    findEarlyStart(days),
    findWeakWeekday(days),
    compareNextDay(habits, 'DOMINO', 'MISSED', isClosedDay),
    findLowMood(days, moods),
  ].filter((pattern) => pattern !== null);
}

/** Самая сильная связь: утренняя привычка, которая тянет за собой следующую. */
function findChain(habits: HabitHistory[], pairs: PairRow[]): Pattern | null {
  const order = sortByTime(habits).map((habit) => habit.id);
  const chains = pairs
    .filter(
      ({ firstId, secondId }) =>
        order.indexOf(firstId) < order.indexOf(secondId),
    )
    .map((pair) =>
      createPattern(
        'CHAIN',
        { closed: pair.doneClosed, total: pair.doneTotal },
        { closed: pair.skippedClosed, total: pair.skippedTotal },
        { habitId: pair.firstId, relatedId: pair.secondId },
      ),
    )
    .filter((pattern) => pattern !== null)
    .filter((pattern) => pattern.rate > pattern.otherRate);
  return (
    chains.sort((a, b) => b.rate - b.otherRate - (a.rate - a.otherRate))[0] ??
    null
  );
}

function findWeakWeekday(days: PastDay[]): Pattern | null {
  const weekdays = [1, 2, 3, 4, 5, 6, 7]
    .map((weekday) => {
      const [on, off] = splitBy(days, (day) => weekdayOf(day.date) === weekday);
      return createPattern('WEAK_WEEKDAY', count(on), count(off), { weekday });
    })
    .filter((pattern) => pattern !== null)
    .filter((pattern) => pattern.rate < pattern.otherRate);
  return weekdays.sort((a, b) => a.rate - b.rate)[0] ?? null;
}

/** Идут ли рядом тяжёлые дни и срывы. Смотрим только на дни с записью в дневнике. */
function findLowMood(days: PastDay[], moods: Map<Day, number>): Pattern | null {
  const [low, others] = splitBy(
    days.filter((day) => moods.has(day.date)),
    (day) => moods.get(day.date)! <= LOW_MOOD,
  );
  const pattern = createPattern('LOW_MOOD', count(low), count(others));
  return pattern && pattern.rate < pattern.otherRate ? pattern : null;
}

/** Что бывает в следующий раз после дня с указанным итогом. */
function compareNextDay(
  habits: HabitHistory[],
  kind: Kind,
  status: PastDay['status'],
  isOther: (day: PastDay) => boolean,
): Pattern | null {
  const after: PastDay[] = [];
  const afterOther: PastDay[] = [];

  for (const habit of habits) {
    const known = habit.days.filter(isFinished);
    for (let index = 1; index < known.length; index += 1) {
      const previous = known[index - 1]!;
      if (previous.status === status) after.push(known[index]!);
      else if (isOther(previous)) afterOther.push(known[index]!);
    }
  }
  const pattern = createPattern(kind, count(after), count(afterOther));
  // Обратный результат означал бы, что закономерности с таким смыслом нет.
  const isExpected =
    pattern && pattern.rate > pattern.otherRate === (kind !== 'DOMINO');
  return isExpected ? pattern : null;
}

/** Как идёт остаток дня, если первая привычка сделана до полудня. */
function findEarlyStart(allDays: PastDay[]): Pattern | null {
  const early: PastDay[] = [];
  const late: PastDay[] = [];

  for (const days of Map.groupBy(allDays, (day) => day.date).values()) {
    const [first] = days
      .filter((day) => day.completedMinute !== null)
      .sort((a, b) => a.completedMinute! - b.completedMinute!);
    if (!first) continue;
    const rest = days.filter((day) => day !== first);
    (first.completedMinute! < NOON ? early : late).push(...rest);
  }
  return createPattern('EARLY_START', count(early), count(late));
}

function createPattern(
  kind: Kind,
  situation: Tally,
  others: Tally,
  subject: Subject = {},
): Pattern | null {
  if (!isReliableDifference(situation, others)) return null;
  return {
    kind,
    habitId: null,
    relatedId: null,
    weekday: null,
    ...subject,
    rate: toPercent(rateOf(situation)),
    otherRate: toPercent(rateOf(others)),
  };
}

function count(days: PastDay[]): Tally {
  return { closed: days.filter(isClosedDay).length, total: days.length };
}

function isClosedDay(day: PastDay): boolean {
  return isClosed(day.status);
}

function isMissedDay(day: PastDay): boolean {
  return day.status === 'MISSED';
}

function splitBy<T>(items: T[], test: (item: T) => boolean): [T[], T[]] {
  return [items.filter(test), items.filter((item) => !test(item))];
}
