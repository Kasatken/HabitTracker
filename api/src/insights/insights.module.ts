import { Module } from '@nestjs/common';
import { HabitsModule } from '../habits/habits.module.js';
import { InsightsController } from './insights.controller.js';
import { InsightsService } from './insights.service.js';

@Module({
  imports: [HabitsModule],
  controllers: [InsightsController],
  providers: [InsightsService],
})
export class InsightsModule {}
