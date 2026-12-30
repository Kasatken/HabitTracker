import { Module } from '@nestjs/common';
import { FreezesModule } from '../freezes/freezes.module.js';
import { HabitsModule } from '../habits/habits.module.js';
import { RiskModule } from '../risk/risk.module.js';
import { BehaviorController } from './behavior.controller.js';
import { BehaviorService } from './behavior.service.js';

@Module({
  imports: [HabitsModule, FreezesModule, RiskModule],
  controllers: [BehaviorController],
  providers: [BehaviorService],
})
export class BehaviorModule {}
