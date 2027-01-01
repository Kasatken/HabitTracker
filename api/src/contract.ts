import { z } from 'zod';
import { isCountable } from './goals.js';
import { METRIC_IDS, type MetricId, type SourceId } from './metrics.js';

export type { MetricId, SourceId };

/** Общий контракт API: сервер проверяет по нему запросы, сайт берёт из него типы. */

export const weekdaySchema = z.int().min(1).max(7);

const daySchema = z.iso.date();
const goalSchema = z.string().trim().min(1).max(24);

const habitFields = z.object({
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
  step: z.int().min(1).max(10_000).nullable().default(null),
  metric: z.enum(METRIC_IDS).nullable().default(null),
  weekdays: z
    .array(weekdaySchema)
    .min(1)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
});

export const habitSchema = habitFields
  .refine(
    (habit) => habit.step === null || isCountable(habit),
    'Чтобы считать понемногу, обе цели должны начинаться с числа',
  )
  .refine(
    (habit) => habit.metric === null || habit.step !== null,
    'Коннектор умеет заполнять только счётчик',
  );

export const habitParamsSchema = z.object({ habitId: z.uuid() });
export const entryParamsSchema = z.object({
  habitId: z.uuid(),
  date: daySchema,
});
export const freezeParamsSchema = z.object({ date: daySchema });

/** Минута дня, когда нажали кнопку: без сети отметка доходит позже. */
const minuteSchema = z.int().min(0).max(1439).optional();

export const completeSchema = z.object({
  level: z.enum(['FULL', 'MINIMUM']),
  minute: minuteSchema,
});
export const amountSchema = z.object({
  amount: z.int().min(0).max(1_000_000),
  minute: minuteSchema,
});
export const noteParamsSchema = z.object({ date: daySchema });
export const noteSchema = z.object({
  mood: z.int().min(1).max(5),
  text: z.string().trim().max(2000),
  // Чего в запросе нет, то остаётся как было.
  liked: z.string().trim().max(1000).optional(),
  disliked: z.string().trim().max(1000).optional(),
  tomorrow: z.string().trim().max(1000).optional(),
});

const SOURCE_IDS = [
  'github',
  'gitlab',
  'wakatime',
  'toggl',
  'todoist',
  'codeforces',
  'obsidian',
  'phone',
] as const satisfies SourceId[];

const fieldSchema = z.string().trim().max(500);
export const sourceParamsSchema = z.object({ source: z.enum(SOURCE_IDS) });
export const connectSchema = z.object({
  token: fieldSchema.optional(),
  handle: fieldSchema.optional(),
  folder: fieldSchema.optional(),
  url: z
    .union([z.literal(''), z.url({ protocol: /^https?$/ }).max(500)])
    .optional(),
});
/** Команды на телефоне присылают числа и текстом, и с дробной частью. */
const phoneValueSchema = z.coerce
  .number()
  .min(0)
  .max(1_000_000)
  .transform(Math.round)
  .optional();
export const phoneSchema = z.object({
  date: daySchema.optional(),
  steps: phoneValueSchema,
  sleep: phoneValueSchema,
  workout: phoneValueSchema,
});

const wordsSchema = z.string().trim().max(1000);
export const supportSchema = z.object({
  problem: wordsSchema,
  before: wordsSchema,
  helped: wordsSchema,
  plan: wordsSchema,
  contact: wordsSchema,
  hardHours: z.array(z.int().min(0).max(23)).max(4),
});
export const saySchema = z.object({ text: z.string().trim().min(1).max(4000) });
export const startDialogSchema = z.object({
  dialog: z.enum(['intro', 'diary']),
});
export const momentSchema = z.object({
  kind: z.enum(['CALM', 'URGE', 'LAPSE']),
});

export const telegramSettingsSchema = z.object({
  isStrict: z.boolean().optional(),
  isHardDay: z.boolean().optional(),
});
const chatIdSchema = z.string().regex(/^-?\d{1,20}$/);
export const botLinkSchema = z.object({
  code: z.string().max(64),
  chatId: chatIdSchema,
});
export const botPollSchema = z.object({ botName: z.string().max(64) });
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

export type HabitInput = z.infer<typeof habitFields>;
export type HabitParams = z.infer<typeof habitParamsSchema>;
export type EntryParams = z.infer<typeof entryParamsSchema>;
export type FreezeParams = z.infer<typeof freezeParamsSchema>;
export type InsightsQuery = z.infer<typeof insightsQuerySchema>;
export type CompleteInput = z.infer<typeof completeSchema>;
export type AmountInput = z.infer<typeof amountSchema>;
export type NoteParams = z.infer<typeof noteParamsSchema>;
export type NoteInput = z.infer<typeof noteSchema>;
export type SupportInput = z.infer<typeof supportSchema>;
export type SayInput = z.infer<typeof saySchema>;
export type StartDialogInput = z.infer<typeof startDialogSchema>;
export type MomentKind = z.infer<typeof momentSchema>['kind'];
export type SourceParams = z.infer<typeof sourceParamsSchema>;
export type ConnectInput = z.infer<typeof connectSchema>;
export type PhoneInput = z.infer<typeof phoneSchema>;
export type TelegramSettings = z.infer<typeof telegramSettingsSchema>;
export type BotLinkInput = z.infer<typeof botLinkSchema>;
export type BotPollInput = z.infer<typeof botPollSchema>;
export type CompletionLevel = CompleteInput['level'];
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
  /** Сколько уже сделано сегодня, если у привычки есть счётчик. */
  amount: number;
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

/** Настроение, пара слов и ответы на три вечерних вопроса. */
export type DayNote = Required<NoteInput>;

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
  /** Запись в дневнике за сегодня. */
  note: DayNote | null;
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
  /** Дневник за выбранный период, сначала новые дни. */
  notes: (DayNote & { date: Day })[];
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
  kind:
    | 'CHAIN'
    | 'MINIMUM_HELPS'
    | 'EARLY_START'
    | 'WEAK_WEEKDAY'
    | 'DOMINO'
    | 'LOW_MOOD';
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

/** Связь трекера с Telegram, какой её видит сайт. */
export interface TelegramView {
  /** null, если бот не запущен. */
  botName: string | null;
  isLinked: boolean;
  isStrict: boolean;
}

/** Сегодняшний день для бота: только то, что помещается в сообщение. */
export interface BotDay {
  date: Day;
  closed: number;
  total: number;
  points: number;
  isPaused: boolean;
  isStrict: boolean;
  isHardDay: boolean;
  /** Вчера что-то не получилось. */
  hasMissedYesterday: boolean;
  note: DayNote | null;
  habits: BotHabit[];
  /** Работа за день: «GitHub: 5 коммитов». */
  work: string[];
}

export interface BotHabit {
  id: string;
  title: string;
  fullGoal: string;
  minimumGoal: string;
  status: EntryStatus | null;
  /** Минимум стоит предложить первым. */
  isRisky: boolean;
  /** Счётчик или null, если привычку отмечают целиком. */
  counter: { step: number; amount: number; target: number } | null;
}

export interface BotReminder {
  chatId: string;
  kind:
    | 'USUAL_HOUR'
    | 'EVENING'
    | 'SNOOZE'
    | 'DIARY'
    | 'CHECK_IN'
    | 'FOLLOW_UP'
    | 'SUPPORT_WEEK';
  /** Готовые слова, если их выбрал трекер. */
  text: string | null;
  /** О какой привычке речь и к какому часу она обычно сделана. */
  habitId: string | null;
  hour: number;
  day: BotDay;
}

export interface ConnectorView {
  source: SourceId;
  isConnected: boolean;
  /** Что не так: понятная человеку причина. */
  error: string | null;
  syncedAt: string | null;
}

export interface WorkItem {
  metric: MetricId;
  value: number;
  details: string;
}

/** Работа за день по данным коннекторов. */
export interface WorkView {
  connectors: ConnectorView[];
  today: WorkItem[];
  days: { date: Day; values: Partial<Record<MetricId, number>> }[];
}

/** Что бот должен показать в ответ. Кнопки он рисует сам. */
export interface BotAnswer {
  /** null, если достаточно молча отметить сообщение. */
  text: string | null;
  buttons: 'NONE' | 'SKIP' | 'HOURS' | 'MOMENT' | 'URGE';
  /** Собеседник не настроен: сообщение нужно записать в дневник. */
  isForDiary: boolean;
}

export interface SupportView {
  profile: SupportInput | null;
  /** Подключена ли модель. Без неё работает всё, кроме разговора. */
  hasModel: boolean;
  /** Сколько дней из последних прошло без срыва. */
  calmDays: number;
  countedDays: number;
  hardHours: number[];
  moments: { date: Day; minute: number; kind: MomentKind }[];
  /** Потрачено на разговоры в этом месяце, в долларах. */
  spent: number;
}
