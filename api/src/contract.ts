import { z } from 'zod';

/** Общий контракт API: сервер проверяет по нему запросы, сайт берёт из него типы. */

export const weekdaySchema = z.int().min(1).max(7);

const daySchema = z.iso.date();
const goalSchema = z.string().trim().min(1).max(24);

export const habitSchema = z.object({
  title: z.string().trim().min(1).max(40),
  icon: z.enum([
    'run',
    'water',
    'book',
    'math',
    'code',
    'meditate',
    'gym',
    'sleep',
    'food',
    'music',
    'language',
    'walk',
    'write',
    'clean',
    'no-phone',
    'heart',
  ]),
  color: z.enum([
    'orange',
    'yellow',
    'lime',
    'green',
    'blue',
    'violet',
    'pink',
    'silver',
  ]),
  fullGoal: goalSchema,
  minimumGoal: goalSchema,
  weekdays: z
    .array(weekdaySchema)
    .min(1)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
});

export const habitParamsSchema = z.object({ habitId: z.uuid() });
export const entryParamsSchema = z.object({
  habitId: z.uuid(),
  date: daySchema,
});
export const freezeParamsSchema = z.object({ date: daySchema });

export const completeSchema = z.object({ level: z.enum(['FULL', 'MINIMUM']) });
export const explainSchema = z.object({
  reason: z.enum(['SLEEP', 'OVERLOAD', 'FORGOT', 'NO_ENERGY', 'SKIPPED']),
});
export const freezeSchema = z.object({
  reason: z.enum(['SICK', 'TRAVEL', 'EMERGENCY']),
});
export const insightsQuerySchema = z.object({
  days: z.enum(['14', '30']).transform(Number),
  habitId: z.uuid().optional(),
});

/** Дата в виде «2026-12-30» по местному времени пользователя. */
export type Day = string;

export type HabitInput = z.infer<typeof habitSchema>;
export type HabitParams = z.infer<typeof habitParamsSchema>;
export type EntryParams = z.infer<typeof entryParamsSchema>;
export type FreezeParams = z.infer<typeof freezeParamsSchema>;
export type InsightsQuery = z.infer<typeof insightsQuerySchema>;
export type CompletionLevel = z.infer<typeof completeSchema>['level'];
export type MissReason = z.infer<typeof explainSchema>['reason'];
export type FreezeReason = z.infer<typeof freezeSchema>['reason'];
export type EntryStatus = CompletionLevel | 'MISSED' | 'FROZEN' | 'MOVED';

export interface HistoryDay {
  date: Day;
  status: EntryStatus;
}

export interface HabitCard extends HabitInput {
  id: string;
  isScheduledToday: boolean;
  /** Итог сегодняшнего дня или null, если привычку ещё не отметили. */
  status: EntryStatus | null;
  completedMinute: number | null;
  movedTo: Day | null;
  /** Ближайший свободный день, на который можно перенести привычку. */
  canMoveTo: Day | null;
  /** Индекс консистентности за 30 дней, от 0 до 100. */
  consistency: number | null;
  /** Вероятность срыва сегодня, от 0 до 100. */
  risk: number | null;
  history: HistoryDay[];
}

export type ArchivedHabit = Pick<HabitInput, 'title' | 'icon' | 'color'> & {
  id: string;
};

export interface FreezeBank {
  tokens: number;
  daysToNextToken: number;
  days: { date: Day; reason: FreezeReason }[];
}

export interface MissedDay {
  habitId: string;
  title: string;
  color: HabitInput['color'];
  icon: HabitInput['icon'];
  date: Day;
}

export interface TodayView {
  date: Day;
  /** Какой день по счёту человек пользуется трекером. */
  dayNumber: number;
  points: { earned: number; possible: number };
  habits: HabitCard[];
  archivedHabits: ArchivedHabit[];
  freezes: FreezeBank;
  /** Вчерашние пропуски, причину которых ещё не спросили. */
  missedDays: MissedDay[];
}

export interface TimeProfile {
  /** Сколько раз привычки закрывали: 7 дней недели по 12 двухчасовых отрезков. */
  heatmap: number[][];
  /** К этому часу обычно уже всё сделано. */
  usualHour: number | null;
  /** Час, после которого день чаще срывается, чем закрывается. */
  cutoff: { hour: number; closeRate: number } | null;
}

export interface WeekdayRate {
  weekday: number;
  closeRate: number | null;
}

export interface HabitDetails {
  history: HistoryDay[];
  consistency14: number | null;
  consistency30: number | null;
  closedTotal: number;
  time: TimeProfile;
  weekdays: WeekdayRate[];
}

export interface InsightsView {
  consistency: number | null;
  trend: { date: Day; consistency: number | null }[];
  closedFull: number;
  closedMinimum: number;
  points: number;
  time: TimeProfile;
  weekdays: WeekdayRate[];
  missReasons: { reason: Exclude<MissReason, 'SKIPPED'>; count: number }[];
}

export interface WeekRecap {
  firstDay: Day;
  lastDay: Day;
  consistency: number | null;
  previousConsistency: number | null;
  closedFull: number;
  closedMinimum: number;
  points: number;
  /** Дни, которые закрылись полностью только благодаря минимуму. */
  savedByMinimum: number;
  days: { date: Day; closed: number; planned: number }[];
  /** От самой стабильной привычки к самой трудной. */
  habits: { habitId: string; closed: number; planned: number }[];
  mainReason: Exclude<MissReason, 'SKIPPED'> | null;
}

/** Привычка на карте решений. На карте только то, что запланировано на сегодня. */
export interface MapNode {
  habitId: string;
  /** Медианное время отметки: по нему привычки выстроены в последовательность. */
  usualMinute: number | null;
  /** Шанс закрыть сегодня или null, если отметок ещё не было. */
  chance: number | null;
}

/** Связь ведёт от более ранней привычки к более поздней. */
export interface MapEdge {
  from: string;
  to: string;
  /** Как часто закрывается вторая привычка, если первая сделана и если нет. */
  rateIfDone: number;
  rateIfSkipped: number;
}

export type RiskFactorName =
  'AFTER_MISS' | 'STREAK' | 'BUSY_DAY' | 'LATE_HOURS';

export interface RiskFactor {
  name: RiskFactorName;
  /** На сколько процентных пунктов меняется риск срыва. */
  effect: number;
}

export interface Pattern {
  kind: 'CHAIN' | 'MINIMUM_HELPS' | 'EARLY_START' | 'WEAK_WEEKDAY' | 'DOMINO';
  /** Для цепочки: первая привычка и та, что идёт за ней. */
  habitId: string | null;
  relatedId: string | null;
  weekday: number | null;
  /** Доля закрытых привычек в этой ситуации и во всех остальных. */
  rate: number;
  otherRate: number;
}

export interface ForecastDay {
  date: Day;
  isPaused: boolean;
  habits: { habitId: string; risk: number }[];
}

export interface BehaviorView {
  /** Сколько итогов дней уже накоплено и сколько нужно для прогноза. */
  samples: { collected: number; needed: number };
  forecast: ForecastDay[] | null;
  factors: RiskFactor[];
  patterns: Pattern[];
  map: { nodes: MapNode[]; edges: MapEdge[] };
}
