import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { addDays, localTime, toDate, toDay } from '../calendar.js';
import type { Day, FreezeBank, FreezeReason } from '../contract.js';
import {
  type Database,
  DatabaseService,
  lockUser,
} from '../database.service.js';
import type { User } from '../generated/prisma/client.js';
import { HabitsService } from '../habits/habits.service.js';
import {
  countFreezeTokens,
  type DayTotals,
  isClosed,
} from '../habits/progress.js';

const MAX_DAYS_AHEAD = 30;

@Injectable()
export class FreezesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly habits: HabitsService,
  ) {}

  async getBank(
    user: User,
    database: Database = this.database,
  ): Promise<FreezeBank> {
    const today = localTime(user.timezone).day;
    const pastDays = await this.countDayTotals(user.id, today, database);
    const freezeDays = await database.freezeDay.findMany({
      where: { userId: user.id },
      orderBy: { date: 'asc' },
    });

    const days = freezeDays
      .map(({ date, reason }) => ({ date: toDay(date), reason }))
      .filter(({ date }) => date >= today);
    const isTodayFrozen = days.some(({ date }) => date === today);
    if (!isTodayFrozen && (await this.isDayClosed(user.id, today, database))) {
      pastDays.push({ closed: 1, missed: 0, frozen: 0 });
    }

    const { earned, daysToNextToken } = countFreezeTokens(pastDays);
    return {
      tokens: Math.max(0, earned - freezeDays.length),
      daysToNextToken,
      days,
    };
  }

  async freeze(user: User, date: Day, reason: FreezeReason): Promise<void> {
    const today = localTime(user.timezone).day;
    if (date < today || date > addDays(today, MAX_DAYS_AHEAD)) {
      throw new BadRequestException(
        `Паузу можно поставить с сегодняшнего дня и на ${MAX_DAYS_AHEAD} дней вперёд`,
      );
    }

    await this.database.$transaction(async (transaction) => {
      await lockUser(transaction, user.id);
      const { tokens, days } = await this.getBank(user, transaction);
      const isAlreadyFrozen = days.some((day) => day.date === date);
      if (!isAlreadyFrozen && tokens === 0) {
        throw new ConflictException('Жетонов паузы пока нет');
      }

      await transaction.freezeDay.upsert({
        where: { userId_date: { userId: user.id, date: toDate(date) } },
        create: { userId: user.id, date: toDate(date), reason },
        update: { reason },
      });
    });
  }

  /** Возвращает жетон, если день паузы ещё не прошёл. */
  async unfreeze(user: User, date: Day): Promise<void> {
    const today = localTime(user.timezone).day;
    await this.database.freezeDay.deleteMany({
      where: {
        userId: user.id,
        date: { equals: toDate(date), gte: toDate(today) },
      },
    });
  }

  /** Сколько привычек закрыто, пропущено и заморожено в каждый прошедший день. */
  private async countDayTotals(
    userId: string,
    today: Day,
    database: Database,
  ): Promise<DayTotals[]> {
    const groups = await database.entry.groupBy({
      by: ['date', 'status'],
      where: { habit: { userId }, date: { lt: toDate(today) } },
      orderBy: { date: 'asc' },
      _count: true,
    });

    const totals = new Map<Day, DayTotals>();
    for (const { date, status, _count: count } of groups) {
      const day = toDay(date);
      const total = totals.get(day) ?? { closed: 0, missed: 0, frozen: 0 };
      if (isClosed(status)) total.closed += count;
      if (status === 'MISSED') total.missed += count;
      if (status === 'FROZEN') total.frozen += count;
      totals.set(day, total);
    }
    return [...totals.values()];
  }

  private async isDayClosed(
    userId: string,
    date: Day,
    database: Database,
  ): Promise<boolean> {
    const scheduled = await this.habits.findScheduled(userId, date, database);
    const statuses = scheduled
      .map((habit) => habit.days.find((day) => day.date === date)?.status)
      .filter((status) => status !== 'MOVED');
    return statuses.length > 0 && statuses.every(isClosed);
  }
}
