import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { addDays, daysBetween, localTime, toDate, toDay } from '../calendar.js';
import { DatabaseService, lockUser } from '../database.service.js';
import type { User } from '../generated/prisma/client.js';
import { HabitsService } from '../habits/habits.service.js';
import { isScheduledOn } from '../habits/schedule.js';
import { RiskService } from '../risk/risk.service.js';

/**
 * Подводит итоги прошедших дней: всё, что не отмечено, становится пропуском
 * или паузой. Если сервер был выключен, догоняет все дни сразу.
 */
@Injectable()
export class DayCloserService {
  private readonly logger = new Logger(DayCloserService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly habits: HabitsService,
    private readonly risk: RiskService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async closeForEveryone(): Promise<void> {
    const users = await this.database.user.findMany({
      where: { closedThrough: { lt: toDate(toDay(new Date())) } },
    });
    for (const user of users) {
      try {
        await this.closeFinishedDays(user);
      } catch (error) {
        this.logger.error(`Не удалось подвести итоги для ${user.id}`, error);
      }
    }
  }

  async closeFinishedDays(user: User): Promise<void> {
    const yesterday = addDays(localTime(user.timezone).day, -1);
    if (toDay(user.closedThrough) >= yesterday) return;

    await this.database.$transaction(
      async (transaction) => {
        await lockUser(transaction, user.id);
        const { closedThrough } = await transaction.user.findUniqueOrThrow({
          where: { id: user.id },
        });
        const firstDay = addDays(toDay(closedThrough), 1);
        if (firstDay > yesterday) return;

        const habits = await this.habits.loadWithDays(
          user.id,
          addDays(firstDay, -7),
          { database: transaction },
        );
        const freezeDays = await transaction.freezeDay.findMany({
          where: { userId: user.id, date: { gte: toDate(firstDay) } },
        });
        const frozen = new Set(freezeDays.map(({ date }) => toDay(date)));

        const unmarked = daysBetween(firstDay, yesterday).flatMap((date) =>
          habits
            .filter((habit) => isScheduledOn(habit, date))
            .map((habit) => ({
              habitId: habit.id,
              date: toDate(date),
              status: frozen.has(date)
                ? ('FROZEN' as const)
                : ('MISSED' as const),
            })),
        );
        // Уже отмеченные дни остаются как есть.
        await transaction.entry.createMany({
          data: unmarked,
          skipDuplicates: true,
        });
        await transaction.user.update({
          where: { id: user.id },
          data: { closedThrough: toDate(yesterday) },
        });
        // В той же транзакции, чтобы соседние запросы дождались свежего прогноза.
        await this.risk.retrain(user, transaction);
      },
      { timeout: 30_000 },
    );
  }
}
