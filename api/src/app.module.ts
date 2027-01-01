import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthGuard } from './auth/auth.guard.js';
import { OriginGuard } from './auth/origin.guard.js';
import { UserThrottlerGuard } from './auth/user-throttler.guard.js';
import { BehaviorModule } from './behavior/behavior.module.js';
import { ConnectorsModule } from './connectors/connectors.module.js';
import { DatabaseModule } from './database.module.js';
import { DaysModule } from './days/days.module.js';
import { FreezesModule } from './freezes/freezes.module.js';
import { HabitsModule } from './habits/habits.module.js';
import { HealthController } from './health.controller.js';
import { InsightsModule } from './insights/insights.module.js';
import { SupportModule } from './support/support.module.js';
import { TelegramModule } from './telegram/telegram.module.js';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    DatabaseModule,
    HabitsModule,
    DaysModule,
    FreezesModule,
    InsightsModule,
    BehaviorModule,
    ConnectorsModule,
    SupportModule,
    TelegramModule,
  ],
  controllers: [HealthController],
  providers: [
    // Порядок важен: сначала адрес, потом вход, потом лимит запросов.
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: UserThrottlerGuard },
  ],
})
export class AppModule {}
