import { Injectable } from '@nestjs/common';
import { addDays, localTime, toDate, toDay } from '../calendar.js';
import type { Day } from '../contract.js';
import { type Database, DatabaseService } from '../database.service.js';
import type { User } from '../generated/prisma/client.js';
import { predict } from './logistic-regression.js';
import { describeDay, type PastDay, trainRiskModel } from './risk-model.js';

const TRAINING_DAYS = 180;

export interface Forecast {
  weights: number[];
  /** Вероятность срыва в процентах. */
  riskOn(date: Day, history: PastDay[], tasksThatDay: number): number;
}

@Injectable()
export class RiskService {
  constructor(private readonly database: DatabaseService) {}

  async retrain(user: User, database: Database): Promise<void> {
    const firstDay = addDays(localTime(user.timezone).day, -TRAINING_DAYS);
    const habits = await database.habit.findMany({
      where: { userId: user.id },
      select: {
        entries: {
          where: { date: { gte: toDate(firstDay) } },
          orderBy: { date: 'asc' },
          select: { date: true, status: true, completedMinute: true },
        },
      },
    });
    const weights = trainRiskModel(
      habits.map((habit) =>
        habit.entries.map((entry) => ({ ...entry, date: toDay(entry.date) })),
      ),
    );

    if (weights) {
      await database.riskModel.upsert({
        where: { userId: user.id },
        create: { userId: user.id, weights },
        update: { weights },
      });
    } else {
      await database.riskModel.deleteMany({ where: { userId: user.id } });
    }
  }

  /** Прогноза нет, пока модель не обучена или не доказала свою точность. */
  async loadForecast(userId: string): Promise<Forecast | null> {
    const model = await this.database.riskModel.findUnique({
      where: { userId },
    });
    if (!model) return null;

    const weights = model.weights as number[];
    return {
      weights,
      riskOn(date, history, tasksThatDay) {
        const features = describeDay(date, history, tasksThatDay);
        return Math.round(predict(weights, features) * 100);
      },
    };
  }
}
