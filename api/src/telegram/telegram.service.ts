import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { localTime, toDate, toDay } from '../calendar.js';
import { ConnectorsService } from '../connectors/connectors.service.js';
import type {
  BotDay,
  BotLinkInput,
  HabitCard,
  TelegramSettings,
  TelegramView,
  TodayView,
} from '../contract.js';
import { DatabaseService } from '../database.service.js';
import { TodayService } from '../days/today.service.js';
import type { Telegram, User } from '../generated/prisma/client.js';
import { readAmount } from '../goals.js';
import { isClosed } from '../habits/progress.js';
import { formatMetric, METRICS } from '../metrics.js';

const CODE_LIFE_MS = 10 * 60_000;
/** Бот отзывается раз в минуту. Молчит дольше — значит, выключен. */
const BOT_SILENCE_MS = 3 * 60_000;
const SNOOZE_MS = 60 * 60_000;
const LAST_SNOOZE_HOUR = 21;
const HIGH_RISK = 50;

/** Связь пользователя с чатом и всё, что бот показывает о его дне. */
@Injectable()
export class TelegramService {
  private bot: { name: string; seenAt: number } | null = null;
  /** Одноразовые коды живут в памяти: после перезапуска человек просто возьмёт новый. */
  private readonly codes = new Map<string, { userId: string; until: number }>();

  constructor(
    private readonly database: DatabaseService,
    private readonly today: TodayService,
    private readonly connectors: ConnectorsService,
  ) {}

  rememberBot(name: string) {
    this.bot = { name, seenAt: Date.now() };
  }

  async getView(user: User): Promise<TelegramView> {
    const link = await this.findLink(user.id);
    return {
      botName: this.activeBotName(),
      isLinked: link !== null,
      isStrict: link?.isStrict ?? false,
    };
  }

  /** Ссылка, по которой чат узнаёт, чей он. Работает один раз. */
  createLink(user: User): { url: string } {
    const botName = this.activeBotName();
    if (!botName) throw new ConflictException('Бот сейчас не запущен');

    for (const [code, { until }] of this.codes) {
      if (until < Date.now()) this.codes.delete(code);
    }
    const code = randomBytes(24).toString('base64url');
    this.codes.set(code, { userId: user.id, until: Date.now() + CODE_LIFE_MS });
    return { url: `https://t.me/${botName}?start=${code}` };
  }

  async connect({ code, chatId }: BotLinkInput): Promise<void> {
    const owner = this.codes.get(code);
    this.codes.delete(code);
    if (!owner || owner.until < Date.now()) {
      throw new NotFoundException('Ссылка устарела. Возьми новую в трекере');
    }
    const { userId } = owner;
    await this.database.$transaction([
      // Чат мог принадлежать другому пользователю: теперь он у нового.
      this.database.telegram.deleteMany({ where: { chatId } }),
      this.database.telegram.upsert({
        where: { userId },
        create: { userId, chatId },
        update: { chatId },
      }),
    ]);
  }

  async disconnect(user: User): Promise<void> {
    await this.database.telegram.deleteMany({ where: { userId: user.id } });
  }

  async configure(
    user: User,
    { isStrict, isHardDay }: TelegramSettings,
  ): Promise<void> {
    const today = toDate(localTime(user.timezone).day);
    await this.database.telegram.updateMany({
      where: { userId: user.id },
      data: {
        isStrict,
        hardDay: isHardDay === undefined ? undefined : isHardDay ? today : null,
      },
    });
  }

  /** Просьба «через час». Поздно вечером уже не откладываем. */
  async snooze(user: User): Promise<void> {
    const dueAt = new Date(Date.now() + SNOOZE_MS);
    const { day } = localTime(user.timezone);
    const due = localTime(user.timezone, dueAt);
    if (due.day !== day || due.minute >= (LAST_SNOOZE_HOUR + 1) * 60) {
      throw new ConflictException('Уже поздно, сегодня хватит минимума');
    }
    const snoozed = { userId: user.id, date: toDate(day) };
    await this.database.$transaction([
      this.database.reminder.deleteMany({
        where: { ...snoozed, kind: 'SNOOZE', sentAt: null },
      }),
      this.database.reminder.create({
        data: { ...snoozed, kind: 'SNOOZE', dueAt },
      }),
    ]);
  }

  async getDay(user: User): Promise<BotDay> {
    const [today, link] = await Promise.all([
      this.today.getToday(user),
      this.findLink(user.id),
    ]);
    return this.describe(user, today, link);
  }

  /** Сжимает экран «Сегодня» до размеров сообщения. */
  async describe(
    user: User,
    today: TodayView,
    link: Telegram | null,
  ): Promise<BotDay> {
    const work = await this.connectors.getDay(user, today.date);
    return {
      ...describeDay(today, link),
      work: work.map(
        ({ metric, value }) =>
          `${METRICS[metric].name}: ${formatMetric(metric, value)}`,
      ),
    };
  }

  private findLink(userId: string): Promise<Telegram | null> {
    return this.database.telegram.findUnique({ where: { userId } });
  }

  private activeBotName(): string | null {
    const isActive = this.bot && Date.now() - this.bot.seenAt < BOT_SILENCE_MS;
    return isActive ? this.bot!.name : null;
  }
}

function describeDay(
  today: TodayView,
  link: Telegram | null,
): Omit<BotDay, 'work'> {
  const habits = today.habits.filter(
    (habit) => habit.isScheduledToday && habit.status !== 'MOVED',
  );
  return {
    date: today.date,
    closed: habits.filter((habit) => isClosed(habit.status)).length,
    total: habits.length,
    points: today.points.earned,
    isPaused: today.freezes.days.some((day) => day.date === today.date),
    isStrict: link?.isStrict ?? false,
    isHardDay: link?.hardDay ? toDay(link.hardDay) === today.date : false,
    hasMissedYesterday: today.missedDays.length > 0,
    note: today.note,
    habits: habits.map((habit) => ({
      id: habit.id,
      title: habit.title,
      fullGoal: habit.fullGoal,
      minimumGoal: habit.minimumGoal,
      status: habit.status,
      isRisky: (habit.risk ?? 0) >= HIGH_RISK,
      counter: describeCounter(habit),
    })),
  };
}

function describeCounter({ step, amount, fullGoal }: HabitCard) {
  const target = readAmount(fullGoal);
  return step === null || target === null ? null : { step, amount, target };
}
