import { Injectable } from '@nestjs/common';
import { addDays, localTime, toDate, toDay } from '../calendar.js';
import type {
  Day,
  InsightsQuery,
  InsightsView,
  WeekRecap,
} from '../contract.js';
import { DatabaseService } from '../database.service.js';
import type { User } from '../generated/prisma/client.js';
import { HabitsService } from '../habits/habits.service.js';
import { countPoints } from '../habits/progress.js';
import { buildTimeProfile, buildTrend, rateWeekdays } from './patterns.js';
import { buildWeekRecap, lastWeekStart } from './week-recap.js';

/** Закономерности ищем за три месяца: на коротком отрезке их не видно. */
const PATTERN_DAYS = 90;

@Injectable()
export class InsightsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly habits: HabitsService,
  ) {}

  async getInsights(user: User, query: InsightsQuery): Promise<InsightsView> {
    const today = localTime(user.timezone).day;
    const firstDay = addDays(today, -PATTERN_DAYS);
    const windowStart = addDays(today, 1 - query.days);
    const [habits, missReasons, notes] = await Promise.all([
      this.habits.loadWithDays(user.id, firstDay, { habitId: query.habitId }),
      this.countMissReasons(user.id, firstDay, today, query.habitId),
      this.database.dayNote.findMany({
        where: { userId: user.id, date: { gte: toDate(windowStart) } },
        orderBy: { date: 'desc' },
      }),
    ]);

    const days = habits.flatMap((habit) => habit.days);
    const windowStatuses = days
      .filter((day) => day.date >= windowStart)
      .map((day) => day.status);
    const trend = buildTrend(days, today, query.days);

    return {
      consistency: trend.at(-1)?.consistency ?? null,
      trend,
      closedFull: windowStatuses.filter((status) => status === 'FULL').length,
      closedMinimum: windowStatuses.filter((status) => status === 'MINIMUM')
        .length,
      points: countPoints(windowStatuses),
      time: buildTimeProfile(days),
      weekdays: rateWeekdays(days),
      missReasons,
      notes: notes.map(({ date, mood, text, liked, disliked, tomorrow }) => ({
        date: toDay(date),
        mood,
        text,
        liked,
        disliked,
        tomorrow,
      })),
    };
  }

  /** Итоги последней завершённой недели. */
  async getWeekRecap(user: User): Promise<WeekRecap | null> {
    const firstDay = lastWeekStart(localTime(user.timezone).day);
    const lastDay = addDays(firstDay, 6);
    const [habits, reasons] = await Promise.all([
      this.habits.loadWithDays(user.id, addDays(firstDay, -7)),
      this.countMissReasons(user.id, firstDay, lastDay),
    ]);
    const recap = buildWeekRecap(habits, firstDay);
    return recap && { ...recap, mainReason: reasons[0]?.reason ?? null };
  }

  private async countMissReasons(
    userId: string,
    firstDay: Day,
    lastDay: Day,
    habitId?: string,
  ): Promise<InsightsView['missReasons']> {
    const groups = await this.database.entry.groupBy({
      by: ['missReason'],
      where: {
        habitId,
        habit: { userId, archivedAt: null },
        date: { gte: toDate(firstDay), lte: toDate(lastDay) },
        missReason: { not: null },
      },
      _count: true,
    });
    return groups
      .flatMap(({ missReason, _count }) =>
        missReason && missReason !== 'SKIPPED'
          ? [{ reason: missReason, count: _count }]
          : [],
      )
      .sort((a, b) => b.count - a.count);
  }
}
