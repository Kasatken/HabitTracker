import { Injectable, Logger } from '@nestjs/common';
import { addDays, localTime, toDate, toDay, weekdayOf } from '../calendar.js';
import type { BotDay, BotReminder, Day, TodayView } from '../contract.js';
import { DatabaseService } from '../database.service.js';
import { TodayService } from '../days/today.service.js';
import type {
  ReminderKind,
  Telegram,
  User,
} from '../generated/prisma/client.js';
import { HabitsService, type HabitWithDays } from '../habits/habits.service.js';
import { buildTimeProfile } from '../insights/patterns.js';
import { shouldCheckIn } from '../support/hard-hours.js';
import { SupportService } from '../support/support.service.js';
import { describeWeek } from '../support/week.js';
import {
  findUselessHours,
  type PastReminder,
  type Plan,
  planReminder,
} from './plan-reminder.js';
import { TelegramService } from './telegram.service.js';

const HISTORY_DAYS = 90;
/** Если после сообщения за это время что-то отметили, оно помогло. */
const HELP_MINUTES = 180;
const SLOT_MINUTES = 30;
/** Опоздавшее на столько сообщение уже не нужно. */
const LATE_MS = 60 * 60_000;
const WEEK_HOUR = 10;

/** Каждую минуту отвечает боту, кому пора написать. */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);
  /** Полчаса, которые для пользователя уже разобраны: чаще считать всё незачем. */
  private readonly checkedSlots = new Map<string, string>();

  constructor(
    private readonly database: DatabaseService,
    private readonly habits: HabitsService,
    private readonly today: TodayService,
    private readonly telegram: TelegramService,
    private readonly support: SupportService,
  ) {}

  async collect(): Promise<BotReminder[]> {
    const links = await this.database.telegram.findMany({
      include: { user: true },
    });
    const reminders: BotReminder[] = [];
    for (const link of links) {
      try {
        const reminder = await this.remind(link, link.user);
        if (reminder) reminders.push(reminder);
      } catch (error) {
        this.logger.error(`Не удалось напомнить ${link.userId}`, error);
      }
    }
    return reminders;
  }

  private async remind(
    link: Telegram,
    user: User,
  ): Promise<BotReminder | null> {
    const now = new Date();
    const { day, minute } = localTime(user.timezone, now);
    const scheduled = await this.takeScheduled(user.id, now);
    const slot = `${day} ${Math.floor(minute / SLOT_MINUTES)}`;
    if (!scheduled && this.checkedSlots.get(user.id) === slot) return null;
    this.checkedSlots.set(user.id, slot);

    const today = await this.today.getToday(user);
    const view = await this.telegram.describe(user, today, link);
    const message = {
      chatId: link.chatId,
      hour: Math.floor(minute / 60),
      day: view,
      habitId: null,
      text: null,
    };
    if (scheduled === 'FOLLOW_UP') return { ...message, kind: 'FOLLOW_UP' };
    if (scheduled === 'SNOOZE') {
      // Отложенное уже не нужно, если за час всё успели.
      return hasWaiting(view) ? { ...message, kind: 'SNOOZE' } : null;
    }

    const plan =
      (await this.planSupport(user, day, minute)) ??
      (await this.planDay(user, today, view, minute));
    if (!plan) return null;
    // Записываем до отправки: лучше промолчать один раз, чем написать дважды.
    await this.database.reminder.create({
      data: {
        kind: plan.kind,
        habitId: plan.habitId,
        userId: user.id,
        date: toDate(day),
        dueAt: now,
        sentAt: now,
      },
    });
    return { ...message, ...plan };
  }

  /** Сообщения, время которых назначено заранее: «через час» и «через десять минут». */
  private async takeScheduled(
    userId: string,
    now: Date,
  ): Promise<ReminderKind | null> {
    const due = await this.database.reminder.findFirst({
      where: {
        userId,
        sentAt: null,
        dueAt: { lte: now, gt: new Date(now.getTime() - LATE_MS) },
      },
      orderBy: { dueAt: 'asc' },
    });
    if (!due) return null;
    await this.database.reminder.update({
      where: { id: due.id },
      data: { sentAt: now },
    });
    return due.kind;
  }

  /** Забота о личном важнее привычек, поэтому проверяется первой. */
  private async planSupport(
    user: User,
    day: Day,
    minute: number,
  ): Promise<SupportPlan | null> {
    if (!(await this.support.load(user))) return null;
    const [{ hardHours, moments }, sent] = await Promise.all([
      this.support.getView(user),
      this.database.reminder.findMany({
        where: {
          userId: user.id,
          date: toDate(day),
          kind: { in: ['CHECK_IN', 'SUPPORT_WEEK'] },
        },
      }),
    ]);
    const timesOf = (kind: ReminderKind) =>
      sent
        .filter((reminder) => reminder.kind === kind && reminder.sentAt)
        .map(({ sentAt }) => localTime(user.timezone, sentAt!).minute);

    const isCheckIn = shouldCheckIn({
      minute,
      hardHours,
      sent: timesOf('CHECK_IN'),
      lastMoment:
        moments.filter(({ date }) => date === day).at(-1)?.minute ?? null,
    });
    if (isCheckIn) return { kind: 'CHECK_IN', habitId: null, text: null };

    const isWeekStart =
      weekdayOf(day) === 1 && Math.floor(minute / 60) === WEEK_HOUR;
    if (!isWeekStart || timesOf('SUPPORT_WEEK').length > 0) return null;
    const text = describeWeek(
      moments.filter(({ date }) => date >= addDays(day, -7) && date < day),
    );
    return text ? { kind: 'SUPPORT_WEEK', habitId: null, text } : null;
  }

  private async planDay(
    user: User,
    today: TodayView,
    view: BotDay,
    minute: number,
  ): Promise<(Plan & { text: null }) | null> {
    const day = today.date;
    const firstDay = addDays(day, -HISTORY_DAYS);
    const [habits, past] = await Promise.all([
      this.habits.loadWithDays(user.id, firstDay),
      this.database.reminder.findMany({
        where: {
          userId: user.id,
          date: { gte: toDate(firstDay) },
          kind: { in: ['USUAL_HOUR', 'EVENING', 'DIARY'] },
        },
      }),
    ]);
    const plan = planReminder({
      hour: Math.floor(minute / 60),
      waiting: view.isPaused
        ? []
        : view.habits
            .filter((habit) => habit.status === null)
            .map(({ id }) => {
              const card = today.habits.find((habit) => habit.id === id);
              const days = habits.find((habit) => habit.id === id)?.days ?? [];
              return {
                id,
                usualHour: buildTimeProfile(days).usualHour,
                risk: card?.risk ?? 100 - (card?.consistency ?? 50),
              };
            }),
      sent: past
        .filter((reminder) => toDay(reminder.date) === day)
        .map((reminder) => reminder.kind),
      cutoffHour:
        buildTimeProfile(habits.flatMap((habit) => habit.days)).cutoff?.hour ??
        null,
      uselessHours: findUselessHours(
        past
          .filter(({ kind }) => kind !== 'DIARY')
          .flatMap((reminder) => readResult(reminder, habits, user)),
      ),
      isHardDay: view.isHardDay,
      isDiaryEmpty: view.note === null,
    });
    return plan && { ...plan, text: null };
  }
}

interface SupportPlan {
  kind: 'CHECK_IN' | 'SUPPORT_WEEK';
  habitId: null;
  text: string | null;
}

function hasWaiting(view: BotDay): boolean {
  return !view.isPaused && view.habits.some((habit) => habit.status === null);
}

function readResult(
  reminder: { date: Date; habitId: string | null; sentAt: Date | null },
  habits: HabitWithDays[],
  user: User,
): PastReminder[] {
  if (!reminder.sentAt) return [];
  const date = toDay(reminder.date);
  const sent = localTime(user.timezone, reminder.sentAt).minute;
  const helped = habits
    .filter(({ id }) => reminder.habitId === null || reminder.habitId === id)
    .flatMap((habit) => habit.days)
    .some(
      (day) =>
        day.date === date &&
        day.completedMinute !== null &&
        day.completedMinute >= sent &&
        day.completedMinute <= sent + HELP_MINUTES,
    );
  return [{ hour: Math.floor(sent / 60), helped }];
}
