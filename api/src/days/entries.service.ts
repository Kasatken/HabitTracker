import { ConflictException, Injectable } from '@nestjs/common';
import { addDays, localTime, toDate, toDay } from '../calendar.js';
import type {
  AmountInput,
  CompleteInput,
  CompletionLevel,
  Day,
  MissReason,
} from '../contract.js';
import {
  type Database,
  DatabaseService,
  lockUser,
} from '../database.service.js';
import type { Habit, User } from '../generated/prisma/client.js';
import { levelOf } from '../goals.js';
import { HabitsService } from '../habits/habits.service.js';
import { isClosed } from '../habits/progress.js';
import { findFreeDay, isScheduledOn } from '../habits/schedule.js';

/** Сколько прошедших дней ещё можно исправить. */
const EDITABLE_DAYS = 7;

@Injectable()
export class EntriesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly habits: HabitsService,
  ) {}

  /** Отметить можно сегодняшний день или любой за последнюю неделю. */
  complete(
    user: User,
    habitId: string,
    date: Day,
    { level, minute }: CompleteInput,
  ): Promise<void> {
    return this.change(user, habitId, (database) =>
      this.mark(user, habitId, date, level, minute, database),
    );
  }

  /** Снимает отметку или отменяет перенос. */
  undo(user: User, habitId: string, date: Day): Promise<void> {
    return this.change(user, habitId, async (database) => {
      await database.amount.deleteMany({
        where: { habitId, date: toDate(date) },
      });
      await this.unmark(user, habitId, date, database);
    });
  }

  /** Записывает, сколько сделано за день. Минимум и полный день засчитываются сами. */
  setAmount(
    user: User,
    habitId: string,
    date: Day,
    { amount, minute }: AmountInput,
  ): Promise<void> {
    return this.change(user, habitId, async (database, habit) => {
      if (habit.step === null) {
        throw new ConflictException('У этой привычки нет счётчика');
      }
      const level = levelOf(amount, habit);
      if (level) await this.mark(user, habitId, date, level, minute, database);
      else await this.unmark(user, habitId, date, database);

      const key = { habitId, date: toDate(date) };
      await database.amount.upsert({
        where: { habitId_date: key },
        create: { ...key, value: amount },
        update: { value: amount },
      });
    });
  }

  private async mark(
    user: User,
    habitId: string,
    date: Day,
    level: CompletionLevel,
    minute: number | undefined,
    database: Database,
  ): Promise<void> {
    const now = localTime(user.timezone);
    assertEditable(date, now.day);
    const { entry: previous } = await this.findPlanned(
      user,
      habitId,
      date,
      database,
    );
    // Время прошлых дней неизвестно, поэтому в статистику часов они не идут.
    const markedAt = minute ?? (date === now.day ? now.minute : null);
    const entry = {
      status: level,
      completedMinute: isClosed(previous?.status)
        ? previous.completedMinute
        : markedAt,
      movedTo: null,
      missReason: null,
    };
    await database.entry.upsert({
      where: { habitId_date: { habitId, date: toDate(date) } },
      create: { habitId, date: toDate(date), ...entry },
      update: entry,
    });
  }

  /** Сегодняшний день снова ждёт отметки, а прошедший становится пропуском или паузой. */
  private async unmark(
    user: User,
    habitId: string,
    date: Day,
    database: Database,
  ): Promise<void> {
    const today = localTime(user.timezone).day;
    assertEditable(date, today);
    if (date === today) {
      await database.entry.deleteMany({
        where: { habitId, date: toDate(date) },
      });
      return;
    }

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
    action: (database: Database, habit: Habit) => Promise<void>,
  ): Promise<void> {
    await this.database.$transaction(async (transaction) => {
      await lockUser(transaction, user.id);
      const habit = await this.habits.findOwned(user, habitId, transaction);
      await action(transaction, habit);
    });
  }
}

export function assertEditable(date: Day, today: Day): void {
  if (date > today || date < addDays(today, -EDITABLE_DAYS)) {
    throw new ConflictException(
      'Изменить можно только сегодня и последние семь дней',
    );
  }
}
