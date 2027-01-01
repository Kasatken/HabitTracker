import { Injectable } from '@nestjs/common';
import { addDays, daysBetween, localTime, toDate, toDay } from '../calendar.js';
import type { HabitCard, MissedDay, TodayView } from '../contract.js';
import { DatabaseService } from '../database.service.js';
import { FreezesService } from '../freezes/freezes.service.js';
import type { User } from '../generated/prisma/client.js';
import { HabitsService } from '../habits/habits.service.js';
import { consistencySince, countPoints, POINTS } from '../habits/progress.js';
import { findFreeDay, isScheduledOn } from '../habits/schedule.js';
import { RiskService } from '../risk/risk.service.js';

const HISTORY_DAYS = 10 * 7;

@Injectable()
export class TodayService {
  constructor(
    private readonly database: DatabaseService,
    private readonly habits: HabitsService,
    private readonly freezes: FreezesService,
    private readonly risk: RiskService,
  ) {}

  async getToday(user: User): Promise<TodayView> {
    const today = localTime(user.timezone).day;
    const [
      habits,
      archivedHabits,
      freezes,
      forecast,
      missedDays,
      amounts,
      note,
    ] = await Promise.all([
      this.habits.loadWithDays(user.id, addDays(today, -HISTORY_DAYS)),
      this.habits.findArchived(user.id),
      this.freezes.getBank(user),
      this.risk.loadForecast(user.id),
      this.findUnexplainedMisses(user.id, today),
      this.database.amount.findMany({
        where: { habit: { userId: user.id }, date: toDate(today) },
      }),
      this.database.dayNote.findUnique({
        where: { userId_date: { userId: user.id, date: toDate(today) } },
        select: {
          mood: true,
          text: true,
          liked: true,
          disliked: true,
          tomorrow: true,
        },
      }),
    ]);

    const frozenDays = freezes.days.map((day) => day.date);
    const tasksToday = habits.filter((habit) =>
      isScheduledOn(habit, today),
    ).length;

    const cards = habits.map((habit): HabitCard => {
      const entry = habit.days.find((day) => day.date === today);
      const isScheduledToday = isScheduledOn(habit, today);
      const isWaiting = isScheduledToday && !entry;
      const wasMovedHere = habit.movedToDays.includes(today);

      return {
        id: habit.id,
        title: habit.title,
        icon: habit.icon as HabitCard['icon'],
        color: habit.color as HabitCard['color'],
        fullGoal: habit.fullGoal,
        minimumGoal: habit.minimumGoal,
        step: habit.step,
        metric: habit.metric as HabitCard['metric'],
        weekdays: habit.weekdays,
        isScheduledToday,
        status: entry?.status ?? null,
        completedMinute: entry?.completedMinute ?? null,
        amount:
          amounts.find((amount) => amount.habitId === habit.id)?.value ?? 0,
        movedTo: entry?.movedTo ?? null,
        canMoveTo:
          isWaiting && !wasMovedHere
            ? findFreeDay(habit, today, frozenDays)
            : null,
        consistency: consistencySince(habit.days, addDays(today, -29)),
        risk: isWaiting
          ? (forecast?.riskOn(today, habit.days, tasksToday) ?? null)
          : null,
        history: habit.days.map(({ date, status }) => ({ date, status })),
      };
    });

    const active = cards.filter(
      (card) => card.isScheduledToday && card.status !== 'MOVED',
    );
    return {
      date: today,
      dayNumber: daysBetween(
        localTime(user.timezone, user.createdAt).day,
        today,
      ).length,
      points: {
        earned: countPoints(active.map((card) => card.status)),
        possible: active.length * POINTS.FULL,
      },
      habits: cards,
      archivedHabits,
      freezes,
      missedDays,
      note,
    };
  }

  private async findUnexplainedMisses(
    userId: string,
    today: string,
  ): Promise<MissedDay[]> {
    const entries = await this.database.entry.findMany({
      where: {
        habit: { userId, archivedAt: null },
        status: 'MISSED',
        missReason: null,
        date: toDate(addDays(today, -1)),
      },
      include: { habit: true },
      orderBy: { habit: { createdAt: 'asc' } },
    });
    return entries.map(({ habit, date }) => ({
      habitId: habit.id,
      title: habit.title,
      icon: habit.icon as MissedDay['icon'],
      color: habit.color as MissedDay['color'],
      date: toDay(date),
    }));
  }
}
