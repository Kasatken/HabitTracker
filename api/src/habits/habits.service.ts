import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { addDays, localTime, toDate, toDay } from '../calendar.js';
import type {
  ArchivedHabit,
  Day,
  EntryStatus,
  HabitDetails,
  HabitInput,
} from '../contract.js';
import { type Database, DatabaseService } from '../database.service.js';
import type { Habit, User } from '../generated/prisma/client.js';
import { buildTimeProfile, rateWeekdays } from '../insights/patterns.js';
import type { PastDay } from '../risk/risk-model.js';
import { consistencySince } from './progress.js';
import { isScheduledOn, type Schedule } from './schedule.js';

const MAX_HABITS = 50;
const DETAILS_DAYS = 18 * 7;

export interface HabitWithDays
  extends Omit<Habit, 'startsOn' | 'weekdays'>, Schedule {
  days: (PastDay & { movedTo: Day | null })[];
}

@Injectable()
export class HabitsService {
  constructor(private readonly database: DatabaseService) {}

  async create(user: User, input: HabitInput): Promise<{ id: string }> {
    const count = await this.database.habit.count({
      where: { userId: user.id, archivedAt: null },
    });
    if (count >= MAX_HABITS) {
      throw new ConflictException(
        `Можно вести не больше ${MAX_HABITS} привычек`,
      );
    }

    return this.database.habit.create({
      data: {
        ...input,
        userId: user.id,
        startsOn: toDate(localTime(user.timezone).day),
      },
      select: { id: true },
    });
  }

  async update(user: User, id: string, input: HabitInput): Promise<void> {
    await this.findOwned(user, id);
    await this.database.habit.update({ where: { id }, data: input });
  }

  async setArchived(user: User, id: string, archived: boolean): Promise<void> {
    await this.findOwned(user, id);
    await this.database.habit.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
    });
  }

  /** Удаляет вместе с историей, поэтому только из архива: случайно не нажмёшь. */
  async remove(user: User, id: string): Promise<void> {
    const habit = await this.findOwned(user, id);
    if (!habit.archivedAt) {
      throw new ConflictException('Сначала убери привычку в архив');
    }
    await this.database.habit.delete({ where: { id } });
  }

  async findArchived(userId: string): Promise<ArchivedHabit[]> {
    const habits = await this.database.habit.findMany({
      where: { userId, archivedAt: { not: null } },
      orderBy: { archivedAt: 'desc' },
      select: { id: true, title: true, icon: true, color: true },
    });
    return habits as ArchivedHabit[];
  }

  async getDetails(user: User, id: string): Promise<HabitDetails> {
    await this.findOwned(user, id);
    const today = localTime(user.timezone).day;
    const [habit] = await this.loadWithDays(
      user.id,
      addDays(today, -DETAILS_DAYS),
      { habitId: id },
    );
    const closedTotal = await this.database.entry.count({
      where: { habitId: id, status: { in: ['FULL', 'MINIMUM'] } },
    });
    const days = habit?.days ?? [];

    return {
      history: days.map(({ date, status }) => ({ date, status })),
      consistency14: consistencySince(days, addDays(today, -13)),
      consistency30: consistencySince(days, addDays(today, -29)),
      closedTotal,
      time: buildTimeProfile(days),
      weekdays: rateWeekdays(days),
    };
  }

  /** Чужая привычка для пользователя выглядит так же, как несуществующая. */
  async findOwned(
    user: User,
    id: string,
    database: Database = this.database,
  ): Promise<Habit> {
    const habit = await database.habit.findFirst({
      where: { id, userId: user.id },
    });
    if (!habit) throw new NotFoundException('Привычка не найдена');
    return habit;
  }

  /** Загружает привычки вместе с их днями, начиная с указанной даты. */
  async loadWithDays(
    userId: string,
    firstDay: Day,
    options: { habitId?: string; database?: Database } = {},
  ): Promise<HabitWithDays[]> {
    const database = options.database ?? this.database;
    const habits = await database.habit.findMany({
      where: options.habitId
        ? { userId, id: options.habitId }
        : { userId, archivedAt: null },
      orderBy: { createdAt: 'asc' },
      include: {
        entries: {
          where: { date: { gte: toDate(firstDay) } },
          orderBy: { date: 'asc' },
        },
      },
    });

    return habits.map(({ entries, startsOn, ...habit }) => {
      const days = entries.map((entry) => ({
        date: toDay(entry.date),
        status: entry.status satisfies EntryStatus,
        completedMinute: entry.completedMinute,
        movedTo: entry.movedTo && toDay(entry.movedTo),
      }));
      return {
        ...habit,
        weekdays: habit.weekdays as number[],
        startsOn: toDay(startsOn),
        days,
        movedToDays: days
          .map((day) => day.movedTo)
          .filter((day) => day !== null),
      };
    });
  }

  /** Привычки, которые нужно сделать в этот день. */
  async findScheduled(
    userId: string,
    date: Day,
    database?: Database,
  ): Promise<HabitWithDays[]> {
    const habits = await this.loadWithDays(userId, addDays(date, -7), {
      database,
    });
    return habits.filter((habit) => isScheduledOn(habit, date));
  }
}
