import { ConflictException, Injectable } from '@nestjs/common';
import { addDays, localTime, toDate, toDay } from '../calendar.js';
import type { CompletionLevel, Day, MissReason } from '../contract.js';
import {
  type Database,
  DatabaseService,
  lockUser,
} from '../database.service.js';
import type { User } from '../generated/prisma/client.js';
import { HabitsService } from '../habits/habits.service.js';
import { isClosed } from '../habits/progress.js';
import { findFreeDay, isScheduledOn } from '../habits/schedule.js';

@Injectable()
export class EntriesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly habits: HabitsService,
  ) {}

  /** Отметить можно сегодняшний день или вчерашний, если забыли. */
  complete(
    user: User,
    habitId: string,
    date: Day,
    level: CompletionLevel,
  ): Promise<void> {
    return this.change(user, habitId, async (database) => {
      const now = localTime(user.timezone);
      const isToday = date === now.day;
      if (!isToday && date !== addDays(now.day, -1)) {
        throw new ConflictException('Отметить можно только сегодня или вчера');
      }

      const { entry: previous } = await this.findPlanned(
        user,
        habitId,
        date,
        database,
      );
      const entry = {
        status: level,
        // Время вчерашней отметки неизвестно, поэтому в статистику часов она не идёт.
        completedMinute: isClosed(previous?.status)
          ? previous.completedMinute
          : isToday
            ? now.minute
            : null,
        movedTo: null,
        missReason: null,
      };
      await database.entry.upsert({
        where: { habitId_date: { habitId, date: toDate(date) } },
        create: { habitId, date: toDate(date), ...entry },
        update: entry,
      });
    });
  }

  /** Снимает отметку или отменяет перенос. */
  undo(user: User, habitId: string, date: Day): Promise<void> {
    return this.change(user, habitId, async (database) => {
      const today = localTime(user.timezone).day;
      if (date === today) {
        await database.entry.deleteMany({
          where: { habitId, date: toDate(date) },
        });
      } else if (date === addDays(today, -1)) {
        const wasFrozen = await database.freezeDay.count({
          where: { userId: user.id, date: toDate(date) },
        });
        await database.entry.updateMany({
          where: {
            habitId,
            date: toDate(date),
            status: { in: ['FULL', 'MINIMUM'] },
          },
          data: {
            status: wasFrozen ? 'FROZEN' : 'MISSED',
            completedMinute: null,
          },
        });
      } else {
        throw new ConflictException('Изменить можно только сегодня или вчера');
      }
    });
  }

  explainMiss(
    user: User,
    habitId: string,
    date: Day,
    reason: MissReason,
  ): Promise<void> {
    return this.change(user, habitId, async (database) => {
      await database.entry.updateMany({
        where: { habitId, date: toDate(date), status: 'MISSED' },
        data: { missReason: reason },
      });
    });
  }

  /** Переносит сегодняшнюю привычку на ближайший свободный день. */
  move(user: User, habitId: string, date: Day): Promise<void> {
    return this.change(user, habitId, async (database) => {
      const today = localTime(user.timezone).day;
      const { habit, entry } = await this.findPlanned(
        user,
        habitId,
        date,
        database,
      );
      if (date !== today || entry) {
        throw new ConflictException(
          'Перенести можно только невыполненное на сегодня',
        );
      }

      const freezeDays = await database.freezeDay.findMany({
        where: { userId: user.id, date: { gte: toDate(today) } },
      });
      const freeDay = findFreeDay(
        habit,
        today,
        freezeDays.map((day) => toDay(day.date)),
      );
      if (!freeDay || habit.movedToDays.includes(today)) {
        throw new ConflictException('Свободного дня для переноса нет');
      }

      await database.entry.create({
        data: {
          habitId,
          date: toDate(date),
          status: 'MOVED',
          movedTo: toDate(freeDay),
        },
      });
    });
  }

  private async findPlanned(
    user: User,
    habitId: string,
    date: Day,
    database: Database,
  ) {
    const [habit] = await this.habits.loadWithDays(user.id, addDays(date, -7), {
      habitId,
      database,
    });
    const entry = habit?.days.find((day) => day.date === date);
    if (!habit || (!entry && !isScheduledOn(habit, date))) {
      throw new ConflictException('На этот день привычка не запланирована');
    }
    return { habit, entry };
  }

  /** Общий порядок любого изменения: занять очередь, проверить владельца. */
  private async change(
    user: User,
    habitId: string,
    action: (database: Database) => Promise<void>,
  ): Promise<void> {
    await this.database.$transaction(async (transaction) => {
      await lockUser(transaction, user.id);
      await this.habits.findOwned(user, habitId, transaction);
      await action(transaction);
    });
  }
}
