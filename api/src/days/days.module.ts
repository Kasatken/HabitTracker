import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { FreezesModule } from '../freezes/freezes.module.js';
import { HabitsModule } from '../habits/habits.module.js';
import { RiskModule } from '../risk/risk.module.js';
import { CloseDaysInterceptor } from './close-days.interceptor.js';
import { DayCloserService } from './day-closer.service.js';
import { EntriesController } from './entries.controller.js';
import { EntriesService } from './entries.service.js';
import { NotesController } from './notes.controller.js';
import { NotesService } from './notes.service.js';
import { TodayController } from './today.controller.js';
import { TodayService } from './today.service.js';

@Module({
  imports: [HabitsModule, FreezesModule, RiskModule],
  controllers: [TodayController, EntriesController, NotesController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: CloseDaysInterceptor },
    TodayService,
    EntriesService,
    NotesService,
    DayCloserService,
  ],
  exports: [TodayService, EntriesService, NotesService],
})
export class DaysModule {}
