import { addDays, weekdayOf } from '../calendar.js';
import type { Day, EntryStatus, RiskFactor } from '../contract.js';
import { isClosed } from '../habits/progress.js';
import { logLoss, predict, type Sample, train } from './logistic-regression.js';

export interface PastDay {
  date: Day;
  status: EntryStatus;
  completedMinute: number | null;
}

const MEMORY_DAYS = 60;
const RECENT_COMPLETIONS = 5;
export const MIN_SAMPLES = 40;
const MIN_SAMPLES_PER_OUTCOME = 8;
/** Доли истории, на которых модель проверяет себя: учится до точки, предсказывает после неё. */
const CHECKPOINTS = [0.4, 0.55, 0.7, 0.85];
const CHECK_LENGTH = 0.15;

/** Места признаков в описании дня. После них идут семь дней недели. */
const STREAK = 2;
const AFTER_MISS = 3;
const TASKS = 4;
const USUAL_TIME = 5;

/**
 * До обучения модель просто повторяет обычную долю срывов этой привычки,
 * поэтому единица стоит только у второго признака.
 */
const INITIAL_WEIGHTS = [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

const MIN_EFFECT = 5;

/** Описывает день числами: всё, что было известно утром, до выполнения привычки. */
export function describeDay(
  date: Day,
  history: PastDay[],
  tasksThatDay: number,
): number[] {
  const past = history.filter(
    (day) =>
      day.date < date &&
      day.date >= addDays(date, -MEMORY_DAYS) &&
      (isClosed(day.status) || day.status === 'MISSED'),
  );
  const missed = past.filter((day) => day.status === 'MISSED').length;
  const lastMissIndex = past.findLastIndex((day) => day.status === 'MISSED');
  const closedInRow = past.length - 1 - lastMissIndex;

  const recentMinutes = past
    .map((day) => day.completedMinute)
    .filter((minute) => minute !== null)
    .slice(-RECENT_COMPLETIONS);
  const averageMinute = recentMinutes.length
    ? recentMinutes.reduce((sum, minute) => sum + minute, 0) /
      recentMinutes.length
    : 12 * 60;

  const weekday = weekdayOf(date);
  const weekdayFlags = [1, 2, 3, 4, 5, 6, 7].map((day) =>
    day === weekday ? 1 : 0,
  );

  const usualRisk = (missed + 1) / (past.length + 4);
  return [
    1,
    Math.log(usualRisk / (1 - usualRisk)),
    Math.min(closedInRow, 10) / 10,
    past.at(-1)?.status === 'MISSED' ? 1 : 0,
    tasksThatDay / 10,
    averageMinute / (24 * 60),
    ...weekdayFlags,
  ];
}

/**
 * Возвращает веса модели или null, если данных ещё мало. Если обучение не
 * сделало прогноз точнее, остаётся обычная доля срывов каждой привычки.
 */
export function trainRiskModel(habitHistories: PastDay[][]): number[] | null {
  const samples = buildSamples(habitHistories);
  const missed = samples.filter((sample) => sample.label === 1).length;
  if (
    samples.length < MIN_SAMPLES ||
    missed < MIN_SAMPLES_PER_OUTCOME ||
    samples.length - missed < MIN_SAMPLES_PER_OUTCOME
  ) {
    return null;
  }

  const trainedError = checkOnNewDays(samples, (older) =>
    train(older, INITIAL_WEIGHTS),
  );
  const usualError = checkOnNewDays(samples, () => INITIAL_WEIGHTS);
  return trainedError < usualError
    ? train(samples, INITIAL_WEIGHTS)
    : INITIAL_WEIGHTS;
}

/** Ошибка на днях, которых модель не видела: учится на старых, предсказывает новые. */
function checkOnNewDays(
  samples: Sample[],
  getWeights: (older: Sample[]) => number[],
): number {
  return CHECKPOINTS.reduce((sum, checkpoint) => {
    const middle = Math.floor(samples.length * checkpoint);
    const end = Math.floor(samples.length * (checkpoint + CHECK_LENGTH));
    const weights = getWeights(samples.slice(0, middle));
    const newer = samples.slice(middle, end);
    return sum + logLoss(newer, ({ features }) => predict(weights, features));
  }, 0);
}

function buildSamples(habitHistories: PastDay[][]): Sample[] {
  const tasksPerDay = new Map<Day, number>();
  for (const { date, status } of habitHistories.flat()) {
    if (status !== 'MOVED') {
      tasksPerDay.set(date, (tasksPerDay.get(date) ?? 0) + 1);
    }
  }

  return habitHistories
    .flatMap((history) =>
      history
        .filter((day) => isClosed(day.status) || day.status === 'MISSED')
        .map((day) => ({
          date: day.date,
          features: describeDay(
            day.date,
            history,
            tasksPerDay.get(day.date) ?? 1,
          ),
          label: day.status === 'MISSED' ? (1 as const) : (0 as const),
        })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Объясняет модель человеческим языком: берёт все прошлые дни, меняет в них
 * одно обстоятельство и смотрит, как в среднем изменился риск. Дни недели
 * сюда не входят: их и так видно на прогнозе.
 */
export function explainRisk(
  weights: number[],
  habitHistories: PastDay[][],
): RiskFactor[] {
  const days = buildSamples(habitHistories).map((sample) => sample.features);
  if (days.length === 0) return [];

  const averageRisk = (changes: Record<number, number>) => {
    const risks = days.map((features) =>
      predict(
        weights,
        features.map((value, index) => changes[index] ?? value),
      ),
    );
    return risks.reduce((sum, risk) => sum + risk, 0) / risks.length;
  };
  const effect = (
    situation: Record<number, number>,
    opposite: Record<number, number>,
  ) => Math.round((averageRisk(situation) - averageRisk(opposite)) * 100);

  const taskCounts = days.map((features) => features[TASKS]!);
  const factors: RiskFactor[] = [
    {
      name: 'AFTER_MISS',
      effect: effect(
        { [AFTER_MISS]: 1, [STREAK]: 0 },
        { [AFTER_MISS]: 0, [STREAK]: 0.1 },
      ),
    },
    {
      name: 'STREAK',
      effect: effect(
        { [AFTER_MISS]: 0, [STREAK]: 0.7 },
        { [AFTER_MISS]: 0, [STREAK]: 0.1 },
      ),
    },
    {
      name: 'BUSY_DAY',
      effect: effect(
        { [TASKS]: Math.max(...taskCounts) },
        { [TASKS]: Math.min(...taskCounts) },
      ),
    },
    {
      name: 'LATE_HOURS',
      effect: effect({ [USUAL_TIME]: 21 / 24 }, { [USUAL_TIME]: 9 / 24 }),
    },
  ];

  return factors
    .filter((factor) => Math.abs(factor.effect) >= MIN_EFFECT)
    .filter(isPlausible)
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
}

/** Пропуск не может помогать, а серия мешать: такой знак бывает только у шума. */
function isPlausible({ name, effect }: RiskFactor): boolean {
  if (name === 'AFTER_MISS') return effect > 0;
  return name !== 'STREAK' || effect < 0;
}
