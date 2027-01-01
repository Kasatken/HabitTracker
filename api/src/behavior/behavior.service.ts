import { Injectable } from '@nestjs/common';
import { addDays, daysBetween, localTime, toDate, toDay } from '../calendar.js';
import type { BehaviorView, Day, ForecastDay } from '../contract.js';
import { DatabaseService } from '../database.service.js';
import { FreezesService } from '../freezes/freezes.service.js';
import type { User } from '../generated/prisma/client.js';
import { HabitsService, type HabitWithDays } from '../habits/habits.service.js';
import { isScheduledOn } from '../habits/schedule.js';
import { explainRisk, MIN_SAMPLES } from '../risk/risk-model.js';
import { type Forecast, RiskService } from '../risk/risk.service.js';
import {
  buildEdges,
  buildNodes,
  countPairs,
  findBreakDays,
  isFinished,
} from './decision-map.js';
import { findPatterns } from './find-patterns.js';

const PATTERN_DAYS = 90;
const FORECAST_DAYS = 7;

@Injectable()
export class BehaviorService {
  constructor(
    private readonly database: DatabaseService,
    private readonly habits: HabitsService,
    private readonly freezes: FreezesService,
    private readonly risk: RiskService,
  ) {}

  async getBehavior(user: User): Promise<BehaviorView> {
    const today = localTime(user.timezone).day;
    const firstDay = addDays(today, -PATTERN_DAYS);
    const habits = await this.habits.loadWithDays(user.id, firstDay);
    const breakDays = findBreakDays(habits);
    const activeHabits = habits.map((habit) => ({
      ...habit,
      days: habit.days.filter((day) => !breakDays.has(day.date)),
    }));
    const pairs = countPairs(activeHabits);
    const [freezes, forecast, notes] = await Promise.all([
      this.freezes.getBank(user),
      this.risk.loadForecast(user.id),
      this.database.dayNote.findMany({
        where: { userId: user.id, date: { gte: toDate(firstDay) } },
      }),
    ]);

    const moods = new Map(notes.map(({ date, mood }) => [toDay(date), mood]));
    const histories = habits.map((habit) => habit.days);
    const pausedDays = freezes.days.map((day) => day.date);
    const week = forecast && forecastWeek(today, habits, pausedDays, forecast);
    const todayRisks = new Map(
      week?.[0]?.habits.map(({ habitId, risk }) => [habitId, risk]),
    );
    const nodes = buildNodes(
      activeHabits.filter((habit) => isPlannedFor(habit, today)),
      todayRisks,
    );

    return {
      samples: {
        collected: histories.flat().filter(isFinished).length,
        needed: MIN_SAMPLES,
      },
      forecast: week,
      factors: forecast ? explainRisk(forecast.weights, histories) : [],
      patterns: findPatterns(activeHabits, pairs, moods),
      map: { nodes, edges: buildEdges(pairs, nodes) },
    };
  }
}

function isPlannedFor(habit: HabitWithDays, date: Day): boolean {
  const wasMoved = habit.days.some(
    (day) => day.date === date && day.status === 'MOVED',
  );
  return isScheduledOn(habit, date) && !wasMoved;
}

function forecastWeek(
  today: Day,
  habits: HabitWithDays[],
  pausedDays: Day[],
  forecast: Forecast,
): ForecastDay[] {
  return daysBetween(today, addDays(today, FORECAST_DAYS - 1)).map((date) => {
    const scheduled = habits.filter((habit) => isScheduledOn(habit, date));
    const waiting = scheduled.filter(
      (habit) => !habit.days.some((day) => day.date === date),
    );
    return {
      date,
      isPaused: pausedDays.includes(date),
      habits: waiting.map((habit) => ({
        habitId: habit.id,
        risk: forecast.riskOn(date, habit.days, scheduled.length),
      })),
    };
  });
}
