import { Module } from '@nestjs/common';
import { HabitsModule } from '../habits/habits.module.js';
import { FreezesController } from './freezes.controller.js';
import { FreezesService } from './freezes.service.js';

@Module({
  imports: [HabitsModule],
  controllers: [FreezesController],
  providers: [FreezesService],
  exports: [FreezesService],
})
export class FreezesModule {}
